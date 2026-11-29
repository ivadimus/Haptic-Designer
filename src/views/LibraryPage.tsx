import { AppHeader } from "../components/AppHeader";
import { HapticLibrary } from "../components/HapticLibrary";

export function LibraryPage() {
  return (
    <div className="library-page library-page--in-frame">
      <AppHeader pill="Impact Library" />
      <div className="library-page-scroll library-page-scroll--no-bar">
        <HapticLibrary />
      </div>
    </div>
  );
}