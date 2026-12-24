import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  BookOpen,
  ChevronRight,
  Clock,
  GraduationCap,
  Layers,
  PlayCircle,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useCourseData } from '../../hooks/useCourseData';
import { useAuth } from '../../contexts/AuthContext';
import type { Enrollment } from '../../types/database';
import ProgressBar from '../../components/ProgressBar';
import Breadcrumbs from '../../components/Breadcrumbs';
import { HiddenBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader, Spinner, useToast } from '../../components/ui';
import { lessonStatus } from '../../lib/progress';
import { assetUrl } from '../../lib/format';

export default function CoursePage() {
  const { courseId } = useParams();
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const { course, publicCourse, enrollment, setEnrollment, modules, progressMap, totals, loading, error, reload } =
    useCourseData(courseId);
  const [submitting, setSubmitting] = useState(false);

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
          .insert({ user_id: user.id, course_id: publicCourse.id, status: 'pending' })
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

                {status === null && (
                  <>
                    <p className="text-sm text-slate-300">
                      Você ainda não está matriculado neste curso. Envie uma solicitação para a administração liberar seu acesso aos módulos e aulas.
                    </p>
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
                <ProgressBar className="mt-3" size="sm" value={m.percent} label={`${m.completed}/${m.total} aulas`} />
              </div>
              <ChevronRight className="hidden h-5 w-5 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-300 sm:block" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
