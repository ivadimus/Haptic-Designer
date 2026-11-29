import { HapticDesignerMark } from "./HapticDesignerMark";

export function AppBrand() {
  return (
    <div className="app-brand">
      <HapticDesignerMark size={28} className="app-brand-mark" />
      <h1 className="app-brand-title">Haptic Designer</h1>
    </div>
  );
}