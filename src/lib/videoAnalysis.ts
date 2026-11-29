import { buildAutoEvent } from "./hapticDefaults";
import type { DetectionOptions, HapticEvent } from "../types/haptic";

function frameDifference(
  prev: ImageData,
  curr: ImageData,
  width: number,
  height: number
): number {
  const step = 4;
  let sum = 0;
  let count = 0;
  const dataA = prev.data;
  const dataB = curr.data;
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const i = (y * width + x) * 4;
      const dr = Math.abs(dataA[i] - dataB[i]);
      const dg = Math.abs(dataA[i + 1] - dataB[i + 1]);
      const db = Math.abs(dataA[i + 2] - dataB[i + 2]);
      sum += (dr + dg + db) / (255 * 3);
      count++;
    }
  }
  return count ? sum / count : 0;
}

export type AnalysisProgress = {
  phase: "sampling" | "done";
  progress: number;
};

export async function detectKeyMoments(
  video: HTMLVideoElement,
  duration: number,
  options: DetectionOptions,
  onProgress?: (p: AnalysisProgress) => void
): Promise<HapticEvent[]> {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];

  const w = Math.min(320, video.videoWidth || 320);
  const h = Math.round(((video.videoHeight || 180) / (video.videoWidth || 320)) * w);
  canvas.width = w;
  canvas.height = h;

  const interval = 1 / options.sampleFps;
  const samples: { t: number; diff: number }[] = [];
  let prev: ImageData | null = null;
  const steps = Math.ceil(duration / interval);

  for (let i = 0; i <= steps; i++) {
    const t = Math.min(i * interval, duration);
    video.currentTime = t;
    await new Promise<void>((resolve) => {
      const onSeeked = () => {
        video.removeEventListener("seeked", onSeeked);
        resolve();
      };
      video.addEventListener("seeked", onSeeked);
    });

    ctx.drawImage(video, 0, 0, w, h);
    const curr = ctx.getImageData(0, 0, w, h);
    const diff = prev ? frameDifference(prev, curr, w, h) : 0;
    if (prev) samples.push({ t, diff });
    prev = curr;

    onProgress?.({
      phase: "sampling",
      progress: steps ? i / steps : 1,
    });
  }

  onProgress?.({ phase: "done", progress: 1 });

  const threshold = options.sensitivity;
  const peaks: { t: number; score: number }[] = [];

  for (let i = 1; i < samples.length - 1; i++) {
    const { t, diff } = samples[i];
    const prevDiff = samples[i - 1].diff;
    const nextDiff = samples[i + 1].diff;
    if (diff >= threshold && diff >= prevDiff && diff >= nextDiff) {
      const last = peaks[peaks.length - 1];
      if (!last || t - last.t >= options.minGapSec) {
        peaks.push({ t, score: Math.min(1, diff / 0.45) });
      } else if (diff > last.score) {
        peaks[peaks.length - 1] = { t, score: Math.min(1, diff / 0.45) };
      }
    }
  }

  return peaks.map((p, index) => buildAutoEvent(p.t, p.score, index));
}