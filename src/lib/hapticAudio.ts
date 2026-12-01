import type { HapticEvent, ImpactStyle } from "../types/haptic";
import {
  isPatternPhaseActive,
  normalizeHapticPattern,
  resolvePatternPhases,
} from "../types/haptic";

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext {
  if (!audioCtx) audioCtx = new AudioContext();
  return audioCtx;
}

export async function resumeAudio(): Promise<void> {
  const ctx = getCtx();
  if (ctx.state === "suspended") await ctx.resume();
}

const IMPACT_SOUND: Record<
  ImpactStyle,
  { toneHz: number; dur: number; noise: number; wave: OscillatorType }
> = {
  light: { toneHz: 220, dur: 0.028, noise: 0.35, wave: "sine" },
  medium: { toneHz: 140, dur: 0.045, noise: 0.5, wave: "triangle" },
  heavy: { toneHz: 72, dur: 0.12, noise: 0.65, wave: "sine" },
  soft: { toneHz: 110, dur: 0.07, noise: 0.25, wave: "sine" },
  rigid: { toneHz: 320, dur: 0.022, noise: 0.85, wave: "square" },
};

function scheduleClick(
  ctx: AudioContext,
  start: number,
  toneHz: number,
  duration: number,
  peak: number,
  noiseMix: number,
  wave: OscillatorType,
  destination: AudioNode
): void {
  const master = ctx.createGain();
  master.gain.setValueAtTime(peak, start);
  master.gain.linearRampToValueAtTime(0, start + duration);
  master.connect(destination);

  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(toneHz, start);
  oscGain.gain.setValueAtTime(1 - noiseMix * 0.55, start);
  osc.connect(oscGain);
  oscGain.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);

  const len = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const env = 1 - i / len;
    data[i] = (Math.random() * 2 - 1) * env;
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const noiseFilter = ctx.createBiquadFilter();
  noiseFilter.type = "bandpass";
  noiseFilter.frequency.value = Math.max(80, toneHz);
  noiseFilter.Q.value = 0.9;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(noiseMix, start);
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseGain);
  noiseGain.connect(master);
  noise.start(start);
  noise.stop(start + duration + 0.02);
}

/** Library / guaranteed audible Impact preview */
export function playImpactStylePreview(style: ImpactStyle, intensity = 0.8): void {
  const ctx = getCtx();
  const p = IMPACT_SOUND[style];
  const start = ctx.currentTime + 0.01;
  const peak = Math.max(0.35, Math.min(1, intensity));
  scheduleClick(ctx, start, p.toneHz, p.dur, peak, p.noise, p.wave, ctx.destination);
}

function toneForEvent(event: HapticEvent): {
  toneHz: number;
  dur: number;
  noise: number;
  wave: OscillatorType;
} {
  if (event.category === "impact") {
    const base = IMPACT_SOUND[event.impactStyle];
    return {
      ...base,
      dur: base.dur * (0.9 + (event.sharpness / 100) * 0.25),
      toneHz: base.toneHz * (0.92 + (event.sharpness / 100) * 0.2),
    };
  }
  if (event.category === "notification") {
    const map = { success: 150, warning: 100, error: 70 } as const;
    return {
      toneHz: map[event.notificationType],
      dur: 0.06,
      noise: 0.4,
      wave: "triangle",
    };
  }
  return { toneHz: 175, dur: 0.02, noise: 0.3, wave: "sine" };
}

export function playHapticPreview(
  event: HapticEvent,
  when?: number,
  destination?: AudioNode,
  ctxOverride?: AudioContext
): void {
  const ctx = ctxOverride ?? getCtx();
  const dest = destination ?? ctx.destination;
  const normalized = normalizeHapticPattern(event);
  const { toneHz, dur, noise, wave } = toneForEvent(normalized);
  const basePeak = Math.max(0.25, (normalized.intensity / 100) * 0.9);
  let t = when ?? ctx.currentTime + 0.01;
  const phases = resolvePatternPhases(normalized);

  for (let pi = 0; pi < phases.length; pi++) {
    const phase = phases[pi]!;
    if (!isPatternPhaseActive(pi, phase)) continue;

    if (pi > 0 && phase.delayMs > 0) {
      t += phase.delayMs / 1000;
    }

    const overlap = phase.delayMs < 15 && phase.pulseCount > 1;
    const peakPerPulse = overlap
      ? basePeak / Math.cbrt(phase.pulseCount)
      : basePeak;

    for (let i = 0; i < phase.pulseCount; i++) {
      scheduleClick(ctx, t, toneHz, dur, peakPerPulse, noise, wave, dest);
      if (i < phase.pulseCount - 1 && phase.delayMs > 0) {
        t += phase.delayMs / 1000;
      }
    }
  }
}