import { useEffect, useState } from "react";
import { IconEdit, IconTrash } from "./icons";
import type { Project } from "../types/project";
import { projectTotalDuration } from "../types/project";

type ProjectDraft = Pick<Project, "name" | "description" | "createdBy" | "updatedAt">;

type Props = {
  project: Project;
  isNew: boolean;
  onChange: (patch: Partial<Project>) => void;
  onSave: () => void;
  onDelete?: () => void;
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
    updatedAt: project.updatedAt,
  };
}

function projectDraftsEqual(a: ProjectDraft, b: ProjectDraft): boolean {
  return (
    a.name === b.name &&
    a.description === b.description &&
    a.createdBy === b.createdBy &&
    a.updatedAt === b.updatedAt
  );
}

export function ProjectDetailPanel({
  project,
  isNew,
  onChange,
  onSave,
  onDelete,
  variant = "default",
  onExport,
  exporting = false,
  exportProgress = 0,
  exportDisabled = false,
}: Props) {
  const headerTitle = isNew ? "New Project" : project.name || "Untitled project";
  const dateVal = project.updatedAt.slice(0, 10);
  const totalMin = Math.round(projectTotalDuration(project) / 60);
  const canCreate =
    project.name.trim().length > 0 &&
    project.createdBy.trim().length > 0 &&
    project.videos.length > 0;
  const canUpdate =
    project.name.trim().length > 0 && project.createdBy.trim().length > 0;

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editBaseline, setEditBaseline] = useState<ProjectDraft | null>(null);
  const displayName = project.name.trim() || "Untitled project";
  const fieldsDisabled = !isNew && !isEditing;
  const hasEdits =
    isEditing &&
    editBaseline !== null &&
    !projectDraftsEqual(snapshotProject(project), editBaseline);

  useEffect(() => {
    setIsEditing(false);
    setEditBaseline(null);
    setDeleteConfirmOpen(false);
  }, [project.id, isNew]);

  const startEditing = () => {
    setEditBaseline(snapshotProject(project));
    setIsEditing(true);
  };

  const confirmDelete = () => {
    setDeleteConfirmOpen(false);
    onDelete?.();
  };

  const handleUpdate = () => {
    onSave();
    setIsEditing(false);
    setEditBaseline(null);
  };

  return (
    <aside
      className={`project-detail${variant === "editor" ? " project-detail--editor" : ""}`}
    >
      <header className="detail-header">
        <h2 className="detail-title">{headerTitle}</h2>
        {!isNew && (
          <div className="detail-header-tools">
            <button
              type="button"
              className={`detail-edit-icon${isEditing ? " detail-edit-icon--active" : ""}`}
              onClick={startEditing}
              aria-label="Edit project"
              title="Edit project"
            >
              <IconEdit className="detail-edit-icon-svg" />
            </button>
            {onDelete && (
              <button
                type="button"
                className="detail-delete-icon"
                onClick={() => setDeleteConfirmOpen(true)}
                aria-label="Delete project"
                title="Delete project"
              >
                <IconTrash className="detail-delete-icon-svg" />
              </button>
            )}
          </div>
        )}
      </header>

      <div
        className={`detail-body${variant === "editor" ? " detail-body--editor" : " app-scroll"}`}
      >
        {variant !== "editor" && (
          <label className="detail-field">
            Project name
            <input
              value={project.name}
              readOnly={fieldsDisabled}
              aria-readonly={fieldsDisabled}
              onChange={(e) => onChange({ name: e.target.value })}
            />
          </label>
        )}
        <label className="detail-field">
          Description
          <textarea
            rows={variant === "editor" ? 2 : 3}
            value={project.description}
            readOnly={fieldsDisabled}
            aria-readonly={fieldsDisabled}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </label>
        {variant === "editor" ? (
          <>
            <label className="detail-field detail-field--row">
              <span className="detail-field-label">Created by</span>
              <input
                value={project.createdBy}
                readOnly={fieldsDisabled}
                aria-readonly={fieldsDisabled}
                onChange={(e) => onChange({ createdBy: e.target.value })}
                placeholder="Your name"
              />
            </label>
            <label className="detail-field detail-field--row">
              <span className="detail-field-label">Last updated</span>
              <input
                type="date"
                value={dateVal}
                readOnly={fieldsDisabled}
                aria-readonly={fieldsDisabled}
                onChange={(e) => {
                  const d = new Date(e.target.value);
                  if (!Number.isNaN(d.getTime())) onChange({ updatedAt: d.toISOString() });
                }}
              />
            </label>
          </>
        ) : (
          <>
            <label className="detail-field">
              Created by
              <input
                value={project.createdBy}
                readOnly={fieldsDisabled}
                aria-readonly={fieldsDisabled}
                onChange={(e) => onChange({ createdBy: e.target.value })}
                placeholder="Your name"
              />
            </label>
            <label className="detail-field">
              Last updated
              <input
                type="date"
                value={dateVal}
                readOnly={fieldsDisabled}
                aria-readonly={fieldsDisabled}
                onChange={(e) => {
                  const d = new Date(e.target.value);
                  if (!Number.isNaN(d.getTime())) onChange({ updatedAt: d.toISOString() });
                }}
              />
            </label>
          </>
        )}

        {(variant !== "editor" || isNew) && (
          <div className="detail-extra">
            {!isNew ? (
              <ul className="detail-stats">
                {project.videos[0]?.fileName && (
                  <li>{project.videos[0].fileName}</li>
                )}
                <li>
                  <strong>{totalMin}</strong> min total
                </li>
                <li>
                  Created {new Date(project.createdAt).toLocaleDateString()}
                </li>
              </ul>
            ) : (
              <p className="detail-hint">
                {project.videos.length === 0
                  ? "Load a video on the + card, enter project name and created by, then tap Create."
                  : !canCreate
                    ? "Enter project name and created by to enable Create."
                    : "All set — tap Create to open the editor."}
              </p>
            )}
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

      {variant === "editor" && onExport && (
        <footer className="detail-footer detail-footer--export">
          <div className="detail-footer-export-track">
            <button
              type="button"
              className="video-chrome-action-btn"
              disabled={exportDisabled || exporting}
              onClick={onExport}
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