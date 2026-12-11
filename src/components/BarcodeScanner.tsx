"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Html5Qrcode } from "html5-qrcode";
import { Button, Notice } from "./ui";

/** Scans medicine barcodes / QR / GS1 DataMatrix with the camera, or from a photo. */
export function BarcodeScanner({ onScan }: { onScan: (code: string) => void }) {
  const elementId = "scanner-" + useId().replace(/:/g, "");
  const scanner = useRef<Html5Qrcode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(true);
  const done = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import("html5-qrcode");
      if (cancelled) return;
      const instance = new Html5Qrcode(elementId, {
        verbose: false,
        formatsToSupport: [F.QR_CODE, F.DATA_MATRIX, F.EAN_13, F.EAN_8, F.CODE_128, F.UPC_A],
      });
      scanner.current = instance;
      try {
        await instance.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 260, height: 160 } },
          (text) => {
            if (done.current) return;
            done.current = true;
            onScan(text);
          },
          undefined,
        );
      } catch {
        if (!cancelled)
          setError("The camera isn't available. Allow camera access, or upload a photo of the barcode instead.");
      } finally {
        if (!cancelled) setStarting(false);
      }
    })();
    return () => {
      cancelled = true;
      const s = scanner.current;
      if (s?.isScanning)
        s.stop()
          .then(() => s.clear())
          .catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function scanPhoto(file: File) {
    setError(null);
    try {
      const s = scanner.current;
      if (s?.isScanning) await s.stop();
      const text = await s!.scanFile(file, false);
      onScan(text);
    } catch {
      setError("No barcode found in that photo. Try a sharper, closer shot.");
    }
  }

  return (
    <div className="space-y-3">
      <div
        id={elementId}
        className="overflow-hidden rounded-sm bg-slate-900 [&_video]:w-full"
        style={{ minHeight: 200 }}
      />
      {starting && <p className="text-sm text-slate-500">Starting camera…</p>}
      {error && <Notice tone="amber">{error}</Notice>}
      <Button variant="secondary" type="button" onClick={() => fileInput.current?.click()}>
        Upload a photo of the barcode
      </Button>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => e.target.files?.[0] && scanPhoto(e.target.files[0])}
      />
    </div>
  );
}
