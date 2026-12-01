import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "../components/AppHeader";
import { CompactHapticEditor } from "../components/CompactHapticEditor";
import { ProjectDetailPanel } from "../components/ProjectDetailPanel";
import { PlaybackDock } from "../components/PlaybackDock";
import { VideoDropZone } from "../components/VideoDropZone";
import { VideoStage } from "../components/VideoStage";
import {
  deleteProjectVideos,
  getVideoBlob,
  loadProjects,
  persistProjects,
  saveVideoBlob,
} from "../lib/projectDb";
import { captureVideoThumbnail } from "../lib/videoThumbnail";
import { resumeAudio } from "../lib/hapticAudio";
import { buildAutoEvent } from "../lib/hapticDefaults";
import { resetPlayedIfAtStart, syncHapticsOnTime } from "../lib/hapticPlayback";
import { detectKeyMoments } from "../lib/videoAnalysis";
import { downloadExportArtifacts, exportHapticBundle } from "../lib/videoExport";
import {
  displayProjectName,
  projectVideoFrameAspect,
  type Project,
} from "../types/project";
import type { HapticEvent } from "../types/haptic";
import {
  DEFAULT_DETECTION,
  buildEventNumberMap,
  hasPlacedHapticMarkers,
  normalizeHapticPattern,
  reassignHapticSequences,
  sortEventsBySequence,
} from "../types/haptic";

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

type Props = {
  projectId: string;
  videoId: string;
  onBack: () => void;
};

