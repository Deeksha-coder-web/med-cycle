"use client";

import { planFor } from "@/lib/reuse";
import { Fragment, useEffect, useRef, useState } from "react";
import { Bot, Loader2, RotateCcw, Send } from "lucide-react";
import { Button, Notice, PageHeader } from "@/components/ui";
import { useHydrated, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Msg {
  role: "user" | "model";
  text: string;
}

const SUGGESTIONS = [
  "What does 1-0-1 after food mean on my prescription?",
  "I have a fever and body ache before exams. When should I see a doctor?",
  "How do I throw away an old cough syrup safely?",
  "Can I take paracetamol with my other medicines?",
  "How do I ask a doctor for a medical certificate for missed classes?",
  "Tips to sleep better during exam week",
];

export default function AssistantPage() {
  const hydrated = useHydrated();
  const [settings, setSettings] = useStore("settings");
  const [medicines] = useStore("medicines");
  const [profile] = useStore("profile");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  function context() {
    if (!settings.shareContextWithAI) return undefined;
    const meds = medicines
      .filter((m) => m.status === "active")
      .map((m) => `${m.name}${m.strength ? " " + m.strength : ""}`)
      .join(", ");
    // What Treatment lab says about each medicine they still have, so the assistant gives the same answer.
    const reuse = medicines
      .filter((m) => m.status !== "disposed")
      .map((m) => {
        const plan = planFor(m);
        const found = m.research?.status === "done" ? m.research.uses.map((u) => `${u.title} (AI-researched)`) : [];
        const uses = [...plan.uses.map((u) => `${u.case}: ${u.title} (${u.evidence} evidence)`), ...found];
        const what = uses.length
          ? uses.join("; ")
          : plan.blockedBy
            ? `return it: ${plan.blockedBy.reason}`
            : m.research
              ? "researched, nothing practical: return it"
              : "not researched yet (marking it Not needed researches it)";
        const ing = m.ingredients?.length ? ` [${m.ingredients.map((i) => i.name).join(", ")}]` : "";
        return `- ${m.name}${ing}${m.status === "not-needed" ? " (not needed)" : ""}: ${what}`;
      })
      .join("\n");
    return [
      meds && `Current medicines: ${meds}`,
      reuse && `Treatment lab results for their medicines (use these when they ask about other uses):\n${reuse}`,
      profile.allergies && `Allergies: ${profile.allergies}`,
      profile.conditions && `Conditions: ${profile.conditions}`,
    ]
      .filter(Boolean)
      .join("\n");
  }

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const history: Msg[] = [...messages, { role: "user", text: q }];
    setMessages([...history, { role: "model", text: "" }]);
    setInput("");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history, context: context() }),
      });
      if (!res.ok || !res.body) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? "The assistant is unavailable right now.");
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let answer = "";
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        answer += decoder.decode(value, { stream: true });
        setMessages([...history, { role: "model", text: answer }]);
      }
    } catch (e) {
      setError((e as Error).message);
      setMessages(history.slice(0, -1));
      setInput(q);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex h-[calc(100dvh-12.5rem)] flex-col md:h-[calc(100dvh-5rem)]">
      <PageHeader
        art="robot"
        title="AI health assistant"
        subtitle="Ask about medicines, symptoms, disposal or certificates. Powered by Google Gemini."
        action={
          messages.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setMessages([])}>
              <RotateCcw size={14} /> New chat
            </Button>
          )
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto rounded-sm bg-white p-4 ring-1 ring-slate-200">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-slate-900 text-slate-900">
              <Bot size={24} />
            </span>
            <p className="font-medium">How can I help?</p>
            <p className="mb-4 max-w-md text-sm text-slate-500">
              I can explain things and point you to the right help. I can&apos;t diagnose you or replace a doctor.
            </p>
            <div className="grid w-full max-w-2xl gap-2 sm:grid-cols-2">
              {SUGGESTIONS.map((s) => (
                <button
                  key={s}
                  onClick={() => send(s)}
                  className="rounded-sm px-3 py-2 text-left text-sm text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50 hover:ring-teal-400"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m, i) => (
              <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={cn(
                    "max-w-[85%] rounded-sm px-4 py-2.5 text-sm leading-relaxed",
                    m.role === "user" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-800",
                  )}
                >
                  {m.text ? (
                    m.role === "model" ? (
                      <Markdown text={m.text} />
                    ) : (
                      m.text
                    )
                  ) : (
                    <Loader2 size={16} className="animate-spin text-slate-500" />
                  )}
                </div>
              </div>
            ))}
            <div ref={bottom} />
          </div>
        )}
      </div>

      {error && (
        <div className="mt-2">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-3 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type your question…"
          className="min-w-0 flex-1 rounded-sm border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
        />
        <Button type="submit" disabled={busy || !input.trim()} aria-label="Send">
          <Send size={16} />
        </Button>
      </form>
      <label className="mt-2 flex items-center gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          className="accent-teal-700"
          checked={hydrated && settings.shareContextWithAI}
          onChange={(e) => setSettings({ ...settings, shareContextWithAI: e.target.checked })}
        />
        Share my medicine list and allergies with the assistant so it can check for conflicts (they&apos;re sent to
        Google Gemini).
      </label>
      <p className="mt-1 text-xs text-slate-500">
        In an emergency call 112, or 108 for an ambulance. Mental health support: Tele-MANAS 14416.
      </p>
    </div>
  );
}

/** Minimal, safe Markdown: paragraphs, bullet/numbered lists, headings and **bold**. */
function Markdown({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={blocks.length} className={cn("my-1 space-y-0.5 pl-5", list.ordered ? "list-decimal" : "list-disc")}>
        {list.items.map((it, i) => (
          <li key={i}>{inline(it)}</li>
        ))}
      </Tag>,
    );
    list = null;
  };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)/.exec(line);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const heading = /^#{1,6}\s+(.*)/.exec(line);
    blocks.push(
      <p key={blocks.length} className={cn("my-1", heading && "font-bold")}>
        {inline(heading ? heading[1] : line)}
      </p>,
    );
  }
  flush();
  return <>{blocks}</>;
}

function inline(s: string) {
  return s
    .split(/(\*\*[^*]+\*\*)/g)
    .map((part, i) =>
      part.startsWith("**") && part.endsWith("**") ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
}
