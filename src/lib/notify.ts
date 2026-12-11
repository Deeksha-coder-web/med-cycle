import "server-only";
import { randomBytes } from "node:crypto";
import tls from "node:tls";

/**
 * Outgoing messages for the certificate workflow, with no extra packages:
 *  - Email over SMTP with TLS (port 465), e.g. a Gmail account with an app password.
 *    SMTP_HOST, SMTP_PORT (default 465), SMTP_USER, SMTP_PASS, SMTP_FROM (default SMTP_USER)
 *  - WhatsApp through Twilio's REST API.
 *    TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM (e.g. +14155238886 for the sandbox)
 * If a channel isn't configured it is skipped and reported as such; nothing is thrown.
 */

export type Delivery = { channel: "email" | "whatsapp"; to: string; ok: boolean; error?: string; at: number };

export const emailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
export const whatsappConfigured = () =>
  Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_WHATSAPP_FROM);

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

/** Minimal SMTP client: implicit TLS, AUTH LOGIN, one recipient, plain-text UTF-8 body. */
export async function sendEmail(to: string, subject: string, text: string): Promise<Delivery> {
  const at = Date.now();
  if (!emailConfigured()) return { channel: "email", to, ok: false, error: "Email is not set up on the server.", at };
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to))
    return { channel: "email", to, ok: false, error: "Invalid email address.", at };
  const host = process.env.SMTP_HOST!;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER!;
  const from = process.env.SMTP_FROM || user;
  const fromAddr = from.match(/<([^>]+)>/)?.[1] ?? from;

  const message = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${randomBytes(12).toString("hex")}@${fromAddr.split("@")[1] ?? "medcycle"}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    (b64(text).match(/.{1,76}/g) ?? []).join("\r\n"),
  ].join("\r\n");

  try {
    await new Promise<void>((resolve, reject) => {
      const socket = tls.connect({ host, port, servername: host });
      socket.setTimeout(20_000, () => socket.destroy(new Error("Email server timed out.")));
      let buffer = "";
      const steps: { send?: string; expect: number }[] = [
        { expect: 220 },
        { send: "EHLO medcycle", expect: 250 },
        { send: "AUTH LOGIN", expect: 334 },
        { send: b64(user), expect: 334 },
        { send: b64(process.env.SMTP_PASS!), expect: 235 },
        { send: `MAIL FROM:<${fromAddr}>`, expect: 250 },
        { send: `RCPT TO:<${to}>`, expect: 250 },
        { send: "DATA", expect: 354 },
        { send: message + "\r\n.", expect: 250 },
        { send: "QUIT", expect: 221 },
      ];
      let i = 0;
      socket.on("data", (chunk) => {
        buffer += chunk.toString("utf8");
        // A reply is complete when its last line is "NNN text" (not "NNN-text").
        const lines = buffer.split("\r\n").filter(Boolean);
        const last = lines[lines.length - 1];
        if (!buffer.endsWith("\r\n") || !/^\d{3} /.test(last ?? "")) return;
        buffer = "";
        const code = Number(last.slice(0, 3));
        const step = steps[i];
        if (code !== step.expect) {
          socket.destroy();
          // Never echo credentials: only the server's own reply.
          return reject(
            new Error(
              code === 535
                ? "Email login was refused (check SMTP_USER / SMTP_PASS)."
                : `Email server said: ${last.slice(0, 120)}`,
            ),
          );
        }
        i++;
        if (i >= steps.length) {
          socket.end();
          return resolve();
        }
        socket.write(steps[i].send + "\r\n");
      });
      socket.on("error", reject);
      socket.on("close", () =>
        i < steps.length - 1 ? reject(new Error("Email server closed the connection.")) : resolve(),
      );
    });
    return { channel: "email", to, ok: true, at };
  } catch (e) {
    return { channel: "email", to, ok: false, error: (e as Error).message, at };
  }
}

/** WhatsApp message through Twilio. Numbers in international format, e.g. +919812345678. */
export async function sendWhatsApp(to: string, body: string): Promise<Delivery> {
  const at = Date.now();
  if (!whatsappConfigured())
    return { channel: "whatsapp", to, ok: false, error: "WhatsApp is not set up on the server.", at };
  const number = to.replace(/[\s-]/g, "");
  if (!/^\+\d{8,15}$/.test(number))
    return { channel: "whatsapp", to, ok: false, error: "Use international format, e.g. +919812345678.", at };
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64"),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        To: `whatsapp:${number}`,
        From: `whatsapp:${process.env.TWILIO_WHATSAPP_FROM!.replace(/^whatsapp:/, "")}`,
        Body: body.slice(0, 1500),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { message?: string };
      return {
        channel: "whatsapp",
        to,
        ok: false,
        error: j.message?.slice(0, 160) ?? `WhatsApp failed (${res.status}).`,
        at,
      };
    }
    return { channel: "whatsapp", to, ok: true, at };
  } catch (e) {
    return { channel: "whatsapp", to, ok: false, error: (e as Error).message, at };
  }
}
