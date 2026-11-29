import type { HapticEvent } from "../types/haptic";

/**
 * Timeline sync hook (no automatic audio — use Preview in the editor).
 */
export function syncHapticsOnTime(
  _prevTime: number,
  _currentTime: number,
  _events: HapticEvent[],
  _playedIds: Set<string>
): void {
  /* intentionally silent */
}

export function resetPlayedIfAtStart(currentTime: number, playedIds: Set<string>): void {
  if (currentTime < 0.05) {
    playedIds.clear();
  }
}