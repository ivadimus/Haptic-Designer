/**
 * Apple HIG «Playing haptics» → iOS: notification, impact, selection.
 *
 * @see {@link APPLE_HIG_PLAYING_HAPTICS_IOS}
 */
export const APPLE_HIG_PLAYING_HAPTICS_IOS =
  "https://developer.apple.com/design/human-interface-guidelines/playing-haptics#iOS";

export type HapticCategory = "notification" | "impact" | "selection";

export type NotificationType = "success" | "warning" | "error";
export type ImpactStyle = "light" | "medium" | "heavy" | "soft" | "rigid";

export const HIG_CATEGORY_HINT: Record<HapticCategory, string> = {
  notification:
    "Outcome of a task or action — success, warning, or error.",
  impact:
    "Physical metaphor for on-screen contact: click, snap, collision.",
  selection:
    "While a control value is changing (slider, picker, scroll).",
};

export const NOTIFICATION_META: Record<
  NotificationType,
  { title: string; uiKit: string }
> = {
  success: {
    title: "Success",
    uiKit: "UINotificationFeedbackGenerator.FeedbackType.success",
  },
  warning: {
    title: "Warning",
    uiKit: "UINotificationFeedbackGenerator.FeedbackType.warning",
  },
  error: {
    title: "Error",
    uiKit: "UINotificationFeedbackGenerator.FeedbackType.error",
  },
};

export const IMPACT_META: Record<ImpactStyle, { title: string; uiKit: string }> = {
  light: {
    title: "Light",
    uiKit: "UIImpactFeedbackGenerator.FeedbackStyle.light",
  },
  medium: {
    title: "Medium",
    uiKit: "UIImpactFeedbackGenerator.FeedbackStyle.medium",
  },
  heavy: {
    title: "Heavy",
    uiKit: "UIImpactFeedbackGenerator.FeedbackStyle.heavy",
  },
  soft: {
    title: "Soft",
    uiKit: "UIImpactFeedbackGenerator.FeedbackStyle.soft",
  },
  rigid: {
    title: "Rigid",
    uiKit: "UIImpactFeedbackGenerator.FeedbackStyle.rigid",
  },
};

export type HapticPatternPhase = {
  pulseCount: number;
  delayMs: number;
};

/** Repeat + delay pairs within one timeline marker (burst → pause → burst …). */
export const HAPTIC_PATTERN_PHASE_COUNT = 3;

export interface HapticEvent {
  id: string;
  timeSec: number;
  label: string;
  /** Stable panel / timeline index (1, 2, 3…). */
  sequence?: number;
  category: HapticCategory;
  notificationType: NotificationType;
  impactStyle: ImpactStyle;
  pulseCount: number;
  delayMs: number;
  patternPhases?: HapticPatternPhase[];
  intensity: number;
  sharpness: number;
  motionScore?: number;
  source: "auto" | "manual";
}

export function parseHapticSequence(label: string): number | undefined {
  const m = /^Haptic\s*(\d+)\s*$/i.exec(label.trim());
  return m ? Number(m[1]) : undefined;
}

export function nextHapticSequence(events: HapticEvent[]): number {
  let max = 0;
  for (const e of events) {
    const n = e.sequence ?? parseHapticSequence(e.label);
    if (n != null && n > max) max = n;
  }
  return max + 1;
}

export function resolveHapticSequence(e: HapticEvent, fallback: number): number {
  return e.sequence ?? parseHapticSequence(e.label) ?? fallback;
}

/** Placed timeline markers only (not compact-editor draft fields or empty pattern rows). */
export function hasPlacedHapticMarkers(events: HapticEvent[]): boolean {
  return events.length > 0;
}

function compareEventsByTimelineOrder(a: HapticEvent, b: HapticEvent): number {
  const t = a.timeSec - b.timeSec;
  if (t !== 0) return t;
  const sa = a.sequence ?? parseHapticSequence(a.label) ?? 0;
  const sb = b.sequence ?? parseHapticSequence(b.label) ?? 0;
  return sa - sb;
}

/** List / panel order: earliest marker first (becomes Haptic 1). */
export function sortEventsBySequence(events: HapticEvent[]): HapticEvent[] {
  return [...events].sort(compareEventsByTimelineOrder);
}

export function buildEventNumberMap(events: HapticEvent[]): Map<string, number> {
  const sorted = sortEventsBySequence(events);
  const map = new Map<string, number>();
  sorted.forEach((e, i) => {
    map.set(e.id, i + 1);
  });
  return map;
}

