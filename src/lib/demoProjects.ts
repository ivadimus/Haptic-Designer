import type { Project } from "../types/project";
import { loadProjects, persistProjects } from "./projectDb";

const DEMO: Project[] = [
  {
    id: "demo-rpg-coins",
    name: "RPG coin collect",
    description: "Pickup taps and reward bursts on coin collection.",
    createdBy: "Mia Chen",
    createdAt: "2025-10-12T10:00:00.000Z",
    updatedAt: "2025-11-18T16:30:00.000Z",
    videos: [
      {
        id: "demo-v1",
        fileName: "coins_gameplay.mp4",
        durationSec: 142,
        haptics: [],
      },
    ],
  },
  {
    id: "demo-tooltip-ui",
    name: "Tooltip onboarding",
    description: "Light impacts for tooltips and menu steps.",
    createdBy: "Jordan Lee",
    createdAt: "2025-09-05T09:00:00.000Z",
    updatedAt: "2025-11-02T11:00:00.000Z",
    videos: [
      {
        id: "demo-v2a",
        fileName: "onboarding_a.mp4",
        durationSec: 95,
        haptics: [],
      },
      {
        id: "demo-v2b",
        fileName: "onboarding_b.mp4",
        durationSec: 68,
        haptics: [],
      },
    ],
  },
  {
    id: "demo-boss-hit",
    name: "Boss impact reel",
    description: "Heavy and rigid hits for combat beats.",
    createdBy: "Alex Rivera",
    createdAt: "2025-08-20T14:00:00.000Z",
    updatedAt: "2025-10-30T19:00:00.000Z",
    videos: [
      {
        id: "demo-v3",
        fileName: "boss_fight.mp4",
        durationSec: 210,
        haptics: [],
      },
    ],
  },
];

const DEMO_MIGRATION = "haptic-designer-demo-v1";

export function ensureDemoProjects(): Project[] {
  let existing = loadProjects();
  if (!localStorage.getItem(DEMO_MIGRATION)) {
    const ids = new Set(existing.map((p) => p.id));
    const merged = [...DEMO.filter((d) => !ids.has(d.id)), ...existing];
    persistProjects(merged.length ? merged : DEMO);
    localStorage.setItem(DEMO_MIGRATION, "1");
    existing = loadProjects();
  }
  if (existing.length === 0) {
    persistProjects(DEMO);
    return DEMO;
  }
  return existing;
}