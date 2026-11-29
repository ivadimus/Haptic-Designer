import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "../components/AppHeader";
import { CompactHapticEditor } from "../components/CompactHapticEditor";
import { PlaybackDock } from "../components/PlaybackDock";
import { VideoStage } from "../components/VideoStage";
import { getVideoBlob, loadProjects, persistProjects } from "../lib/projectDb";
import { resumeAudio } from "../lib/hapticAudio";
import { buildAutoEvent } from "../lib/hapticDefaults";
import { resetPlayedIfAtStart, syncHapticsOnTime } from "../lib/hapticPlayback";
import { detectKeyMoments } from "../lib/videoAnalysis";
import {
  downloadBlob,
  exportVideoWithHapticOverlays,
  safeExportFilename,
} from "../lib/videoExport";
import type { HapticEvent } from "../types/haptic";
import {
  DEFAULT_DETECTION,
  buildEventNumberMap,
  nextHapticSequence,
  normalizeHapticPattern,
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
  const [projectName, setProjectName] = useState("");
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [events, setEvents] = useState<HapticEvent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const playedAtRef = useRef<Set<string>>(new Set());
  const lastVideoTimeRef = useRef(0);
  const rafRef = useRef(0);
  const hasHydratedRef = useRef(false);
  const eventsRef = useRef(events);
  const durationRef = useRef(duration);

  eventsRef.current = events;
  durationRef.current = duration;

  const eventNumbers = useMemo(() => buildEventNumberMap(events), [events]);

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
      setProjectName(project.name.trim() || "Untitled project");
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
      syncHapticsOnTime(lastVideoTimeRef.current, t, events, playedAtRef.current);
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
  };

  const skipMarker = (dir: -1 | 1) => {
    const sorted = [...events].sort((a, b) => a.timeSec - b.timeSec);
    if (!sorted.length) return;
    const target =
      dir === 1
        ? sorted.find((e) => e.timeSec > currentTime + 0.05)
        : [...sorted].reverse().find((e) => e.timeSec < currentTime - 0.05);
    if (target) {
      onSeek(target.timeSec);
      setSelectedId(target.id);
    }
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
        rightSlot={
          <button
            type="button"
            className="dock-text-btn frame-header-export"
            disabled={!videoUrl || exporting || analyzing}
            onClick={() => void runExport()}
          >
            {exporting ? `${Math.round(exportProgress * 100)}%` : "Export"}
          </button>
        }
      />

      <div className="editor-media-column">
        <div className="editor-media-hero">
        <VideoStage
        videoRef={videoRef}
        videoUrl={videoUrl}
        title={projectName || "Untitled project"}
        duration={duration}
        currentTime={currentTime}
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
        />

        <PlaybackDock
          isPlaying={isPlaying}
          hasVideo={!!videoUrl}
          currentLabel={`${formatTime(currentTime)} / ${formatTime(duration)}`}
          onTogglePlay={() => void togglePlay()}
          onSkipBack={() => skipMarker(-1)}
          onSkipForward={() => skipMarker(1)}
          onAddHaptic={() => void addManualAtPlayhead()}
          eventCount={events.length}
          onDetect={() => void runAnalysis()}
          analyzing={analyzing}
          detectLabel={analyzing ? `${Math.round(analyzeProgress * 100)}%` : "Detect"}
          exporting={exporting}
        />
        </div>

        {events.length > 0 && (
          <>
            <div className="editor-haptic-divider" role="presentation" aria-hidden />
            <section className="editor-haptics-region" aria-label="Haptic markers">
              <div className="editor-haptic-stack">
            {sortEventsBySequence(events).map((ev) => (
              <CompactHapticEditor
                key={ev.id}
                event={ev}
                hapticNumber={eventNumbers.get(ev.id) ?? 1}
                isSelected={ev.id === selectedId}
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
                  setEvents((prev) => prev.filter((e) => e.id !== ev.id));
                  setSelectedId((id) => (id === ev.id ? null : id));
                  playedAtRef.current.delete(ev.id);
                }}
              />
            ))}
              </div>
            </section>
          </>
        )}
      </div>

    </div>
  );
}