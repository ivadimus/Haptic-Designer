import { playHapticPreview } from "./hapticAudio";
import { buildHapticPresentationPptx } from "./hapticPptxExport";
import { buildStoreZip, type ZipEntry } from "./storeZip";
import {
  buildEventNumberMap,
  formatHapticOverlayLines,
  getActiveHapticAtTime,
  getSameSecondHapticsForExport,
  normalizeHapticPattern,
  resolveHapticSequence,
  sortEventsBySequence,
  type HapticEvent,
} from "../types/haptic";

type VideoWithCapture = HTMLVideoElement & {
  captureStream?: () => MediaStream;
  mozCaptureStream?: () => MediaStream;
  requestVideoFrameCallback?: (callback: () => void) => number;
};

type CanvasCaptureTrack = MediaStreamTrack & { requestFrame?: () => void };

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

type OverlayBoxMetrics = {
  pad: number;
  baseSize: number;
  lineGap: number;
  titleSize: number;
  boxW: number;
  boxH: number;
  cornerRad: number;
  lineWidth: number;
};

function overlayMetrics(
  ctx: CanvasRenderingContext2D,
  height: number,
  lines: string[]
): OverlayBoxMetrics {
  const scale = 2;
  const pad = Math.max(12, Math.round(height * 0.022)) * scale;
  const baseSize = Math.max(15, Math.round(height * 0.034)) * scale;
  const lineGap = baseSize * 1.38;

  let maxText = 0;
  for (const line of lines) {
    ctx.font = `600 ${baseSize}px "Mikado", system-ui, sans-serif`;
    maxText = Math.max(maxText, ctx.measureText(line).width);
  }

  const titleSize = Math.round(baseSize * 1.12);
  ctx.font = `700 ${titleSize}px "Mikado", system-ui, sans-serif`;
  maxText = Math.max(maxText, ctx.measureText(lines[0] ?? "").width);

  const boxW = maxText + pad * 2.2;
  const boxH = pad * 2 + (lines.length - 1) * lineGap + titleSize;

  return {
    pad,
    baseSize,
    lineGap,
    titleSize,
    boxW,
    boxH,
    cornerRad: Math.min(18, pad * 1.2) * scale,
    lineWidth: Math.max(1.5, height * 0.002) * scale,
  };
}

function drawOverlayBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lines: string[],
  m: OverlayBoxMetrics
): void {
  roundRectPath(ctx, x, y, m.boxW, m.boxH, m.cornerRad);
  ctx.fillStyle = "rgba(24, 25, 29, 0.9)";
  ctx.fill();
  ctx.strokeStyle = "rgba(20, 216, 200, 0.55)";
  ctx.lineWidth = m.lineWidth;
  ctx.stroke();

  lines.forEach((line, i) => {
    const isTitle = i === 0;
    const size = isTitle ? m.titleSize : m.baseSize;
    ctx.font = `${isTitle ? 700 : 500} ${size}px "Mikado", system-ui, sans-serif`;
    ctx.fillStyle = isTitle ? "#14d8c8" : "#f4f4f5";
    const textY = y + m.pad + size + i * m.lineGap;
    ctx.fillText(line, x + m.pad * 1.1, textY);
  });
}

function drawOverlayLabel(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  lines: string[]
): void {
  const m = overlayMetrics(ctx, height, lines);
  const marginY = Math.max(12, Math.round(height * 0.04)) * 2;
  const y = height - m.boxH - marginY;
  const x = (width - m.boxW) / 2;
  drawOverlayBox(ctx, x, y, lines, m);
}

function drawStackedOverlayLabels(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  linesPerBox: string[][]
): void {
  if (linesPerBox.length === 0) return;
  if (linesPerBox.length === 1) {
    drawOverlayLabel(ctx, width, height, linesPerBox[0]!);
    return;
  }
  const scale = 2;
  const marginY = Math.max(12, Math.round(height * 0.04)) * scale;
  const stackGap = Math.max(8, Math.round(height * 0.012)) * scale;
  const boxes = linesPerBox.map((lines) => ({
    lines,
    metrics: overlayMetrics(ctx, height, lines),
  }));
  let y = height - marginY;
  for (let i = 0; i < boxes.length; i++) {
    const { lines, metrics } = boxes[i]!;
    y -= metrics.boxH;
    const x = (width - metrics.boxW) / 2;
    drawOverlayBox(ctx, x, y, lines, metrics);
    if (i < boxes.length - 1) y -= stackGap;
  }
}

