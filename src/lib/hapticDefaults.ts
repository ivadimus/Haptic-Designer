import type {
  HapticCategory,
  HapticEvent,
  ImpactStyle,
  NotificationType,
} from "../types/haptic";

export function suggestCategory(motionScore: number): HapticCategory {
  if (motionScore > 0.62) return "notification";
  if (motionScore < 0.14) return "selection";
  return "impact";
}

export function suggestNotificationType(motionScore: number): NotificationType {
  if (motionScore > 0.75) return "success";
  if (motionScore > 0.68) return "warning";
  return "success";
}

export function suggestImpactStyle(motionScore: number): ImpactStyle {
  if (motionScore > 0.55) return "heavy";
  if (motionScore > 0.38) return "rigid";
  if (motionScore > 0.22) return "medium";
  if (motionScore > 0.14) return "light";
  return "soft";
}

export function suggestPulseCount(
  category: HapticCategory,
  motionScore: number
): number {
  if (category === "selection") return 1;
  if (category === "notification") {
    if (motionScore > 0.7) return 1;
    return 1;
  }
  if (motionScore > 0.5) return 2;
  return 1;
}

export function suggestDelayMs(
  category: HapticCategory,
  motionScore: number
): number {
  if (category === "selection") return 0;
  if (category === "notification") return 0;
  if (motionScore > 0.45) return 80;
  if (motionScore > 0.25) return 120;
  return 0;
}

export function suggestIntensity(
  category: HapticCategory,
  style: ImpactStyle,
  motionScore: number
): number {
  const impactBase: Record<ImpactStyle, number> = {
    light: 35,
    medium: 55,
    heavy: 85,
    soft: 40,
    rigid: 72,
  };
  const boost = Math.round(motionScore * 22);
  if (category === "impact") {
    return Math.min(100, Math.max(12, impactBase[style] + boost));
  }
  if (category === "notification") {
    return Math.min(100, Math.max(50, 70 + boost));
  }
  return Math.min(80, Math.max(25, 40 + boost));
}

export function suggestSharpness(
  category: HapticCategory,
  style: ImpactStyle
): number {
  if (category === "selection") return 45;
  if (category === "notification") return 55;
  const map: Record<ImpactStyle, number> = {
    light: 55,
    medium: 50,
    heavy: 35,
    soft: 25,
    rigid: 92,
  };
  return map[style];
}

export function buildAutoEvent(
  timeSec: number,
  motionScore: number,
  index: number
): HapticEvent {
  const category = suggestCategory(motionScore);
  const impactStyle = suggestImpactStyle(motionScore);
  const notificationType = suggestNotificationType(motionScore);

  const pulseCount = suggestPulseCount(category, motionScore);
  const delayMs =
    pulseCount <= 1 ? 0 : suggestDelayMs(category, motionScore);
  const patternPhases = [
    { pulseCount, delayMs },
    { pulseCount: 0, delayMs: 0 },
    { pulseCount: 0, delayMs: 0 },
  ];

  return {
    id: crypto.randomUUID(),
    timeSec,
    label: `Event ${index + 1}`,
    category,
    notificationType,
    impactStyle,
    pulseCount,
    delayMs,
    patternPhases,
    intensity: suggestIntensity(category, impactStyle, motionScore),
    sharpness: suggestSharpness(category, impactStyle),
    motionScore,
    source: "auto",
  };
}