type Props = {
  title: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  widthClass?: string;
};

export function FloatingPanel({ title, open, onClose, children, widthClass }: Props) {
  if (!open) return null;

  return (
    <div className="float-backdrop" onClick={onClose} role="presentation">
      <aside
        className={`float-panel glass-panel${widthClass ? ` ${widthClass}` : ""}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={title}
      >
        <header className="float-head">
          <h2>{title}</h2>
          <button type="button" className="compact-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="float-body">{children}</div>
      </aside>
    </div>
  );
}