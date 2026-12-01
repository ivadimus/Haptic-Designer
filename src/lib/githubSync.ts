import type { Project } from "../types/project";
import { getVideoBlob, loadProjects, persistProjects, saveVideoBlob } from "./projectDb";
import { type GitHubRepoConfig, isGitHubConfigReady } from "./githubConfig";

const BRANCH = "main";
const PROJECTS_PREFIX = "projects/";
export const MAX_GITHUB_VIDEO_BYTES = 20 * 1024 * 1024;

type GhContentFile = {
  name: string;
  path: string;
  sha: string;
  type: "file" | "dir";
  content?: string;
  encoding?: string;
};

export type GitHubSaveResult = {
  ok: true;
  warnings: string[];
};

export type GitHubLoadResult = {
  ok: true;
  imported: number;
  skipped: number;
};

function authHeaders(token: string): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function requireConfig(cfg: GitHubRepoConfig): void {
  if (!isGitHubConfigReady(cfg)) {
    throw new Error("Set a GitHub token, owner, and repository first.");
  }
}

async function parseApiFailure(res: Response): Promise<Error> {
  if (res.status === 401) {
    return new Error(
      "GitHub rejected the token (401). Use a Personal Access Token with repo scope."
    );
  }
  if (res.status === 404) {
    return new Error(
      "Not found (404). Check owner/repo names and that the repository exists."
    );
  }
  if (res.status === 409) {
    return new Error(
      "Update conflict (409). The file changed on GitHub — save again."
    );
  }
  let detail = "";
  try {
    const body = (await res.json()) as { message?: string };
    if (body.message) detail = ` ${body.message}`;
  } catch {
    /* ignore */
  }
  return new Error(`GitHub API error (${res.status}).${detail}`);
}

