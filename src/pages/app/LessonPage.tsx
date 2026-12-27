import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, ChevronLeft, ChevronRight, Clock, FileDown, Lock, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useCourseData } from '../../hooks/useCourseData';
import type { Lesson, LessonProgress } from '../../types/database';
import VideoPlayer from '../../components/VideoPlayer';
import ProgressBar from '../../components/ProgressBar';
import Breadcrumbs from '../../components/Breadcrumbs';
import LessonList from '../../components/LessonList';
import { HiddenBadge, ReleaseBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader, Spinner, useToast } from '../../components/ui';
import { hasClip, lessonStatus, lockReason, requiredSeconds, usefulDuration } from '../../lib/progress';
import { formatSeconds, isUuid } from '../../lib/format';

const SAVE_INTERVAL_MS = 10_000;

export default function LessonPage() {
  const { courseId, moduleId, id: lessonId } = useParams();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { course, modules, progressMap, loading, error, upsertLocalProgress } = useCourseData(courseId);

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [lessonLoading, setLessonLoading] = useState(true);
  const [watched, setWatched] = useState(0);
  const [detectedDuration, setDetectedDuration] = useState(0);
  const [completing, setCompleting] = useState(false);

  const watchedRef = useRef(0);
  const savedRef = useRef(0);

  const mod = modules.find((m) => m.id === moduleId);
  const outline = mod?.lessons.find((l) => l.id === lessonId);
  const progress = lessonId ? progressMap.get(lessonId) : undefined;
  const status = outline ? lessonStatus(outline, progress) : 'locked';
  const canOpen = Boolean(outline) && (status !== 'locked' || isAdmin);

  // carrega a aula completa (com link do vídeo). RLS só devolve se liberada (ou admin).
  useEffect(() => {
    if (!lessonId || !isUuid(lessonId)) {
      setLesson(null);
      setLessonLoading(false);
      return;
    }
    let cancelled = false;
    setLessonLoading(true);
    setLesson(null);
    setDetectedDuration(0);
    supabase
      .from('lessons')
      .select('*')
      .eq('id', lessonId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setLesson((data as Lesson | null) ?? null);
        setLessonLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [lessonId]);

  // inicializa o tempo assistido com o valor salvo
  const initialWatched = progress?.watched_seconds ?? 0;
  useEffect(() => {
    watchedRef.current = initialWatched;
    savedRef.current = initialWatched;
    setWatched(initialWatched);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, loading]);

  const useful = useMemo(() => {
    if (!lesson) return 0;
    const u = usefulDuration(lesson);
    return u > 0 ? u : detectedDuration;
  }, [lesson, detectedDuration]);
  const required = requiredSeconds(useful);
  const reachedHalf = useful > 0 && watched >= Math.max(1, required);
  const canComplete = isAdmin || reachedHalf;
  const completed = Boolean(progress?.completed);

  /* ------------------------- persistência ------------------------- */

  const saveProgress = useCallback(async () => {
    if (!user || !lessonId) return;
    const value = Math.floor(watchedRef.current);
    if (value <= savedRef.current) return;
    savedRef.current = value;
    const { data, error: err } = await supabase
      .from('lesson_progress')
      .upsert({ user_id: user.id, lesson_id: lessonId, watched_seconds: value }, { onConflict: 'user_id,lesson_id' })
      .select()
      .maybeSingle();
    if (err) {
      console.warn('Falha ao salvar progresso:', err.message);
      savedRef.current = Math.min(savedRef.current, value - 1);
      return;
    }
    if (data) upsertLocalProgress(data as LessonProgress);
  }, [user, lessonId, upsertLocalProgress]);

  useEffect(() => {
    if (!lesson) return;
    const interval = window.setInterval(() => void saveProgress(), SAVE_INTERVAL_MS);
    const onHide = () => {
      if (document.visibilityState === 'hidden') void saveProgress();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
      void saveProgress(); // ao sair da aula
    };
  }, [lesson, saveProgress]);

  const onWatchedChange = useCallback((s: number) => {
    watchedRef.current = s;
    setWatched(s);
  }, []);

  /* ------------------------- concluir ------------------------- */

  const flatLessons = useMemo(
    () => modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id }))),
    [modules],
  );
  const flatIndex = flatLessons.findIndex((l) => l.id === lessonId);
  const prevLesson = flatIndex > 0 ? flatLessons[flatIndex - 1] : null;
  const nextLesson = flatIndex >= 0 ? flatLessons[flatIndex + 1] ?? null : null;
  const nextOpenable = nextLesson && (isAdmin || lessonStatus(nextLesson, progressMap.get(nextLesson.id)) !== 'locked');

  const completeLesson = async () => {
    if (!user || !lessonId || !canComplete) return;
    setCompleting(true);
    const value = Math.max(Math.floor(watchedRef.current), progress?.watched_seconds ?? 0);
    const { data, error: err } = await supabase
      .from('lesson_progress')
      .upsert(
        { user_id: user.id, lesson_id: lessonId, watched_seconds: value, completed: true },
        { onConflict: 'user_id,lesson_id' },
      )
      .select()
      .maybeSingle();
    setCompleting(false);
    if (err) {
      toast('error', err.message);
      return;
    }
    savedRef.current = value;
    if (data) upsertLocalProgress(data as LessonProgress);
    toast('success', 'Aula concluída! 🎉');
  };

  /* ------------------------- render ------------------------- */

  if (loading) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;
  if (!course || !mod || !outline)
    return (
      <EmptyState icon={<Lock className="h-7 w-7" />} title="Aula não encontrada">
        <Link to={courseId ? `/app/curso/${courseId}` : '/app'} className="text-sky-300 underline">
          Voltar ao curso
        </Link>
      </EmptyState>
    );

  const basePath = `/app/curso/${course.id}/modulo/${mod.id}`;

  return (
    <div className="animate-fade-up">
      <Breadcrumbs
        items={[
          { label: 'Meus Cursos', to: '/app' },
          { label: course.title, to: `/app/curso/${course.id}` },
          { label: mod.title, to: basePath },
          { label: outline.title },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          {!canOpen ? (
            <div className="card grid aspect-video place-items-center p-6 text-center">
              <div>
                <Lock className="mx-auto h-12 w-12 text-slate-500" />
                <h2 className="mt-4 text-xl font-bold">Aula bloqueada</h2>
                <p className="mt-1 text-slate-400">{lockReason(outline)}</p>
                <button type="button" className="btn-secondary mt-6" onClick={() => navigate(basePath)}>
                  Voltar ao módulo
                </button>
              </div>
            </div>
          ) : lessonLoading ? (
            <div className="card grid aspect-video place-items-center">
              <Spinner className="h-8 w-8" />
            </div>
          ) : !lesson ? (
            <Alert>Não foi possível carregar esta aula. Ela pode ter sido bloqueada recentemente.</Alert>
          ) : (
            <>
              {isAdmin && (status === 'locked' || mod.is_hidden || course.is_hidden) && (
                <Alert type="warning" className="mb-3">
                  <span className="inline-flex flex-wrap items-center gap-2">
                    <ShieldCheck className="h-4 w-4" /> Revisão de admin — alunos ainda não veem esta aula.
                    <ReleaseBadge mode={lesson.release_mode} releaseAt={lesson.release_at} />
                    {mod.is_hidden && <HiddenBadge />}
                  </span>
                </Alert>
              )}

              <VideoPlayer
                url={lesson.video_embed_url}
                title={lesson.title}
                nextLesson={
                  nextLesson
                    ? {
                        title: nextLesson.title,
                        to: `/app/curso/${course.id}/modulo/${nextLesson.moduleId}/aula/${nextLesson.id}`,
                        locked: !nextOpenable,
                        lockLabel: !nextOpenable ? lockReason(nextLesson) : undefined,
                      }
                    : null
                }
                startSeconds={lesson.start_seconds}
                endSeconds={lesson.end_seconds}
                initialWatched={initialWatched}
                maxWatched={useful > 0 ? useful : undefined}
                onWatchedChange={onWatchedChange}
                onDuration={(d) => setDetectedDuration((prev) => (prev === d ? prev : d))}
              />

              <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h1 className="text-2xl font-bold tracking-tight">{lesson.title}</h1>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-400">
                    {useful > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-4 w-4" /> {formatSeconds(useful)} {hasClip(lesson) ? '(trecho)' : ''}
                      </span>
                    )}
                    {completed && (
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" /> Aula concluída
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {completed ? (
                    <span className="btn bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                      <CheckCircle2 className="h-4 w-4" /> Concluída
                    </span>
                  ) : canComplete ? (
                    <button type="button" className="btn-primary px-6 py-3" onClick={completeLesson} disabled={completing}>
                      {completing ? <Spinner className="h-4 w-4 text-current" /> : <CheckCircle2 className="h-4 w-4" />}
                      Concluir aula
                    </button>
                  ) : (
                    <button type="button" className="btn-secondary px-6 py-3" disabled title="Assista pelo menos 50% da aula">
                      <Lock className="h-4 w-4" /> Concluir aula
                    </button>
                  )}
                </div>
              </div>

              {!completed &&
                (!lesson.video_embed_url?.trim() ? (
                  <Alert type="info" className="mt-4">
                    {isAdmin ? (
                      <>
                        Esta aula ainda não possui link de vídeo cadastrado.{' '}
                        <Link to={`/admin/cursos/${course.id}`} className="font-semibold underline">
                          Adicionar vídeo no Gerenciador →
                        </Link>
                      </>
                    ) : (
                      'O vídeo desta aula está sendo preparado pelo instrutor e será disponibilizado em breve.'
                    )}
                  </Alert>
                ) : (
                  <div className="card mt-4 p-4">
                    <ProgressBar
                      size="sm"
                      value={required > 0 ? (Math.min(watched, required) / required) * 100 : 100}
                      label={isAdmin ? 'Tempo reproduzido (admin: conclusão sempre liberada)' : 'Progresso para liberar a conclusão (50%)'}
                      detail={
                        useful > 0
                          ? `Você assistiu ${formatSeconds(watched)} de ${formatSeconds(useful)} — mínimo de ${formatSeconds(required)} para concluir.`
                          : 'Aguardando o vídeo informar a duração…'
                      }
                    />
                  </div>
                ))}

              {lesson.description && (
                <div className="card mt-4 p-5">
                  <h2 className="mb-2 font-semibold">Sobre esta aula</h2>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">{lesson.description}</p>
                </div>
              )}

              {lesson.material_url && (
                <a href={lesson.material_url} target="_blank" rel="noreferrer" className="btn-secondary mt-4">
                  <FileDown className="h-4 w-4" /> Material complementar
                </a>
              )}

              <div className="mt-6 flex flex-wrap justify-between gap-3">
                {prevLesson ? (
                  <Link to={`/app/curso/${course.id}/modulo/${prevLesson.moduleId}/aula/${prevLesson.id}`} className="btn-ghost">
                    <ChevronLeft className="h-4 w-4" /> Aula anterior
                  </Link>
                ) : (
                  <span />
                )}
                {nextLesson &&
                  (nextOpenable ? (
                    <Link to={`/app/curso/${course.id}/modulo/${nextLesson.moduleId}/aula/${nextLesson.id}`} className="btn-secondary">
                      Próxima aula <ChevronRight className="h-4 w-4" />
                    </Link>
                  ) : (
                    <span className="btn-ghost cursor-not-allowed opacity-60" title={lockReason(nextLesson)}>
                      <Lock className="h-4 w-4" /> Próxima: {lockReason(nextLesson)}
                    </span>
                  ))}
              </div>
            </>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Aulas do módulo</p>
            <h2 className="mt-0.5 font-bold">{mod.title}</h2>
            <ProgressBar className="mt-3" size="sm" value={mod.percent} label={`${mod.completed}/${mod.total} concluídas`} />
            <div className="mt-4 pr-1 lg:max-h-[65vh] lg:overflow-y-auto lg:overscroll-contain">
              <LessonList
                lessons={mod.lessons}
                progressMap={progressMap}
                basePath={basePath}
                isAdmin={isAdmin}
                activeId={lessonId}
                compact
              />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
