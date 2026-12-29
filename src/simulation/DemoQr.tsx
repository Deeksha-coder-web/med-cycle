import { useEffect, useRef } from "react";
import QRCode from "qrcode";

export function DemoQr({ payload, size = 96, label }: { payload: string; size?: number; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!canvas.current) return;
    void QRCode.toCanvas(canvas.current, payload, { width: size, margin: 4 });
  }, [payload, size]);

  return <canvas ref={canvas} width={size} height={size} role="img" aria-label={label} />;
}