function buildRecordingStream(
  canvas: HTMLCanvasElement,
  hapticAudioStream?: MediaStream
): { stream: MediaStream; requestCanvasFrame: () => void } {
  const canvasStream = canvas.captureStream(0);
  const canvasTrack = canvasStream.getVideoTracks()[0] as CanvasCaptureTrack;
  const requestCanvasFrame = () => canvasTrack.requestFrame?.();

  const hapticTracks = hapticAudioStream?.getAudioTracks() ?? [];
  if (hapticTracks.length > 0) {
    return {
      stream: new MediaStream([...canvasStream.getVideoTracks(), ...hapticTracks]),
      requestCanvasFrame,
    };
  }

  return { stream: canvasStream, requestCanvasFrame };
}

type ExportAudioMix = {
  mixedStream: MediaStream;
  scheduleHapticSounds: () => void;
  dispose: () => void;
};

/** Schedules haptic preview clicks into a MediaStream (no original soundtrack). */
function createExportAudioMix(events: HapticEvent[]): ExportAudioMix {
  const ctx = new AudioContext();
  const dest = ctx.createMediaStreamDestination();

  let scheduled = false;
  const scheduleHapticSounds = () => {
    if (scheduled) return;
    scheduled = true;
    void ctx.resume().then(() => {
      if (events.length === 0) return;
      const anchor = ctx.currentTime + 0.06;
      for (const ev of events) {
        playHapticPreview(ev, anchor + ev.timeSec, dest, ctx);
      }
    });
  };

  return {
    mixedStream: dest.stream,
    scheduleHapticSounds,
    dispose: () => {
      void ctx.close();
    },
  };
}

function pickRecorderMime(): string {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return "video/webm";
}

function waitForData(video: HTMLVideoElement): Promise<void> {
  return new Promise((resolve, reject) => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      resolve();
      return;
    }
    const onReady = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onErr);
      resolve();
    };
    const onErr = () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onErr);
      reject(new Error("Failed to load video for export."));
    };
    video.addEventListener("loadeddata", onReady);
    video.addEventListener("error", onErr);
  });
}

export type ExportProgress = {
  phase: "encoding" | "stills" | "presentation" | "packaging" | "done";
  progress: number;
  /** Non-fatal still-image / PPTX issues (video export continues). */
  imageWarnings?: string[];
};

export async function exportVideoWithHapticOverlays(
  videoBlob: Blob,
  events: HapticEvent[],
  onProgress?: (p: ExportProgress) => void
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not supported in this browser.");
  }

  const normalized = events.map((e) =>
    normalizeHapticPattern({ ...e, category: "impact" })
  );
  const url = URL.createObjectURL(videoBlob);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.volume = 0;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error("Failed to load video for export."));
  });
  await waitForData(video);

  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) {
    URL.revokeObjectURL(url);
    throw new Error("Video has no picture dimensions.");
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    URL.revokeObjectURL(url);
    throw new Error("Canvas is not available.");
  }

  const mimeType = pickRecorderMime();
  const audioMix = createExportAudioMix(normalized);
  const { stream, requestCanvasFrame } = buildRecordingStream(canvas, audioMix.mixedStream);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 8_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const paintFrame = () => {
    ctx.drawImage(video, 0, 0, width, height);
    const t = video.currentTime;
    const sameSecond = getSameSecondHapticsForExport(t, normalized);
    if (sameSecond.length >= 2) {
      drawStackedOverlayLabels(
        ctx,
        width,
        height,
        sameSecond.map((ev) => formatHapticOverlayLines(ev))
      );
    } else {
      const active = getActiveHapticAtTime(t, normalized);
      if (active) {
        drawOverlayLabel(ctx, width, height, formatHapticOverlayLines(active));
      }
    }
    requestCanvasFrame();
  };

  return new Promise<Blob>((resolve, reject) => {
    let stopped = false;

    const cleanup = () => {
      video.pause();
      video.onended = null;
      video.ontimeupdate = null;
      URL.revokeObjectURL(url);
      stream.getTracks().forEach((t) => t.stop());
      audioMix.dispose();
    };

    const stopRecording = () => {
      if (stopped) return;
      stopped = true;
      paintFrame();
      window.setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, 150);
    };

    recorder.onerror = () => {
      cleanup();
      reject(new Error("Recording failed during export."));
    };

    recorder.onstop = () => {
      cleanup();
      if (!chunks.length) {
        reject(new Error("Export produced an empty file. Try Chrome or Edge."));
        return;
      }
      onProgress?.({ phase: "done", progress: 1 });
      resolve(new Blob(chunks, { type: mimeType }));
    };

    const reportProgress = () => {
      const dur = video.duration || 1;
      onProgress?.({
        phase: "encoding",
        progress: Math.min(1, video.currentTime / dur),
      });
    };

    const schedulePaint = () => {
      if (video.ended || stopped) return;
      paintFrame();
      reportProgress();
      const v = video as VideoWithCapture;
      if (v.requestVideoFrameCallback) {
        v.requestVideoFrameCallback(schedulePaint);
      } else {
        requestAnimationFrame(schedulePaint);
      }
    };

    video.ontimeupdate = () => {
      paintFrame();
      reportProgress();
    };

    video.onended = () => {
      stopRecording();
    };

    video.currentTime = 0;
    recorder.start(100);
    paintFrame();

    void video
      .play()
      .then(() => {
        audioMix.scheduleHapticSounds();
        schedulePaint();
      })
      .catch((err) => {
        cleanup();
        reject(err instanceof Error ? err : new Error("Could not play video for export."));
      });
  });
}

