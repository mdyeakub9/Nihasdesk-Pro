import { cn } from '@nihasdesk/ui';
import { Download, Mic, Pause, Play, VolumeX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';

const barCount = 28;
const speeds = [1, 1.5, 2] as const;
/** Seconds an arrow key moves. */
const step = 5;

/** The voice note that is playing, so starting another one pauses it. */
let playingNow: HTMLAudioElement | null = null;

/**
 * Bar heights (0.25–1) from the file's id: the same pattern every time. Decoration only, not the
 * real shape of the sound, which would need the whole file downloaded first.
 */
function barHeights(seed: string): number[] {
  let hash = 2166136261;
  for (const char of seed) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 16777619) >>> 0;
  return Array.from({ length: barCount }, (_, index) => {
    hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
    const noise = (hash % 1000) / 1000;
    const swell = 0.5 + 0.5 * Math.sin(index / 2.4);
    return 0.25 + 0.75 * (0.6 * noise + 0.4 * swell);
  });
}

/** 74.3 → "1:14". */
function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/**
 * A customer's voice note (design: round brand button, bars that fill as it plays). Play / Pause,
 * the bars as a slider (click, drag, arrow keys ±5 s, Home / End), the time and a speed chip
 * (1× → 1.5× → 2×). Only one voice note plays at a time. If the file can't play, it says so and
 * offers the download. The transcription follows with Issue #85.
 */
export function VoiceNote({ id, url }: { id: string; url: string }) {
  const { t } = useTranslation();
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [speed, setSpeed] = useState<(typeof speeds)[number]>(1);
  const [failed, setFailed] = useState(false);
  const bars = useMemo(() => barHeights(id), [id]);

  // Follow the playhead smoothly while playing ("timeupdate" fires only about four times a second).
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      if (audio.current) setTime(audio.current.currentTime);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  // Stop when the message leaves the screen (another conversation, for example).
  useEffect(() => {
    const element = audio.current;
    return () => {
      if (element && !element.paused) element.pause();
      if (playingNow === element) playingNow = null;
    };
  }, []);

  function readDuration() {
    const value = audio.current?.duration;
    // Some recordings report Infinity until they have played once.
    setDuration(value !== undefined && Number.isFinite(value) && value > 0 ? value : null);
  }

  function toggle() {
    const element = audio.current;
    if (!element) return;
    if (!element.paused) {
      element.pause();
      return;
    }
    element.playbackRate = speed;
    // A refused play (autoplay rules, a quick second click) just leaves it paused.
    void element.play()?.catch(() => setPlaying(false));
  }

  function seek(seconds: number) {
    const element = audio.current;
    if (!element || duration === null) return;
    const next = Math.min(Math.max(seconds, 0), duration);
    element.currentTime = next;
    setTime(next);
  }

  function seekToPointer(event: PointerEvent<HTMLDivElement>) {
    if (duration === null) return;
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    seek(((event.clientX - box.left) / box.width) * duration);
  }

  function onSliderKey(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = {
      ArrowLeft: time - step,
      ArrowDown: time - step,
      ArrowRight: time + step,
      ArrowUp: time + step,
      Home: 0,
      End: duration ?? 0,
    };
    const target = moves[event.key];
    if (target === undefined || duration === null) return;
    event.preventDefault();
    seek(target);
  }

  function nextSpeed() {
    const next = speeds[(speeds.indexOf(speed) + 1) % speeds.length] ?? 1;
    setSpeed(next);
    if (audio.current) audio.current.playbackRate = next;
  }

  if (failed) {
    return (
      <div className="flex w-72 max-w-full items-center gap-2.5 py-0.5 pr-2 pl-0.5">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-border text-muted-foreground"
        >
          <VolumeX className="size-4" />
        </span>
        <p className="min-w-0 flex-1 text-sm text-secondary-foreground">{t('media.voice.failed')}</p>
        <a
          href={url}
          download
          rel="noopener noreferrer"
          aria-label={t('media.download', { name: t('media.kind.audio') })}
          className="inline-flex shrink-0 items-center gap-1 rounded-sm text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Download aria-hidden="true" className="size-3.5" />
          {t('media.voice.download')}
        </a>
      </div>
    );
  }

  const progress = duration ? Math.min(time / duration, 1) : 0;
  const started = playing || time > 0;
  const speedLabel = `${speed}×`;

  return (
    <div
      role="group"
      aria-label={t('media.kind.audio')}
      className="flex w-72 max-w-full items-center gap-2.5 py-0.5 pr-2 pl-0.5"
    >
      <audio
        ref={audio}
        src={url}
        preload="metadata"
        onLoadedMetadata={readDuration}
        onDurationChange={readDuration}
        // Also while the tab is in the background, where animation frames stop.
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onPlay={(event) => {
          if (playingNow && playingNow !== event.currentTarget) playingNow.pause();
          playingNow = event.currentTarget;
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onEnded={(event) => {
          event.currentTarget.currentTime = 0;
          setTime(0);
          setPlaying(false);
          readDuration();
        }}
        onError={() => setFailed(true)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={t(playing ? 'media.voice.pause' : 'media.voice.play')}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {playing ? (
          <Pause aria-hidden="true" className="size-4 fill-current" />
        ) : (
          <Play aria-hidden="true" className="ml-0.5 size-4 fill-current" />
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div
          role="slider"
          tabIndex={duration === null ? -1 : 0}
          aria-label={t('media.voice.position')}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration ?? 0)}
          aria-valuenow={Math.round(time)}
          aria-valuetext={
            duration === null
              ? clock(time)
              : t('media.voice.positionText', { current: clock(time), total: clock(duration) })
          }
          aria-disabled={duration === null || undefined}
          onKeyDown={onSliderKey}
          onPointerDown={(event) => {
            if (duration === null) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            seekToPointer(event);
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) seekToPointer(event);
          }}
          className={cn(
            'flex h-6 touch-none items-center justify-between gap-px rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            duration !== null && 'cursor-pointer',
          )}
        >
          {bars.map((height, index) => (
            <span
              key={index}
              aria-hidden="true"
              style={{ height: `${Math.round(height * 100)}%` }}
              className={cn(
                'w-0.75 shrink-0 rounded-full transition-colors',
                (index + 0.5) / barCount <= progress ? 'bg-primary' : 'bg-muted-foreground/35',
              )}
            />
          ))}
        </div>
        <p className="flex items-center justify-between text-2xs text-muted-foreground tabular-nums">
          <span className={cn(started && 'font-semibold text-selected-foreground')}>
            {started && duration !== null
              ? `${clock(time)} / ${clock(duration)}`
              : clock(started ? time : (duration ?? 0))}
          </span>
          <Mic aria-hidden="true" className="size-3" />
        </p>
      </div>
      <button
        type="button"
        onClick={nextSpeed}
        aria-label={t('media.voice.speed', { speed: speedLabel })}
        className={cn(
          'h-6 shrink-0 rounded-full border px-2 text-2xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          speed === 1
            ? 'bg-surface text-secondary-foreground hover:bg-subtle'
            : 'border-brand-soft-border bg-selected text-selected-foreground',
        )}
      >
        {speedLabel}
      </button>
    </div>
  );
}
