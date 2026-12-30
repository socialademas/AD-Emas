import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CalendarCheck2, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight, Clock, FileDown, Lock, MapPin, PlayCircle, ShieldAlert, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useCourseData } from '../../hooks/useCourseData';
import type { Lesson, LessonOutline, LessonProgress, LessonVideoItem } from '../../types/database';
import VideoPlayer from '../../components/VideoPlayer';
import ProgressBar from '../../components/ProgressBar';
import Breadcrumbs from '../../components/Breadcrumbs';
import LessonList from '../../components/LessonList';
import LessonNotes from '../../components/LessonNotes';
import CourseChatBox from '../../components/CourseChatBox';
import AbsenceLockModal from '../../components/AbsenceLockModal';
import { HiddenBadge, LessonTypeBadge, ReleaseBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader, Spinner, useToast } from '../../components/ui';
import { ABSENCE_LOCK_MESSAGE, hasClip, lessonStatus, lockReason, requiredSeconds, usefulDuration } from '../../lib/progress';
import { formatDateTime, formatSeconds, formatSessionDateTime, isUuid } from '../../lib/format';

const SAVE_INTERVAL_MS = 10_000;

export default function LessonPage() {
  const { courseId, moduleId, id: lessonId } = useParams();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { course, modules, progressMap, absenceLock, loading, error, upsertLocalProgress } = useCourseData(courseId);

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [lessonLoading, setLessonLoading] = useState(true);
  const [watched, setWatched] = useState(0);
  const [detectedDuration, setDetectedDuration] = useState(0);
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [watchedByVideo, setWatchedByVideo] = useState<Record<string, number>>({});
  const [detectedByVideo, setDetectedByVideo] = useState<Record<string, number>>({});
  const [completing, setCompleting] = useState(false);
  const [absenceModalLesson, setAbsenceModalLesson] = useState<LessonOutline | null>(null);

  const watchedRef = useRef(0);
  const savedRef = useRef(0);
  const watchedByVideoRef = useRef<Record<string, number>>({});

  const mod = modules.find((m) => m.id === moduleId);
  const outline = mod?.lessons.find((l) => l.id === lessonId);
  const progress = lessonId ? progressMap.get(lessonId) : undefined;
  const status = outline ? lessonStatus(outline, progress) : 'locked';
  const isAbsenceLocked = !isAdmin && Boolean(outline && absenceLock.lockedLessonIds.has(outline.id));
  const canOpen = Boolean(outline) && !isAbsenceLocked && (status !== 'locked' || isAdmin);

  // Abre automaticamente o pop-up com chat integrado se o aluno acessar uma aula bloqueada por ausência
  useEffect(() => {
    if (isAbsenceLocked && outline) {
      setAbsenceModalLesson(outline);
    }
  }, [isAbsenceLocked, outline]);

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
    setActiveVideoIndex(0);
    setDetectedByVideo({});
    setWatchedByVideo({});
    watchedByVideoRef.current = {};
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

  // inicializa o tempo assistido com o valor salvo (e progresso individual por vídeo no localStorage)
  const initialWatched = progress?.watched_seconds ?? 0;
  useEffect(() => {
    watchedRef.current = initialWatched;
    savedRef.current = initialWatched;
    setWatched(initialWatched);

    if (user && lessonId) {
      try {
        const raw = window.localStorage.getItem(`ad_emas_vid_prog_${user.id}_${lessonId}`);
        const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
        const safeMap: Record<string, number> = {};
        if (parsed && typeof parsed === 'object') {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === 'number' && Number.isFinite(v) && v >= 0) safeMap[k] = v;
          }
        }
        if (initialWatched > 0 && (safeMap.primary ?? 0) < initialWatched) {
          safeMap.primary = initialWatched;
        }
        watchedByVideoRef.current = safeMap;
        setWatchedByVideo(safeMap);
      } catch {
        const fallback: Record<string, number> = initialWatched > 0 ? { primary: initialWatched } : {};
        watchedByVideoRef.current = fallback;
        setWatchedByVideo(fallback);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lessonId, loading]);

  // Playlist unificada: vídeo principal + vídeos adicionais (se houver)
  const videoPlaylist = useMemo<LessonVideoItem[]>(() => {
    if (!lesson) return [];
    const list: LessonVideoItem[] = [];
    if (lesson.video_embed_url?.trim()) {
      list.push({
        id: 'primary',
        title: lesson.title,
        url: lesson.video_embed_url.trim(),
        duration_seconds: lesson.duration_seconds ?? 0,
        start_seconds: lesson.start_seconds ?? null,
        end_seconds: lesson.end_seconds ?? null,
      });
    }
    for (let i = 0; i < (lesson.extra_videos?.length ?? 0); i++) {
      const ev = lesson.extra_videos![i];
      if (!ev?.url?.trim()) continue;
      list.push({
        id: ev.id || `extra-${i}`,
        title: ev.title?.trim() || `Vídeo ${list.length + 1}`,
        url: ev.url.trim(),
        duration_seconds: ev.duration_seconds ?? 0,
        start_seconds: ev.start_seconds ?? null,
        end_seconds: ev.end_seconds ?? null,
      });
    }
    return list;
  }, [lesson]);

  const safeVideoIndex = Math.min(activeVideoIndex, Math.max(0, videoPlaylist.length - 1));
  const activeVideo = videoPlaylist[safeVideoIndex] ?? null;

  const isInPerson = (lesson?.lesson_type ?? outline?.lesson_type ?? 'online') === 'in_person';
  const completed = Boolean(progress?.completed);

  // Calcula status individual de conclusão de cada vídeo da aula (50% do tempo útil de cada vídeo)
  const videoCompletionStats = useMemo(() => {
    return videoPlaylist.map((vid) => {
      const configuredUseful = usefulDuration(vid);
      const vidUseful = configuredUseful > 0 ? configuredUseful : (detectedByVideo[vid.id] ?? 0);
      const vidRequired = requiredSeconds(vidUseful);
      const vidWatched = watchedByVideo[vid.id] ?? (vid.id === 'primary' ? watched : 0);
      const done = completed || (vidUseful > 0 && vidWatched >= Math.max(1, vidRequired));
      return { id: vid.id, useful: vidUseful, required: vidRequired, watched: vidWatched, done };
    });
  }, [videoPlaylist, detectedByVideo, watchedByVideo, watched, completed]);

  const completedVideosCount = videoCompletionStats.filter((v) => v.done).length;
  const activeVideoStat = videoCompletionStats[safeVideoIndex] ?? null;

  const useful = useMemo(() => {
    if (!lesson || isInPerson) return 0;
    const u = usefulDuration(lesson);
    return u > 0 ? u : detectedDuration;
  }, [lesson, isInPerson, detectedDuration]);
  const required = requiredSeconds(useful);
  const reachedHalf = useful > 0 && watched >= Math.max(1, required);
  const allVideosCompleted =
    videoPlaylist.length > 1
      ? videoCompletionStats.length > 0 && videoCompletionStats.every((v) => v.done)
      : reachedHalf;
  const canComplete = !isInPerson && (isAdmin || allVideosCompleted);

  /* ------------------------- persistência ------------------------- */

  const saveProgress = useCallback(async () => {
    if (!user || !lessonId || isInPerson) return;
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

  const onWatchedChange = useCallback(
    (s: number) => {
      const vidId = activeVideo?.id ?? 'primary';
      const prevForVid = watchedByVideoRef.current[vidId] ?? 0;
      if (s > prevForVid) {
        const nextMap = { ...watchedByVideoRef.current, [vidId]: s };
        watchedByVideoRef.current = nextMap;
        setWatchedByVideo(nextMap);
        if (user && lessonId) {
          try {
            window.localStorage.setItem(`ad_emas_vid_prog_${user.id}_${lessonId}`, JSON.stringify(nextMap));
          } catch {
            // ignore storage errors
          }
        }
      }
      let totalAcrossVideos = 0;
      for (const v of Object.values(watchedByVideoRef.current)) totalAcrossVideos += v;
      const nextTotal = Math.max(watchedRef.current, totalAcrossVideos, s);
      watchedRef.current = nextTotal;
      setWatched(nextTotal);
    },
    [activeVideo?.id, user, lessonId],
  );

  /* ------------------------- concluir ------------------------- */

  const flatLessons = useMemo(
    () => modules.flatMap((m) => m.lessons.map((l) => ({ ...l, moduleId: m.id }))),
    [modules],
  );
  const flatIndex = flatLessons.findIndex((l) => l.id === lessonId);
  const prevLesson = flatIndex > 0 ? flatLessons[flatIndex - 1] : null;
  const nextLesson = flatIndex >= 0 ? flatLessons[flatIndex + 1] ?? null : null;
  const nextAbsenceLocked = Boolean(nextLesson && !isAdmin && absenceLock.lockedLessonIds.has(nextLesson.id));
  const nextOpenable =
    nextLesson && !nextAbsenceLocked && (isAdmin || lessonStatus(nextLesson, progressMap.get(nextLesson.id)) !== 'locked');

  const completeLesson = async () => {
    if (!user || !lessonId || !canComplete || isInPerson) return;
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
  const showNotesInSidebar = Boolean(user && lesson && canOpen && !isAbsenceLocked && !lessonLoading);

  const moduleLessonsCard = (
    <div className="card p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Aulas do módulo</p>
      <h2 className="mt-0.5 font-bold">{mod.title}</h2>
      <ProgressBar className="mt-3" size="sm" value={mod.percent} label={`${mod.completed}/${mod.total} concluídas`} />
      <div className={`mt-4 pr-1 ${showNotesInSidebar ? '' : 'lg:max-h-[65vh] lg:overflow-y-auto lg:overscroll-contain'}`}>
        <LessonList
          lessons={mod.lessons}
          progressMap={progressMap}
          basePath={basePath}
          isAdmin={isAdmin}
          activeId={lessonId}
          compact={!showNotesInSidebar}
          absenceLockedIds={absenceLock.lockedLessonIds}
          onAbsenceLockedClick={(l) => setAbsenceModalLesson(l)}
        />
      </div>
    </div>
  );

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

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0">
          {isAbsenceLocked ? (
            <div className="card grid aspect-video place-items-center border-red-400/35 bg-red-500/[0.06] p-6 text-center">
              <div className="max-w-md">
                <ShieldAlert className="mx-auto h-12 w-12 text-red-400" />
                <h2 className="mt-4 text-xl font-bold text-white">{ABSENCE_LOCK_MESSAGE}</h2>
                <p className="mt-2 text-sm text-slate-300">
                  O prazo de 24 horas após o lançamento da aula foi excedido. Entre em contato com o professor pelo chat
                  para solicitar a liberação.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => setAbsenceModalLesson(outline)}
                  >
                    Abrir chat com o professor
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => navigate(basePath)}>
                    Voltar ao módulo
                  </button>
                </div>
              </div>
            </div>
          ) : !canOpen ? (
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

              {isInPerson && videoPlaylist.length === 0 ? (
                <div className="card overflow-hidden p-6 sm:p-8">
                  <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
                    <div
                      className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ring-1 ${
                        completed
                          ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/35'
                          : 'bg-amber-500/15 text-amber-300 ring-amber-400/35'
                      }`}
                    >
                      {completed ? <CalendarCheck2 className="h-7 w-7" /> : <MapPin className="h-7 w-7" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <LessonTypeBadge type="in_person" />
                        {completed ? (
                          <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                            <CheckCircle2 className="h-3 w-3" /> Presença confirmada
                          </span>
                        ) : (
                          <span className="badge bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
                            <Clock className="h-3 w-3" /> Presença pendente
                          </span>
                        )}
                      </div>
                      <h2 className="mt-2 text-lg font-bold">
                        {completed
                          ? 'Presença confirmada nesta aula presencial!'
                          : 'Aula presencial — aguardando confirmação de presença'}
                      </h2>
                      {(lesson.session_at || lesson.session_location) && (
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {lesson.session_at && (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300 ring-1 ring-amber-400/30">
                              <CalendarClock className="h-3.5 w-3.5" /> {formatSessionDateTime(lesson.session_at)}
                            </span>
                          )}
                          {lesson.session_location && (
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-200 ring-1 ring-white/15">
                              <MapPin className="h-3.5 w-3.5 text-amber-300" /> {lesson.session_location}
                            </span>
                          )}
                        </div>
                      )}
                      <p className="mt-1.5 text-sm text-slate-300">
                        {completed
                          ? `Sua participação foi confirmada pela coordenação${
                              progress?.completed_at ? ` em ${formatDateTime(progress.completed_at)}` : ''
                            } e já conta na barra de progresso do curso.`
                          : `Esta aula acontece presencialmente${
                              lesson.session_location ? ` em ${lesson.session_location}` : ' no Templo Central da Assembleia de Deus — Emas - PB'
                            }. A presença é confirmada exclusivamente pelo administrador.`}
                      </p>
                      {isAdmin && (
                        <Link to={`/admin/cursos/${course.id}`} className="btn-secondary btn-sm mt-4">
                          Registrar presenças no Gerenciador →
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <VideoPlayer
                    key={`${lesson.id}-${activeVideo?.id ?? 'empty'}`}
                    url={activeVideo?.url ?? lesson.video_embed_url}
                    title={
                      videoPlaylist.length > 1 && activeVideo
                        ? `${lesson.title} — ${activeVideo.title}`
                        : lesson.title
                    }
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
                    startSeconds={activeVideo ? activeVideo.start_seconds : lesson.start_seconds}
                    endSeconds={activeVideo ? activeVideo.end_seconds : lesson.end_seconds}
                    initialWatched={
                      activeVideo
                        ? (watchedByVideoRef.current[activeVideo.id] ?? (safeVideoIndex === 0 ? initialWatched : 0))
                        : initialWatched
                    }
                    maxWatched={
                      activeVideoStat && activeVideoStat.useful > 0
                        ? activeVideoStat.useful
                        : useful > 0
                          ? useful
                          : undefined
                    }
                    onWatchedChange={onWatchedChange}
                    onDuration={(d) => {
                      if (safeVideoIndex === 0) {
                        setDetectedDuration((prev) => (prev === d ? prev : d));
                      }
                      if (activeVideo) {
                        setDetectedByVideo((prev) =>
                          prev[activeVideo.id] === d ? prev : { ...prev, [activeVideo.id]: d },
                        );
                      }
                    }}
                  />

                  {videoPlaylist.length > 1 && (
                    <div className="card mt-3 p-3.5">
                      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                          Vídeos desta aula ({completedVideosCount}/{videoPlaylist.length} concluídos)
                        </span>
                        {safeVideoIndex < videoPlaylist.length - 1 && (
                          <button
                            type="button"
                            onClick={() => setActiveVideoIndex((i) => Math.min(videoPlaylist.length - 1, i + 1))}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:text-sky-200"
                          >
                            Próximo vídeo <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {videoPlaylist.map((vid, idx) => {
                          const isCurrent = idx === safeVideoIndex;
                          const stat = videoCompletionStats[idx];
                          const isDone = Boolean(stat?.done);
                          const vidDur = stat?.useful ?? usefulDuration(vid);

                          return (
                            <button
                              key={vid.id}
                              type="button"
                              onClick={() => setActiveVideoIndex(idx)}
                              className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                                isDone
                                  ? isCurrent
                                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100 ring-1 ring-emerald-400/50'
                                    : 'border-emerald-400/50 bg-emerald-500/15 text-emerald-100 hover:border-emerald-400'
                                  : isCurrent
                                    ? 'border-sky-400/60 bg-sky-500/15 text-white'
                                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-sky-400/35 hover:bg-white/[0.06]'
                              }`}
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                              ) : (
                                <PlayCircle
                                  className={`h-4 w-4 shrink-0 ${isCurrent ? 'text-sky-300' : 'text-slate-400'}`}
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold">{vid.title}</p>
                                <p
                                  className={`text-[11px] ${
                                    isDone ? 'font-medium text-emerald-300' : 'text-slate-400'
                                  }`}
                                >
                                  {isDone
                                    ? 'Tempo concluído ✓'
                                    : vidDur > 0
                                      ? `${formatSeconds(stat?.watched ?? 0)} / ${formatSeconds(vidDur)}`
                                      : isCurrent
                                        ? 'Assistindo…'
                                        : 'Pendente'}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight">{lesson.title}</h1>
                    <LessonTypeBadge type={lesson.lesson_type} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-slate-400">
                    {useful > 0 && !isInPerson && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-4 w-4" /> {formatSeconds(useful)} {hasClip(lesson) ? '(trecho)' : ''}
                      </span>
                    )}
                    {isInPerson ? (
                      <>
                        {lesson.session_at && (
                          <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                            <CalendarClock className="h-4 w-4" /> {formatSessionDateTime(lesson.session_at)}
                          </span>
                        )}
                        {lesson.session_location && (
                          <span className="inline-flex items-center gap-1 text-slate-300">
                            <MapPin className="h-4 w-4 text-amber-300" /> {lesson.session_location}
                          </span>
                        )}
                        {completed ? (
                          <span className="inline-flex items-center gap-1 text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" /> Presença confirmada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-300">
                            <Clock className="h-4 w-4" /> Presença pendente (confirmada pelo administrador)
                          </span>
                        )}
                      </>
                    ) : (
                      completed && (
                        <span className="inline-flex items-center gap-1 text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" /> Aula concluída
                        </span>
                      )
                    )}
                  </div>
                </div>

                <div className="shrink-0">
                  {isInPerson ? (
                    completed ? (
                      <span className="btn bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                        <CheckCircle2 className="h-4 w-4" /> Presença confirmada
                      </span>
                    ) : (
                      <span className="btn bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35">
                        <MapPin className="h-4 w-4" /> Presença pendente
                      </span>
                    )
                  ) : completed ? (
                    <span className="btn bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                      <CheckCircle2 className="h-4 w-4" /> Concluída
                    </span>
                  ) : canComplete ? (
                    <button type="button" className="btn-primary px-6 py-3" onClick={completeLesson} disabled={completing}>
                      {completing ? <Spinner className="h-4 w-4 text-current" /> : <CheckCircle2 className="h-4 w-4" />}
                      Concluir aula
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn-secondary px-6 py-3"
                      disabled
                      title={
                        videoPlaylist.length > 1
                          ? 'Assista o tempo mínimo de todos os vídeos desta aula'
                          : 'Assista pelo menos 50% da aula'
                      }
                    >
                      <Lock className="h-4 w-4" /> Concluir aula
                    </button>
                  )}
                </div>
              </div>

              {isInPerson && videoPlaylist.length > 0 && (
                <Alert type={completed ? 'success' : 'info'} className="mt-4">
                  {completed
                    ? `Presença confirmada pela coordenação${
                        progress?.completed_at ? ` em ${formatDateTime(progress.completed_at)}` : ''
                      }. Você pode rever o vídeo de apoio acima sempre que quiser.`
                    : 'Esta é uma aula presencial com vídeo de apoio. A presença só é confirmada pelo administrador e passa a contar no seu progresso após a confirmação.'}
                </Alert>
              )}

              {!isInPerson && !completed &&
                (videoPlaylist.length === 0 ? (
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
                    {videoPlaylist.length > 1 ? (
                      <ProgressBar
                        size="sm"
                        value={(completedVideosCount / videoPlaylist.length) * 100}
                        label={
                          isAdmin
                            ? `Vídeos concluídos: ${completedVideosCount}/${videoPlaylist.length} (admin: conclusão sempre liberada)`
                            : `Vídeos concluídos para liberar a conclusão da aula (${completedVideosCount}/${videoPlaylist.length})`
                        }
                        detail={
                          activeVideoStat && activeVideoStat.useful > 0
                            ? `Vídeo atual (${activeVideo?.title}): ${formatSeconds(activeVideoStat.watched)} de ${formatSeconds(activeVideoStat.useful)} — mínimo de ${formatSeconds(activeVideoStat.required)}.`
                            : 'Assista o tempo mínimo de cada vídeo acima para liberar o botão Concluir aula.'
                        }
                      />
                    ) : (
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
                    )}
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

              <div className="mt-4">{moduleLessonsCard}</div>

              <div className="mt-6 flex flex-wrap justify-between gap-3">
                {prevLesson ? (
                  <Link to={`/app/curso/${course.id}/modulo/${prevLesson.moduleId}/aula/${prevLesson.id}`} className="btn-ghost">
                    <ChevronLeft className="h-4 w-4" /> Aula anterior
                  </Link>
                ) : (
                  <span />
                )}
                {nextLesson &&
                  (nextAbsenceLocked ? (
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={() => setAbsenceModalLesson(nextLesson)}
                    >
                      <ShieldAlert className="h-4 w-4" /> Próxima: Bloqueio por ausência
                    </button>
                  ) : nextOpenable ? (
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

        <aside className="lg:self-start">
          {showNotesInSidebar && user && lesson ? (
            <div className="space-y-4">
              <LessonNotes
                lessonId={lesson.id}
                userId={user.id}
                className="mt-0"
                textareaClassName="min-h-[200px] lg:min-h-[220px]"
              />
              <CourseChatBox
                courseId={course.id}
                studentId={user.id}
                instructorName={course.instructor_name}
                currentLessonId={lesson.id}
                currentLessonTitle={lesson.title}
                lessons={flatLessons}
                className="mt-0"
              />
            </div>
          ) : (
            moduleLessonsCard
          )}
        </aside>
      </div>

      {user && (
        <AbsenceLockModal
          open={Boolean(absenceModalLesson)}
          onClose={() => setAbsenceModalLesson(null)}
          courseId={course.id}
          studentId={user.id}
          instructorName={course.instructor_name}
          blockedLesson={absenceModalLesson}
          absenceLock={absenceLock}
          lessons={flatLessons}
        />
      )}
    </div>
  );
}
