import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  GraduationCap,
  Hourglass,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useChatNotifications } from '../../contexts/ChatNotificationsContext';
import type { Course, Enrollment, LessonOutline } from '../../types/database';
import { fetchUserProgress } from '../../hooks/useCourseData';
import ProgressBar from '../../components/ProgressBar';
import { CourseStatusBadge, HiddenBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader, Spinner, useToast } from '../../components/ui';
import { percent } from '../../lib/progress';
import { assetUrl } from '../../lib/format';

interface CourseCard extends Course {
  total: number;
  completed: number;
  percent: number;
  enrollment: Enrollment | null;
}

export default function MyCoursesPage() {
  const { user, profile, isAdmin } = useAuth();
  const { studentUnreadByCourse } = useChatNotifications();
  const toast = useToast();
  const [courses, setCourses] = useState<CourseCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requestingId, setRequestingId] = useState<string | null>(null);

  const loadCourses = useCallback(async () => {
    if (!user) return;
    setError(null);
    try {
      const [{ data: courseRows, error: cErr }, { data: enrRows, error: eErr }] = await Promise.all([
        supabase.from('courses').select('*').order('created_at'),
        supabase.from('enrollments').select('*').eq('user_id', user.id),
      ]);
      if (cErr) throw cErr;
      if (eErr) throw eErr;

      const enrMap = new Map<string, Enrollment>();
      for (const raw of (enrRows ?? []) as Enrollment[]) {
        enrMap.set(raw.course_id, { ...raw, status: raw.status ?? 'approved' });
      }

      const allCourses = ((courseRows ?? []) as Course[]).filter((c) => isAdmin || !c.is_hidden);
      const approvedCourses = allCourses.filter((c) => isAdmin || enrMap.get(c.id)?.status === 'approved');

      const lessonsByCourseId = new Map<string, LessonOutline[]>();
      await Promise.all(
        approvedCourses.map(async (c) => {
          const { data, error: lErr } = await supabase.rpc('get_course_lessons', { p_course_id: c.id });
          if (lErr) throw lErr;
          lessonsByCourseId.set(c.id, (data ?? []) as LessonOutline[]);
        }),
      );

      const allLessonIds = Array.from(lessonsByCourseId.values())
        .flat()
        .map((l) => l.id);
      const progress = await fetchUserProgress(user.id, allLessonIds);
      const doneSet = new Set(progress.filter((p) => p.completed).map((p) => p.lesson_id));

      const cards: CourseCard[] = allCourses.map((c) => {
        const ls = lessonsByCourseId.get(c.id) ?? [];
        const done = ls.filter((l) => doneSet.has(l.id)).length;
        return {
          ...c,
          total: ls.length,
          completed: done,
          percent: percent(done, ls.length),
          enrollment: enrMap.get(c.id) ?? null,
        };
      });
      setCourses(cards);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    void loadCourses();
  }, [loadCourses]);

  const requestEnrollment = async (course: CourseCard) => {
    if (!user || requestingId) return;
    setRequestingId(course.id);
    try {
      if (course.enrollment?.status === 'rejected') {
        const { data, error: rpcErr } = await supabase.rpc('resubmit_enrollment_request', {
          p_course_id: course.id,
        });
        if (rpcErr) throw rpcErr;
        const updated = (data as Enrollment | null) ?? {
          ...course.enrollment,
          status: 'pending' as const,
          requested_at: new Date().toISOString(),
          reviewed_at: null,
          reviewed_by: null,
          rejection_reason: null,
        };
        setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, enrollment: updated } : c)));
        toast('success', `Solicitação reenviada para "${course.title}"! Aguarde a aprovação da administração.`);
      } else {
        const { data, error: insErr } = await supabase
          .from('enrollments')
          .insert({ user_id: user.id, course_id: course.id, status: 'pending' })
          .select()
          .single();
        if (insErr) {
          if (insErr.code === '23505') {
            toast('info', 'Você já possui uma solicitação registrada para este curso.');
            await loadCourses();
            return;
          }
          throw insErr;
        }
        setCourses((prev) =>
          prev.map((c) => (c.id === course.id ? { ...c, enrollment: data as Enrollment } : c)),
        );
        toast('success', `Solicitação enviada para "${course.title}"! Você receberá um e-mail assim que for aprovada.`);
      }
    } catch (e) {
      toast('error', (e as Error).message || 'Não foi possível enviar sua solicitação.');
    } finally {
      setRequestingId(null);
    }
  };

  const approvedList = useMemo(
    () => courses.filter((c) => isAdmin || c.enrollment?.status === 'approved'),
    [courses, isAdmin],
  );
  const availableList = useMemo(
    () => (isAdmin ? [] : courses.filter((c) => c.enrollment?.status !== 'approved')),
    [courses, isAdmin],
  );

  return (
    <div className="animate-fade-up space-y-10">
      <div>
        <p className="text-sm text-slate-400">Olá, {profile?.full_name?.split(' ')[0]} 👋</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Meus Cursos</h1>
        {isAdmin && <p className="mt-1 text-sm text-amber-200/80">Como admin, você vê todos os cursos da plataforma.</p>}
      </div>

      {error && <Alert>{error}</Alert>}

      {loading ? (
        <PageLoader />
      ) : courses.length === 0 ? (
        <EmptyState icon={<Hourglass className="h-7 w-7" />} title="Nenhum curso disponível no momento">
          <p>Assim que novos cursos forem publicados pela igreja, eles aparecerão aqui para solicitação de inscrição.</p>
          <Link to="/" className="btn-secondary mt-5">
            Voltar à página inicial
          </Link>
        </EmptyState>
      ) : (
        <>
          {/* Cursos aprovados / matriculados (ou todos para admin) */}
          {approvedList.length > 0 && (
            <section className="space-y-4">
              {!isAdmin && availableList.length > 0 && (
                <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" /> Cursos em andamento
                </h2>
              )}
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {approvedList.map((c) => (
                  <Link
                    key={c.id}
                    to={`/app/curso/${c.id}`}
                    className="card group flex flex-col overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:border-sky-400/45 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                  >
                    <div className="relative aspect-video overflow-hidden bg-navy-950">
                      {c.thumbnail_url ? (
                        <img
                          src={assetUrl(c.thumbnail_url)}
                          alt={c.title}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="grid h-full place-items-center text-sky-400/50">
                          <BookOpen className="h-12 w-12" />
                        </div>
                      )}
                      <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                        {c.is_hidden && <HiddenBadge />}
                        {!isAdmin && (
                          <span className="badge bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40 backdrop-blur">
                            Matriculado
                          </span>
                        )}
                        {(studentUnreadByCourse.get(c.id) ?? 0) > 0 && (
                          <span className="badge bg-amber-500/25 text-amber-200 ring-1 ring-amber-400/50 backdrop-blur">
                            <MessageSquare className="h-3 w-3" /> {studentUnreadByCourse.get(c.id)} nova
                            {(studentUnreadByCourse.get(c.id) ?? 0) > 1 ? 's respostas' : ' resposta'}
                          </span>
                        )}
                        {isAdmin && c.enrollment?.status !== 'approved' && (
                          <span className="badge bg-navy-900/80 text-slate-300 ring-1 ring-white/15">Não matriculado</span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <span className="text-lg font-bold leading-snug text-white transition-colors group-hover:text-sky-300">
                        {c.title}
                      </span>
                      {c.instructor_name && (
                        <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                          <GraduationCap className="h-4 w-4 text-sky-400" /> Instrutor: {c.instructor_name}
                        </p>
                      )}
                      {c.description && <p className="mt-2 line-clamp-2 text-xs text-slate-400">{c.description}</p>}
                      <div className="mt-auto pt-5">
                        <ProgressBar
                          value={c.percent}
                          label="Evolução do curso"
                          detail={`${c.completed} de ${c.total} aulas concluídas`}
                        />
                        <span className="btn-primary mt-4 w-full">
                          {c.completed > 0 ? 'Continuar curso' : 'Acessar curso'} <ChevronRight className="h-4 w-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Cursos disponíveis para solicitação / pendentes / recusados */}
          {availableList.length > 0 && (
            <section className="space-y-4">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-white">
                  <BookOpen className="h-5 w-5 text-sky-400" />
                  {approvedList.length > 0 ? 'Outros cursos disponíveis' : 'Cursos disponíveis para inscrição'}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Solicite sua inscrição no curso desejado. Assim que a administração aprovar, o acesso é liberado e você recebe um e-mail de confirmação.
                </p>
              </div>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {availableList.map((c) => {
                  const status = c.enrollment?.status ?? null;
                  const busy = requestingId === c.id;
                  return (
                    <div
                      key={c.id}
                      className="card flex flex-col overflow-hidden transition-[border-color] duration-200 hover:border-sky-400/35"
                    >
                      <Link to={`/app/curso/${c.id}`} className="relative aspect-video overflow-hidden bg-navy-950">
                        {c.thumbnail_url ? (
                          <img src={assetUrl(c.thumbnail_url)} alt={c.title} className="h-full w-full object-cover" />
                        ) : (
                          <div className="grid h-full place-items-center text-sky-400/50">
                            <BookOpen className="h-12 w-12" />
                          </div>
                        )}
                        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                          <CourseStatusBadge status={c.enrollment_status} backdrop />
                          {status === 'pending' && (
                            <span className="badge bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40 backdrop-blur">
                              <Clock className="h-3 w-3" /> Aguardando aprovação
                            </span>
                          )}
                          {status === 'rejected' && (
                            <span className="badge bg-red-500/20 text-red-200 ring-1 ring-red-400/40 backdrop-blur">
                              <XCircle className="h-3 w-3" /> Solicitação recusada
                            </span>
                          )}
                        </div>
                      </Link>
                      <div className="flex flex-1 flex-col p-5">
                        <Link to={`/app/curso/${c.id}`} className="text-lg font-bold leading-snug hover:text-sky-300">
                          {c.title}
                        </Link>
                        {c.instructor_name && (
                          <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                            <GraduationCap className="h-4 w-4 text-sky-400" /> Instrutor: {c.instructor_name}
                          </p>
                        )}
                        {c.description && <p className="mt-2 line-clamp-2 text-xs text-slate-400">{c.description}</p>}

                        <div className="mt-auto space-y-2.5 pt-5">
                          {status === 'pending' && (
                            <button
                              type="button"
                              disabled
                              className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-2.5 text-center text-xs font-semibold text-amber-200"
                            >
                              <Clock className="h-4 w-4 shrink-0" /> Inscrição solicitada (Aguardando aprovação)
                            </button>
                          )}

                          {status === 'rejected' && (
                            <>
                              <div className="rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-xs text-red-200">
                                <p className="font-semibold">Solicitação recusada</p>
                                {c.enrollment?.rejection_reason && (
                                  <p className="mt-1 text-red-100/90">Motivo: {c.enrollment.rejection_reason}</p>
                                )}
                              </div>
                              <button
                                type="button"
                                className="btn-primary w-full"
                                disabled={busy}
                                onClick={() => void requestEnrollment(c)}
                              >
                                {busy ? <Spinner className="h-4 w-4 text-current" /> : <RotateCcw className="h-4 w-4" />}
                                Reenviar solicitação
                              </button>
                            </>
                          )}

                          {status === null &&
                            ((c.enrollment_status ?? 'open') === 'closed' ? (
                              <button
                                type="button"
                                disabled
                                className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-red-400/30 bg-red-500/15 px-4 py-2.5 text-center text-xs font-semibold text-red-200"
                              >
                                <Lock className="h-4 w-4 shrink-0" /> Inscrições encerradas
                              </button>
                            ) : (c.enrollment_status ?? 'open') === 'soon' ? (
                              <button
                                type="button"
                                disabled
                                className="inline-flex min-h-[44px] w-full cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/15 px-4 py-2.5 text-center text-xs font-semibold text-amber-200"
                              >
                                <Clock className="h-4 w-4 shrink-0" /> Inscrições em breve
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="btn-primary w-full"
                                disabled={busy}
                                onClick={() => void requestEnrollment(c)}
                              >
                                {busy ? <Spinner className="h-4 w-4 text-current" /> : <Send className="h-4 w-4" />}
                                Solicitar inscrição
                              </button>
                            ))}

                          <Link to={`/app/curso/${c.id}`} className="btn-ghost btn-sm w-full text-slate-300">
                            Ver detalhes do curso <ChevronRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
