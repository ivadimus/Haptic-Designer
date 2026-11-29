import { useState } from "react";
import {
  IMPACT_LIBRARY_GUIDE,
  IMPACT_LIBRARY_ORDER,
  LIBRARY_INTRO,
} from "../data/impactLibrary";
import { playImpactStylePreview, resumeAudio } from "../lib/hapticAudio";
import { APPLE_HIG_PLAYING_HAPTICS_IOS, IMPACT_META } from "../types/haptic";
import type { ImpactStyle } from "../types/haptic";
import { PlayPreviewButton } from "./PlayPreviewButton";

type Props = {
  onUseStyle?: (style: ImpactStyle) => void;
};

export function HapticLibrary({ onUseStyle }: Props) {
  const [playing, setPlaying] = useState<ImpactStyle | null>(null);

  const playOne = async (style: ImpactStyle) => {
    await resumeAudio();
    setPlaying(style);
    playImpactStylePreview(style);
    window.setTimeout(() => setPlaying((p) => (p === style ? null : p)), 400);
  };

  return (
    <div className="library-page-inner">
      <p className="library-page-intro">{LIBRARY_INTRO}</p>

      <ul className="library-list library-list--page">
        {IMPACT_LIBRARY_ORDER.map((style) => {
          const meta = IMPACT_META[style];
          const guide = IMPACT_LIBRARY_GUIDE[style];
          const active = playing === style;
          return (
            <li key={style} className={`library-card impact-${style}${active ? " playing" : ""}`}>
              <div className="library-card-head">
                <h3>{meta.title}</h3>
                <div className="library-card-play">
                  <PlayPreviewButton
                    playing={active}
                    label={meta.title}
                    onClick={() => void playOne(style)}
                  />
                </div>
              </div>
              <p className="library-feels">
                <strong>Feels like:</strong> {guide.feelsLike}
              </p>
              <p className="library-use">
                <strong>Use when:</strong> {guide.useWhen}
              </p>
              {guide.tip && (
                <p className="library-tip">
                  <strong>Tip:</strong> {guide.tip}
                </p>
              )}
              <code className="library-uiKit">{meta.uiKit}</code>
              {onUseStyle && (
                <button type="button" className="meet-btn-ghost apply-marker-btn" onClick={() => onUseStyle(style)}>
                  Apply to marker
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {onUseStyle && (
        <p className="library-hint">Open a project and select a timeline marker to apply a style.</p>
      )}

      <p className="hig-link library-foot">
        <a href={APPLE_HIG_PLAYING_HAPTICS_IOS} target="_blank" rel="noreferrer">
          Apple HIG — Impact
        </a>
      </p>
    </div>
  );
}