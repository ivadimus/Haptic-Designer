import { Fragment, useEffect, useState } from "react";
import { ImpactStyleDropdown } from "./ImpactStyleDropdown";
import { IconMinus, IconPlay, IconPlus, IconTrash } from "./icons";
import { playHapticPreview, resumeAudio } from "../lib/hapticAudio";
import {
  clampDelayMs,
  clampPhasePulseCount,
  HAPTIC_DELAY_MS_MAX,
  HAPTIC_DELAY_MS_MIN,
  HAPTIC_PATTERN_PHASE_COUNT,
  HAPTIC_PULSE_COUNT_MAX,
  HAPTIC_PULSE_COUNT_MIN,
  countVisiblePatternPhases,
  normalizeHapticPattern,
  resolvePatternPhases,
  type HapticEvent,
  type HapticPatternPhase,
  type ImpactStyle,
} from "../types/haptic";

type Props = {
  event: HapticEvent | null;
  hapticNumber: number;
  isSelected?: boolean;
  isStoppedAt?: boolean;
  onSelect?: () => void;
  onChange: (patch: Partial<HapticEvent>) => void;
  onClose: () => void;
};

function digitsOnly(raw: string): string {
  return raw.replace(/[^\d]/g, "");
}

function numFilledClass(raw: string | undefined): string {
  const n = raw === "" || raw === undefined ? 0 : Number(raw);
  return Number.isFinite(n) && n > 0 ? " compact-num--filled" : "";
}

type PhaseDrafts = { repeats: string[]; delays: string[] };

function phasesToDrafts(event: HapticEvent): PhaseDrafts {
  const phases = resolvePatternPhases(event);
  return {
    repeats: phases.map((p) => String(p.pulseCount)),
    delays: phases.map((p) => String(p.delayMs)),
  };
}

