import type { HapticEvent } from "./haptic";

export interface ProjectVideo {
  id: string;
  fileName: string;
  durationSec: number;
  haptics: HapticEvent[];
  /** JPEG data URL — frame from video for project card */
  thumbnailDataUrl?: string;
}

export function projectCoverThumbnail(p: Project): string | undefined {
  return p.videos.find((v) => v.thumbnailDataUrl)?.thumbnailDataUrl ?? p.videos[0]?.thumbnailDataUrl;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  videos: ProjectVideo[];
}

export function emptyProject(partial?: Partial<Project>): Project {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: "Untitled project",
    description: "",
    createdAt: now,
    updatedAt: now,
    createdBy: "",
    videos: [],
    ...partial,
  };
}

export function projectVideoCount(p: Project): number {
  return p.videos.length;
}

export function projectTotalDuration(p: Project): number {
  return p.videos.reduce((sum, v) => sum + v.durationSec, 0);
}

export function formatProjectCardDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatProjectDuration(sec: number): string {
  if (!sec || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  if (m >= 60) {
    const h = Math.floor(m / 60);
    const rm = m % 60;
    return `${h}:${rm.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}