const LS_TOKEN = "haptic-designer-github-token";
const LS_OWNER = "haptic-designer-github-owner";
const LS_REPO = "haptic-designer-github-repo";

export interface GitHubRepoConfig {
  token: string;
  owner: string;
  repo: string;
}

export function loadGitHubConfig(): GitHubRepoConfig {
  return {
    token: localStorage.getItem(LS_TOKEN) ?? "",
    owner: localStorage.getItem(LS_OWNER) ?? "",
    repo: localStorage.getItem(LS_REPO) ?? "",
  };
}

export function saveGitHubConfig(patch: Partial<GitHubRepoConfig>): void {
  if (patch.token !== undefined) {
    if (patch.token) localStorage.setItem(LS_TOKEN, patch.token);
    else localStorage.removeItem(LS_TOKEN);
  }
  if (patch.owner !== undefined) {
    if (patch.owner) localStorage.setItem(LS_OWNER, patch.owner);
    else localStorage.removeItem(LS_OWNER);
  }
  if (patch.repo !== undefined) {
    if (patch.repo) localStorage.setItem(LS_REPO, patch.repo);
    else localStorage.removeItem(LS_REPO);
  }
}

export function isGitHubConfigReady(cfg: GitHubRepoConfig): boolean {
  return Boolean(cfg.token.trim() && cfg.owner.trim() && cfg.repo.trim());
}