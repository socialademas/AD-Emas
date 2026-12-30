import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Layers, ShieldAlert } from 'lucide-react';
import { useCourseData } from '../../hooks/useCourseData';
import { useAuth } from '../../contexts/AuthContext';
import type { LessonOutline } from '../../types/database';
import { ABSENCE_LOCK_MESSAGE } from '../../lib/progress';
import ProgressBar from '../../components/ProgressBar';
import Breadcrumbs from '../../components/Breadcrumbs';
import LessonList from '../../components/LessonList';
import AbsenceLockModal from '../../components/AbsenceLockModal';
import { HiddenBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader } from '../../components/ui';

export default function ModulePage() {
  const { courseId, moduleId } = useParams();
  const { user, isAdmin } = useAuth();
  const { course, modules, orderedLessons, progressMap, absenceLock, loading, error } = useCourseData(courseId);
  const [blockedModalLesson, setBlockedModalLesson] = useState<LessonOutline | null>(null);

  if (loading) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;

  const index = modules.findIndex((m) => m.id === moduleId);
  const mod = modules[index];
  if (!course || !mod)
    return (
      <EmptyState icon={<Layers className="h-7 w-7" />} title="Módulo não encontrado">
        <Link to={courseId ? `/app/curso/${courseId}` : '/app'} className="text-sky-300 underline">
          Voltar ao curso
        </Link>
      </EmptyState>
    );

  const prev = modules[index - 1];
  const next = modules[index + 1];

  return (
    <div className="animate-fade-up">
      <Breadcrumbs
        items={[
          { label: 'Meus Cursos', to: '/app' },
          { label: course.title, to: `/app/curso/${course.id}` },
          { label: mod.title },
        ]}
      />

      {absenceLock.triggerLesson && !isAdmin && (
        <Alert type="error" className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {ABSENCE_LOCK_MESSAGE}
            </span>
            <button
              type="button"
              className="btn-secondary btn-sm shrink-0"
              onClick={() => setBlockedModalLesson(absenceLock.triggerLesson)}
            >
              Falar com o professor
            </button>
          </div>
        </Alert>
      )}

      <section className="card mb-6 p-5 sm:p-7">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">Módulo {index + 1}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{mod.title}</h1>
          {isAdmin && mod.is_hidden && <HiddenBadge />}
        </div>
        {mod.description && <p className="mt-2 max-w-3xl text-slate-300">{mod.description}</p>}
        <div className="mt-6 rounded-xl border border-sky-400/20 bg-sky-500/5 p-4">
          <ProgressBar
            value={mod.percent}
            size="lg"
            label="Evolução deste módulo"
            detail={`${mod.completed} de ${mod.total} aulas concluídas`}
          />
        </div>
      </section>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Aulas</h2>
        <div className="flex flex-wrap gap-3 text-xs text-slate-400">
          <span>✓ Assistida</span>
          <span>▶ Disponível</span>
          <span>🔒 Bloqueada</span>
        </div>
      </div>

      <LessonList
        lessons={mod.lessons}
        progressMap={progressMap}
        basePath={`/app/curso/${course.id}/modulo/${mod.id}`}
        isAdmin={isAdmin}
        absenceLockedIds={absenceLock.lockedLessonIds}
        onAbsenceLockedClick={(l) => setBlockedModalLesson(l)}
      />

      <div className="mt-8 flex flex-wrap justify-between gap-3">
        {prev ? (
          <Link to={`/app/curso/${course.id}/modulo/${prev.id}`} className="btn-secondary max-w-full sm:max-w-[48%]">
            <span className="truncate">← {prev.title}</span>
          </Link>
        ) : (
          <span />
        )}
        {next && (
          <Link to={`/app/curso/${course.id}/modulo/${next.id}`} className="btn-secondary max-w-full sm:max-w-[48%]">
            <span className="truncate">{next.title} →</span>
          </Link>
        )}
      </div>

      {user && (
        <AbsenceLockModal
          open={Boolean(blockedModalLesson)}
          onClose={() => setBlockedModalLesson(null)}
          courseId={course.id}
          studentId={user.id}
          instructorName={course.instructor_name}
          blockedLesson={blockedModalLesson}
          absenceLock={absenceLock}
          lessons={orderedLessons}
        />
      )}
    </div>
  );
}
