"use client";

export interface ImageQualityReport {
  width: number;
  height: number;
  blurVariance?: number;
  brightness?: number;
  skewDegrees?: number;
  perspectiveRatio?: number;
  documentCorners?: [number, number][];
  warnings: string[];
  canRead: boolean;
}

export function imageQualityWarnings(metrics: {
  width: number;
  height: number;
  blurVariance?: number;
  brightness?: number;
  skewDegrees?: number;
  perspectiveRatio?: number;
  edgeDarkRatio?: number;
}) {
  const warnings: string[] = [];
  if (Math.min(metrics.width, metrics.height) < 650) warnings.push("Photo resolution is low; retake closer or use a higher-resolution image.");
  if (metrics.blurVariance !== undefined && metrics.blurVariance < 55) warnings.push("Photo looks blurry; retake it in focus.");
  if (metrics.brightness !== undefined && (metrics.brightness < 55 || metrics.brightness > 225))
    warnings.push("Lighting is too dim or washed out; retake in even light.");
  if (metrics.skewDegrees !== undefined && Math.abs(metrics.skewDegrees) > 8)
    warnings.push("The page appears rotated; retake with the phone parallel to the page.");
  if (metrics.perspectiveRatio !== undefined && metrics.perspectiveRatio > 1.35)
    warnings.push("The page appears perspective-distorted; hold the camera parallel to the prescription.");
  if (metrics.edgeDarkRatio !== undefined && metrics.edgeDarkRatio > 0.22)
    warnings.push("Text or page edges run close to the photo border; check that no prescription lines are cropped.");
  return warnings;
}

let cvPromise: Promise<Record<string, unknown>> | undefined;

async function loadOpenCv() {
  cvPromise ??= (async () => {
    const getGlobal = () => (window as Window & { cv?: Record<string, unknown> }).cv;
    let cvModule = getGlobal();
    if (!cvModule) {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "/api/vendor/opencv";
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("OpenCV.js could not be loaded from this app."));
        document.head.appendChild(script);
      });
      cvModule = getGlobal();
    }
    if (!cvModule) throw new Error("OpenCV.js did not initialize.");
    if ("Mat" in cvModule) return cvModule;
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("OpenCV.js initialization timed out.")), 15_000);
      (cvModule as { onRuntimeInitialized?: () => void }).onRuntimeInitialized = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });
    return cvModule;
  })();
  return cvPromise;
}

