import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "../components/AppHeader";
import { CompactHapticEditor } from "../components/CompactHapticEditor";
import { ProjectDetailPanel } from "../components/ProjectDetailPanel";
import { PlaybackDock } from "../components/PlaybackDock";
import { VideoStage } from "../components/VideoStage";
import {
  deleteProjectVideos,
  getVideoBlob,
  loadProjects,
  persistProjects,
} from "../lib/projectDb";
import { resumeAudio } from "../lib/hapticAudio";
import { buildAutoEvent } from "../lib/hapticDefaults";
import { resetPlayedIfAtStart, syncHapticsOnTime } from "../lib/hapticPlayback";
import { detectKeyMoments } from "../lib/videoAnalysis";
import {
  downloadBlob,
  exportVideoWithHapticOverlays,
  safeExportFilename,
} from "../lib/videoExport";
import type { Project } from "../types/project";
import type { HapticEvent } from "../types/haptic";
import {
  DEFAULT_DETECTION,
  buildEventNumberMap,
  nextHapticSequence,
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
  const [project, setProject] = useState<Project | null>(null);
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

  const canSkipToPreviousHaptic = useMemo(() => {
    if (events.length === 0) return false;
    const hasPrevMarker = events.some((e) => e.timeSec < currentTime - 0.02);
    return hasPrevMarker || currentTime > 0.02;
  }, [events, currentTime]);

  const canSkipToNextHaptic = useMemo(() => {
    if (events.length === 0) return false;
    return events.some((e) => e.timeSec > currentTime + 0.02);
  }, [events, currentTime]);

  const projectName = project?.name.trim() || "Untitled project";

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
      const project = projects.find((p) => p.id === projectId);
      const video = project?.videos.find((v) => v.id === videoId);
      if (!project || !video) return;
      const blob = await getVideoBlob(projectId, videoId);
      if (cancelled || !blob) return;
      const url = URL.createObjectURL(blob);
      setVideoUrl(url);
      setProject({ ...project });
      setEvents(video.haptics.map(normalizeHapticPattern));
      setDuration(video.durationSec);
      hasHydratedRef.current = true;
    })();
    return () => {
      cancelled = true;
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, videoId]);

  useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (!duration && events.length === 0) return;
    persistHaptics(events, duration);
  }, [events, duration, persistHaptics]);

  useEffect(() => {
    const el = videoColumnRef.current;
    if (!el) return;
    const sync = () => setVideoColumnHeight(el.getBoundingClientRect().height);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [videoUrl, duration, events.length]);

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
      const numbered = [...detected]
        .sort((a, b) => a.timeSec - b.timeSec)
        .map((e, i) =>
          normalizeHapticPattern({
            ...e,
            sequence: i + 1,
            label: `Haptic ${i + 1}`,
          })
        );
      setEvents(numbered);
      if (numbered[0]) setSelectedId(numbered[0].id);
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
    if (exporting || analyzing) return;
    const main = videoRef.current;
    if (main) main.pause();
    setExporting(true);
    setExportProgress(0);
    try {
      const blob = await getVideoBlob(projectId, videoId);
      if (!blob) throw new Error("Video missing from storage.");
      const out = await exportVideoWithHapticOverlays(
        blob,
        events,
        eventNumbers,
        (p) => setExportProgress(p.progress)
      );
      downloadBlob(out, safeExportFilename(projectName));
    } catch (e) {
      console.error(e);
      window.alert(
        e instanceof Error ? e.message : "Export failed. Try Chrome or Edge desktop."
      );
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  };

  const addManualAtPlayhead = async () => {
    await resumeAudio();
    const sequence = nextHapticSequence(events);
    const ev = buildAutoEvent(currentTime, 0.2, sequence - 1);
    ev.source = "manual";
    ev.sequence = sequence;
    ev.label = `Haptic ${sequence}`;
    ev.category = "impact";
    setEvents((prev) => [...prev, ev].sort((a, b) => a.timeSec - b.timeSec));
    setSelectedId(ev.id);
  };

  return (
    <div className="editor-workspace">
      <AppHeader
        onBack={handleBack}
        backLabel="Home"
        title={projectName || "Untitled project"}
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
        title={projectName || "Untitled project"}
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
            [...prev.map((e) => (e.id === id ? { ...e, timeSec } : e))].sort(
              (a, b) => a.timeSec - b.timeSec
            )
          );
          setSelectedId(id);
        }}
        eventNumbers={eventNumbers}
        emptySlot={<p className="meet-muted">Video missing from storage.</p>}
        playerControls={
          <PlaybackDock
            layout="player"
            isPlaying={isPlaying}
            hasVideo={!!videoUrl}
            currentLabel={`${formatTime(currentTime)} / ${formatTime(duration)}`}
            projectTitle={projectName || "Untitled project"}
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
              <button
                type="button"
                className="video-chrome-action-btn"
                disabled={!videoUrl || analyzing || exporting}
                onClick={() => void runAnalysis()}
              >
                {analyzing ? `${Math.round(analyzeProgress * 100)}%` : "Auto Haptic"}
              </button>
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
            exportDisabled={!videoUrl || analyzing}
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