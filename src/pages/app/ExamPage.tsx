import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  ClipboardList,
  Lock,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useCourseData } from '../../hooks/useCourseData';
import type { CourseExam, ExamAttempt, StudentExamQuestion } from '../../types/database';
import Breadcrumbs from '../../components/Breadcrumbs';
import { Alert, EmptyState, PageLoader, Spinner, useConfirm, useToast } from '../../components/ui';
import { formatDateTime } from '../../lib/format';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function ExamPage() {
  const { courseId } = useParams();
  const { user, isAdmin } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { course, totals, loading: courseLoading, error: courseError } = useCourseData(courseId);

  const [exam, setExam] = useState<CourseExam | null>(null);
  const [questions, setQuestions] = useState<StudentExamQuestion[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [loadingExam, setLoadingExam] = useState(true);
  const [examError, setExamError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState<ExamAttempt | null>(null);

  const loadExam = useCallback(async () => {
    if (!courseId || !user) return;
    setExamError(null);
    setLoadingExam(true);
    try {
      const { data: examRow, error: eErr } = await supabase
        .from('course_exams')
        .select('*')
        .eq('course_id', courseId)
        .maybeSingle();

      if (eErr) throw eErr;
      const found = (examRow as CourseExam | null) ?? null;
      setExam(found);

      if (!found) {
        setQuestions([]);
        setAttempts([]);
        return;
      }

      const [qRes, aRes] = await Promise.all([
        supabase.rpc('get_course_exam_questions', { p_exam_id: found.id }),
        supabase
          .from('exam_attempts')
          .select('*')
          .eq('exam_id', found.id)
          .eq('user_id', user.id)
          .order('submitted_at', { ascending: false }),
      ]);
      if (qRes.error) throw qRes.error;
      if (aRes.error) throw aRes.error;

      setQuestions(
        ((qRes.data ?? []) as StudentExamQuestion[]).map((q) => ({
          ...q,
          options: Array.isArray(q.options) ? q.options : [],
        })),
      );
      setAttempts((aRes.data ?? []) as ExamAttempt[]);
    } catch (e) {
      setExamError((e as Error).message);
    } finally {
      setLoadingExam(false);
    }
  }, [courseId, user]);

  useEffect(() => {
    if (!courseLoading && course) {
      void loadExam();
    } else if (!courseLoading && !course) {
      setLoadingExam(false);
    }
  }, [courseLoading, course, loadExam]);

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const lockedByLessons = Boolean(
    !isAdmin && exam?.require_all_lessons && totals.total > 0 && totals.completed < totals.total,
  );
  const attemptsExhausted = Boolean(
    !isAdmin && exam?.max_attempts != null && attempts.length >= exam.max_attempts,
  );
  const bestAttempt = useMemo(() => {
    if (attempts.length === 0) return null;
    return attempts.reduce((best, cur) => (cur.score_percent > best.score_percent ? cur : best), attempts[0]);
  }, [attempts]);

  const handleSubmit = async () => {
    if (!exam || submitting) return;
    if (answeredCount < questions.length) {
      const missing = questions.length - answeredCount;
      const ok = await confirm({
        title: 'Enviar prova com questões em branco?',
        message: (
          <>
            Você ainda deixou <strong>{missing} questão(ões)</strong> sem responder. Deseja enviar mesmo assim?
          </>
        ),
        confirmLabel: 'Enviar prova',
      });
      if (!ok) return;
    } else {
      const ok = await confirm({
        title: 'Confirmar envio da prova',
        message: 'Tem certeza que deseja finalizar e enviar suas respostas para correção?',
        confirmLabel: 'Finalizar e enviar',
      });
      if (!ok) return;
    }

    setSubmitting(true);
    try {
      const { data, error } = await supabase.rpc('submit_exam_attempt', {
        p_exam_id: exam.id,
        p_answers: answers,
      });
      if (error) throw error;
      const attempt = data as ExamAttempt;
      setLastResult(attempt);
      setAttempts((prev) => [attempt, ...prev]);
      setAnswers({});
      toast(
        attempt.passed ? 'success' : 'info',
        attempt.passed
          ? `Parabéns! Você foi aprovado com ${attempt.score_percent}%!`
          : `Prova corrigida: ${attempt.score_percent}% (${attempt.correct_count}/${attempt.total_questions} acertos).`,
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      toast('error', (e as Error).message || 'Não foi possível enviar a prova.');
    } finally {
      setSubmitting(false);
    }
  };

  if (courseLoading || loadingExam) return <PageLoader />;
  if (courseError) return <Alert>{courseError}</Alert>;
  if (examError) return <Alert>{examError}</Alert>;

  if (!course || !exam) {
    return (
      <EmptyState icon={<ClipboardList className="h-7 w-7" />} title="Prova indisponível">
        <p>Este curso ainda não possui uma prova publicada para você.</p>
        <Link to={courseId ? `/app/curso/${courseId}` : '/app'} className="btn-primary mt-5">
          Voltar ao curso
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className="animate-fade-up mx-auto max-w-3xl space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Meus Cursos', to: '/app' },
          { label: course.title, to: `/app/curso/${course.id}` },
          { label: exam.title },
        ]}
      />

      {/* Cabeçalho da Prova */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/30">
                <ClipboardList className="h-3 w-3" /> Avaliação do Curso
              </span>
              {isAdmin && !exam.is_published && (
                <span className="badge bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35">
                  Rascunho (visível apenas para Admin)
                </span>
              )}
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">{exam.title}</h1>
            {exam.description && <p className="mt-2 text-sm leading-relaxed text-slate-300">{exam.description}</p>}
          </div>
          <Link to={`/app/curso/${course.id}`} className="btn-secondary btn-sm shrink-0">
            <ArrowLeft className="h-4 w-4" /> Voltar
          </Link>
        </div>

        <div className="mt-4 flex flex-wrap gap-3 border-t border-white/10 pt-4 text-xs text-slate-300">
          <span className="rounded-lg border border-white/10 bg-navy-950/50 px-3 py-1.5">
            Questões: <strong className="text-white">{questions.length}</strong>
          </span>
          <span className="rounded-lg border border-white/10 bg-navy-950/50 px-3 py-1.5">
            Nota mínima: <strong className="text-sky-300">{exam.passing_score}%</strong>
          </span>
          <span className="rounded-lg border border-white/10 bg-navy-950/50 px-3 py-1.5">
            Tentativas:{' '}
            <strong className="text-white">
              {attempts.length}
              {exam.max_attempts != null ? ` / ${exam.max_attempts}` : ' (ilimitadas)'}
            </strong>
          </span>
          {bestAttempt && (
            <span
              className={`rounded-lg border px-3 py-1.5 font-semibold ${
                bestAttempt.passed
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-200'
                  : 'border-amber-500/30 bg-amber-500/15 text-amber-200'
              }`}
            >
              Melhor nota: {bestAttempt.score_percent}%
            </span>
          )}
        </div>
      </section>

      {/* Resultado imediato após envio */}
      {lastResult && (
        <section
          className={`card p-6 text-center ${
            lastResult.passed ? 'border-emerald-400/40 bg-emerald-500/10' : 'border-amber-400/40 bg-amber-500/10'
          }`}
        >
          {lastResult.passed ? (
            <Award className="mx-auto h-12 w-12 text-emerald-300" />
          ) : (
            <XCircle className="mx-auto h-12 w-12 text-amber-300" />
          )}
          <h2 className="mt-3 text-2xl font-extrabold text-white">
            {lastResult.passed ? 'Parabéns! Você foi aprovado!' : 'Você ainda não atingiu a nota mínima'}
          </h2>
          <p className="mt-1 text-base text-slate-200">
            Nota: <strong className="text-white">{lastResult.score_percent}%</strong> ({lastResult.correct_count} de{' '}
            {lastResult.total_questions} acertos) · Mínimo exigido: {exam.passing_score}%
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link to={`/app/curso/${course.id}`} className="btn-secondary">
              <ArrowLeft className="h-4 w-4" /> Voltar para o curso
            </Link>
            {!attemptsExhausted && (
              <button type="button" className="btn-primary" onClick={() => setLastResult(null)}>
                <RotateCcw className="h-4 w-4" /> Refazer prova
              </button>
            )}
          </div>
        </section>
      )}

      {/* Bloqueio por aulas não concluídas */}
      {lockedByLessons ? (
        <EmptyState icon={<Lock className="h-7 w-7" />} title="Prova bloqueada">
          <p>
            Conclua todas as aulas do curso ({totals.completed} de {totals.total} concluídas) para liberar esta prova.
          </p>
          <Link to={`/app/curso/${course.id}`} className="btn-primary mt-5">
            Continuar aulas
          </Link>
        </EmptyState>
      ) : attemptsExhausted && !lastResult ? (
        <EmptyState icon={<Award className="h-7 w-7" />} title="Limite de tentativas atingido">
          <p>
            Você utilizou todas as {exam.max_attempts} tentativa(s) permitidas. Sua melhor nota foi{' '}
            <strong className="text-white">{bestAttempt?.score_percent ?? 0}%</strong>.
          </p>
          <Link to={`/app/curso/${course.id}`} className="btn-secondary mt-5">
            Voltar ao curso
          </Link>
        </EmptyState>
      ) : questions.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-7 w-7" />} title="Nenhuma questão cadastrada ainda">
          A coordenação ainda está finalizando as questões desta prova.
        </EmptyState>
      ) : !lastResult ? (
        /* Formulário de Questões */
        <div className="space-y-4">
          {questions.map((q, idx) => {
            const selected = answers[q.id];
            return (
              <div key={q.id} className="card p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  Questão {idx + 1} de {questions.length}
                </p>
                <p className="mt-1.5 text-base font-semibold leading-snug text-white">{q.question_text}</p>
                <div className="mt-4 space-y-2" role="radiogroup" aria-label={`Alternativas da questão ${idx + 1}`}>
                  {q.options.map((opt, oIdx) => {
                    const checked = selected === oIdx;
                    return (
                      <label
                        key={oIdx}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm transition-colors ${
                          checked
                            ? 'border-sky-400 bg-sky-500/15 text-white'
                            : 'border-white/10 bg-navy-950/50 text-slate-200 hover:border-white/25 hover:bg-white/5'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${q.id}`}
                          checked={checked}
                          onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-sky-400"
                        />
                        <span className="font-bold text-sky-300">{OPTION_LETTERS[oIdx] ?? oIdx + 1})</span>
                        <span className="flex-1">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="card flex flex-col items-center justify-between gap-4 p-5 sm:flex-row">
            <p className="text-sm text-slate-300">
              Respondidas: <strong className="text-white">{answeredCount}</strong> de{' '}
              <strong className="text-white">{questions.length}</strong> questões
            </p>
            <button
              type="button"
              className="btn-primary w-full sm:w-auto"
              disabled={submitting}
              onClick={() => void handleSubmit()}
            >
              {submitting ? <Spinner className="h-4 w-4 text-current" /> : <Send className="h-4 w-4" />}
              Enviar Prova
            </button>
          </div>
        </div>
      ) : null}

      {/* Histórico de Tentativas */}
      {attempts.length > 0 && (
        <section className="card p-5">
          <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-300">Histórico de tentativas</h3>
          <ul className="divide-y divide-white/10 text-sm">
            {attempts.map((a, idx) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2">
                  {a.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : (
                    <XCircle className="h-4 w-4 text-red-400" />
                  )}
                  <span className="font-semibold text-white">
                    Tentativa #{attempts.length - idx}: {a.score_percent}%
                  </span>
                  <span className="text-xs text-slate-400">
                    ({a.correct_count}/{a.total_questions} acertos)
                  </span>
                </div>
                <span className="text-xs text-slate-400">{formatDateTime(a.submitted_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
