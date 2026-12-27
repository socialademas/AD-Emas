import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ChevronRight,
  Lock,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { loadYouTubeApi } from '../lib/youtube';
import { parseVideoUrl, youtubeThumb } from '../lib/video';
import { assetUrl, formatSeconds } from '../lib/format';

export interface VideoPlayerProps {
  url: string | null | undefined;
  /** Título da aula exibido no pop-up institucional no topo do player. */
  title?: string | null;
  /** Link para a próxima aula exibido na parte inferior do player (substituindo "Mais vídeos" / logo do YouTube). */
  nextLesson?: {
    title: string;
    to: string;
    locked?: boolean;
    lockLabel?: string;
  } | null;
  startSeconds?: number | null;
  endSeconds?: number | null;
  /** Segundos já acumulados anteriormente (vindos do banco). */
  initialWatched?: number;
  /** Limite máximo de segundos contabilizados (tempo útil). */
  maxWatched?: number;
  /** Chamado sempre que o total acumulado muda (em segundos inteiros). */
  onWatchedChange?: (seconds: number) => void;
  /** Duração detectada pelo player. */
  onDuration?: (seconds: number) => void;
  /** Chamado quando o vídeo atinge o fim do intervalo permitido. */
  onReachEnd?: () => void;
}

/** Maior salto entre duas leituras considerado "reprodução normal". Acima disso é seek. */
const MAX_TICK_DELTA = 2.5;

/**
 * Acumulador de tempo efetivamente reproduzido + regras do intervalo [lo, hi].
 */
function useWatchTracker(props: VideoPlayerProps & { onClamp?: (r: 'range' | 'end') => void }) {
  const clipped =
    props.startSeconds != null &&
    props.endSeconds != null &&
    props.endSeconds > props.startSeconds;
  const lo = clipped ? (props.startSeconds as number) : 0;
  const hi = clipped ? (props.endSeconds as number) : Infinity;

  const watchedRef = useRef(props.initialWatched ?? 0);
  const lastEmittedRef = useRef(Math.floor(props.initialWatched ?? 0));
  const lastTimeRef = useRef<number | null>(null);
  const reachedEndRef = useRef(false);

  const cbRef = useRef(props);
  cbRef.current = props;

  // reinicia quando a aula muda
  useEffect(() => {
    watchedRef.current = props.initialWatched ?? 0;
    lastEmittedRef.current = Math.floor(props.initialWatched ?? 0);
    lastTimeRef.current = null;
    reachedEndRef.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.url, lo, hi]);

  // se o valor inicial chegar depois (carregamento assíncrono), usa o maior
  useEffect(() => {
    const init = props.initialWatched ?? 0;
    if (init > watchedRef.current) {
      watchedRef.current = init;
      lastEmittedRef.current = Math.floor(init);
    }
  }, [props.initialWatched]);

  const add = useCallback((delta: number) => {
    const cap = cbRef.current.maxWatched;
    let next = watchedRef.current + delta;
    if (cap != null && cap > 0) next = Math.min(next, cap);
    watchedRef.current = next;
    const whole = Math.floor(next);
    if (whole !== lastEmittedRef.current) {
      lastEmittedRef.current = whole;
      cbRef.current.onWatchedChange?.(whole);
    }
  }, []);

  /** Processa uma leitura de tempo. Retorna a ação de correção necessária. */
  const tick = useCallback(
    (t: number, playing: boolean): 'ok' | 'seek-start' | 'stop-end' => {
      if (t < lo - 0.75) {
        lastTimeRef.current = null;
        cbRef.current.onClamp?.('range');
        return 'seek-start';
      }
      if (t > hi + 0.75) {
        lastTimeRef.current = null;
        cbRef.current.onClamp?.('range');
        return 'stop-end';
      }
      const last = lastTimeRef.current;
      lastTimeRef.current = t;
      if (playing && last != null) {
        const delta = t - last;
        if (delta > 0 && delta < MAX_TICK_DELTA) add(delta);
      }
      if (t >= hi - 0.15) {
        if (!reachedEndRef.current) {
          reachedEndRef.current = true;
          cbRef.current.onReachEnd?.();
        }
        return playing ? 'stop-end' : 'ok';
      }
      reachedEndRef.current = false;
      return 'ok';
    },
    [lo, hi, add],
  );

  const resetLast = useCallback(() => {
    lastTimeRef.current = null;
  }, []);

  return { lo, hi, tick, add, resetLast, cbRef };
}

