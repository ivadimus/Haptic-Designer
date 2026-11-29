import {
  APPLE_HIG_PLAYING_HAPTICS_IOS,
  HAPTIC_CATEGORIES,
  HIG_CATEGORY_HINT,
  HAPTIC_PULSE_COUNT_MAX,
  IMPACT_META,
  NOTIFICATION_META,
  eventDisplayName,
  eventUIKitRef,
  type HapticEvent,
  type HapticCategory,
  type ImpactStyle,
  type NotificationType,
} from "../types/haptic";
import { playHapticPreview, resumeAudio } from "../lib/hapticAudio";

const NOTIFICATION_TYPES: NotificationType[] = ["success", "warning", "error"];
const IMPACT_STYLES: ImpactStyle[] = [
  "light",
  "medium",
  "heavy",
  "soft",
  "rigid",
];

type Props = {
  event: HapticEvent | null;
  onChange: (patch: Partial<HapticEvent>) => void;
  onDelete: () => void;
};

export function HapticEditor({ event, onChange, onDelete }: Props) {
  if (!event) {
    return (
      <aside className="panel editor empty">
        <p>
          Select a timeline marker. On iOS, Apple HIG defines{" "}
          <strong>Notification</strong>, <strong>Impact</strong>, and{" "}
          <strong>Selection</strong>.
        </p>
      </aside>
    );
  }

  const preview = async () => {
    await resumeAudio();
    playHapticPreview(event);
  };

  const setCategory = (category: HapticCategory) => {
    onChange({ category });
  };

  return (
    <aside className="panel editor">
      <header className="editor-head">
        <h2>{event.label}</h2>
        <span className="badge">{event.source === "auto" ? "Auto" : "Manual"}</span>
      </header>
      <p className="time-tag">{event.timeSec.toFixed(2)} s</p>
      <p className="preset-name">{eventDisplayName(event)}</p>

      <label className="field">
        <span>Name</span>
        <input
          value={event.label}
          onChange={(e) => onChange({ label: e.target.value })}
        />
      </label>

      <label className="field">
        <span>Category (Apple HIG)</span>
        <select
          value={event.category}
          onChange={(e) => setCategory(e.target.value as HapticCategory)}
        >
          {HAPTIC_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c.charAt(0).toUpperCase() + c.slice(1)}
            </option>
          ))}
        </select>
        <p className="hig-hint">{HIG_CATEGORY_HINT[event.category]}</p>
      </label>

      {event.category === "notification" && (
        <label className="field">
          <span>Notification type</span>
          <select
            value={event.notificationType}
            onChange={(e) =>
              onChange({ notificationType: e.target.value as NotificationType })
            }
          >
            {NOTIFICATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {NOTIFICATION_META[t].title}
              </option>
            ))}
          </select>
        </label>
      )}

      {event.category === "impact" && (
        <label className="field">
          <span>Impact style</span>
          <select
            value={event.impactStyle}
            onChange={(e) => onChange({ impactStyle: e.target.value as ImpactStyle })}
          >
            {IMPACT_STYLES.map((s) => (
              <option key={s} value={s}>
                {IMPACT_META[s].title}
              </option>
            ))}
          </select>
        </label>
      )}

      <p className="hig-meta mono">{eventUIKitRef(event)}</p>

      <p className="field-note">
        <strong>UIKit on device:</strong> pick category + style; the system plays a fixed pattern
        (you do not set sharpness or intensity on{" "}
        <span className="mono">UIImpactFeedbackGenerator</span>).
      </p>

      <fieldset className="field-group">
        <legend>Custom pattern (Core Haptics export &amp; preview)</legend>

        <label className="field">
          <span>Transient pulses: {event.pulseCount}</span>
          <input
            type="range"
            min={1}
            max={HAPTIC_PULSE_COUNT_MAX}
            value={event.pulseCount}
            onChange={(e) => onChange({ pulseCount: Number(e.target.value) })}
          />
          <p className="field-hint">
            How many taps in the pattern. With delay &gt; 0 they play one after another (e.g. coin
            burst). They are <em>not</em> the way to get max strength on iPhone — use Impact Heavy
            or higher Core Haptics intensity instead of stacking 8 pulses at delay 0.
          </p>
        </label>

        <label className="field">
          <span>Delay between pulses: {event.delayMs} ms</span>
          <input
            type="range"
            min={0}
            max={500}
            step={10}
            value={event.delayMs}
            onChange={(e) => onChange({ delayMs: Number(e.target.value) })}
          />
        </label>

        <label className="field">
          <span>Intensity: {event.intensity}%</span>
          <input
            type="range"
            min={5}
            max={100}
            value={event.intensity}
            onChange={(e) => onChange({ intensity: Number(e.target.value) })}
          />
          <p className="field-hint">
            Maps to Core Haptics event intensity (0–1). For a single system Impact, strength is
            mostly determined by style (Light → Heavy).
          </p>
        </label>

        <label className="field">
          <span>Sharpness: {event.sharpness}%</span>
          <input
            type="range"
            min={0}
            max={100}
            value={event.sharpness}
            onChange={(e) => onChange({ sharpness: Number(e.target.value) })}
          />
          <p className="field-hint">
            Only for custom Core Haptics patterns (dull vs crisp transient). Not available on
            standard Notification / Impact / Selection generators.
          </p>
        </label>
      </fieldset>

      <p className="hig-link">
        <a href={APPLE_HIG_PLAYING_HAPTICS_IOS} target="_blank" rel="noreferrer">
          Apple HIG — Playing haptics (iOS)
        </a>
      </p>

      <div className="editor-actions">
        <button type="button" className="btn primary" onClick={() => void preview()}>
          Preview sound
        </button>
        <button type="button" className="btn danger" onClick={onDelete}>
          Delete
        </button>
      </div>
    </aside>
  );
}