function formatHapticStillTimestamp(timeSec: number): string {
  const m = Math.floor(timeSec / 60);
  const s = Math.floor(timeSec % 60);
  return `${m}m${String(s).padStart(2, "0")}s`;
}

export function hapticStillFilename(sequence: number, timeSec: number): string {
  return `haptic-${String(sequence).padStart(2, "0")}-${formatHapticStillTimestamp(timeSec)}.png`;
}

async function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  const target = Math.max(0, Math.min(timeSec, video.duration || timeSec));
  if (Math.abs(video.currentTime - target) < 0.0005) return;
  await new Promise<void>((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onErr);
      resolve();
    };
    const onErr = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onErr);
      reject(new Error("Video seek failed during still capture."));
    };
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onErr);
    video.currentTime = target;
  });
}

function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}

async function blobToUint8Array(blob: Blob): Promise<Uint8Array> {
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

export type HapticStillCapture = {
  filename: string;
  data: Uint8Array;
};

/** One PNG per haptic at exact timeSec with that haptic's plaque only. */
export async function captureHapticStillImages(
  videoBlob: Blob,
  events: HapticEvent[],
  onProgress?: (fraction: number) => void
): Promise<{ stills: HapticStillCapture[]; warnings: string[] }> {
  const normalized = events.map((e) =>
    normalizeHapticPattern({ ...e, category: "impact" })
  );
  const ordered = sortEventsBySequence(normalized);
  const seqMap = buildEventNumberMap(normalized);
  const warnings: string[] = [];
  const stills: HapticStillCapture[] = [];

  if (ordered.length === 0) {
    onProgress?.(1);
    return { stills, warnings };
  }

  const url = URL.createObjectURL(videoBlob);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.preload = "auto";

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Failed to load video for stills."));
    });
    await waitForData(video);

    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) {
      throw new Error("Video has no picture dimensions.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas is not available.");

    for (let i = 0; i < ordered.length; i++) {
      const ev = ordered[i]!;
      const seq = resolveHapticSequence(ev, seqMap.get(ev.id) ?? i + 1);
      const name = hapticStillFilename(seq, ev.timeSec);
      try {
        await seekVideoTo(video, ev.timeSec);
        ctx.drawImage(video, 0, 0, width, height);
        drawOverlayLabel(ctx, width, height, formatHapticOverlayLines(ev));
        const png = await canvasToPngBlob(canvas);
        if (!png || png.size === 0) {
          warnings.push(`${name}: empty PNG`);
        } else {
          stills.push({ filename: name, data: await blobToUint8Array(png) });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "capture failed";
        warnings.push(`${name}: ${msg}`);
      }
      onProgress?.((i + 1) / ordered.length);
    }
  } finally {
    URL.revokeObjectURL(url);
  }

  return { stills, warnings };
}

export type HapticExportBundle = {
  zipBlob: Blob;
  zipFilename: string;
  videoBlob: Blob;
  videoFilename: string;
  stills: HapticStillCapture[];
  pptxBlob: Blob | null;
  pptxFilename: string;
  /** Note shown when PPTX cannot embed WebM. */
  pptxVideoSlideNote?: string;
  imageWarnings: string[];
};