/* ------------------------------------------------------------------ */

export default function VideoPlayer(props: VideoPlayerProps) {
  const source = useMemo(() => parseVideoUrl(props.url), [props.url]);
  const [clampMessage, setClampMessage] = useState<string | null>(null);
  const clampTimerRef = useRef<number | undefined>(undefined);

  const hasClippedRange =
    props.startSeconds != null && props.endSeconds != null && props.endSeconds > props.startSeconds;

  const notifyClamp = useCallback(
    (reason: 'range' | 'end') => {
      if (!hasClippedRange) return;
      const rangeText = `${formatSeconds(props.startSeconds)} – ${formatSeconds(props.endSeconds)}`;
      setClampMessage(
        reason === 'end'
          ? `Fim do trecho desta aula atingido (${rangeText}).`
          : `Reprodução restrita ao trecho configurado pelo instrutor (${rangeText}).`,
      );
      if (clampTimerRef.current) window.clearTimeout(clampTimerRef.current);
      clampTimerRef.current = window.setTimeout(() => setClampMessage(null), 3500);
    },
    [hasClippedRange, props.startSeconds, props.endSeconds],
  );

  useEffect(() => {
    return () => {
      if (clampTimerRef.current) window.clearTimeout(clampTimerRef.current);
    };
  }, []);

  const engineProps: VideoPlayerProps & { onClamp?: (r: 'range' | 'end') => void } = {
    ...props,
    onClamp: notifyClamp,
    onReachEnd: () => {
      notifyClamp('end');
      props.onReachEnd?.();
    },
  };

  if (source.kind === 'invalid') {
    return (
      <div className="aspect-video w-full rounded-xl border border-dashed border-white/15 bg-navy-950 grid place-items-center text-center p-6">
        <div className="text-slate-300 text-sm">
          <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-amber-400" />
          {props.url ? 'Link de vídeo inválido.' : 'Nenhum vídeo cadastrado para esta aula.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-2xl shadow-black/40 ring-1 ring-white/10">
        {source.kind === 'youtube' && <YouTubeEngine key={source.id} videoId={source.id} {...engineProps} />}
        {source.kind === 'native' && <NativeEngine key={source.src} src={source.src} {...engineProps} />}
        {source.kind === 'vimeo' && (
          <VimeoEngine key={source.id} videoId={source.id} hash={source.hash} {...engineProps} />
        )}
        {source.kind === 'iframe' && <IframeEngine key={source.src} src={source.src} {...engineProps} />}
      </div>
      {clampMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-fade-up flex items-center gap-2 rounded-lg border border-sky-400/35 bg-sky-500/15 px-3 py-2 text-xs font-medium text-sky-100"
        >
          <Lock className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>{clampMessage}</span>
        </div>
      )}
      {hasClippedRange && (
        <p className="flex items-center gap-1.5 text-xs text-slate-300">
          <Lock className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          Trecho da aula: {formatSeconds(props.startSeconds)} – {formatSeconds(props.endSeconds)} (fora deste
          intervalo o vídeo é travado)
        </p>
      )}
      {source.kind === 'iframe' && (
        <p className="flex items-center gap-1.5 text-xs text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          Este provedor não informa o tempo de reprodução; a contagem usa o tempo com a página aberta e visível.
        </p>
      )}
    </div>
  );
}

/* ------------------------- YouTube ------------------------------- */

function YouTubeEngine(props: VideoPlayerProps & { videoId: string; onClamp?: (r: 'range' | 'end') => void }) {
  const { lo, hi, tick, resetLast, cbRef } = useWatchTracker(props);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YT.Player | null>(null);
  const hideTimerRef = useRef<number | undefined>(undefined);
  const topMaskTimerRef = useRef<number | undefined>(undefined);
  const seekingRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [topMaskVisible, setTopMaskVisible] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(lo);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clipped = Number.isFinite(hi) && hi > lo;
  const effectiveEnd = clipped ? hi : duration;
  const effectiveDuration = Math.max(0, effectiveEnd - lo);
  const relativeCurrent = Math.max(0, Math.min(effectiveDuration || 0, currentTime - lo));
  const thumbUrl = useMemo(() => youtubeThumb(props.videoId), [props.videoId]);
  const logoSrc = useMemo(() => assetUrl('/assets/logo-ad-emas.png'), []);

  const bumpControls = useCallback((keepOpen = false) => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    if (!keepOpen) {
      hideTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, 2800);
    }
  }, []);

  const triggerTopMask = useCallback(() => {
    setTopMaskVisible(true);
    if (topMaskTimerRef.current) window.clearTimeout(topMaskTimerRef.current);
    topMaskTimerRef.current = window.setTimeout(() => {
      setTopMaskVisible(false);
    }, 5200);
  }, []);

  const disableCaptions = useCallback((p: YT.Player | null) => {
    if (!p || typeof p.unloadModule !== 'function') return;
    try {
      p.unloadModule('captions');
      p.unloadModule('cc');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const fsEl =
        document.fullscreenElement ??
        (document as Document & { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ??
        null;
      setIsFullscreen(fsEl === wrapperRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
      if (topMaskTimerRef.current) window.clearTimeout(topMaskTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let player: YT.Player | null = null;
    let interval: number | undefined;
    let destroyed = false;
    const container = containerRef.current;
    if (!container) return;

    setReady(false);
    setPlaying(false);
    setBuffering(false);
    setHasStarted(false);
    setEnded(false);
    setCurrentTime(lo);
    setError(null);

    const mount = document.createElement('div');
    mount.className = 'h-full w-full';
    container.appendChild(mount);

    loadYouTubeApi()
      .then((YTApi) => {
        if (destroyed) return;
        player = new YTApi.Player(mount, {
          videoId: props.videoId,
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          playerVars: {
            start: Math.floor(lo),
            ...(Number.isFinite(hi) ? { end: Math.ceil(hi) } : {}),
            controls: 0,
            disablekb: 1,
            fs: 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            iv_load_policy: 3,
            cc_load_policy: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              if (destroyed) return;
              const p = e.target;
              playerRef.current = p;
              disableCaptions(p);
              const iframe = container.querySelector('iframe');
              if (iframe) iframe.setAttribute('tabindex', '-1');
              setReady(true);
              const d = p.getDuration();
              if (d > 0) {
                setDuration(d);
                cbRef.current.onDuration?.(Math.round(d));
              }
              if (typeof p.getVolume === 'function') setVolume(p.getVolume());
              if (typeof p.isMuted === 'function') setMuted(p.isMuted());
            },
            onStateChange: (e) => {
              if (destroyed) return;
              const p = e.target;
              if (e.data === YTApi.PlayerState.PLAYING) {
                setPlaying(true);
                setBuffering(false);
                setHasStarted(true);
                setEnded(false);
                disableCaptions(p);
                triggerTopMask();
                bumpControls(false);
                const d = p.getDuration();
                if (d > 0) {
                  setDuration(d);
                  cbRef.current.onDuration?.(Math.round(d));
                }
                const t = p.getCurrentTime();
                // apertou play estando no fim do trecho → reinicia o trecho
                if (Number.isFinite(hi) && t >= hi - 0.5) {
                  p.seekTo(lo, true);
                  setCurrentTime(lo);
                  resetLast();
                }
              } else if (e.data === YTApi.PlayerState.BUFFERING) {
                setBuffering(true);
              } else if (e.data === YTApi.PlayerState.PAUSED) {
                setPlaying(false);
                setBuffering(false);
                bumpControls(true);
              } else if (e.data === YTApi.PlayerState.ENDED) {
                setPlaying(false);
                setBuffering(false);
                setEnded(true);
                bumpControls(true);
                cbRef.current.onReachEnd?.();
              }
            },
            onError: () => setError('Não foi possível reproduzir este vídeo do YouTube.'),
          },
        });

        interval = window.setInterval(() => {
          if (!player || typeof player.getCurrentTime !== 'function') return;
          const state = player.getPlayerState();
          const isPlaying = state === YTApi.PlayerState.PLAYING;
          const t = player.getCurrentTime();
          const d = player.getDuration();
          if (d > 0) setDuration(d);

          if (!seekingRef.current) {
            setCurrentTime(t);
          }

          // Para vídeos sem recorte, pausa 0.35s antes do final real para impedir a tela de vídeos sugeridos do YouTube
          if (!Number.isFinite(hi) && isPlaying && d > 2 && t >= d - 0.35) {
            tick(d, true);
            player.pauseVideo();
            setPlaying(false);
            setEnded(true);
            bumpControls(true);
            cbRef.current.onReachEnd?.();
            return;
          }

          const action = tick(t, isPlaying);
          if (action === 'seek-start') {
            player.seekTo(lo, true);
            setCurrentTime(lo);
          } else if (action === 'stop-end') {
            if (t > hi + 0.75) {
              player.seekTo(hi, true);
              setCurrentTime(hi);
            }
            player.pauseVideo();
            setPlaying(false);
            setEnded(true);
            bumpControls(true);
          }
        }, 250);
      })
      .catch((err: Error) => setError(err.message));

    return () => {
      destroyed = true;
      playerRef.current = null;
      if (interval) window.clearInterval(interval);
      try {
        player?.destroy();
      } catch {
        /* ignore */
      }
      container.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.videoId, lo, hi]);

  const togglePlay = useCallback(() => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (playing) {
      // Ativa a máscara e a camada de pausa instantaneamente ANTES de pausar o iframe,
      // evitando qualquer flash da logo/título do YouTube no momento da pausa.
      setPlaying(false);
      setTopMaskVisible(true);
      bumpControls(true);
      p.pauseVideo();
      return;
    }
    if (ended || (Number.isFinite(hi) && currentTime >= hi - 0.5) || (!Number.isFinite(hi) && duration > 2 && currentTime >= duration - 0.5)) {
      p.seekTo(lo, true);
      setCurrentTime(lo);
      setEnded(false);
      resetLast();
    }
    p.playVideo();
  }, [ready, playing, ended, hi, lo, currentTime, duration, resetLast, bumpControls]);

  const handleSeek = (relSeconds: number) => {
    const p = playerRef.current;
    if (!p || !ready) return;
    const clampedAbs = Math.max(lo, Math.min(effectiveEnd || lo, lo + relSeconds));
    setCurrentTime(clampedAbs);
    setEnded(false);
    resetLast();
    p.seekTo(clampedAbs, true);
    if (playing) triggerTopMask();
    bumpControls(!playing);
  };

  const toggleMute = () => {
    const p = playerRef.current;
    if (!p || !ready) return;
    if (muted || volume === 0) {
      p.unMute();
      const restored = volume === 0 ? 70 : volume;
      p.setVolume(restored);
      setVolume(restored);
      setMuted(false);
    } else {
      p.mute();
      setMuted(true);
    }
    bumpControls(!playing);
  };

  const handleVolumeChange = (nextVol: number) => {
    const p = playerRef.current;
    if (!p || !ready) return;
    const clamped = Math.max(0, Math.min(100, nextVol));
    setVolume(clamped);
    if (clamped === 0) {
      p.mute();
      setMuted(true);
    } else {
      p.unMute();
      p.setVolume(clamped);
      setMuted(false);
    }
    bumpControls(!playing);
  };

  const toggleFullscreen = async () => {
    const el = wrapperRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    if (!el) return;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
      }
    } catch {
      /* fullscreen bloqueado pelo navegador */
    }
    bumpControls(!playing);
  };

  const progressPct = effectiveDuration > 0 ? Math.min(100, Math.max(0, (relativeCurrent / effectiveDuration) * 100)) : 0;
  const showShieldOverlay = !playing && !buffering;
  const showControlsBar = !playing || controlsVisible || topMaskVisible;

  return (
    <div
      ref={wrapperRef}
      className="group relative h-full w-full select-none overflow-hidden bg-black focus:outline-none"
      tabIndex={0}
      onMouseMove={() => bumpControls(!playing)}
      onMouseLeave={() => {
        if (playing) setControlsVisible(false);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key.toLowerCase() === 'k') {
          e.preventDefault();
          togglePlay();
        } else if (e.key.toLowerCase() === 'm') {
          e.preventDefault();
          toggleMute();
        } else if (e.key.toLowerCase() === 'f') {
          e.preventDefault();
          void toggleFullscreen();
        }
      }}
    >
      {/* Iframe do YouTube totalmente não-clicável (nenhum clique alcança título, logo, compartilhar ou sugeridos) */}
      <div
        ref={containerRef}
        className="pointer-events-none absolute inset-0 [&_iframe]:pointer-events-none [&_iframe]:h-full [&_iframe]:w-full"
      />

      {/* Pop-up institucional temporário no topo (~5.2s ao iniciar/retomar; instantâneo ao pausar) com a logo da igreja e o título da aula */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-2 top-2 z-20 sm:inset-x-3 sm:top-3 ${
          topMaskVisible || !playing
            ? 'translate-y-0 opacity-100 transition-none'
            : '-translate-y-2 opacity-0 transition-[opacity,transform] duration-500 ease-out'
        }`}
      >
        <div className="flex items-center gap-3 rounded-xl border border-sky-400/35 bg-[#07142b]/95 px-3 py-2 shadow-xl shadow-black/60 backdrop-blur-md sm:px-4 sm:py-2.5">
          <img
            src={logoSrc}
            alt=""
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-sky-400/40 sm:h-10 sm:w-10"
          />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-[#00B8FF]">
              Assembleia de Deus — Emas - PB
            </p>
            <p className="mt-0.5 truncate text-xs font-bold text-white sm:text-sm">
              {props.title?.trim() || 'Aula em reprodução'}
            </p>
          </div>
          <span className="hidden shrink-0 items-center gap-1.5 rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-sky-200 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#00B8FF]" />
            Portal do Aluno
          </span>
        </div>
      </div>

      {/* Camada protetora sobre toda a área de vídeo: bloqueia cliques no YouTube e alterna Play/Pause */}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pausar vídeo' : ended ? 'Assistir novamente' : 'Reproduzir vídeo'}
        className={`absolute inset-0 z-10 flex items-center justify-center focus:outline-none ${
          showShieldOverlay
            ? hasStarted && !ended
              ? 'bg-[#07142b]/88 backdrop-blur-sm transition-none'
              : 'bg-[#07142b]/95 transition-none'
            : 'bg-transparent transition-opacity duration-200'
        }`}
      >
        {/* Capa limpa antes do primeiro play ou ao finalizar (oculta título, logo vermelho e vídeos sugeridos do YouTube) */}
        {(!hasStarted || ended) && !buffering && (
          <img
            src={thumbUrl}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
          />
        )}

        {showShieldOverlay && (
          <span className="relative flex flex-col items-center gap-2">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-sky-400 text-navy-950 shadow-2xl shadow-sky-500/40 transition-transform duration-150 hover:scale-105 active:scale-95 sm:h-[72px] sm:w-[72px]">
              {ended ? <RotateCcw className="h-7 w-7" /> : <Play className="ml-1 h-7 w-7 fill-current" />}
            </span>
            {ended && (
              <span className="rounded-full bg-navy-950/85 px-3 py-1 text-xs font-semibold text-white ring-1 ring-white/15">
                Aula finalizada · Assistir novamente
              </span>
            )}
          </span>
        )}
      </button>

      {/* Barra de controles essenciais (100% opaca em azul-marinho para cobrir totalmente o rodapé do YouTube: link, "Mais vídeos" e logo YouTube) */}
      <div
        className={`absolute inset-x-0 bottom-0 z-20 border-t border-white/10 bg-[#07142b] px-3 pb-2.5 pt-2 sm:px-4 sm:pb-3 ${
          showControlsBar ? 'opacity-100 transition-none' : 'pointer-events-none opacity-0 transition-opacity duration-500'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra de progresso (respeita o recorte [startSeconds, endSeconds]) */}
        <div className="mb-1.5 flex items-center">
          <div className="relative flex h-4 w-full items-center">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-[#00B8FF]" style={{ width: `${progressPct}%` }} />
            </div>
            <input
              type="range"
              min={0}
              max={effectiveDuration > 0 ? effectiveDuration : 100}
              step={0.5}
              value={effectiveDuration > 0 ? relativeCurrent : 0}
              disabled={!ready || effectiveDuration <= 0}
              aria-label="Progresso do vídeo"
              onMouseDown={() => {
                seekingRef.current = true;
              }}
              onMouseUp={() => {
                seekingRef.current = false;
              }}
              onTouchStart={() => {
                seekingRef.current = true;
              }}
              onTouchEnd={() => {
                seekingRef.current = false;
              }}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Play / Pause */}
            <button
              type="button"
              onClick={togglePlay}
              disabled={!ready}
              aria-label={playing ? 'Pausar' : 'Reproduzir'}
              className="grid h-9 w-9 place-items-center rounded-lg text-white transition-colors hover:bg-white/15 disabled:opacity-50"
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
            </button>

            {/* Volume / Mudo */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                disabled={!ready}
                aria-label={muted || volume === 0 ? 'Ativar som' : 'Silenciar'}
                className="grid h-9 w-9 place-items-center rounded-lg text-white transition-colors hover:bg-white/15 disabled:opacity-50"
              >
                {muted || volume === 0 ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                disabled={!ready}
                aria-label="Volume"
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="hidden h-1.5 w-20 cursor-pointer accent-[#00B8FF] sm:block"
              />
            </div>

            {/* Tempo */}
            <span className="ml-1 text-xs font-medium tabular-nums text-slate-200">
              {formatSeconds(relativeCurrent)} / {formatSeconds(effectiveDuration)}
            </span>
          </div>

          {/* Direita: Link para Próxima aula (no lugar de "Mais vídeos" e logo YouTube) + Tela cheia */}
          <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
            {props.nextLesson ? (
              props.nextLesson.locked ? (
                <span
                  title={props.nextLesson.lockLabel || 'Próxima aula bloqueada'}
                  className="inline-flex max-w-[160px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 sm:max-w-[260px]"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate">Próxima: {props.nextLesson.title}</span>
                </span>
              ) : (
                <Link
                  to={props.nextLesson.to}
                  title={`Ir para próxima aula: ${props.nextLesson.title}`}
                  className="inline-flex max-w-[175px] items-center gap-1.5 rounded-lg bg-[#00B8FF] px-2.5 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-300 sm:max-w-[280px] sm:px-3"
                >
                  <SkipForward className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Próxima: {props.nextLesson.title}</span>
                  <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 sm:inline" />
                </Link>
              )
            ) : (
              <span className="hidden rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-200 sm:inline-flex">
                AD Emas • Última aula
              </span>
            )}

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-white transition-colors hover:bg-white/15"
            >
              {isFullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorOverlay message={error} />}
    </div>
  );
}

/* ------------------------- <video> nativo ------------------------- */

function NativeEngine(props: VideoPlayerProps & { src: string; onClamp?: (r: 'range' | 'end') => void }) {
  const { lo, hi, tick, resetLast, cbRef } = useWatchTracker(props);
  const ref = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);

  const enforce = (v: HTMLVideoElement) => {
    const action = tick(v.currentTime, !v.paused && !v.ended);
    if (action === 'seek-start') v.currentTime = lo;
    else if (action === 'stop-end') {
      if (v.currentTime > hi + 0.75) v.currentTime = hi;
      v.pause();
    }
  };

  return (
    <>
      <video
        ref={ref}
        src={props.src}
        controls
        playsInline
        controlsList="nodownload"
        className="absolute inset-0 h-full w-full bg-black"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.duration && Number.isFinite(v.duration)) cbRef.current.onDuration?.(Math.round(v.duration));
          if (lo > 0) v.currentTime = lo;
        }}
        onTimeUpdate={(e) => enforce(e.currentTarget)}
        onSeeking={(e) => {
          resetLast();
          const v = e.currentTarget;
          if (v.currentTime < lo - 0.5) {
            v.currentTime = lo;
            cbRef.current.onClamp?.('range');
          } else if (v.currentTime > hi + 0.5) {
            v.currentTime = hi;
            v.pause();
            cbRef.current.onClamp?.('range');
          }
        }}
        onPlay={(e) => {
          const v = e.currentTarget;
          resetLast();
          if (Number.isFinite(hi) && v.currentTime >= hi - 0.5) v.currentTime = lo;
        }}
        onError={() => setError('Não foi possível carregar este arquivo de vídeo.')}
      />
      {error && <ErrorOverlay message={error} />}
    </>
  );
}

