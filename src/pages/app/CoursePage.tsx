import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  GraduationCap,
  Layers,
  Lock,
  MapPin,
  Monitor,
  PlayCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useCourseData } from '../../hooks/useCourseData';
import { useAuth } from '../../contexts/AuthContext';
import type { CourseExam, Enrollment, ExamAttempt, LessonOutline, StudyModality } from '../../types/database';
import ProgressBar from '../../components/ProgressBar';
import Breadcrumbs from '../../components/Breadcrumbs';
import CourseChatBox from '../../components/CourseChatBox';
import AbsenceLockModal from '../../components/AbsenceLockModal';
import TypingGameSection from '../../components/TypingGameSection';
import GamesAnnouncementModal, { isGamesAnnouncementActive } from '../../components/GamesAnnouncementModal';
import { CourseStatusBadge, HiddenBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader, Spinner, useToast } from '../../components/ui';
import { ABSENCE_LOCK_MESSAGE, lessonStatus } from '../../lib/progress';
import { assetUrl } from '../../lib/format';

export default function CoursePage() {
  const { courseId } = useParams();
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const { course, publicCourse, enrollment, setEnrollment, modules, orderedLessons, progressMap, totals, absenceLock, loading, error, reload } =
    useCourseData(courseId);
  const [submitting, setSubmitting] = useState(false);
  const [selectedModality, setSelectedModality] = useState<StudyModality>('presencial');
  const [blockedModalLesson, setBlockedModalLesson] = useState<LessonOutline | null>(null);
  const [showGamesAnnouncement, setShowGamesAnnouncement] = useState(false);
  const [courseExam, setCourseExam] = useState<CourseExam | null>(null);
  const [bestExamAttempt, setBestExamAttempt] = useState<ExamAttempt | null>(null);

  // Exibe a janela de novidades dos jogos ao entrar no curso de Informática (até 06/01/2027)
  useEffect(() => {
    if (course && isGamesAnnouncementActive(course.title)) {
      setShowGamesAnnouncement(true);
    } else {
      setShowGamesAnnouncement(false);
    }
  }, [course?.id, course?.title]);

  useEffect(() => {
    if (!course || !user) {
      setCourseExam(null);
      setBestExamAttempt(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: examData, error: eErr } = await supabase
        .from('course_exams')
        .select('*')
        .eq('course_id', course.id)
        .maybeSingle();
      if (eErr || !examData || cancelled) return;
      const found = examData as CourseExam;
      setCourseExam(found);
      const { data: attData } = await supabase
        .from('exam_attempts')
        .select('*')
        .eq('exam_id', found.id)
        .eq('user_id', user.id)
        .order('score_percent', { ascending: false })
        .limit(1);
      if (!cancelled) {
        setBestExamAttempt(((attData ?? []) as ExamAttempt[])[0] ?? null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [course, user]);

  const handleRequestEnrollment = async () => {
    if (!user || !publicCourse || submitting) return;
    setSubmitting(true);
    try {
      if (enrollment?.status === 'rejected') {
        const { data, error: rpcErr } = await supabase.rpc('resubmit_enrollment_request', {
          p_course_id: publicCourse.id,
        });
        if (rpcErr) throw rpcErr;
        setEnrollment(
          (data as Enrollment | null) ?? {
            ...enrollment,
            status: 'pending',
            requested_at: new Date().toISOString(),
            reviewed_at: null,
            reviewed_by: null,
            rejection_reason: null,
          },
        );
        toast('success', 'Solicitação reenviada! Aguarde a aprovação da administração.');
      } else {
        const { data, error: insErr } = await supabase
          .from('enrollments')
          .insert({
            user_id: user.id,
            course_id: publicCourse.id,
            status: 'pending',
            study_modality: selectedModality,
          })
          .select()
          .single();
        if (insErr) {
          if (insErr.code === '23505') {
            toast('info', 'Você já possui uma solicitação registrada para este curso.');
            await reload();
            return;
          }
          throw insErr;
        }
        setEnrollment(data as Enrollment);
        toast('success', 'Solicitação de inscrição enviada! Você receberá um e-mail assim que for aprovada.');
      }
    } catch (e) {
      toast('error', (e as Error).message || 'Não foi possível enviar a solicitação.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;

  // Curso visível mas aluno ainda não aprovado: exibe tela de solicitação/status
  if (!course && publicCourse && !isAdmin) {
    const status = enrollment?.status ?? null;
    return (
      <div className="animate-fade-up">
        <Breadcrumbs items={[{ label: 'Meus Cursos', to: '/app' }, { label: publicCourse.title }]} />

        <section className="card overflow-hidden">
          <div className="grid gap-0 md:grid-cols-[minmax(0,380px)_1fr]">
            {publicCourse.thumbnail_url ? (
              <img
                src={assetUrl(publicCourse.thumbnail_url)}
                alt={publicCourse.title}
                className="aspect-video h-full w-full object-cover"
              />
            ) : (
              <div className="grid aspect-video place-items-center bg-navy-950 text-sky-400/50">
                <BookOpen className="h-14 w-14" />
              </div>
            )}
            <div className="flex flex-col p-5 sm:p-6">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <CourseStatusBadge status={publicCourse.enrollment_status} />
              </div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{publicCourse.title}</h1>
              {publicCourse.description && <p className="mt-2 text-slate-300">{publicCourse.description}</p>}
              {publicCourse.instructor_name && (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-400">
                  <GraduationCap className="h-4 w-4 text-sky-400" /> Instrutor: {publicCourse.instructor_name}
                </p>
              )}

              <div className="mt-6 space-y-3 border-t border-white/10 pt-5">
                {status === 'pending' && (
                  <>
                    <div className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-3 text-sm font-semibold text-amber-200 sm:w-auto">
                      <Clock className="h-4 w-4 shrink-0" /> Inscrição solicitada (Aguardando aprovação)
                    </div>
                    <p className="text-sm text-slate-400">
                      Sua solicitação já está com a administração. Assim que for aprovada, você receberá um e-mail de confirmação e os módulos serão liberados aqui.
                    </p>
                  </>
                )}

                {status === 'rejected' && (
                  <>
                    <Alert type="error">
                      <p className="font-semibold">Solicitação recusada</p>
                      {enrollment?.rejection_reason ? (
                        <p className="mt-1">Motivo informado pela administração: {enrollment.rejection_reason}</p>
                      ) : (
                        <p className="mt-1">
                          Sua solicitação anterior não foi aprovada. Você pode reenviar o pedido ou procurar a administração da igreja.
                        </p>
                      )}
                    </Alert>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={submitting}
                        onClick={() => void handleRequestEnrollment()}
                      >
                        {submitting ? <Spinner className="h-4 w-4 text-current" /> : <RotateCcw className="h-4 w-4" />}
                        Reenviar solicitação
                      </button>
                      <Link to="/app" className="btn-secondary">
                        Voltar para Meus Cursos
                      </Link>
                    </div>
                  </>
                )}

                {status === null && (publicCourse.enrollment_status ?? 'open') === 'closed' && (
                  <>
                    <Alert type="error">
                      <strong>Inscrições encerradas:</strong> as vagas para esta turma foram encerradas no momento.
                    </Alert>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/app" className="btn-secondary">
                        Voltar para Meus Cursos
                      </Link>
                      <Link to={`/curso/${publicCourse.id}`} className="btn-ghost">
                        Ver apresentação pública
                      </Link>
                    </div>
                  </>
                )}

                {status === null && (publicCourse.enrollment_status ?? 'open') === 'soon' && (
                  <>
                    <Alert type="warning">
                      <strong>Inscrições em breve:</strong> as inscrições para este curso serão abertas em breve.
                    </Alert>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/app" className="btn-secondary">
                        Voltar para Meus Cursos
                      </Link>
                      <Link to={`/curso/${publicCourse.id}`} className="btn-ghost">
                        Ver apresentação pública
                      </Link>
                    </div>
                  </>
                )}

                {status === null && (publicCourse.enrollment_status ?? 'open') === 'open' && (
                  <>
                    <p className="text-sm text-slate-300">
                      Você ainda não está matriculado neste curso. Escolha a modalidade desejada e envie uma solicitação para a administração liberar seu acesso.
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {(
                        [
                          {
                            value: 'presencial',
                            label: 'Presencial',
                            desc: 'Aulas no Templo Central + apoio online',
                            icon: MapPin,
                            activeClasses: 'border-amber-400/60 bg-amber-500/15 text-amber-100',
                            iconColor: 'text-amber-300',
                          },
                          {
                            value: 'online',
                            label: 'Online',
                            desc: 'Acompanhamento 100% pela plataforma',
                            icon: Monitor,
                            activeClasses: 'border-sky-400/60 bg-sky-500/15 text-sky-100',
                            iconColor: 'text-sky-300',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = selectedModality === opt.value;
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setSelectedModality(opt.value)}
                            className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${active
                              ? opt.activeClasses
                              : 'border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.06]'
                              }`}
                          >
                            <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${opt.iconColor}`} />
                            <div>
                              <p className="text-sm font-semibold">{opt.label}</p>
                              <p className="text-xs text-slate-400">{opt.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn-primary"
                        disabled={submitting}
                        onClick={() => void handleRequestEnrollment()}
                      >
                        {submitting ? <Spinner className="h-4 w-4 text-current" /> : <Send className="h-4 w-4" />}
                        Solicitar inscrição
                      </button>
                      <Link to={`/curso/${publicCourse.id}`} className="btn-secondary">
                        Ver apresentação pública
                      </Link>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (!course)
    return (
      <EmptyState icon={<XCircle className="h-7 w-7" />} title="Curso não encontrado">
        <p>Este curso não existe ou não está disponível no momento.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link to="/app" className="btn-primary">
            Voltar para Meus Cursos
          </Link>
        </div>
      </EmptyState>
    );

  // próxima aula disponível ainda não concluída (respeitando bloqueio por ausência)
  let next: { moduleId: string; lessonId: string; title: string; absenceLocked: boolean; outline: LessonOutline } | null = null;
  for (const m of modules) {
    for (const l of m.lessons) {
      const st = lessonStatus(l, progressMap.get(l.id));
      if (st === 'available') {
        next = {
          moduleId: m.id,
          lessonId: l.id,
          title: l.title,
          absenceLocked: !isAdmin && absenceLock.lockedLessonIds.has(l.id),
          outline: l,
        };
        break;
      }
    }
    if (next) break;
  }

  return (
    <div className="animate-fade-up">
      <Breadcrumbs items={[{ label: 'Meus Cursos', to: '/app' }, { label: course.title }]} />

      <div className={user ? 'grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px]' : ''}>
        <div className="min-w-0">
          {absenceLock.triggerLesson && !isAdmin && (
            <Alert type="error" className="mb-6">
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
                  Abrir chat com o professor
                </button>
              </div>
            </Alert>
          )}

          <section className="card mb-8 overflow-hidden">
            <div className="grid gap-0 xl:grid-cols-[minmax(0,300px)_1fr]">
              {course.thumbnail_url && (
                <img src={assetUrl(course.thumbnail_url)} alt={course.title} className="aspect-video h-full w-full object-cover" />
              )}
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
                  {next &&
                    (next.absenceLocked ? (
                      <button
                        type="button"
                        onClick={() => setBlockedModalLesson(next.outline)}
                        className="btn-danger mt-4 max-w-full"
                      >
                        <ShieldAlert className="h-4 w-4 shrink-0" />
                        <span className="truncate">Bloqueio por ausência — Falar com o professor</span>
                      </button>
                    ) : (
                      <Link
                        to={`/app/curso/${course.id}/modulo/${next.moduleId}/aula/${next.lessonId}`}
                        className="btn-primary mt-4 max-w-full"
                      >
                        <PlayCircle className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          {totals.completed > 0 ? 'Continuar' : 'Começar'}: {next.title}
                        </span>
                      </Link>
                    ))}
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
                    <ProgressBar className="mt-3" size="sm" value={m.percent} label={`${m.completed}/${m.total} aulas`} />
                  </div>
                  <ChevronRight className="hidden h-5 w-5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-300 sm:block" />
                </Link>
              ))}
            </div>
          )}

          {/* Card da Prova do Curso */}
          {courseExam && (
            <section className="mt-8">
              <h2 className="mb-4 flex items-center gap-2 text-xl font-bold">
                <ClipboardList className="h-5 w-5 text-sky-400" /> Avaliação do Curso
              </h2>
              {(() => {
                const lockedByLessons = Boolean(
                  !isAdmin && courseExam.require_all_lessons && totals.total > 0 && totals.completed < totals.total,
                );
                const examCardInner = (
                  <>
                    <div className="flex items-start gap-4">
                      <div
                        className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${bestExamAttempt?.passed
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : lockedByLessons
                            ? 'bg-white/5 text-slate-400'
                            : 'bg-sky-500/15 text-sky-300'
                          }`}
                      >
                        {bestExamAttempt?.passed ? (
                          <Award className="h-6 w-6" />
                        ) : lockedByLessons ? (
                          <Lock className="h-6 w-6" />
                        ) : (
                          <ClipboardList className="h-6 w-6" />
                        )}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-white transition-colors group-hover:text-sky-300">
                            {courseExam.title}
                          </h3>
                          {isAdmin && !courseExam.is_published && (
                            <span className="badge bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35">Rascunho</span>
                          )}
                          {bestExamAttempt?.passed && (
                            <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                              <CheckCircle2 className="h-3 w-3" /> Aprovado ({bestExamAttempt.score_percent}%)
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-sm text-slate-400">
                          Nota mínima: <strong className="text-slate-200">{courseExam.passing_score}%</strong>
                          {courseExam.max_attempts != null && ` · Até ${courseExam.max_attempts} tentativa(s)`}
                        </p>
                        {lockedByLessons && (
                          <p className="mt-1 text-xs text-amber-200/90">
                            Conclua todas as aulas ({totals.completed}/{totals.total}) para liberar a prova.
                          </p>
                        )}
                      </div>
                    </div>
                    {lockedByLessons ? (
                      <span className="btn-secondary btn-sm cursor-not-allowed opacity-60">
                        <Lock className="h-4 w-4" /> Bloqueada
                      </span>
                    ) : (
                      <span className="btn-primary shrink-0">
                        {bestExamAttempt ? 'Ver resultado / Refazer' : 'Fazer Prova'} <ChevronRight className="h-4 w-4" />
                      </span>
                    )}
                  </>
                );

                return lockedByLessons ? (
                  <div className="card flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center">
                    {examCardInner}
                  </div>
                ) : (
                  <Link
                    to={`/app/curso/${course.id}/prova`}
                    className="card group flex flex-col items-start justify-between gap-4 p-5 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-sky-400/45 hover:shadow-lg sm:flex-row sm:items-center"
                  >
                    {examCardInner}
                  </Link>
                );
              })()}
            </section>
          )}

        </div>

        {user && (
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <CourseChatBox
              courseId={course.id}
              studentId={user.id}
              instructorName={course.instructor_name}
              lessons={orderedLessons}
              className="mt-0"
            />
          </aside>
        )}
      </div>

      <TypingGameSection courseId={course.id} userId={user?.id} />

      <GamesAnnouncementModal
        open={showGamesAnnouncement}
        onClose={() => setShowGamesAnnouncement(false)}
        onGoToGames={() => {
          window.setTimeout(() => {
            document.getElementById('typing-game-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 80);
        }}
      />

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
