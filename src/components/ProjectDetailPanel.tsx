import { useEffect, useState } from "react";
import { IconTrash } from "./icons";
import type { Project } from "../types/project";
import { formatProjectCardDate } from "../types/project";

type ProjectDraft = Pick<Project, "name" | "description" | "createdBy">;

type Props = {
  project: Project;
  isNew: boolean;
  onChange: (patch: Partial<Project>) => void;
  onSave: () => void;
  onDelete?: () => void;
  /** Home detail: open project in editor (existing projects only). */
  onOpen?: () => void;
  /** Editor hero: rounded panel, capped height (set via CSS var on parent). */
  variant?: "default" | "editor";
  onExport?: () => void;
  exporting?: boolean;
  exportProgress?: number;
  exportDisabled?: boolean;
};

function snapshotProject(project: Project): ProjectDraft {
  return {
    name: project.name,
    description: project.description,
    createdBy: project.createdBy,
  };
}

function projectDraftsEqual(a: ProjectDraft, b: ProjectDraft): boolean {
  return (
    a.name === b.name &&
    a.description === b.description &&
    a.createdBy === b.createdBy
  );
}

export function ProjectDetailPanel({
  project,
  isNew,
  onChange,
  onSave,
  onDelete,
  onOpen,
  variant = "default",
  onExport,
  exporting = false,
  exportProgress = 0,
  exportDisabled = true,
}: Props) {
  const headerTitle = isNew ? "New Project" : project.name || "Untitled project";
  const exportBlocked = exportDisabled || exporting;
  const canCreate =
    project.name.trim().length > 0 &&
    project.createdBy.trim().length > 0 &&
    project.videos.length > 0;
  const canUpdate =
    project.name.trim().length > 0 && project.createdBy.trim().length > 0;

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [savedBaseline, setSavedBaseline] = useState<ProjectDraft | null>(null);
  const [saveGeneration, setSaveGeneration] = useState(0);
  const displayName = project.name.trim() || "Untitled project";
  const hasEdits =
    !isNew &&
    savedBaseline !== null &&
    !projectDraftsEqual(snapshotProject(project), savedBaseline);

  useEffect(() => {
    setDeleteConfirmOpen(false);
    if (isNew) {
      setSavedBaseline(null);
      return;
    }
    setSavedBaseline(snapshotProject(project));
  }, [project.id, isNew, saveGeneration]);

  const confirmDelete = () => {
    setDeleteConfirmOpen(false);
    onDelete?.();
  };

  const handleUpdate = () => {
    onSave();
    setSaveGeneration((g) => g + 1);
  };

  return (
    <aside
      className={`project-detail${variant === "editor" ? " project-detail--editor" : ""}`}
    >
      {variant !== "editor" && (
        <header className="detail-header">
          <h2 className="detail-title">{headerTitle}</h2>
        </header>
      )}

      <div
        className={`detail-body${variant === "editor" ? " detail-body--editor" : " app-scroll"}`}
      >
        <label className="detail-field">
          Project name
          <input
            value={project.name}
            onChange={(e) => onChange({ name: e.target.value })}
            {...(variant === "editor"
              ? { placeholder: "Untitled project" }
              : {})}
          />
        </label>
        <label className="detail-field">
          Description
          <textarea
            rows={variant === "editor" ? 2 : 3}
            value={project.description}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </label>
        {variant === "editor" ? (
          <>
            <label className="detail-field detail-field--row">
              <span className="detail-field-label">Created by</span>
              <input
                value={project.createdBy}
                onChange={(e) => onChange({ createdBy: e.target.value })}
                placeholder="Your name"
              />
            </label>
            <div className="detail-field detail-field--row detail-field--readonly">
              <span className="detail-field-label">Last updated</span>
              <input
                readOnly
                tabIndex={-1}
                aria-readonly="true"
                value={formatProjectCardDate(project.updatedAt)}
              />
            </div>
            <div className="detail-field detail-field--row detail-field--readonly">
              <span className="detail-field-label">Created</span>
              <input
                readOnly
                tabIndex={-1}
                aria-readonly="true"
                value={formatProjectCardDate(project.createdAt)}
              />
            </div>
          </>
        ) : (
          <>
            <label className="detail-field">
              Created by
              <input
                value={project.createdBy}
                onChange={(e) => onChange({ createdBy: e.target.value })}
                placeholder="Your name"
              />
            </label>
            <label className="detail-field detail-field--readonly">
              Last updated
              <input
                readOnly
                tabIndex={-1}
                aria-readonly="true"
                value={formatProjectCardDate(project.updatedAt)}
              />
            </label>
            <label className="detail-field detail-field--readonly">
              Created
              <input
                readOnly
                tabIndex={-1}
                aria-readonly="true"
                value={formatProjectCardDate(project.createdAt)}
              />
            </label>
          </>
        )}

        {variant !== "editor" && isNew && (
          <div className="detail-extra">
            <p className="detail-hint">
              {project.videos.length === 0
                ? "Load a video on the + card, enter project name and created by, then tap Create."
                : !canCreate
                  ? "Enter project name and created by to enable Create."
                  : "All set — tap Create to open the editor."}
            </p>
          </div>
        )}

        {(isNew || hasEdits) && (
          <div className="detail-actions">
            <button
              type="button"
              className="btn meet-btn-accent"
              onClick={isNew ? onSave : handleUpdate}
              disabled={isNew ? !canCreate : !canUpdate}
            >
              {isNew ? "Create" : "Update"}
            </button>
          </div>
        )}
      </div>

      {variant !== "editor" && !isNew && onDelete && (
        <footer className="detail-footer detail-footer--home-delete">
          <button
            type="button"
            className="detail-delete-icon detail-delete-icon--circular"
            onClick={() => setDeleteConfirmOpen(true)}
            aria-label="Delete project"
            title="Delete project"
          >
            <IconTrash className="detail-delete-icon-svg" />
          </button>
          {onOpen && (
            <div className="detail-footer-home-action-track">
              <button
                type="button"
                className="video-chrome-action-btn"
                disabled={project.videos.length === 0}
                aria-disabled={project.videos.length === 0}
                onClick={() => {
                  if (project.videos.length === 0) return;
                  onOpen();
                }}
              >
                Edit
              </button>
            </div>
          )}
        </footer>
      )}

      {variant === "editor" && onExport && (
        <footer className="detail-footer detail-footer--export">
          {!isNew && onDelete && (
            <button
              type="button"
              className="detail-delete-icon detail-delete-icon--circular detail-delete-icon--editor-footer"
              onClick={() => setDeleteConfirmOpen(true)}
              aria-label="Delete project"
              title="Delete project"
            >
              <IconTrash className="detail-delete-icon-svg" />
            </button>
          )}
          <div className="detail-footer-export-track">
            <button
              type="button"
              className="video-chrome-action-btn"
              disabled={exportBlocked}
              aria-disabled={exportBlocked}
              onClick={() => {
                if (exportBlocked) return;
                onExport();
              }}
            >
              {exporting ? `${Math.round(exportProgress * 100)}%` : "Export"}
            </button>
          </div>
        </footer>
      )}

      {deleteConfirmOpen && !isNew && (
        <div
          className="detail-confirm-backdrop"
          role="presentation"
          onClick={() => setDeleteConfirmOpen(false)}
        >
          <div
            className="detail-confirm-dialog"
            role="alertdialog"
            aria-labelledby="delete-project-title"
            aria-describedby="delete-project-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="delete-project-title" className="detail-confirm-title">
              Delete project?
            </h3>
            <p id="delete-project-desc" className="detail-confirm-text">
              “{displayName}” and its video will be removed permanently. This cannot be undone.
            </p>
            <div className="detail-confirm-actions">
              <button
                type="button"
                className="btn meet-btn-ghost detail-confirm-btn"
                onClick={() => setDeleteConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn detail-confirm-btn detail-confirm-btn--danger"
                onClick={confirmDelete}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}