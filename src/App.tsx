import { useCallback, useEffect, useState } from "react";
import { MainNav, type NavSection } from "./components/MainNav";
import { ProjectDetailPanel } from "./components/ProjectDetailPanel";
import { ensureDemoProjects } from "./lib/demoProjects";
import {
  deleteProjectVideos,
  loadProjects,
  persistProjects,
  saveVideoBlob,
} from "./lib/projectDb";
import { captureVideoThumbnail } from "./lib/videoThumbnail";
import {
  emptyProject,
  projectCoverThumbnail,
  sortProjectsByRecency,
  type Project,
} from "./types/project";
import { HomeScreen } from "./views/HomeScreen";
import { EditorWorkspace } from "./views/EditorWorkspace";
import { LibraryPage } from "./views/LibraryPage";

type Screen = "home" | "library" | "editor";

export default function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [projects, setProjects] = useState<Project[]>(() =>
    sortProjectsByRecency(ensureDemoProjects())
  );
  const [nav, setNav] = useState<NavSection>("home");

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [panelProject, setPanelProject] = useState<Project>(() =>
    emptyProject({ name: "" })
  );
  const [panelIsNew, setPanelIsNew] = useState(true);

  const discardDraftVideos = useCallback((draft: Project) => {
    const persisted = loadProjects().some((p) => p.id === draft.id);
    if (!persisted && draft.videos.length > 0) {
      void deleteProjectVideos(draft.id);
    }
  }, []);

  const selectNewProjectDraft = useCallback(() => {
    setPanelProject((prev) => {
      discardDraftVideos(prev);
      return emptyProject({ name: "" });
    });
    setPanelIsNew(true);
    setSelectedProjectId(null);
  }, [discardDraftVideos]);

  const [editorProjectId, setEditorProjectId] = useState<string | null>(null);
  const [editorVideoId, setEditorVideoId] = useState<string | null>(null);

  const refreshProjects = useCallback(() => {
    const list = sortProjectsByRecency(loadProjects());
    setProjects(list);
    setPanelProject((prev) => {
      const updated = list.find((p) => p.id === prev.id);
      return updated ?? prev;
    });
  }, []);

  useEffect(() => {
    setProjects(sortProjectsByRecency(ensureDemoProjects()));
  }, []);

  const goHome = () => {
    setScreen("home");
    setNav("home");
    setEditorProjectId(null);
    setEditorVideoId(null);
    refreshProjects();
    selectNewProjectDraft();
  };

  const openEditor = (projectId: string, videoId?: string) => {
    const p = loadProjects().find((x) => x.id === projectId);
    if (!p?.videos.length) return;
    setEditorProjectId(projectId);
    setEditorVideoId(videoId ?? p.videos[0].id);
    setScreen("editor");
    setNav("home");
  };

  const handleNewProjectFile = async (file: File) => {
    const { thumbnailDataUrl, durationSec, videoWidth, videoHeight } =
      await captureVideoThumbnail(file);
    const reusingDraft =
      panelIsNew && !loadProjects().some((p) => p.id === panelProject.id);
    const base: Project = reusingDraft
      ? {
          ...panelProject,
          name: panelProject.name || file.name.replace(/\.[^.]+$/, "") || "New project",
          updatedAt: new Date().toISOString(),
        }
      : {
          ...emptyProject({ name: file.name.replace(/\.[^.]+$/, "") || "New project" }),
        };

    if (reusingDraft && panelProject.videos.length > 0) {
      await deleteProjectVideos(panelProject.id);
    }

    const videoId = crypto.randomUUID();
    const project: Project = {
      ...base,
      videos: [
        {
          id: videoId,
          fileName: file.name,
          durationSec,
          haptics: [],
          thumbnailDataUrl,
          videoWidth,
          videoHeight,
        },
      ],
    };
    await saveVideoBlob(project.id, videoId, file);
    setPanelProject(project);
    setPanelIsNew(true);
    setSelectedProjectId(null);
  };

  const handleProjectPanelChange = (patch: Partial<Project>) => {
    setPanelProject((p) => ({ ...p, ...patch }));
  };

  const handleSelectProject = (id: string) => {
    const p = projects.find((x) => x.id === id);
    if (!p) return;
    if (panelIsNew) {
      discardDraftVideos(panelProject);
    }
    setPanelProject({ ...p });
    setPanelIsNew(false);
    setSelectedProjectId(id);
  };

  const handleSavePanel = () => {
    if (!panelProject) return;
    const next = { ...panelProject, updatedAt: new Date().toISOString() };
    const list = sortProjectsByRecency([
      ...loadProjects().filter((p) => p.id !== next.id),
      next,
    ]);
    persistProjects(list);
    setProjects(list);
    setPanelProject(next);
    const wasNew = panelIsNew;
    setPanelIsNew(false);
    if (wasNew && next.videos[0]) {
      openEditor(next.id, next.videos[0].id);
    }
  };

  const handleDeleteProject = async () => {
    if (!panelProject || panelIsNew) return;
    await deleteProjectVideos(panelProject.id);
    const list = sortProjectsByRecency(
      loadProjects().filter((p) => p.id !== panelProject.id)
    );
    persistProjects(list);
    setProjects(list);
    selectNewProjectDraft();
  };

  return (
    <div className="app-canvas">
      <div className="app-frame">
        <MainNav
          active={nav}
          onHome={goHome}
          onLibrary={() => {
            setNav("library");
            setScreen("library");
          }}
        />

        <div className={`app-frame-body${screen === "home" ? " with-detail" : ""}`}>
          {screen === "home" && (
            <HomeScreen
              projects={projects}
              selectedId={selectedProjectId}
              newProjectThumbnail={
                selectedProjectId === null ? projectCoverThumbnail(panelProject) : undefined
              }
              onSelectProject={handleSelectProject}
              onOpenProject={(id) => openEditor(id)}
              onSelectNewProject={selectNewProjectDraft}
              onNewProjectFile={(f) => void handleNewProjectFile(f)}
              onGitHubSynced={refreshProjects}
            />
          )}

          {screen === "library" && <LibraryPage />}

          {screen === "editor" && editorProjectId && editorVideoId && (
            <EditorWorkspace
              projectId={editorProjectId}
              videoId={editorVideoId}
              onBack={goHome}
            />
          )}

          {screen === "home" && (
            <ProjectDetailPanel
              project={panelProject}
              isNew={panelIsNew}
              onChange={handleProjectPanelChange}
              onSave={handleSavePanel}
              onDelete={() => void handleDeleteProject()}
              onOpen={!panelIsNew ? () => openEditor(panelProject.id) : undefined}
            />
          )}

        </div>
      </div>
    </div>
  );
}