async function getFileSha(
  cfg: GitHubRepoConfig,
  path: string
): Promise<string | undefined> {
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}?ref=${BRANCH}`;
  const res = await fetch(url, { headers: authHeaders(cfg.token) });
  if (res.status === 404) return undefined;
  if (!res.ok) throw await parseApiFailure(res);
  const data = (await res.json()) as GhContentFile;
  return data.sha;
}

async function putFileBase64(
  cfg: GitHubRepoConfig,
  path: string,
  base64: string,
  message: string,
  attempt = 0
): Promise<void> {
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}`;
  const sha = await getFileSha(cfg, path);
  const res = await fetch(url, {
    method: "PUT",
    headers: { ...authHeaders(cfg.token), "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      content: base64,
      branch: BRANCH,
      ...(sha ? { sha } : {}),
    }),
  });
  if (res.status === 409 && attempt < 1) {
    return putFileBase64(cfg, path, base64, message, attempt + 1);
  }
  if (!res.ok) throw await parseApiFailure(res);
}

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBlob(base64: string, mime = "application/octet-stream"): Blob {
  const binary = atob(base64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function fileExt(fileName: string): string {
  const m = fileName.match(/\.([^.]+)$/);
  return m ? m[1].toLowerCase() : "mp4";
}

function videoObjectPath(projectId: string, videoId: string, fileName: string): string {
  const ext = fileExt(fileName);
  return `${PROJECTS_PREFIX}${projectId}/video_${videoId}.${ext}`;
}

function projectJsonPath(projectId: string): string {
  return `${PROJECTS_PREFIX}${projectId}.json`;
}

function mimeForExt(ext: string): string {
  switch (ext) {
    case "mp4":
      return "video/mp4";
    case "webm":
      return "video/webm";
    case "mov":
      return "video/quicktime";
    default:
      return "video/*";
  }
}

export async function testGitHubConnection(cfg: GitHubRepoConfig): Promise<void> {
  requireConfig(cfg);
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`;
  const res = await fetch(url, { headers: authHeaders(cfg.token) });
  if (!res.ok) throw await parseApiFailure(res);
}

export async function saveProjectToGitHub(
  cfg: GitHubRepoConfig,
  project: Project
): Promise<GitHubSaveResult> {
  requireConfig(cfg);
  const warnings: string[] = [];
  const payload = {
    ...project,
    updatedAt: new Date().toISOString(),
  };
  const json = JSON.stringify(payload, null, 2);
  const jsonB64 = await blobToBase64(new Blob([json], { type: "application/json" }));
  await putFileBase64(
    cfg,
    projectJsonPath(project.id),
    jsonB64,
    `Haptic Designer: save project ${project.name || project.id}`
  );

  for (const video of project.videos) {
    const blob = await getVideoBlob(project.id, video.id);
    if (!blob) continue;
    if (blob.size > MAX_GITHUB_VIDEO_BYTES) {
      warnings.push(
        `Video “${video.fileName}” (${Math.round(blob.size / (1024 * 1024))} MB) exceeds the 20 MB GitHub limit and was not uploaded. Project JSON was saved.`
      );
      continue;
    }
    const path = videoObjectPath(project.id, video.id, video.fileName);
    const b64 = await blobToBase64(blob);
    await putFileBase64(
      cfg,
      path,
      b64,
      `Haptic Designer: video for ${project.name || project.id}`
    );
  }

  return { ok: true, warnings };
}

async function fetchContentFile(cfg: GitHubRepoConfig, path: string): Promise<string> {
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${path}?ref=${BRANCH}`;
  const res = await fetch(url, { headers: authHeaders(cfg.token) });
  if (res.status === 404) throw new Error(`Missing file: ${path}`);
  if (!res.ok) throw await parseApiFailure(res);
  const data = (await res.json()) as GhContentFile;
  if (!data.content) throw new Error(`Empty content at ${path}`);
  return data.content.replace(/\s/g, "");
}

async function listProjectJsonNames(cfg: GitHubRepoConfig): Promise<string[]> {
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${PROJECTS_PREFIX}?ref=${BRANCH}`;
  const res = await fetch(url, { headers: authHeaders(cfg.token) });
  if (res.status === 404) return [];
  if (!res.ok) throw await parseApiFailure(res);
  const items = (await res.json()) as GhContentFile[];
  if (!Array.isArray(items)) return [];
  return items
    .filter((item) => item.type === "file" && item.name.endsWith(".json"))
    .map((item) => item.name.replace(/\.json$/, ""));
}

async function listVideoFilesForProject(
  cfg: GitHubRepoConfig,
  projectId: string
): Promise<GhContentFile[]> {
  const prefix = `${PROJECTS_PREFIX}${projectId}/`;
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${prefix}?ref=${BRANCH}`;
  const res = await fetch(url, { headers: authHeaders(cfg.token) });
  if (res.status === 404) return [];
  if (!res.ok) throw await parseApiFailure(res);
  const items = (await res.json()) as GhContentFile[];
  if (!Array.isArray(items)) return [];
  return items.filter((item) => item.type === "file");
}

function upsertLocalProject(project: Project): void {
  const list = loadProjects().filter((p) => p.id !== project.id);
  list.unshift(project);
  persistProjects(list);
}

export async function loadProjectsFromGitHub(cfg: GitHubRepoConfig): Promise<GitHubLoadResult> {
  requireConfig(cfg);
  const ids = await listProjectJsonNames(cfg);
  let imported = 0;
  let skipped = 0;

  for (const id of ids) {
    try {
      const b64 = await fetchContentFile(cfg, projectJsonPath(id));
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const text = new TextDecoder().decode(bytes);
      const project = JSON.parse(text) as Project;
      if (!project?.id) {
        skipped += 1;
        continue;
      }
      upsertLocalProject(project);
      imported += 1;

      const videoFiles = await listVideoFilesForProject(cfg, project.id);
      for (const file of videoFiles) {
        const match = file.name.match(/^video_([^.]+)\.([^.]+)$/);
        if (!match) continue;
        const videoId = match[1];
        const ext = match[2];
        const videoB64 = await fetchContentFile(cfg, file.path);
        const blob = base64ToBlob(videoB64, mimeForExt(ext));
        await saveVideoBlob(project.id, videoId, blob);
      }
    } catch {
      skipped += 1;
    }
  }

  return { ok: true, imported, skipped };
}