export function EditorWorkspace({ projectId, videoId, onBack }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [project, setProject] = useState<Project | null>(() =>
    loadProjects().find((p) => p.id === projectId) ?? null
  );
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [events, setEvents] = useState<HapticEvent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [stoppedAtHapticId, setStoppedAtHapticId] = useState<string | null>(null);
  const playedAtRef = useRef<Set<string>>(new Set());
  const lastVideoTimeRef = useRef(0);
  const rafRef = useRef(0);
  const videoColumnRef = useRef<HTMLDivElement>(null);
  const [videoColumnHeight, setVideoColumnHeight] = useState<number | null>(null);
  const hasHydratedRef = useRef(false);
  const eventsRef = useRef(events);
  const durationRef = useRef(duration);

  eventsRef.current = events;
  durationRef.current = duration;

  const eventNumbers = useMemo(() => buildEventNumberMap(events), [events]);
  const hasPlacedHaptics = hasPlacedHapticMarkers(events);
  const exportBlocked = !videoUrl || analyzing || !hasPlacedHaptics;

  const canSkipToPreviousHaptic = useMemo(() => {
    if (events.length === 0) return false;
    const hasPrevMarker = events.some((e) => e.timeSec < currentTime - 0.02);
    return hasPrevMarker || currentTime > 0.02;
  }, [events, currentTime]);

  const canSkipToNextHaptic = useMemo(() => {
    if (events.length === 0) return false;
    return events.some((e) => e.timeSec > currentTime + 0.02);
  }, [events, currentTime]);

  const projectName = displayProjectName(project);

  const storedFrameAspect = useMemo(() => {
    const video = project?.videos.find((v) => v.id === videoId);
    return projectVideoFrameAspect(video);
  }, [project, videoId]);

  const persistVideoDimensions = useCallback(
    (videoWidth: number, videoHeight: number) => {
      setProject((current) => {
        if (!current) return current;
        const video = current.videos.find((v) => v.id === videoId);
        if (
          !video ||
          (video.videoWidth === videoWidth && video.videoHeight === videoHeight)
        ) {
          return current;
        }
        const next: Project = {
          ...current,
          updatedAt: new Date().toISOString(),
          videos: current.videos.map((v) =>
            v.id === videoId ? { ...v, videoWidth, videoHeight } : v
          ),
        };
        const all = loadProjects();
        const idx = all.findIndex((p) => p.id === projectId);
        if (idx >= 0) {
          all[idx] = next;
          persistProjects(all);
        }
        return next;
      });
    },
    [projectId, videoId]
  );

  const panelProject = useMemo((): Project | null => {
    if (!project) return null;
    return {
      ...project,
      videos: project.videos.map((v) =>
        v.id === videoId ? { ...v, haptics: events, durationSec: duration } : v
      ),
    };
  }, [project, videoId, events, duration]);

  const persistHaptics = useCallback(
    (next: HapticEvent[], durationSec: number) => {
      const all = loadProjects();
      const idx = all.findIndex((p) => p.id === projectId);
      if (idx < 0) return;
      const p = { ...all[idx] };
      p.videos = p.videos.map((v) =>
        v.id === videoId ? { ...v, haptics: next, durationSec } : v
      );
      p.updatedAt = new Date().toISOString();
      all[idx] = p;
      persistProjects(all);
    },
    [projectId, videoId]
  );

  const flushSave = useCallback(() => {
    if (!hasHydratedRef.current) return;
    persistHaptics(eventsRef.current, durationRef.current);
  }, [persistHaptics]);

  useEffect(() => {
    let cancelled = false;
    hasHydratedRef.current = false;
    (async () => {
      const projects = loadProjects();
      const loaded = projects.find((p) => p.id === projectId);
      const video = loaded?.videos.find((v) => v.id === videoId);
      if (!loaded || !video) {
        if (loaded) setProject({ ...loaded });
        return;
      }
      setProject({ ...loaded });
      setEvents(video.haptics.map(normalizeHapticPattern));
      setDuration(video.durationSec);
      hasHydratedRef.current = true;
      const blob = await getVideoBlob(projectId, videoId);
      if (cancelled) return;
      if (!blob) return;
      setVideoUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(blob);
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId, videoId]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (!duration && events.length === 0) return;
    persistHaptics(events, duration);
  }, [events, duration, persistHaptics]);

  useEffect(() => {
    const column = videoColumnRef.current;
    if (!column) return;
    const frameOf = () =>
      column.querySelector(".video-frame--embedded") as HTMLElement | null;
    const sync = () => {
      const frameEl = frameOf();
      const h = Math.round((frameEl ?? column).getBoundingClientRect().height);
      if (h > 0) setVideoColumnHeight(h);
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(column);
    const frameEl = frameOf();
    if (frameEl) ro.observe(frameEl);
    const raf = requestAnimationFrame(sync);
    window.addEventListener("resize", sync);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", sync);
      ro.disconnect();
    };
  }, [project, videoUrl, duration, events.length]);

  const runDeferredSave = useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    window.setTimeout(() => flushSave(), 0);
  }, [flushSave]);

  useEffect(() => {
    return () => runDeferredSave();
  }, [runDeferredSave]);

  const handleBack = useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement) active.blur();
    window.setTimeout(() => {
      flushSave();
      onBack();
    }, 0);
  }, [flushSave, onBack]);

  const handleProjectChange = useCallback((patch: Partial<Project>) => {
    setProject((p) => (p ? { ...p, ...patch } : p));
  }, []);

  const handleProjectSave = useCallback(() => {
    setProject((current) => {
      if (!current) return current;
      const next: Project = {
        ...current,
        updatedAt: new Date().toISOString(),
        videos: current.videos.map((v) =>
          v.id === videoId
            ? {
                ...v,
                haptics: eventsRef.current,
                durationSec: durationRef.current,
              }
            : v
        ),
      };
      const all = loadProjects();
      const idx = all.findIndex((p) => p.id === projectId);
      if (idx >= 0) {
        all[idx] = next;
        persistProjects(all);
      }
      return next;
    });
  }, [projectId, videoId]);

  const handleProjectDelete = useCallback(async () => {
    await deleteProjectVideos(projectId);
    const all = loadProjects().filter((p) => p.id !== projectId);
    persistProjects(all);
    onBack();
  }, [projectId, onBack]);

  const runAnalysis = async () => {
    const video = videoRef.current;
    if (!video || !duration) return;
    setAnalyzing(true);
    try {
      const t0 = video.currentTime;
      video.pause();
      const detected = await detectKeyMoments(video, duration, DEFAULT_DETECTION, (p) =>
        setAnalyzeProgress(p.progress)
      );
      const existing = eventsRef.current;
      const dedupToleranceSec = 0.045;
      const newOnes = detected
        .filter(
          (d) =>
            !existing.some((e) => Math.abs(e.timeSec - d.timeSec) < dedupToleranceSec)
        )
        .map((e) => normalizeHapticPattern(e));
      const merged = reassignHapticSequences([...existing, ...newOnes]);
      setEvents(merged);
      if (newOnes.length > 0) {
        const firstNew = [...newOnes].sort((a, b) => a.timeSec - b.timeSec)[0];
        setSelectedId(firstNew.id);
      }
      video.currentTime = t0;
    } finally {
      setAnalyzing(false);
      setAnalyzeProgress(0);
    }
  };

  const tickHaptics = useCallback(
    (t: number) => {
      const prev = lastVideoTimeRef.current;
      const video = videoRef.current;

      if (video && !video.paused && events.length > 0) {
        const sorted = [...events].sort((a, b) => a.timeSec - b.timeSec);
        for (const ev of sorted) {
          if (prev < ev.timeSec && t >= ev.timeSec) {
            video.pause();
            const stopAt = ev.timeSec;
            video.currentTime = stopAt;
            lastVideoTimeRef.current = stopAt;
            setCurrentTime(stopAt);
            setSelectedId(ev.id);
            setStoppedAtHapticId(ev.id);
            playedAtRef.current.add(ev.id);
            syncHapticsOnTime(prev, stopAt, events, playedAtRef.current);
            return;
          }
        }
      }

      syncHapticsOnTime(prev, t, events, playedAtRef.current);
      lastVideoTimeRef.current = t;
      setCurrentTime(t);
    },
    [events]
  );

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onPlay = () => {
      setIsPlaying(true);
      setStoppedAtHapticId(null);
      void resumeAudio();
      resetPlayedIfAtStart(video.currentTime, playedAtRef.current);
      lastVideoTimeRef.current = video.currentTime;
      const loop = () => {
        if (video.paused || video.ended) {
          cancelAnimationFrame(rafRef.current);
          return;
        }
        tickHaptics(video.currentTime);
        rafRef.current = requestAnimationFrame(loop);
      };
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(loop);
    };
    const onPause = () => {
      setIsPlaying(false);
      cancelAnimationFrame(rafRef.current);
      const t = video.currentTime;
      const atMarker = eventsRef.current.find((e) => Math.abs(e.timeSec - t) < 0.045);
      setStoppedAtHapticId(atMarker ? atMarker.id : null);
    };
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    return () => {
      cancelAnimationFrame(rafRef.current);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, [videoUrl, tickHaptics]);

  const onSeek = (time: number) => {
    const video = videoRef.current;
    if (video) video.currentTime = time;
    playedAtRef.current.clear();
    lastVideoTimeRef.current = time;
    setCurrentTime(time);
    const atMarker = events.find((e) => Math.abs(e.timeSec - time) < 0.04);
    setStoppedAtHapticId(video?.paused && atMarker ? atMarker.id : null);
  };

  const skipToNextHaptic = () => {
    const sorted = [...events].sort((a, b) => a.timeSec - b.timeSec);
    const next = sorted.find((e) => e.timeSec > currentTime + 0.02);
    if (!next) return;
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = next.timeSec;
    }
    playedAtRef.current.add(next.id);
    lastVideoTimeRef.current = next.timeSec;
    setCurrentTime(next.timeSec);
    setSelectedId(next.id);
    setStoppedAtHapticId(next.id);
  };

  const skipToPreviousHaptic = () => {
    const sorted = [...events].sort((a, b) => a.timeSec - b.timeSec);
    const prev = [...sorted].reverse().find((e) => e.timeSec < currentTime - 0.02);
    const video = videoRef.current;
    if (!video) return;

    if (!prev) {
      if (currentTime <= 0.02) return;
      video.pause();
      video.currentTime = 0;
      lastVideoTimeRef.current = 0;
      setCurrentTime(0);
      setStoppedAtHapticId(null);
      return;
    }

    video.pause();
    video.currentTime = prev.timeSec;
    playedAtRef.current.delete(prev.id);
    lastVideoTimeRef.current = prev.timeSec;
    setCurrentTime(prev.timeSec);
    setSelectedId(prev.id);
    setStoppedAtHapticId(prev.id);
  };

  const togglePlay = async () => {
    const video = videoRef.current;
    if (!video) return;
    await resumeAudio();
    if (video.paused) void video.play();
    else video.pause();
  };

  const runExport = async () => {
    if (exporting || exportBlocked) return;
    const main = videoRef.current;
    const mainWasPaused = main?.paused ?? true;
    const mainWasMuted = main?.muted ?? false;
    if (main) {
      main.pause();
      main.muted = true;
    }
    setExporting(true);
    setExportProgress(0);
    try {
      const blob = await getVideoBlob(projectId, videoId);
      if (!blob) throw new Error("Video missing from storage.");
      const bundle = await exportHapticBundle(blob, events, projectName, (p) =>
        setExportProgress(p.progress)
      );
      await downloadExportArtifacts(bundle);
      const notes = [...bundle.imageWarnings];
      if (!bundle.pptxBlob) {
        notes.push("PowerPoint file was not created; other downloads succeeded.");
      } else if (bundle.pptxVideoSlideNote) {
        notes.push(bundle.pptxVideoSlideNote);
      }
      if (notes.length > 0) {
        console.warn("Export notes:", notes);
        window.alert(
          `Export finished with ${notes.length} note(s). Downloads: ZIP (video + PNGs), separate .webm, each PNG, and PowerPoint when available.\n\n${notes.join("\n\n")}`
        );
      }
    } catch (e) {
      console.error(e);
      window.alert(
        e instanceof Error ? e.message : "Export failed. Try Chrome or Edge desktop."
      );
    } finally {
      if (main) {
        main.muted = mainWasMuted;
        if (!mainWasPaused) void main.play();
      }
      setExporting(false);
      setExportProgress(0);
    }
  };

  const handleAttachVideo = useCallback(
    async (file: File) => {
      try {
        const { thumbnailDataUrl, durationSec, videoWidth, videoHeight } =
          await captureVideoThumbnail(file);
        await saveVideoBlob(projectId, videoId, file);
        setVideoUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(file);
        });
        setDuration(durationSec);
        setProject((current) => {
          if (!current) return current;
          const next: Project = {
            ...current,
            updatedAt: new Date().toISOString(),
            videos: current.videos.map((v) =>
              v.id === videoId
                ? {
                    ...v,
                    fileName: file.name,
                    durationSec,
                    thumbnailDataUrl,
                    videoWidth,
                    videoHeight,
                  }
                : v
            ),
          };
          const all = loadProjects();
          const idx = all.findIndex((p) => p.id === projectId);
          if (idx >= 0) {
            all[idx] = next;
            persistProjects(all);
          }
          return next;
        });
        hasHydratedRef.current = true;
      } catch (e) {
        console.error(e);
        window.alert(e instanceof Error ? e.message : "Could not load video.");
      }
    },
    [projectId, videoId]
  );

  const addManualAtPlayhead = async () => {
    await resumeAudio();
    const ev = buildAutoEvent(currentTime, 0.2, 0);
    ev.source = "manual";
    ev.category = "impact";
    setEvents((prev) => reassignHapticSequences([...prev, ev]));
    setSelectedId(ev.id);
  };

  return (
    <div className="editor-workspace">
      <AppHeader
        onBack={handleBack}
        backLabel="Home"
        title={projectName}
      />

      <div className="editor-media-column">
        <div
          className="editor-media-hero"
          style={
            videoColumnHeight != null
              ? ({ ["--editor-panel-max-h"]: `${videoColumnHeight}px` } as React.CSSProperties)
              : undefined
          }
        >
        <div className="editor-video-column" ref={videoColumnRef}>
        <VideoStage
        videoRef={videoRef}
        videoUrl={videoUrl}
        storedFrameAspect={storedFrameAspect}
        onVideoDimensions={persistVideoDimensions}
        title={projectName}
        showStageTitle={false}
        duration={duration}
        currentTime={currentTime}
        isPlaying={isPlaying}
        stoppedAtHapticId={stoppedAtHapticId}
        events={events}
        selectedId={selectedId}
        onLoadedMetadata={setDuration}
        onTimeUpdate={() => {
          const v = videoRef.current;
          if (v) tickHaptics(v.currentTime);
        }}
        onSeeked={() => {
          playedAtRef.current.clear();
          const v = videoRef.current;
          if (v) lastVideoTimeRef.current = v.currentTime;
        }}
        onSelect={setSelectedId}
        onSeek={onSeek}
        onMoveEvent={(id, timeSec) => {
          onSeek(timeSec);
          setEvents((prev) =>
            reassignHapticSequences(
              prev.map((e) => (e.id === id ? { ...e, timeSec } : e))
            )
          );
          setSelectedId(id);
        }}
        eventNumbers={eventNumbers}
        emptySlot={
          <VideoDropZone
            variant="editor"
            hasVideo={false}
            onFile={(f) => void handleAttachVideo(f)}
          />
        }
        playerControls={
          <PlaybackDock
            layout="player"
            isPlaying={isPlaying}
            hasVideo={!!videoUrl}
            currentLabel={`${formatTime(currentTime)} / ${formatTime(duration)}`}
            onTogglePlay={() => void togglePlay()}
            onSkipToPreviousHaptic={events.length > 0 ? skipToPreviousHaptic : undefined}
            onSkipToNextHaptic={events.length > 0 ? skipToNextHaptic : undefined}
            canSkipToPreviousHaptic={canSkipToPreviousHaptic}
            canSkipToNextHaptic={canSkipToNextHaptic}
            onSkipBack={() => {}}
            onSkipForward={() => {}}
            onAddHaptic={() => void addManualAtPlayhead()}
            eventCount={events.length}
            exporting={exporting}
            rightSlot={
              <>
                <button
                  type="button"
                  className="video-chrome-action-btn"
                  disabled={!videoUrl}
                  onClick={() => void addManualAtPlayhead()}
                >
                  Add Haptic
                </button>
                <button
                  type="button"
                  className="video-chrome-action-btn video-chrome-action-btn--white"
                  disabled={!videoUrl || analyzing || exporting}
                  onClick={() => void runAnalysis()}
                >
                  {analyzing ? `${Math.round(analyzeProgress * 100)}%` : "Auto Haptic"}
                </button>
              </>
            }
          />
        }
        />
        </div>
        {panelProject && (
          <ProjectDetailPanel
            variant="editor"
            project={panelProject}
            isNew={false}
            onChange={handleProjectChange}
            onSave={handleProjectSave}
            onDelete={() => void handleProjectDelete()}
            onExport={() => void runExport()}
            exporting={exporting}
            exportProgress={exportProgress}
            exportDisabled={exportBlocked}
          />
        )}
        </div>

        {events.length > 0 && (
            <section className="editor-haptics-region" aria-label="Haptic markers">
              <div className="editor-haptic-stack">
            {sortEventsBySequence(events).map((ev) => (
              <CompactHapticEditor
                key={ev.id}
                event={ev}
                hapticNumber={eventNumbers.get(ev.id) ?? 1}
                isSelected={ev.id === selectedId}
                isStoppedAt={ev.id === stoppedAtHapticId}
                onSelect={() => {
                  setSelectedId(ev.id);
                  onSeek(ev.timeSec);
                }}
                onChange={(patch) => {
                  setEvents((prev) =>
                    prev.map((e) => (e.id === ev.id ? { ...e, ...patch } : e))
                  );
                }}
                maxDuration={duration}
                onTimeCommit={(timeSec) => {
                  onSeek(timeSec);
                  setEvents((prev) =>
                    reassignHapticSequences(
                      prev.map((e) => (e.id === ev.id ? { ...e, timeSec } : e))
                    )
                  );
                  setSelectedId(ev.id);
                }}
                onClose={() => {
                  setEvents((prev) =>
                    reassignHapticSequences(prev.filter((e) => e.id !== ev.id))
                  );
                  setSelectedId((id) => (id === ev.id ? null : id));
                  setStoppedAtHapticId((id) => (id === ev.id ? null : id));
                  playedAtRef.current.delete(ev.id);
                }}
              />
            ))}
              </div>
            </section>
        )}
      </div>

    </div>
  );
}