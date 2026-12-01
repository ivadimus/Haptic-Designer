import { useMemo, useRef, useState } from "react";
import { AppHeader } from "../components/AppHeader";
import { GitHubSyncSection } from "../components/GitHubSyncSection";
import type { Project } from "../types/project";
import {
  displayProjectName,
  formatProjectCardDate,
  formatProjectDuration,
  projectCoverThumbnail,
  projectTotalDuration,
  sortProjectsByRecency,
} from "../types/project";

type Props = {
  projects: Project[];
  selectedId: string | null;
  newProjectThumbnail?: string;
  onSelectProject: (id: string) => void;
  onOpenProject: (id: string) => void;
  onSelectNewProject: () => void;
  onNewProjectFile: (file: File) => void;
  onGitHubSynced?: () => void;
};

export function HomeScreen({
  projects,
  selectedId,
  newProjectThumbnail,
  onSelectProject,
  onOpenProject,
  onSelectNewProject,
  onNewProjectFile,
  onGitHubSynced,
}: Props) {
  const [githubOpen, setGithubOpen] = useState(false);
  const newSelected = selectedId === null;
  const inputRef = useRef<HTMLInputElement>(null);
  const sortedProjects = useMemo(() => sortProjectsByRecency(projects), [projects]);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file?.type.startsWith("video/")) onNewProjectFile(file);
  };

  return (
    <div className="home-screen">
      <AppHeader
        pill="Projects"
        rightSlot={
          <button
            type="button"
            className={`btn meet-btn-ghost meet-btn-compact home-github-toggle${githubOpen ? " is-active" : ""}`}
            aria-expanded={githubOpen}
            aria-controls="home-github-panel"
            onClick={() => setGithubOpen((v) => !v)}
          >
            {githubOpen ? "Hide GitHub" : "Save to GitHub"}
          </button>
        }
      />

      {githubOpen && (
        <div id="home-github-panel" className="home-github-panel app-scroll">
          <GitHubSyncSection
            allProjects={sortedProjects}
            showProjectActions={false}
            onSynced={onGitHubSynced}
          />
        </div>
      )}

      <div className="project-grid-scroll app-scroll">
        <div className="project-grid">
          <button
            type="button"
            className={`project-card project-card--new${newSelected ? " selected" : ""}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={onDrop}
            onClick={() => {
              if (selectedId !== null) {
                onSelectNewProject();
                return;
              }
              inputRef.current?.click();
            }}
          >
            <input
              ref={inputRef}
              type="file"
              accept="video/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onNewProjectFile(f);
                e.target.value = "";
              }}
            />
            <div
              className={`project-card-media project-card-media--new${newProjectThumbnail ? " has-thumb" : ""}`}
              aria-hidden
            >
              {newProjectThumbnail ? (
                <img src={newProjectThumbnail} alt="" className="project-card-thumb-img" />
              ) : (
                <span className="project-card-plus">+</span>
              )}
            </div>
            <span className="project-card-chip">New project</span>
            <span className="project-card-hint">
              {newProjectThumbnail ? "Replace video · drag & drop" : "Load video · drag & drop"}
            </span>
          </button>

          {sortedProjects.map((p) => {
            const selected = p.id === selectedId;
            const thumb = projectCoverThumbnail(p);
            return (
              <button
                key={p.id}
                type="button"
                className={`project-card${selected ? " selected" : ""}`}
                onClick={() => onSelectProject(p.id)}
                onDoubleClick={() => {
                  if (p.videos.length > 0) onOpenProject(p.id);
                }}
              >
                <div className={`project-card-media${thumb ? " has-thumb" : ""}`} aria-hidden>
                  {thumb && <img src={thumb} alt="" className="project-card-thumb-img" />}
                </div>
                <span className="project-card-date">
                  {formatProjectCardDate(p.updatedAt)}
                </span>
                <span className="project-card-title">{displayProjectName(p)}</span>
                <span className="project-card-meta">
                  {formatProjectDuration(projectTotalDuration(p))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}