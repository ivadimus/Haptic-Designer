import { IconHaptic, IconHome } from "./icons";

export type NavSection = "home" | "library";

type Props = {
  active: NavSection;
  onHome: () => void;
  onLibrary: () => void;
};

export function MainNav({ active, onHome, onLibrary }: Props) {
  return (
    <nav className="main-nav" aria-label="App navigation">
      <button
        type="button"
        className={`main-nav-btn${active === "home" ? " active" : ""}`}
        onClick={(e) => {
          (e.currentTarget as HTMLButtonElement).blur();
          onHome();
        }}
        aria-label="Home"
        title="Home"
      >
        <IconHome />
      </button>
      <button
        type="button"
        className={`main-nav-btn${active === "library" ? " active" : ""}`}
        onClick={(e) => {
          (e.currentTarget as HTMLButtonElement).blur();
          onLibrary();
        }}
        aria-label="Haptic library"
        title="Impact library"
      >
        <IconHaptic />
      </button>
    </nav>
  );
}