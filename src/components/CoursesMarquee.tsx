import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Clock, Pause, Play } from 'lucide-react';
import type { Course } from '../types/database';
import { HiddenBadge } from './Badges';

interface CoursesMarqueeProps {
  courses: Course[];
  loading: boolean;
}

const SPEED_PX_PER_SEC = 42;
const MANUAL_STEP_PX = 340;

function courseWorkload(course: Course): string {
  const title = course.title.toLowerCase();
  if (title.includes('inform')) return '40h';
  return '30h';
}

export default function CoursesMarquee({ courses, loading }: CoursesMarqueeProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const halfWidthRef = useRef(0);
  const offsetRef = useRef(0);
  const targetNudgeRef = useRef(0);
  const pausedRef = useRef(false);
  const reducedMotionRef = useRef(false);

  const [isPaused, setIsPaused] = useState(false);

  // Duplica visualmente os cursos quando há poucos cadastrados para manter a trilha preenchida sem espaços vazios
  const baseItems = useMemo(() => {
    if (courses.length === 0) return [];
    const repeatCount = Math.max(1, Math.ceil(6 / courses.length));
    const list: { course: Course; key: string }[] = [];
    for (let r = 0; r < repeatCount; r++) {
      for (const c of courses) {
        list.push({ course: c, key: `${r}-${c.id}` });
      }
    }
    return list;
  }, [courses]);

  // Duas metades idênticas garantem o loop infinito contínuo (wrap em halfWidth)
  const loopItems = useMemo(
    () => [
      ...baseItems.map((item) => ({ ...item, loopKey: `a-${item.key}` })),
      ...baseItems.map((item) => ({ ...item, loopKey: `b-${item.key}` })),
    ],
    [baseItems],
  );

  const updatePause = (paused: boolean) => {
    pausedRef.current = paused;
    setIsPaused(paused);
  };

  useEffect(() => {
    if (loopItems.length === 0) return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onMqChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener?.('change', onMqChange);

    const measure = () => {
      if (!trackRef.current) return;
      halfWidthRef.current = trackRef.current.scrollWidth / 2;
    };
    measure();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && trackRef.current) ro.observe(trackRef.current);

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const half = halfWidthRef.current;
      if (half > 0 && trackRef.current) {
        if (!pausedRef.current && !reducedMotionRef.current) {
          offsetRef.current += SPEED_PX_PER_SEC * dt;
        }

        // Suaviza o deslocamento manual dos botões < e >
        if (Math.abs(targetNudgeRef.current) > 0.25) {
          const step = targetNudgeRef.current * Math.min(1, dt * 10);
          offsetRef.current += step;
          targetNudgeRef.current -= step;
        } else if (targetNudgeRef.current !== 0) {
          offsetRef.current += targetNudgeRef.current;
          targetNudgeRef.current = 0;
        }

        // Wrap infinito sem salto visual
        if (offsetRef.current >= half) offsetRef.current -= half;
        if (offsetRef.current < 0) offsetRef.current += half;

        trackRef.current.style.transform = `translate3d(-${offsetRef.current.toFixed(2)}px, 0, 0)`;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      mq.removeEventListener?.('change', onMqChange);
    };
  }, [loopItems.length]);

  const nudge = (delta: number) => {
    targetNudgeRef.current += delta;
  };

  return (
    <section id="cursos" className="relative mx-auto max-w-6xl px-4 py-12 sm:py-16">
      {/* Cabeçalho da seção */}
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Cursos Disponíveis</h2>
          <p className="mt-1 text-sm text-slate-400">Rolagem contínua • Clique em um curso para ver detalhes</p>
        </div>

        <div className="flex items-center justify-between gap-3 sm:justify-end">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
            {isPaused ? (
              <>
                <Play className="h-3.5 w-3.5 text-[#00B8FF]" /> Pausado
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-slate-400" /> Pausar ao passar o mouse
              </>
            )}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => nudge(-MANUAL_STEP_PX)}
              aria-label="Voltar cursos"
              className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-slate-900/70 text-slate-200 backdrop-blur-md transition-colors hover:border-[#00B8FF]/60 hover:text-[#00B8FF] active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => nudge(MANUAL_STEP_PX)}
              aria-label="Avançar cursos"
              className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-slate-900/70 text-slate-200 backdrop-blur-md transition-colors hover:border-[#00B8FF]/60 hover:text-[#00B8FF] active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Conteúdo do carrossel */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Carregando cursos disponíveis">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-2xl border border-white/10 bg-slate-900/60 p-5"
            >
              <div className="h-5 w-28 rounded-full bg-white/10" />
              <div className="mt-3 h-5 w-2/3 rounded bg-white/10" />
              <div className="mt-2 h-4 w-full rounded bg-white/10" />
            </div>
          ))}
        </div>
      ) : courses.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-10 text-center backdrop-blur-md">
          <BookOpen className="mx-auto h-8 w-8 text-[#00B8FF]/70" />
          <p className="mt-3 font-semibold text-white">Novos cursos em preparação</p>
          <p className="mt-1 text-sm text-slate-400">
            Os cursos da Assembleia de Deus — Emas - PB serão publicados aqui em breve.
          </p>
        </div>
      ) : (
        <div
          className="marquee-fade-mask relative overflow-hidden py-2"
          onMouseEnter={() => updatePause(true)}
          onMouseLeave={() => updatePause(false)}
          onFocusCapture={() => updatePause(true)}
          onBlurCapture={() => updatePause(false)}
          onTouchStart={() => updatePause(true)}
          onTouchEnd={() => updatePause(false)}
          onTouchCancel={() => updatePause(false)}
        >
          <div ref={trackRef} className="flex w-max gap-4 will-change-transform">
            {loopItems.map(({ course, loopKey }) => {
              const isOpen = !course.is_hidden;
              return (
                <Link
                  key={loopKey}
                  to={`/curso/${course.id}`}
                  className="group flex w-[290px] shrink-0 flex-col justify-between rounded-2xl border border-white/10 bg-slate-900/70 p-5 backdrop-blur-md transition-[border-color,background-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-[#00B8FF]/60 hover:bg-slate-900/90 hover:shadow-xl hover:shadow-[#00B8FF]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00B8FF] sm:w-[340px]"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {isOpen ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00B8FF]/35 bg-[#00B8FF]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#38bdf8]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#00B8FF]" />
                          Inscrições Abertas
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                          Em breve
                        </span>
                      )}
                      {course.is_hidden && <HiddenBadge />}
                    </div>

                    <h3 className="mt-3 truncate text-lg font-bold text-white transition-colors group-hover:text-[#00B8FF]">
                      {course.title}
                    </h3>

                    <p className="mt-1 truncate text-sm text-slate-300">
                      {course.description || 'Capacitação prática e gratuita para a comunidade.'}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                      <Clock className="h-3.5 w-3.5 text-[#00B8FF]" />
                      {courseWorkload(course)}
                      {course.instructor_name && (
                        <span className="text-slate-400"> • {course.instructor_name}</span>
                      )}
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-[#00B8FF] transition-[gap] group-hover:gap-1.5">
                      Detalhes <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
