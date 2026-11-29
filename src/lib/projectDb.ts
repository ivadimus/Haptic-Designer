import type { Project } from "../types/project";

const LS_PROJECTS = "haptic-designer-projects";
const DB_NAME = "haptic-designer";
const DB_VERSION = 1;

type VideoRow = { projectId: string; videoId: string; blob: Blob };

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("videos")) {
        db.createObjectStore("videos", { keyPath: ["projectId", "videoId"] });
      }
    };
  });
}

export function loadProjects(): Project[] {
  try {
    const raw = localStorage.getItem(LS_PROJECTS);
    if (!raw) return [];
    return JSON.parse(raw) as Project[];
  } catch {
    return [];
  }
}

export function persistProjects(projects: Project[]): void {
  localStorage.setItem(LS_PROJECTS, JSON.stringify(projects));
}

export async function saveVideoBlob(
  projectId: string,
  videoId: string,
  blob: Blob
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("videos", "readwrite");
    tx.objectStore("videos").put({ projectId, videoId, blob } satisfies VideoRow);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getVideoBlob(
  projectId: string,
  videoId: string
): Promise<Blob | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("videos", "readonly");
    const req = tx.objectStore("videos").get([projectId, videoId]);
    req.onsuccess = () => {
      const row = req.result as VideoRow | undefined;
      resolve(row?.blob ?? null);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function deleteProjectVideos(projectId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("videos", "readwrite");
    const store = tx.objectStore("videos");
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const row = cursor.value as VideoRow;
      if (row.projectId === projectId) cursor.delete();
      cursor.continue();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}