function safeProjectBasename(projectName: string): string {
  const base = projectName.trim() || "haptic-export";
  const safe = base.replace(/[^\w\u0400-\u04FF\s-]+/g, "").trim().replace(/\s+/g, "-");
  return safe || "haptic-export";
}

export async function exportHapticBundle(
  videoBlob: Blob,
  events: HapticEvent[],
  projectName: string,
  onProgress?: (p: ExportProgress) => void
): Promise<HapticExportBundle> {
  const videoName = safeExportFilename(projectName);
  const allWarnings: string[] = [];

  const videoOut = await exportVideoWithHapticOverlays(videoBlob, events, (p) => {
    if (p.phase === "done") return;
    onProgress?.({
      phase: "encoding",
      progress: p.progress * 0.58,
      imageWarnings: allWarnings.length ? [...allWarnings] : undefined,
    });
  });

  let stills: HapticStillCapture[] = [];
  try {
    const stillResult = await captureHapticStillImages(videoBlob, events, (frac) => {
      onProgress?.({
        phase: "stills",
        progress: 0.58 + frac * 0.22,
        imageWarnings: allWarnings.length ? [...allWarnings] : undefined,
      });
    });
    stills = stillResult.stills;
    allWarnings.push(...stillResult.warnings);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Still capture failed";
    allWarnings.push(msg);
  }

  let pptxBlob: Blob | null = null;
  let pptxVideoSlideNote: string | undefined;
  const pptxFilename = safeExportPptxFilename(projectName);
  try {
    onProgress?.({
      phase: "presentation",
      progress: 0.82,
      imageWarnings: allWarnings.length ? [...allWarnings] : undefined,
    });
    const pptxResult = await buildHapticPresentationPptx(
      projectName,
      events,
      stills,
      videoOut,
      videoName
    );
    pptxBlob = pptxResult.blob;
    pptxVideoSlideNote = pptxResult.videoSlideNote;
    onProgress?.({
      phase: "presentation",
      progress: 0.9,
      imageWarnings: allWarnings.length ? [...allWarnings] : undefined,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "PowerPoint export failed";
    allWarnings.push(`PowerPoint: ${msg}`);
  }

  onProgress?.({
    phase: "packaging",
    progress: 0.95,
    imageWarnings: allWarnings.length ? [...allWarnings] : undefined,
  });

  const entries: ZipEntry[] = [
    { name: videoName, data: await blobToUint8Array(videoOut) },
    ...stills.map((s) => ({ name: s.filename, data: s.data })),
  ];
  const zipBlob = buildStoreZip(entries);

  onProgress?.({
    phase: "done",
    progress: 1,
    imageWarnings: allWarnings.length ? [...allWarnings] : undefined,
  });

  return {
    zipBlob,
    zipFilename: safeExportZipFilename(projectName),
    videoBlob: videoOut,
    videoFilename: videoName,
    stills,
    pptxBlob,
    pptxFilename,
    pptxVideoSlideNote,
    imageWarnings: allWarnings,
  };
}

const downloadGapMs = 350;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** One export action → ZIP, video, each PNG, and PPTX (staggered for browser download limits). */
export async function downloadExportArtifacts(bundle: HapticExportBundle): Promise<void> {
  downloadBlob(bundle.zipBlob, bundle.zipFilename);
  await delay(downloadGapMs);
  downloadBlob(bundle.videoBlob, bundle.videoFilename);
  await delay(downloadGapMs);
  for (const still of bundle.stills) {
    downloadBlob(new Blob([new Uint8Array(still.data)], { type: "image/png" }), still.filename);
    await delay(downloadGapMs);
  }
  if (bundle.pptxBlob) {
    await delay(downloadGapMs);
    downloadBlob(bundle.pptxBlob, bundle.pptxFilename);
  }
}

export function safeExportZipFilename(projectName: string): string {
  return `${safeProjectBasename(projectName)}-with-haptics.zip`;
}

export function safeExportPptxFilename(projectName: string): string {
  return `${safeProjectBasename(projectName)}-haptics-presentation.pptx`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const href = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

export function safeExportFilename(projectName: string): string {
  return `${safeProjectBasename(projectName)}-with-haptics.webm`;
}