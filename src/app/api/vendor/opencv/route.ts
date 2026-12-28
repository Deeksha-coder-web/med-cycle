import { readFileSync } from "node:fs";
import path from "node:path";

export const runtime = "nodejs";

let cachedSource: Buffer | undefined;

export async function GET() {
  try {
    cachedSource ??= readFileSync(path.join(process.cwd(), "node_modules", "@techstark", "opencv-js", "dist", "opencv.js"));
    return new Response(new Uint8Array(cachedSource), {
      headers: {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "public, max-age=86400, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json({ error: "OpenCV.js is unavailable. Install project dependencies and restart the app." }, { status: 503 });
  }
}
