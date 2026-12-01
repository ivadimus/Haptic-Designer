import type { HapticEvent } from "./haptic";

export interface ProjectVideo {
  id: string;
  fileName: string;
  durationSec: number;
  haptics: HapticEvent[];
  /** JPEG data URL — frame from video for project card */
  thumbnailDataUrl?: string;
  /** Native pixel size — keeps editor frame aspect when blob is missing */
  videoWidth?: number;
  videoHeight?: number;
}

export function projectVideoFrameAspect(
  video: Pick<ProjectVideo, "videoWidth" | "videoHeight"> | undefined
): string | null {
  if (!video?.videoWidth || !video?.videoHeight) return null;
  if (video.videoWidth <= 0 || video.videoHeight <= 0) return null;
  return `${video.videoWidth} / ${video.videoHeight}`;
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

/** Same label as home project cards and editor header. */
export function displayProjectName(project: Pick<Project, "name"> | null | undefined): string {
  const trimmed = project?.name?.trim();
  return trimmed || "Untitled project";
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

export function projectRecencyTimestamp(p: Project): number {
  const updated = p.updatedAt ? new Date(p.updatedAt).getTime() : Number.NaN;
  if (!Number.isNaN(updated)) return updated;
  const created = new Date(p.createdAt).getTime();
  return Number.isNaN(created) ? 0 : created;
}

/** Newest first — home grid shows index 0 at top right (after the new-project card). */
export function sortProjectsByRecency(projects: Project[]): Project[] {
  return [...projects].sort(
    (a, b) => projectRecencyTimestamp(b) - projectRecencyTimestamp(a)
  );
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
  const day = d.getDate().toString().padStart(2, "0");
  const month = (d.getMonth() + 1).toString().padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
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