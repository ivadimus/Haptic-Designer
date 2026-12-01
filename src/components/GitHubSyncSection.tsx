import { useCallback, useEffect, useState } from "react";
import type { Project } from "../types/project";
import {
  loadGitHubConfig,
  saveGitHubConfig,
  type GitHubRepoConfig,
  isGitHubConfigReady,
} from "../lib/githubConfig";
import {
  loadProjectsFromGitHub,
  saveProjectToGitHub,
  testGitHubConnection,
} from "../lib/githubSync";

type Props = {
  project?: Project | null;
  /** When set (e.g. home screen), enables saving every listed project. */
  allProjects?: Project[];
  /** Called after a successful load or save that changed local projects. */
  onSynced?: () => void;
  /** Hide per-project save when no saved project (e.g. new draft). */
  showProjectActions?: boolean;
};

type ConnStatus = "idle" | "checking" | "ok" | "error";

export function GitHubSyncSection({
  project,
  allProjects,
  onSynced,
  showProjectActions = true,
}: Props) {
  const [cfg, setCfg] = useState<GitHubRepoConfig>(() => loadGitHubConfig());
  const [connStatus, setConnStatus] = useState<ConnStatus>("idle");
  const [connMessage, setConnMessage] = useState("");
  const [busy, setBusy] = useState<"save" | "load" | null>(null);
  const [actionMessage, setActionMessage] = useState("");

  const persistCfg = useCallback((patch: Partial<GitHubRepoConfig>) => {
    setCfg((prev) => {
      const next = { ...prev, ...patch };
      saveGitHubConfig(patch);
      return next;
    });
    setConnStatus("idle");
    setConnMessage("");
  }, []);

  const runConnectionCheck = useCallback(async () => {
    if (!isGitHubConfigReady(cfg)) {
      setConnStatus("idle");
      setConnMessage("Enter token, owner, and repository.");
      return;
    }
    setConnStatus("checking");
    setConnMessage("");
    try {
      await testGitHubConnection(cfg);
      setConnStatus("ok");
      setConnMessage(`Connected to ${cfg.owner}/${cfg.repo}`);
    } catch (e) {
      setConnStatus("error");
      setConnMessage(e instanceof Error ? e.message : "Connection failed.");
    }
  }, [cfg]);

  useEffect(() => {
    const initial = loadGitHubConfig();
    if (!isGitHubConfigReady(initial)) return;
    void testGitHubConnection(initial)
      .then(() => {
        setConnStatus("ok");
        setConnMessage(`Connected to ${initial.owner}/${initial.repo}`);
      })
      .catch((e) => {
        setConnStatus("error");
        setConnMessage(e instanceof Error ? e.message : "Connection failed.");
      });
  }, []);

  const handleSave = async () => {
    if (!project) return;
    setBusy("save");
    setActionMessage("");
    try {
      const result = await saveProjectToGitHub(cfg, project);
      const warnText = result.warnings.length ? ` ${result.warnings.join(" ")}` : "";
      setActionMessage(`Saved to GitHub.${warnText}`);
      onSynced?.();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleSaveAll = async () => {
    const list = allProjects ?? [];
    if (!list.length) {
      setActionMessage("No projects to save.");
      return;
    }
    setBusy("save");
    setActionMessage("");
    try {
      const warnings: string[] = [];
      for (const p of list) {
        const result = await saveProjectToGitHub(cfg, p);
        warnings.push(...result.warnings);
      }
      const warnText = warnings.length ? ` ${warnings.join(" ")}` : "";
      setActionMessage(`Saved ${list.length} project(s) to GitHub.${warnText}`);
      onSynced?.();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "Save failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleLoad = async () => {
    setBusy("load");
    setActionMessage("");
    try {
      const result = await loadProjectsFromGitHub(cfg);
      setActionMessage(
        `Loaded ${result.imported} project(s) from GitHub${result.skipped ? ` (${result.skipped} skipped).` : "."}`
      );
      onSynced?.();
    } catch (e) {
      setActionMessage(e instanceof Error ? e.message : "Load failed.");
    } finally {
      setBusy(null);
    }
  };

  const ready = isGitHubConfigReady(cfg);
  const canSaveProject = Boolean(showProjectActions && project && !busy);
  const canSaveAll = Boolean(allProjects !== undefined && !busy);

  return (
    <section className="github-sync" aria-label="GitHub sync">
      <h3 className="github-sync-title">GitHub</h3>
      <p className="github-sync-note">
        Token is stored only in this browser (localStorage). Create a{" "}
        <a
          href="https://github.com/settings/tokens"
          target="_blank"
          rel="noreferrer"
          className="github-sync-link"
        >
          Personal Access Token
        </a>{" "}
        with <strong>repo</strong> scope for a dedicated projects repository.
      </p>

      <label className="detail-field">
        Token
        <input
          type="password"
          autoComplete="off"
          value={cfg.token}
          placeholder="ghp_…"
          onChange={(e) => persistCfg({ token: e.target.value.trim() })}
          onBlur={() => void runConnectionCheck()}
        />
      </label>
      <label className="detail-field">
        Owner
        <input
          value={cfg.owner}
          placeholder="your-username"
          onChange={(e) => persistCfg({ owner: e.target.value.trim() })}
          onBlur={() => void runConnectionCheck()}
        />
      </label>
      <label className="detail-field">
        Repository
        <input
          value={cfg.repo}
          placeholder="haptic-designer-projects"
          onChange={(e) => persistCfg({ repo: e.target.value.trim() })}
          onBlur={() => void runConnectionCheck()}
        />
      </label>

      <div
        className={`github-sync-status github-sync-status--${connStatus}`}
        role="status"
        aria-live="polite"
      >
        {connStatus === "checking" ? "Checking connection…" : connMessage}
      </div>

      <div className="github-sync-actions">
        <button
          type="button"
          className="btn meet-btn-ghost github-sync-btn"
          disabled={!ready || busy !== null}
          onClick={() => void runConnectionCheck()}
        >
          Test connection
        </button>
        <button
          type="button"
          className="btn meet-btn-ghost github-sync-btn"
          disabled={!ready || busy !== null}
          onClick={() => void handleLoad()}
        >
          {busy === "load" ? "Loading…" : "Load from GitHub"}
        </button>
        {canSaveAll && (
          <button
            type="button"
            className="btn meet-btn-accent github-sync-btn"
            disabled={!ready || busy !== null || !allProjects?.length}
            onClick={() => void handleSaveAll()}
          >
            {busy === "save" ? "Saving…" : "Save all to GitHub"}
          </button>
        )}
        {canSaveProject && !canSaveAll && (
          <button
            type="button"
            className="btn meet-btn-accent github-sync-btn"
            disabled={!ready || busy !== null}
            onClick={() => void handleSave()}
          >
            {busy === "save" ? "Saving…" : "Save to GitHub"}
          </button>
        )}
      </div>

      {actionMessage && (
        <p className="github-sync-feedback" role="status">
          {actionMessage}
        </p>
      )}
    </section>
  );
}