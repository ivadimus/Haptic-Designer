import { suggestIntensity, suggestSharpness } from "../lib/hapticDefaults";
import type { HapticEvent, ImpactStyle } from "../types/haptic";
import { IMPACT_META } from "../types/haptic";

/** Weakest → strongest (haptic + preview loudness). */
export const IMPACT_LIBRARY_ORDER: ImpactStyle[] = [
  "light",
  "soft",
  "medium",
  "heavy",
  "rigid",
];

export const LIBRARY_INTRO =
  "Five Apple impact styles, weakest to strongest. Press ▶ on a card to compare.";

export interface ImpactLibraryGuide {
  feelsLike: string;
  useWhen: string;
  tip?: string;
}

/** Plain-language explanation for each style (like the in-chat guide). */
export const IMPACT_LIBRARY_GUIDE: Record<ImpactStyle, ImpactLibraryGuide> = {
  light: {
    feelsLike: "A tiny tick — the softest knock.",
    useWhen: "Tooltips, small toggles, checkboxes, minor UI changes.",
    tip: "Weakest option. If it still feels too strong, use Selection instead for some cases.",
  },
  medium: {
    feelsLike: "A normal button click — the default “OK” tap.",
    useWhen: "Standard buttons, cards, collecting a small item, everyday actions.",
    tip: "Good default when you are not sure. Stronger than Light, weaker than Heavy.",
  },
  heavy: {
    feelsLike: "A deep thud — like something big hit the phone.",
    useWhen: "Big moments: boss hit, chest open, slam, important reward.",
    tip: "Best choice for one maximum-strength pulse: Heavy + 1 pulse + 0 ms delay.",
  },
  soft: {
    feelsLike: "A padded bump — muffled, not sharp.",
    useWhen: "Landing on soft ground, rubber, slime, anything “cushioned”.",
    tip: "Softer feel than Medium, but not the sharpest click. Not the same as “maximum power”.",
  },
  rigid: {
    feelsLike: "A sharp plastic snap — short and crisp.",
    useWhen: "Snapping into place, latch, mechanical clack, hard UI edges.",
    tip: "Strongest sharp click, not the deepest thud. For max “weight”, use Heavy; for max “snap”, use Rigid.",
  },
};

/** @deprecated Short line only — prefer IMPACT_LIBRARY_GUIDE in UI */
export const IMPACT_LIBRARY_HINT: Record<ImpactStyle, string> = {
  light: IMPACT_LIBRARY_GUIDE.light.useWhen,
  medium: IMPACT_LIBRARY_GUIDE.medium.useWhen,
  heavy: IMPACT_LIBRARY_GUIDE.heavy.useWhen,
  soft: IMPACT_LIBRARY_GUIDE.soft.useWhen,
  rigid: IMPACT_LIBRARY_GUIDE.rigid.useWhen,
};

export function createImpactLibrarySample(style: ImpactStyle): HapticEvent {
  const motion = 0.35;
  return {
    id: `library-${style}`,
    timeSec: 0,
    label: `Impact · ${IMPACT_META[style].title}`,
    category: "impact",
    notificationType: "success",
    impactStyle: style,
    pulseCount: 1,
    delayMs: 0,
    intensity: suggestIntensity("impact", style, motion),
    sharpness: suggestSharpness("impact", style),
    source: "manual",
  };
}