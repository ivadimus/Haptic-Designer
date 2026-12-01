import { AppBrand } from "./AppBrand";

type Props = {
  pill?: string;
  title?: string;
  onBack?: () => void;
  backLabel?: string;
  rightSlot?: React.ReactNode;
};

export function AppHeader({ pill, title, onBack, backLabel = "Back", rightSlot }: Props) {
  return (
    <header className="frame-header">
      <div className="frame-header-left">
        {onBack && (
          <button type="button" className="frame-header-back" onClick={onBack} aria-label={backLabel}>
            ←
          </button>
        )}
        {title ? (
          <h1 className="frame-header-project-title">{title}</h1>
        ) : (
          <AppBrand />
        )}
      </div>
      <div className="frame-header-right">
        {pill && <span className="frame-header-section">{pill}</span>}
        {rightSlot}
      </div>
    </header>
  );
}