import { useEffect, useId, useMemo, useRef, useState } from "react";
import { IMPACT_LIBRARY_ORDER } from "../data/impactLibrary";
import { IMPACT_META, type ImpactStyle } from "../types/haptic";

type Props = {
  value: ImpactStyle;
  onChange: (style: ImpactStyle) => void;
  onPointerDown?: (e: React.PointerEvent) => void;
};

export function ImpactStyleDropdown({ value, onChange, onPointerDown }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const currentLabel = `Impact ${IMPACT_META[value].title}`;

  const widestOptionLabel = useMemo(() => {
    let widest = "";
    for (const style of IMPACT_LIBRARY_ORDER) {
      const label = `Impact ${IMPACT_META[style].title}`;
      if (label.length > widest.length) widest = label;
    }
    return widest;
  }, []);

  return (
    <div
      ref={rootRef}
      className={`meet-dropdown meet-dropdown--impact${open ? " meet-dropdown--open" : ""}`}
      onPointerDown={onPointerDown}
    >
      <span className="meet-dropdown-size-probe" aria-hidden>
        {widestOptionLabel}
      </span>
      <button
        type="button"
        className="meet-dropdown-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
      >
        <span className="meet-dropdown-value">{currentLabel}</span>
        <svg
          className="meet-dropdown-chevron"
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden
        >
          <path
            d="M6 9l6 6 6-6"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && (
        <ul id={listId} className="meet-dropdown-menu" role="listbox" aria-label="Impact style">
          {IMPACT_LIBRARY_ORDER.map((style) => {
            const selected = style === value;
            const optionLabel = `Impact ${IMPACT_META[style].title}`;
            return (
              <li key={style} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`meet-dropdown-option${selected ? " meet-dropdown-option--selected" : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onChange(style);
                    setOpen(false);
                  }}
                >
                  {optionLabel}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}