/* ------------------------- Vimeo (postMessage API) ---------------- */

function VimeoEngine(props: VideoPlayerProps & { videoId: string; hash?: string; onClamp?: (r: 'range' | 'end') => void }) {
  const { lo, hi, tick, resetLast, cbRef } = useWatchTracker(props);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playingRef = useRef(false);

  const src = useMemo(() => {
    const params = new URLSearchParams({ api: '1', dnt: '1', title: '0', byline: '0', portrait: '0' });
    if (props.hash) params.set('h', props.hash);
    return `https://player.vimeo.com/video/${props.videoId}?${params.toString()}${lo > 0 ? `#t=${Math.floor(lo)}s` : ''}`;
  }, [props.videoId, props.hash, lo]);

  useEffect(() => {
    const post = (method: string, value?: unknown) => {
      iframeRef.current?.contentWindow?.postMessage(JSON.stringify({ method, value }), 'https://player.vimeo.com');
    };

    const onMessage = (event: MessageEvent) => {
      if (!/^https:\/\/player\.vimeo\.com$/.test(event.origin)) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      let data: { event?: string; data?: { seconds?: number; duration?: number } };
      try {
        data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      switch (data.event) {
        case 'ready':
          ['timeupdate', 'play', 'pause', 'ended', 'seeked'].forEach((ev) => post('addEventListener', ev));
          if (lo > 0) post('setCurrentTime', lo);
          break;
        case 'play':
          playingRef.current = true;
          resetLast();
          break;
        case 'pause':
        case 'ended':
          playingRef.current = false;
          break;
        case 'seeked':
          resetLast();
          break;
        case 'timeupdate': {
          const t = data.data?.seconds ?? 0;
          const d = data.data?.duration;
          if (d && d > 0) cbRef.current.onDuration?.(Math.round(d));
          if (playingRef.current && Number.isFinite(hi) && t >= hi + 0.75) {
            post('setCurrentTime', hi);
            post('pause');
            resetLast();
            cbRef.current.onClamp?.('range');
            break;
          }
          const action = tick(t, playingRef.current);
          if (action === 'seek-start') post('setCurrentTime', lo);
          else if (action === 'stop-end') post('pause');
          break;
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lo, hi]);

  return (
    <iframe
      ref={iframeRef}
      src={src}
      className="absolute inset-0 h-full w-full"
      allow="autoplay; fullscreen; picture-in-picture"
      allowFullScreen
      title="Vídeo da aula"
    />
  );
}

/* ------------------------- iframe genérico ------------------------- */

function IframeEngine(props: VideoPlayerProps & { src: string; onClamp?: (r: 'range' | 'end') => void }) {
  const { add, cbRef } = useWatchTracker(props);

  useEffect(() => {
    if (!cbRef.current.onWatchedChange) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') add(1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [add, cbRef]);

  return (
    <iframe
      src={props.src}
      className="absolute inset-0 h-full w-full"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
      allowFullScreen
      title="Vídeo da aula"
    />
  );
}

function ErrorOverlay({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 grid place-items-center bg-navy-950/90 p-6 text-center text-sm text-slate-300">
      <div>
        <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-amber-400" />
        {message}
      </div>
    </div>
  );
}
