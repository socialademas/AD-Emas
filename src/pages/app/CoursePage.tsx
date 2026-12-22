import { Link, useParams } from 'react-router-dom';
import { BookOpen, ChevronRight, GraduationCap, Layers, PlayCircle } from 'lucide-react';
import { useCourseData } from '../../hooks/useCourseData';
import { useAuth } from '../../contexts/AuthContext';
import ProgressBar from '../../components/ProgressBar';
import Breadcrumbs from '../../components/Breadcrumbs';
import { HiddenBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader } from '../../components/ui';
import { lessonStatus } from '../../lib/progress';
import { assetUrl } from '../../lib/format';

export default function CoursePage() {
  const { courseId } = useParams();
  const { isAdmin } = useAuth();
  const { course, modules, progressMap, totals, loading, error } = useCourseData(courseId);

  if (loading) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;
  if (!course)
    return (
      <EmptyState icon={<BookOpen className="h-7 w-7" />} title="Curso não encontrado ou matrícula pendente">
        <p>Este curso não existe ou sua matrícula ainda não foi liberada para ele.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {courseId && (
            <Link to={`/curso/${courseId}`} className="btn-secondary">
              Ver apresentação do curso
            </Link>
          )}
          <Link to="/app" className="btn-primary">
            Voltar para Meus Cursos
          </Link>
        </div>
      </EmptyState>
    );

  // próxima aula disponível ainda não concluída
  let next: { moduleId: string; lessonId: string; title: string } | null = null;
  for (const m of modules) {
    for (const l of m.lessons) {
      const st = lessonStatus(l, progressMap.get(l.id));
      if (st === 'available') {
        next = { moduleId: m.id, lessonId: l.id, title: l.title };
        break;
      }
    }
    if (next) break;
  }

  return (
    <div className="animate-fade-up">
      <Breadcrumbs items={[{ label: 'Meus Cursos', to: '/app' }, { label: course.title }]} />

      <section className="card mb-8 overflow-hidden">
        <div className="grid gap-0 md:grid-cols-[minmax(0,360px)_1fr]">
          {course.thumbnail_url && <img src={assetUrl(course.thumbnail_url)} alt={course.title} className="aspect-video h-full w-full object-cover" />}
          <div className="flex flex-col p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              {course.is_hidden && <HiddenBadge />}
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{course.title}</h1>
            {course.description && <p className="mt-2 text-slate-300">{course.description}</p>}
            {course.instructor_name && (
              <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-400">
                <GraduationCap className="h-4 w-4" /> Instrutor: {course.instructor_name}
              </p>
            )}
            <div className="mt-auto pt-5">
              <ProgressBar
                value={totals.percent}
                size="lg"
                label="Evolução geral do curso"
                detail={`${totals.completed} de ${totals.total} aulas concluídas`}
              />
              {next && (
                <Link
                  to={`/app/curso/${course.id}/modulo/${next.moduleId}/aula/${next.lessonId}`}
                  className="btn-primary mt-4 max-w-full"
                >
                  <PlayCircle className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {totals.completed > 0 ? 'Continuar' : 'Começar'}: {next.title}
                  </span>
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
        <Layers className="h-5 w-5 text-sky-400" /> Módulos
      </h2>

      {modules.length === 0 ? (
        <EmptyState icon={<Layers className="h-7 w-7" />} title="Nenhum módulo publicado ainda">
          Os módulos deste curso aparecerão aqui em breve.
        </EmptyState>
      ) : (
        <div className="grid gap-4">
          {modules.map((m, i) => (
            <Link
              key={m.id}
              to={`/app/curso/${course.id}/modulo/${m.id}`}
              className="card group flex flex-col gap-4 p-5 transition-colors hover:border-sky-400/40 sm:flex-row sm:items-center"
            >
              <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-lg font-bold text-sky-300">
                {String(i + 1).padStart(2, '0')}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{m.title}</h3>
                  {isAdmin && m.is_hidden && <HiddenBadge />}
                </div>
                {m.description && <p className="mt-0.5 line-clamp-2 text-sm text-slate-400">{m.description}</p>}
                <ProgressBar
                  className="mt-3"
                  size="sm"
                  value={m.percent}
                  label={`${m.completed}/${m.total} aulas`}
                />
              </div>
              <ChevronRight className="hidden h-5 w-5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-300 sm:block" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
