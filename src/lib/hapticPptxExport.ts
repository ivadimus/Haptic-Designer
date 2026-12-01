import pptxgen from "pptxgenjs";
import {
  formatHapticOverlayLines,
  normalizeHapticPattern,
  resolveHapticSequence,
  sortEventsBySequence,
  type HapticEvent,
} from "../types/haptic";
export type HapticStillAsset = {
  filename: string;
  data: Uint8Array;
};

function bytesToDataUri(data: Uint8Array, mime: string): string {
  const chunk = 0x8000;
  let binary = "";
  for (let i = 0; i < data.length; i += chunk) {
    binary += String.fromCharCode(...data.subarray(i, i + chunk));
  }
  return `${mime};base64,${btoa(binary)}`;
}

function pngDataUri(data: Uint8Array): string {
  return bytesToDataUri(data, "image/png");
}

async function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  const target = Math.max(0, Math.min(timeSec, video.duration || timeSec));
  await new Promise<void>((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onErr);
      resolve();
    };
    const onErr = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onErr);
      reject(new Error("Video seek failed."));
    };
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onErr);
    video.currentTime = target;
  });
}

/** Poster frame from exported WebM for the final PPTX slide. */
export async function captureVideoPosterPng(videoBlob: Blob): Promise<Uint8Array | null> {
  const url = URL.createObjectURL(videoBlob);
  const video = document.createElement("video");
  video.src = url;
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("Poster capture failed."));
    });
    await seekVideoTo(video, Math.min(0.05, video.duration || 0));
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return null;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, w, h);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png")
    );
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type HapticPptxResult = {
  blob: Blob;
  /** How the final slide represents the video (WebM is not embedded in PPTX). */
  videoSlideNote: string;
};

export async function buildHapticPresentationPptx(
  projectTitle: string,
  events: HapticEvent[],
  stills: HapticStillAsset[],
  videoBlob: Blob,
  videoFilename: string
): Promise<HapticPptxResult> {
  const normalized = events.map((e) =>
    normalizeHapticPattern({ ...e, category: "impact" })
  );
  const ordered = sortEventsBySequence(normalized);
  const pptx = new pptxgen();
  pptx.layout = "LAYOUT_16x9";
  pptx.title = projectTitle.trim() || "Haptic export";
  pptx.author = "Haptic Designer";

  const slideBg = "18181D";
  const accent = "14D8C8";
  const bodyColor = "F4F4F5";

  for (let i = 0; i < ordered.length; i++) {
    const ev = ordered[i]!;
    const seq = resolveHapticSequence(ev, i + 1);
    const still = stills[i];
    if (!still) continue;

    const slide = pptx.addSlide();
    slide.background = { color: slideBg };

    slide.addText(`Haptic ${seq}`, {
      x: 0.35,
      y: 0.2,
      w: 9.3,
      h: 0.35,
      fontSize: 16,
      bold: true,
      color: accent,
      margin: 0,
    });

    slide.addImage({
      data: pngDataUri(still.data),
      x: 0.35,
      y: 0.55,
      w: 9.3,
      h: 4.25,
      sizing: { type: "contain", w: 9.3, h: 4.25 },
    });

    const lines = formatHapticOverlayLines(ev);
    slide.addShape(pptx.ShapeType.roundRect, {
      x: 0.35,
      y: 4.95,
      w: 9.3,
      h: 1.55,
      fill: { color: "242529" },
      line: { color: accent, width: 1, transparency: 45 },
      rectRadius: 0.08,
    });

    slide.addText(
      [
        {
          text: lines[0] ?? "",
          options: { fontSize: 14, bold: true, color: accent, breakLine: true },
        },
        {
          text: `${lines[1] ?? ""}\n${lines[2] ?? ""}`,
          options: { fontSize: 12, color: bodyColor },
        },
      ],
      { x: 0.55, y: 5.08, w: 8.9, h: 1.35, margin: 0, valign: "top" }
    );
  }

  const videoSlide = pptx.addSlide();
  videoSlide.background = { color: slideBg };
  videoSlide.addText("Exported haptics video", {
    x: 0.35,
    y: 0.2,
    w: 9.3,
    h: 0.4,
    fontSize: 16,
    bold: true,
    color: accent,
    margin: 0,
  });

  const poster = await captureVideoPosterPng(videoBlob);
  const videoSlideNote =
    "WebM video is not embedded in PowerPoint (format limitation). Use the separate .webm download or the file inside the ZIP.";

  if (poster) {
    videoSlide.addImage({
      data: pngDataUri(poster),
      x: 1.2,
      y: 0.75,
      w: 7.6,
      h: 4.28,
      sizing: { type: "contain", w: 7.6, h: 4.28 },
    });
  }

  videoSlide.addShape(pptx.ShapeType.roundRect, {
    x: 0.35,
    y: 5.25,
    w: 9.3,
    h: 1.35,
    fill: { color: "242529" },
    line: { color: accent, width: 1, transparency: 45 },
    rectRadius: 0.08,
  });

  videoSlide.addText(
    [
      {
        text: videoFilename,
        options: { fontSize: 13, bold: true, color: accent, breakLine: true },
      },
      {
        text: videoSlideNote,
        options: { fontSize: 11, color: bodyColor },
      },
    ],
    { x: 0.55, y: 5.4, w: 8.9, h: 1.1, margin: 0, valign: "top" }
  );

  const output = await pptx.write({ outputType: "blob" });
  if (!(output instanceof Blob)) {
    throw new Error("PPTX write did not return a blob.");
  }

  return { blob: output, videoSlideNote };
}