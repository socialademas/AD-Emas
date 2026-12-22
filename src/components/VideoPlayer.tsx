import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import { loadYouTubeApi } from '../lib/youtube';
import { parseVideoUrl } from '../lib/video';
import { formatSeconds } from '../lib/format';

export interface VideoPlayerProps {
  url: string | null | undefined;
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let player: YT.Player | null = null;
    let interval: number | undefined;
    let destroyed = false;
    const container = containerRef.current;
    if (!container) return;

    const mount = document.createElement('div');
    mount.className = 'h-full w-full';
    container.appendChild(mount);

    loadYouTubeApi()
      .then((YTApi) => {
        if (destroyed) return;
        player = new YTApi.Player(mount, {
          videoId: props.videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            start: Math.floor(lo),
            ...(Number.isFinite(hi) ? { end: Math.ceil(hi) } : {}),
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            iv_load_policy: 3,
            origin: window.location.origin,
          },
          events: {
            onReady: (e) => {
              const d = e.target.getDuration();
              if (d > 0) cbRef.current.onDuration?.(Math.round(d));
            },
            onStateChange: (e) => {
              const p = e.target;
              if (e.data === YTApi.PlayerState.PLAYING) {
                const d = p.getDuration();
                if (d > 0) cbRef.current.onDuration?.(Math.round(d));
                const t = p.getCurrentTime();
                // apertou play estando no fim do trecho → reinicia o trecho
                if (Number.isFinite(hi) && t >= hi - 0.5) {
                  p.seekTo(lo, true);
                  resetLast();
                }
              }
              if (e.data === YTApi.PlayerState.ENDED && Number.isFinite(hi)) {
                cbRef.current.onReachEnd?.();
              }
            },
            onError: () => setError('Não foi possível reproduzir este vídeo do YouTube.'),
          },
        });

        interval = window.setInterval(() => {
          if (!player || typeof player.getCurrentTime !== 'function') return;
          const state = player.getPlayerState();
          const playing = state === YTApi.PlayerState.PLAYING;
          const action = tick(player.getCurrentTime(), playing);
          if (action === 'seek-start') {
            player.seekTo(lo, true);
          } else if (action === 'stop-end') {
            if (player.getCurrentTime() > hi + 0.75) player.seekTo(hi, true);
            player.pauseVideo();
          }
        }, 250);
      })
      .catch((err: Error) => setError(err.message));

    return () => {
      destroyed = true;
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

  return (
    <>
      <div ref={containerRef} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
      {error && <ErrorOverlay message={error} />}
    </>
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