export function CompactHapticEditor({
  event,
  hapticNumber,
  isSelected,
  isStoppedAt,
  onSelect,
  onChange,
  onClose,
}: Props) {
  const [drafts, setDrafts] = useState<PhaseDrafts>({ repeats: [], delays: [] });

  useEffect(() => {
    if (!event) return;
    setDrafts(phasesToDrafts(event));
  }, [event?.id, event?.pulseCount, event?.delayMs, event?.patternPhases]);

  if (!event) return null;

  const visiblePhaseCount = countVisiblePatternPhases(event);
  const impactStyle = event.impactStyle;

  const previewPattern = (ev: HapticEvent) => {
    const normalized = normalizeHapticPattern({ ...ev, category: "impact" });
    void resumeAudio().then(() => {
      playHapticPreview(normalized);
    });
  };

  const applyChange = (patch: Partial<HapticEvent>) => {
    onChange({ ...patch, category: "impact" });
  };

  const onImpactPick = (style: ImpactStyle) => {
    applyChange({ impactStyle: style });
  };

  const pushPhases = (phases: HapticPatternPhase[]) => {
    const normalized = normalizeHapticPattern({
      ...event,
      patternPhases: phases,
    });
    setDrafts(phasesToDrafts(normalized));
    applyChange({
      patternPhases: normalized.patternPhases,
      pulseCount: normalized.pulseCount,
      delayMs: normalized.delayMs,
    });
  };

  const commitRepeats = (phaseIndex: number, raw: string) => {
    const emptyDefault = phaseIndex === 0 ? HAPTIC_PULSE_COUNT_MIN : 0;
    const parsed = raw === "" ? emptyDefault : Number(raw);
    const pulseCount = clampPhasePulseCount(parsed, phaseIndex);
    const phases = resolvePatternPhases(event);
    const next = phases.map((p, i) =>
      i === phaseIndex
        ? {
            pulseCount,
            delayMs:
              phaseIndex === 0 && pulseCount <= 1 ? 0 : p.delayMs,
          }
        : p
    );
    pushPhases(next);
  };

  const commitDelay = (phaseIndex: number, raw: string) => {
    const parsed = raw === "" ? HAPTIC_DELAY_MS_MIN : Number(raw);
    const delayMs = clampDelayMs(parsed);
    const phases = resolvePatternPhases(event);
    const next = phases.map((p, i) => (i === phaseIndex ? { ...p, delayMs } : p));
    pushPhases(next);
  };

  const addPatternStep = () => {
    if (visiblePhaseCount >= HAPTIC_PATTERN_PHASE_COUNT) return;
    const phases = resolvePatternPhases(event);
    const nextIndex = visiblePhaseCount;
    phases[nextIndex] = { pulseCount: 1, delayMs: 0 };
    pushPhases(phases);
  };

  const removeLastPatternStep = () => {
    if (visiblePhaseCount <= 1) return;
    const phases = resolvePatternPhases(event);
    const removeAt = visiblePhaseCount - 1;
    phases[removeAt] = { pulseCount: 0, delayMs: 0 };
    pushPhases(phases);
  };

  const stopBubble = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div className="compact-haptic-outer">
      <section
        className={`compact-haptic glass-pill${isSelected ? " compact-haptic--selected" : ""}${isStoppedAt ? " compact-haptic--stopped" : ""}`}
        role="region"
        aria-label={`Haptic ${hapticNumber} settings`}
        onPointerDown={() => onSelect?.()}
      >
        <div className="compact-row compact-row--single">
          <div className="compact-haptic-identity">
            <span className="compact-haptic-title" aria-label={`Haptic ${hapticNumber}`}>
              {hapticNumber}
            </span>
            <span
              className="compact-haptic-identity-divider"
              role="presentation"
              aria-hidden
            />
            <div className="compact-inline-field compact-inline-field--impact">
              <ImpactStyleDropdown
                value={impactStyle}
                onChange={onImpactPick}
                onPointerDown={stopBubble}
              />
            </div>
          </div>

          <span
            className="compact-haptic-control-divider"
            role="presentation"
            aria-hidden
          />

          <div className="compact-phases-cluster">
            {Array.from({ length: visiblePhaseCount }, (_, phaseIndex) => (
              <Fragment key={phaseIndex}>
                {phaseIndex > 0 ? (
                  <span
                    className="compact-haptic-control-divider"
                    role="presentation"
                    aria-hidden
                  />
                ) : null}
                <div className="compact-phase-pair">
                  <label
                    className="compact-inline-field compact-inline-field--repeats"
                    onPointerDown={stopBubble}
                  >
                    <span className="compact-impact-label">Repeat</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      className={`compact-num${numFilledClass(drafts.repeats[phaseIndex])}`}
                      value={drafts.repeats[phaseIndex] ?? (phaseIndex === 0 ? "1" : "0")}
                      aria-label={`Repeats phase ${phaseIndex + 1}, ${HAPTIC_PULSE_COUNT_MIN} to ${HAPTIC_PULSE_COUNT_MAX}`}
                      onChange={(e) => {
                        const v = digitsOnly(e.target.value);
                        setDrafts((d) => {
                          const repeats = [...d.repeats];
                          repeats[phaseIndex] = v;
                          return { ...d, repeats };
                        });
                      }}
                      onBlur={() =>
                        commitRepeats(
                          phaseIndex,
                          drafts.repeats[phaseIndex] ?? (phaseIndex === 0 ? "1" : "0")
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                    />
                  </label>

                  <span
                    className="compact-haptic-control-divider"
                    role="presentation"
                    aria-hidden
                  />

                  <label
                    className="compact-inline-field compact-inline-field--delay"
                    onPointerDown={stopBubble}
                  >
                    <span className="compact-impact-label">Delay</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      className={`compact-num${numFilledClass(drafts.delays[phaseIndex])}`}
                      value={drafts.delays[phaseIndex] ?? "0"}
                      aria-label={`Delay phase ${phaseIndex + 1} in milliseconds, ${HAPTIC_DELAY_MS_MIN} to ${HAPTIC_DELAY_MS_MAX}`}
                      onChange={(e) => {
                        const v = digitsOnly(e.target.value);
                        setDrafts((d) => {
                          const delays = [...d.delays];
                          delays[phaseIndex] = v;
                          return { ...d, delays };
                        });
                      }}
                      onBlur={() =>
                        commitDelay(phaseIndex, drafts.delays[phaseIndex] ?? "0")
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                    />
                  </label>
                </div>
              </Fragment>
            ))}
            {visiblePhaseCount <= HAPTIC_PATTERN_PHASE_COUNT ? (
              <>
                <span
                  className="compact-haptic-control-divider"
                  role="presentation"
                  aria-hidden
                />
                {visiblePhaseCount > 1 ? (
                  <button
                    type="button"
                    className="compact-haptic-remove-step"
                    onPointerDown={stopBubble}
                    onClick={removeLastPatternStep}
                    aria-label="Remove last repeat and delay step"
                    title="Remove step"
                  >
                    <IconMinus className="compact-haptic-remove-step-icon" />
                  </button>
                ) : null}
                {visiblePhaseCount < HAPTIC_PATTERN_PHASE_COUNT ? (
                  <button
                    type="button"
                    className="compact-haptic-add-step"
                    onPointerDown={stopBubble}
                    onClick={addPatternStep}
                    aria-label="Add repeat and delay step"
                    title="Add step"
                  >
                    <IconPlus className="compact-haptic-add-step-icon" />
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        <div className="compact-haptic-endcap">
          <button
            type="button"
            className="compact-haptic-preview"
            onPointerDown={stopBubble}
            onClick={() => previewPattern({ ...event, category: "impact" })}
            aria-label={`Play Haptic ${hapticNumber} preview`}
            title="Play preview"
          >
            <IconPlay className="compact-haptic-preview-icon" />
          </button>
          <span className="compact-haptic-endcap-divider" role="presentation" aria-hidden />
          <button
            type="button"
            className="compact-haptic-delete"
            onPointerDown={stopBubble}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label={`Delete Haptic ${hapticNumber}`}
            title="Delete haptic"
          >
            <IconTrash className="compact-haptic-delete-svg" />
          </button>
        </div>
      </section>
    </div>
  );
}