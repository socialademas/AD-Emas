import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import type { Course } from '../types/database';
import { HiddenBadge } from './Badges';
import { assetUrl } from '../lib/format';

interface CoursesMarqueeProps {
  courses: Course[];
  loading: boolean;
}

const MANUAL_STEP_PX = 360;

function courseWorkload(course: Course): string {
  const title = course.title.toLowerCase();
  if (title.includes('inform')) return '40h';
  return '30h';
}

export default function CoursesMarquee({ courses, loading }: CoursesMarqueeProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const showCarouselControls = courses.length > 3;

  const scrollByStep = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const renderCard = (course: Course, isHorizontal: boolean) => {
    const isOpen = !course.is_hidden;
    const coverSrc = assetUrl(course.thumbnail_url);

    return (
      <Link
        key={course.id}
        to={`/curso/${course.id}`}
        className={`group flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/75 backdrop-blur-md transition-[border-color,background-color,transform,box-shadow] duration-200 hover:-translate-y-1 hover:border-[#00B8FF]/60 hover:bg-slate-900/90 hover:shadow-xl hover:shadow-[#00B8FF]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00B8FF] ${
          isHorizontal ? 'w-[300px] shrink-0 snap-start sm:w-[350px]' : 'w-full'
        }`}
      >
        {/* Capa do curso */}
        <div className="relative aspect-video w-full overflow-hidden bg-slate-950/80">
          {coverSrc ? (
            <img
              src={coverSrc}
              alt={`Capa do curso ${course.title}`}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#07142b] via-[#0c2247] to-[#07142b]">
              <BookOpen className="h-10 w-10 text-[#00B8FF]/50" />
            </div>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/15 to-transparent"
          />

          {/* Badges sobre a capa */}
          <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
            {isOpen ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00B8FF]/45 bg-slate-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#38bdf8] backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-[#00B8FF]" />
                Inscrições Abertas
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300 backdrop-blur-md">
                Em breve
              </span>
            )}
          </div>

          {course.is_hidden && (
            <div className="absolute right-3 top-3">
              <HiddenBadge />
            </div>
          )}
        </div>

        {/* Informações do curso */}
        <div className="flex flex-1 flex-col justify-between p-5">
          <div>
            <h3 className="line-clamp-1 text-lg font-bold text-white transition-colors group-hover:text-[#00B8FF]">
              {course.title}
            </h3>

            <p className="mt-1.5 line-clamp-2 text-sm text-slate-300">
              {course.description || 'Capacitação prática e gratuita para a comunidade.'}
            </p>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs">
            <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-slate-300">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#00B8FF]" />
              <span className="truncate">
                {courseWorkload(course)}
                {course.instructor_name && (
                  <span className="text-slate-400"> • {course.instructor_name}</span>
                )}
              </span>
            </span>
            <span className="ml-2 inline-flex shrink-0 items-center gap-1 font-semibold text-[#00B8FF] transition-[gap] group-hover:gap-1.5">
              Detalhes <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </Link>
    );
  };

  return (
    <section id="cursos" className="relative mx-auto max-w-6xl px-4 py-12 sm:py-16">
      {/* Cabeçalho da seção */}
      <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">Cursos Disponíveis</h2>
          <p className="mt-1 text-sm text-slate-400">Clique em um curso para ver detalhes e solicitar inscrição</p>
        </div>

        {showCarouselControls && (
          <div className="flex items-center gap-2 self-end sm:self-auto">
            <button
              type="button"
              onClick={() => scrollByStep(-MANUAL_STEP_PX)}
              aria-label="Voltar cursos"
              className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-slate-900/70 text-slate-200 backdrop-blur-md transition-colors hover:border-[#00B8FF]/60 hover:text-[#00B8FF] active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollByStep(MANUAL_STEP_PX)}
              aria-label="Avançar cursos"
              className="grid h-10 w-10 place-items-center rounded-full border border-white/15 bg-slate-900/70 text-slate-200 backdrop-blur-md transition-colors hover:border-[#00B8FF]/60 hover:text-[#00B8FF] active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {/* Lista / Carrossel de cursos (sem duplicar) */}
      {loading ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Carregando cursos disponíveis">
          {[0, 1, 2].map((n) => (
            <div
              key={n}
              className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/60"
            >
              <div className="aspect-video w-full animate-pulse bg-white/10" />
              <div className="p-5">
                <div className="h-5 w-2/3 animate-pulse rounded bg-white/10" />
                <div className="mt-2.5 h-4 w-full animate-pulse rounded bg-white/10" />
                <div className="mt-4 h-4 w-1/2 animate-pulse rounded bg-white/10" />
              </div>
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
      ) : showCarouselControls ? (
        <div
          ref={scrollRef}
          className="flex snap-x snap-mandatory gap-5 overflow-x-auto pb-3 pt-1"
        >
          {courses.map((course) => renderCard(course, true))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((course) => renderCard(course, false))}
        </div>
      )}
    </section>
  );
}