/** After insert, delete, or move: keep sequence + label consecutive 1…n by timeline order. */
export function reassignHapticSequences(events: HapticEvent[]): HapticEvent[] {
  const sorted = sortEventsBySequence(events);
  return sorted.map((e, i) => ({
    ...e,
    sequence: i + 1,
    label: `Haptic ${i + 1}`,
  }));
}

export function eventDisplayName(e: HapticEvent): string {
  if (e.category === "notification") {
    return `Notification · ${NOTIFICATION_META[e.notificationType].title}`;
  }
  if (e.category === "impact") {
    return `Impact · ${IMPACT_META[e.impactStyle].title}`;
  }
  return "Selection";
}

export function eventUIKitRef(e: HapticEvent): string {
  switch (e.category) {
    case "notification":
      return NOTIFICATION_META[e.notificationType].uiKit;
    case "impact":
      return IMPACT_META[e.impactStyle].uiKit;
    default:
      return "UISelectionFeedbackGenerator";
  }
}

export function toAppleExport(e: HapticEvent) {
  const normalized = normalizeHapticPattern(e);
  return {
    timeSec: normalized.timeSec,
    label: normalized.label,
    higCategory: normalized.category,
    uiKit: eventUIKitRef(normalized),
    customPattern: {
      transientPulses: normalized.pulseCount,
      interPulseDelayMs: normalized.delayMs,
      phases: normalized.patternPhases,
      intensity: normalized.intensity / 100,
      sharpness: normalized.sharpness / 100,
    },
  };
}

export interface DetectionOptions {
  sensitivity: number;
  minGapSec: number;
  sampleFps: number;
}

export const DEFAULT_DETECTION: DetectionOptions = {
  sensitivity: 0.12,
  minGapSec: 0.35,
  sampleFps: 8,
};

/** Custom transient pattern limits (aligned with editor + preview). */
/** On export / preview burn-in: show overlay from marker until next marker or this many seconds. */
export const HAPTIC_OVERLAY_VISIBLE_SEC = 5;

export const HAPTIC_PULSE_COUNT_MIN = 1;
export const HAPTIC_PULSE_COUNT_MAX = 10;
export const HAPTIC_DELAY_MS_MIN = 0;
export const HAPTIC_DELAY_MS_MAX = 500;

export function clampPulseCount(value: number): number {
  const n = Number.isFinite(value) ? Math.floor(value) : HAPTIC_PULSE_COUNT_MIN;
  return Math.min(
    HAPTIC_PULSE_COUNT_MAX,
    Math.max(HAPTIC_PULSE_COUNT_MIN, n || HAPTIC_PULSE_COUNT_MIN)
  );
}

export function clampPhasePulseCount(value: number, phaseIndex: number): number {
  const parsed = Number.isFinite(value) ? Math.floor(value) : phaseIndex === 0 ? 1 : 0;
  if (phaseIndex === 0) {
    return clampPulseCount(parsed);
  }
  return Math.min(HAPTIC_PULSE_COUNT_MAX, Math.max(0, parsed));
}

export function clampDelayMs(value: number): number {
  const n = Number.isFinite(value) ? Math.floor(value) : HAPTIC_DELAY_MS_MIN;
  return Math.min(HAPTIC_DELAY_MS_MAX, Math.max(HAPTIC_DELAY_MS_MIN, n || 0));
}

export function normalizePatternPhase(
  phase: HapticPatternPhase,
  phaseIndex = 0
): HapticPatternPhase {
  const pulseCount = clampPhasePulseCount(phase.pulseCount, phaseIndex);
  let delayMs = clampDelayMs(phase.delayMs);
  if (phaseIndex === 0 && pulseCount <= 1) {
    delayMs = 0;
  }
  if (phaseIndex > 0 && pulseCount === 0) {
    delayMs = 0;
  }
  return { pulseCount, delayMs };
}

export function isPatternPhaseActive(
  phaseIndex: number,
  phase: HapticPatternPhase
): boolean {
  if (phaseIndex === 0) return pulseCountAtLeastOne(phase.pulseCount);
  return phase.pulseCount > 0;
}

/** How many Repeat/Delay rows to show in the editor (1–3). */
export function countVisiblePatternPhases(event: HapticEvent): number {
  const phases = resolvePatternPhases(event);
  let count = 1;
  for (let i = 1; i < phases.length; i++) {
    if (isPatternPhaseActive(i, phases[i]!)) count = i + 1;
  }
  return count;
}

