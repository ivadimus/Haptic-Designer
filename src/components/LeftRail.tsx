import type { ReactNode } from "react";
import {
  IconHaptic,
  IconImport,
  IconLayers,
  IconPlay,
  IconSparkles,
} from "./icons";

export type RailSection = "video" | "markers" | "library" | "import" | "analyze";

type Item = {
  id: RailSection;
  label: string;
  icon: ReactNode;
};

const ITEMS: Item[] = [
  { id: "video", label: "Video", icon: <IconPlay /> },
  { id: "markers", label: "Markers", icon: <IconLayers /> },
  { id: "library", label: "Haptic library", icon: <IconHaptic /> },
  { id: "import", label: "Import", icon: <IconImport /> },
  { id: "analyze", label: "Auto-detect", icon: <IconSparkles /> },
];

type Props = {
  active: RailSection;
  onChange: (id: RailSection) => void;
  onImportClick?: () => void;
};

export function LeftRail({ active, onChange, onImportClick }: Props) {
  return (
    <nav className="left-rail glass-pill" aria-label="Main sections">
      <span className="rail-brand" title="Haptic Designer">
        HD
      </span>
      <ul className="rail-list">
        {ITEMS.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className={`rail-btn${active === item.id ? " active" : ""}`}
              title={item.label}
              aria-label={item.label}
              aria-current={active === item.id ? "true" : undefined}
              onClick={() => {
                if (item.id === "import") {
                  onImportClick?.();
                  return;
                }
                onChange(item.id);
              }}
            >
              {item.icon}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}