/** Local OpenCV metrics only. The original photo is never changed or uploaded by this check. */
export async function assessPrescriptionImage(blob: Blob): Promise<ImageQualityReport> {
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  const warnings: string[] = [];
  let edgeDarkRatio: number | undefined;

  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 1400 / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d", { willReadFrequently: true })?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  let blurVariance: number | undefined;
  let brightness: number | undefined;
  let skewDegrees: number | undefined;
  let perspectiveRatio: number | undefined;
  let documentCorners: [number, number][] | undefined;
  try {
    const cv = await loadOpenCv();
    const source = (cv.imread as (image: HTMLCanvasElement) => { delete: () => void })(canvas);
    const gray = new (cv.Mat as new () => { delete: () => void })();
    const laplacian = new (cv.Mat as new () => { delete: () => void; data64F: Float64Array })();
    const mean = new (cv.Mat as new () => { delete: () => void })();
    const deviation = new (cv.Mat as new () => { delete: () => void; data64F: Float64Array })();
    const edges = new (cv.Mat as new () => { delete: () => void })();
    try {
      (cv.cvtColor as (...args: unknown[]) => void)(source, gray, cv.COLOR_RGBA2GRAY, 0);
      (cv.Laplacian as (...args: unknown[]) => void)(gray, laplacian, cv.CV_64F);
      (cv.meanStdDev as (...args: unknown[]) => void)(laplacian, mean, deviation);
      blurVariance = deviation.data64F[0] ** 2;
      brightness = (cv.mean as (image: unknown) => number[])(gray)[0];

      (cv.Canny as (...args: unknown[]) => void)(gray, edges, 60, 160);
      const lines = new (cv.Mat as new () => { rows: number; data32S: Int32Array; delete: () => void })();
      try {
        (cv.HoughLinesP as (...args: unknown[]) => void)(edges, lines, 1, Math.PI / 180, 80, canvas.width * 0.2, 20);
        const angles: number[] = [];
        for (let i = 0; i < lines.rows; i++) {
          const x1 = lines.data32S[i * 4];
          const y1 = lines.data32S[i * 4 + 1];
          const x2 = lines.data32S[i * 4 + 2];
          const y2 = lines.data32S[i * 4 + 3];
          const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
          if (Math.abs(angle) < 20) angles.push(angle);
        }
        if (angles.length) skewDegrees = angles.sort((a, b) => a - b)[Math.floor(angles.length / 2)];
      } finally {
        lines.delete();
      }

      const contours = new (cv.MatVector as new () => { size: () => number; get: (index: number) => { delete: () => void }; delete: () => void })();
      const hierarchy = new (cv.Mat as new () => { delete: () => void })();
      try {
        (cv.findContours as (...args: unknown[]) => void)(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
        let largestArea = 0;
        for (let i = 0; i < contours.size(); i++) {
          const contour = contours.get(i);
          const polygon = new (cv.Mat as new () => { rows: number; data32S: Int32Array; delete: () => void })();
          try {
            const perimeter = (cv.arcLength as (curve: unknown, closed: boolean) => number)(contour, true);
            (cv.approxPolyDP as (...args: unknown[]) => void)(contour, polygon, perimeter * 0.02, true);
            if (polygon.rows !== 4) continue;
            const area = Math.abs((cv.contourArea as (curve: unknown) => number)(contour));
            if (area < largestArea || area < canvas.width * canvas.height * 0.12 || area > canvas.width * canvas.height * 0.98) continue;
            const points = polygon.data32S;
            const distance = (a: number, b: number) => Math.hypot(points[a * 2] - points[b * 2], points[a * 2 + 1] - points[b * 2 + 1]);
            const widthRatio = Math.max(distance(0, 1), distance(2, 3)) / Math.max(1, Math.min(distance(0, 1), distance(2, 3)));
            const heightRatio = Math.max(distance(1, 2), distance(3, 0)) / Math.max(1, Math.min(distance(1, 2), distance(3, 0)));
            perspectiveRatio = Math.max(widthRatio, heightRatio);
            const rawPoints = Array.from({ length: 4 }, (_, index) => ({ x: points[index * 2], y: points[index * 2 + 1] }));
            const sum = (point: { x: number; y: number }) => point.x + point.y;
            const difference = (point: { x: number; y: number }) => point.y - point.x;
            const topLeft = rawPoints.reduce((best, point) => sum(point) < sum(best) ? point : best);
            const bottomRight = rawPoints.reduce((best, point) => sum(point) > sum(best) ? point : best);
            const topRight = rawPoints.reduce((best, point) => difference(point) < difference(best) ? point : best);
            const bottomLeft = rawPoints.reduce((best, point) => difference(point) > difference(best) ? point : best);
            documentCorners = [topLeft, topRight, bottomRight, bottomLeft].map((point) => [point.x / scale, point.y / scale] as [number, number]);
            largestArea = area;
          } finally {
            polygon.delete();
            contour.delete();
          }
        }
      } finally {
        contours.delete();
        hierarchy.delete();
      }
    } finally {
      source.delete();
      gray.delete();
      laplacian.delete();
      mean.delete();
      deviation.delete();
      edges.delete();
    }
  } catch {
    // Fail open to explicit user review if OpenCV cannot initialize in this browser.
    warnings.push("Automatic OpenCV quality checks were unavailable; inspect the photo before continuing.");
  }

  const borderCanvas = document.createElement("canvas");
  borderCanvas.width = Math.min(320, canvas.width);
  borderCanvas.height = Math.min(320, canvas.height);
  const borderCtx = borderCanvas.getContext("2d", { willReadFrequently: true });
  if (borderCtx) {
    borderCtx.drawImage(canvas, 0, 0, borderCanvas.width, borderCanvas.height);
    const { data } = borderCtx.getImageData(0, 0, borderCanvas.width, borderCanvas.height);
    const marginX = Math.max(2, Math.floor(borderCanvas.width * 0.025));
    const marginY = Math.max(2, Math.floor(borderCanvas.height * 0.025));
    let edgeDark = 0;
    let edgeCount = 0;
    for (let y = 0; y < borderCanvas.height; y++) {
      for (let x = 0; x < borderCanvas.width; x++) {
        if (x >= marginX && x < borderCanvas.width - marginX && y >= marginY && y < borderCanvas.height - marginY)
          continue;
        const offset = (y * borderCanvas.width + x) * 4;
        const gray = (data[offset] + data[offset + 1] + data[offset + 2]) / 3;
        if (gray < 60) edgeDark++;
        edgeCount++;
      }
    }
    if (edgeCount) edgeDarkRatio = edgeDark / edgeCount;
  }

  warnings.push(...imageQualityWarnings({ width, height, blurVariance, brightness, skewDegrees, perspectiveRatio, edgeDarkRatio }));
  return { width, height, blurVariance, brightness, skewDegrees, perspectiveRatio, documentCorners, warnings: [...new Set(warnings)], canRead: Math.min(width, height) >= 450 };
}

export const PrescriptionImageService = { assess: assessPrescriptionImage };

/** Rotate/contrast-correct a copy for OCR and vision. The stored original is left untouched. */
export async function preprocessRecognitionCopy(image: Blob): Promise<Blob> {
  const quality = await assessPrescriptionImage(image).catch(() => undefined);
  const bitmap = await createImageBitmap(image);
  const scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const base = document.createElement("canvas");
  base.width = width;
  base.height = height;
  base.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  let sourceCanvas = base;
  if (quality?.documentCorners?.length === 4) {
    try {
      const cv = await loadOpenCv();
      const source = (cv.imread as (image: HTMLCanvasElement) => { delete: () => void })(base);
      const target = new (cv.Mat as new () => { delete: () => void })();
      const corners = quality.documentCorners.map(([x, y]) => [x * scale, y * scale]);
      const pointDistance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      const targetWidth = Math.max(pointDistance(corners[0], corners[1]), pointDistance(corners[3], corners[2]));
      const targetHeight = Math.max(pointDistance(corners[0], corners[3]), pointDistance(corners[1], corners[2]));
      const outputWidth = Math.max(1, Math.round(targetWidth));
      const outputHeight = Math.max(1, Math.round(targetHeight));
      const sourcePoints = (cv.matFromArray as (...args: unknown[]) => { delete: () => void })(4, 1, cv.CV_32FC2, Float32Array.from(corners.flat()));
      const destinationPoints = (cv.matFromArray as (...args: unknown[]) => { delete: () => void })(4, 1, cv.CV_32FC2, Float32Array.from([0, 0, outputWidth - 1, 0, outputWidth - 1, outputHeight - 1, 0, outputHeight - 1]));
      const transform = (cv.getPerspectiveTransform as (...args: unknown[]) => { delete: () => void })(sourcePoints, destinationPoints);
      try {
        const outputCanvas = document.createElement("canvas");
        (cv.warpPerspective as (...args: unknown[]) => void)(source, target, transform, new (cv.Size as new (width: number, height: number) => unknown)(outputWidth, outputHeight), cv.INTER_CUBIC, cv.BORDER_REPLICATE);
        (cv.imshow as (canvas: HTMLCanvasElement, image: unknown) => void)(outputCanvas, target);
        sourceCanvas = outputCanvas;
      } finally {
        source.delete(); target.delete(); sourcePoints.delete(); destinationPoints.delete(); transform.delete();
      }
    } catch {
      // Keep the resized, unwarped copy if perspective correction is unavailable.
    }
  }
  bitmap.close();
  const sourceWidth = sourceCanvas.width;
  const sourceHeight = sourceCanvas.height;
  const angle = -Math.max(-12, Math.min(12, quality?.skewDegrees ?? 0)) * Math.PI / 180;
  const outWidth = Math.ceil(Math.abs(sourceWidth * Math.cos(angle)) + Math.abs(sourceHeight * Math.sin(angle)));
  const outHeight = Math.ceil(Math.abs(sourceHeight * Math.cos(angle)) + Math.abs(sourceWidth * Math.sin(angle)));
  const canvas = document.createElement("canvas");
  canvas.width = outWidth;
  canvas.height = outHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return image;
  context.fillStyle = "white";
  context.fillRect(0, 0, outWidth, outHeight);
  context.translate(outWidth / 2, outHeight / 2);
  context.rotate(angle);
  context.drawImage(sourceCanvas, -sourceWidth / 2, -sourceHeight / 2);
  const pixels = context.getImageData(0, 0, outWidth, outHeight);
  for (let i = 0; i < pixels.data.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] = Math.max(0, Math.min(255, (pixels.data[i + channel] - 128) * 1.2 + 128));
  }
  context.putImageData(pixels, 0, 0);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? image), "image/jpeg", 0.94));
}

export const ImagePreprocessingService = {
  /** Prescription uploads bypass preprocessing and quality gating; pack scans keep their OCR copy enhancement. */
  forModel: (image: Blob) => preprocessRecognitionCopy(image),
  forOcr: (image: Blob) => preprocessRecognitionCopy(image),
};