function pulseCountAtLeastOne(pulseCount: number): boolean {
  return clampPhasePulseCount(pulseCount, 0) >= HAPTIC_PULSE_COUNT_MIN;
}

export function resolvePatternPhases(event: HapticEvent): HapticPatternPhase[] {
  const source = event.patternPhases?.length
    ? [...event.patternPhases]
    : [{ pulseCount: event.pulseCount, delayMs: event.delayMs }];
  while (source.length < HAPTIC_PATTERN_PHASE_COUNT) {
    source.push({ pulseCount: 0, delayMs: 0 });
  }
  return source
    .slice(0, HAPTIC_PATTERN_PHASE_COUNT)
    .map((p, i) => normalizePatternPhase(p, i));
}

/** Keeps delay at 0 when there is only one pulse (nothing to space). */
export function normalizeHapticPattern(
  event: HapticEvent
): HapticEvent {
  const patternPhases = resolvePatternPhases(event);
  const pulseCount = patternPhases[0]!.pulseCount;
  const delayMs = patternPhases[0]!.delayMs;
  return { ...event, pulseCount, delayMs, patternPhases };
}

export function formatPatternPhasesSummary(phases: HapticPatternPhase[]): string {
  const parts: string[] = [];
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i]!;
    if (!isPatternPhaseActive(i, p)) continue;
    parts.push(`${p.pulseCount}×${p.delayMs}ms`);
  }
  return parts.join(" → ");
}

export function getActiveHapticAtTime(
  timeSec: number,
  events: HapticEvent[]
): HapticEvent | null {
  const sorted = [...events].sort((a, b) => a.timeSec - b.timeSec);
  for (let i = 0; i < sorted.length; i++) {
    const ev = sorted[i];
    const nextAt = sorted[i + 1]?.timeSec ?? Number.POSITIVE_INFINITY;
    const visibleUntil = Math.min(ev.timeSec + HAPTIC_OVERLAY_VISIBLE_SEC, nextAt);
    if (timeSec >= ev.timeSec && timeSec < visibleUntil) return ev;
  }
  return null;
}

/** Export burn-in: all markers in the same whole second, while playback is inside that second. */
export function getSameSecondHapticsForExport(
  timeSec: number,
  events: HapticEvent[]
): HapticEvent[] {
  const sec = Math.floor(timeSec);
  if (timeSec < sec || timeSec >= sec + 1) return [];
  const inSecond = events.filter((e) => Math.floor(e.timeSec) === sec);
  if (inSecond.length < 2) return [];
  return sortEventsBySequence(inSecond);
}

/** Style label shown in the compact haptic row (e.g. Impact Rigid). */
export function formatHapticOverlayName(ev: HapticEvent): string {
  if (ev.category === "impact") {
    return `Impact ${IMPACT_META[ev.impactStyle].title}`;
  }
  return eventDisplayName(ev);
}

export function formatHapticOverlayTimeSec(sec: number): string {
  const rounded = Math.round(sec * 1000) / 1000;
  const text = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(3).replace(/\.?0+$/, "");
  return `${text} s`;
}

/** Repeat/Delay pairs for export burn-in, matching editor visible phases. */
export function formatHapticOverlayRepeatDelay(ev: HapticEvent): string {
  const normalized = normalizeHapticPattern(ev);
  const visibleCount = countVisiblePatternPhases(normalized);
  const phases = resolvePatternPhases(normalized).slice(0, visibleCount);
  if (phases.length === 1) {
    const p = phases[0]!;
    return `Repeat: ${p.pulseCount}, Delay: ${p.delayMs}`;
  }
  const parts: string[] = [];
  for (let i = 0; i < phases.length; i++) {
    const p = phases[i]!;
    const idx = i + 1;
    parts.push(`Repeat${idx}: ${p.pulseCount}`, `Delay${idx}: ${p.delayMs}`);
  }
  return parts.join(", ");
}

export function formatHapticOverlayLines(ev: HapticEvent): string[] {
  return [
    formatHapticOverlayName(ev),
    `Time Code: ${formatHapticOverlayTimeSec(ev.timeSec)}`,
    formatHapticOverlayRepeatDelay(ev),
  ];
}

export const HAPTIC_CATEGORIES: HapticCategory[] = [
  "notification",
  "impact",
  "selection",
];