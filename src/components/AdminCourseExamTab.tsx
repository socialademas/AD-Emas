import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  ClipboardList,
  Pencil,
  Plus,
  Save,
  Trash2,
  XCircle,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { CourseExam, ExamAttempt, ExamQuestion, Profile } from '../types/database';
import { Alert, EmptyState, Modal, PageLoader, Spinner, Toggle, useConfirm, useToast } from './ui';
import { formatDateTime } from '../lib/format';

interface AdminCourseExamTabProps {
  courseId: string;
  courseTitle: string;
  profiles: Profile[];
}

interface QuestionForm {
  id?: string;
  question_text: string;
  options: string[];
  correct_option_index: number;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function AdminCourseExamTab({ courseId, courseTitle, profiles }: AdminCourseExamTabProps) {
  const toast = useToast();
  const confirm = useConfirm();

  const [exam, setExam] = useState<CourseExam | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Formulário de configuração da prova
  const [title, setTitle] = useState(`Prova Final — ${courseTitle}`);
  const [description, setDescription] = useState('');
  const [passingScore, setPassingScore] = useState('70');
  const [maxAttempts, setMaxAttempts] = useState('');
  const [requireAllLessons, setRequireAllLessons] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [savingExam, setSavingExam] = useState(false);

  // Modal de criação/edição de questão
  const [qModal, setQModal] = useState<QuestionForm | null>(null);
  const [savingQuestion, setSavingQuestion] = useState(false);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const { data: examRow, error: eErr } = await supabase
        .from('course_exams')
        .select('*')
        .eq('course_id', courseId)
        .maybeSingle();

      if (eErr) {
        if (eErr.code === '42P01') {
          setError(
            'A tabela de provas ainda não existe no banco de dados. Execute a migration supabase/migrations/20261224_course_exams.sql no Supabase SQL Editor.',
          );
          return;
        }
        throw eErr;
      }

      const found = (examRow as CourseExam | null) ?? null;
      setExam(found);

      if (found) {
        setTitle(found.title);
        setDescription(found.description ?? '');
        setPassingScore(String(found.passing_score));
        setMaxAttempts(found.max_attempts != null ? String(found.max_attempts) : '');
        setRequireAllLessons(Boolean(found.require_all_lessons));
        setIsPublished(Boolean(found.is_published));

        const [qRes, aRes] = await Promise.all([
          supabase.from('exam_questions').select('*').eq('exam_id', found.id).order('order_index').order('created_at'),
          supabase.from('exam_attempts').select('*').eq('exam_id', found.id).order('submitted_at', { ascending: false }),
        ]);
        if (qRes.error) throw qRes.error;
        if (aRes.error) throw aRes.error;

        setQuestions(
          ((qRes.data ?? []) as ExamQuestion[]).map((q) => ({
            ...q,
            options: Array.isArray(q.options) ? q.options : [],
          })),
        );
        setAttempts((aRes.data ?? []) as ExamAttempt[]);
      } else {
        setTitle(`Prova Final — ${courseTitle}`);
        setDescription('');
        setPassingScore('70');
        setMaxAttempts('');
        setRequireAllLessons(false);
        setIsPublished(false);
        setQuestions([]);
        setAttempts([]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [courseId, courseTitle]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveExamConfig = async (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return toast('error', 'Informe o título da prova.');

    const parsedPassing = Number(passingScore);
    if (!Number.isFinite(parsedPassing) || parsedPassing < 0 || parsedPassing > 100) {
      return toast('error', 'A nota mínima deve ser um número entre 0 e 100.');
    }

    let parsedMax: number | null = null;
    if (maxAttempts.trim()) {
      const n = Number(maxAttempts);
      if (!Number.isInteger(n) || n < 1) {
        return toast('error', 'O limite de tentativas deve ser um número inteiro maior ou igual a 1 (ou vazio para ilimitado).');
      }
      parsedMax = n;
    }

    if (isPublished && questions.length === 0 && exam) {
      toast('info', 'A prova foi salva como publicada — adicione pelo menos 1 questão para que os alunos possam responder.');
    }

    setSavingExam(true);
    try {
      const payload = {
        course_id: courseId,
        title: cleanTitle,
        description: description.trim() || null,
        passing_score: Math.round(parsedPassing),
        max_attempts: parsedMax,
        require_all_lessons: requireAllLessons,
        is_published: isPublished,
        updated_at: new Date().toISOString(),
      };

      if (exam) {
        const { error: updErr } = await supabase.from('course_exams').update(payload).eq('id', exam.id);
        if (updErr) throw updErr;
        toast('success', 'Configurações da prova atualizadas!');
      } else {
        const { error: insErr } = await supabase.from('course_exams').insert(payload);
        if (insErr) throw insErr;
        toast('success', 'Prova criada! Agora adicione as questões abaixo.');
      }
      await load();
    } catch (err) {
      toast('error', (err as Error).message);
    } finally {
      setSavingExam(false);
    }
  };

  const deleteExam = async () => {
    if (!exam) return;
    const ok = await confirm({
      title: 'Excluir prova do curso',
      message: (
        <>
          Tem certeza que deseja excluir <strong>{exam.title}</strong>? Todas as questões ({questions.length}) e resultados
          registrados ({attempts.length}) serão apagados permanentemente.
        </>
      ),
      confirmLabel: 'Excluir prova',
      danger: true,
    });
    if (!ok) return;
    const { error: delErr } = await supabase.from('course_exams').delete().eq('id', exam.id);
    if (delErr) return toast('error', delErr.message);
    toast('success', 'Prova excluída.');
    await load();
  };

  /* --------------------------- QUESTÕES --------------------------- */

  const openNewQuestion = () => {
    setQModal({
      question_text: '',
      options: ['', '', '', ''],
      correct_option_index: 0,
    });
  };

  const openEditQuestion = (q: ExamQuestion) => {
    setQModal({
      id: q.id,
      question_text: q.question_text,
      options: q.options.length >= 2 ? [...q.options] : ['', ''],
      correct_option_index: q.correct_option_index,
    });
  };

  const saveQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!exam || !qModal) return;

    const cleanText = qModal.question_text.trim();
    if (!cleanText) return toast('error', 'Digite o enunciado da questão.');

    const cleanOptions = qModal.options.map((o) => o.trim());
    if (cleanOptions.length < 2) return toast('error', 'Informe pelo menos 2 alternativas.');
    if (cleanOptions.some((o) => !o)) return toast('error', 'Preencha todas as alternativas (ou remova as vazias).');

    const safeCorrect = Math.min(Math.max(0, qModal.correct_option_index), cleanOptions.length - 1);

    setSavingQuestion(true);
    try {
      const payload = {
        exam_id: exam.id,
        question_text: cleanText,
        options: cleanOptions,
        correct_option_index: safeCorrect,
      };
      if (qModal.id) {
        const { error: updErr } = await supabase.from('exam_questions').update(payload).eq('id', qModal.id);
        if (updErr) throw updErr;
        toast('success', 'Questão atualizada!');
      } else {
        const { error: insErr } = await supabase
          .from('exam_questions')
          .insert({ ...payload, order_index: questions.length });
        if (insErr) throw insErr;
        toast('success', 'Questão adicionada!');
      }
      setQModal(null);
      await load();
    } catch (err) {
      toast('error', (err as Error).message);
    } finally {
      setSavingQuestion(false);
    }
  };

  const deleteQuestion = async (q: ExamQuestion) => {
    const ok = await confirm({
      title: 'Excluir questão',
      message: <>Deseja remover esta questão da prova?</>,
      confirmLabel: 'Excluir',
      danger: true,
    });
    if (!ok) return;
    const { error: delErr } = await supabase.from('exam_questions').delete().eq('id', q.id);
    if (delErr) return toast('error', delErr.message);
    toast('success', 'Questão removida.');
    await load();
  };

  const moveQuestion = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    const a = questions[idx];
    const b = questions[target];
    const [r1, r2] = await Promise.all([
      supabase.from('exam_questions').update({ order_index: target }).eq('id', a.id),
      supabase.from('exam_questions').update({ order_index: idx }).eq('id', b.id),
    ]);
    if (r1.error || r2.error) return toast('error', 'Não foi possível reordenar as questões.');
    await load();
  };

  if (loading) return <PageLoader />;

  return (
    <div className="space-y-6">
      {error && <Alert>{error}</Alert>}

      {/* 1. Configurações da Prova */}
      <form onSubmit={saveExamConfig} className="card space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-white">
              <ClipboardList className="h-5 w-5 text-sky-400" />
              {exam ? 'Configurações da Prova' : 'Criar Prova do Curso'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Configure a nota mínima, limite de tentativas e se a prova exige 100% das aulas concluídas.
            </p>
          </div>
          {exam && (
            <span
              className={`badge ${
                exam.is_published
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35'
              }`}
            >
              {exam.is_published ? 'Publicada para alunos' : 'Rascunho (oculta)'}
            </span>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="exam-title">
              Título da prova
            </label>
            <input
              id="exam-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex.: Prova Final — Curso de Informática"
              required
            />
          </div>

          <div className="sm:col-span-2">
            <label className="label" htmlFor="exam-desc">
              Instruções para o aluno (opcional)
            </label>
            <textarea
              id="exam-desc"
              className="input min-h-[4.5rem] resize-y py-2"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Leia cada questão com atenção. Você precisa acertar pelo menos 70% para ser aprovado."
            />
          </div>

          <div>
            <label className="label" htmlFor="exam-passing">
              Nota mínima para aprovação (%)
            </label>
            <input
              id="exam-passing"
              type="number"
              min={0}
              max={100}
              className="input"
              value={passingScore}
              onChange={(e) => setPassingScore(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="exam-max-attempts">
              Limite de tentativas (vazio = ilimitadas)
            </label>
            <input
              id="exam-max-attempts"
              type="number"
              min={1}
              className="input"
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(e.target.value)}
              placeholder="Ilimitadas"
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-navy-950/40 px-4 py-3">
            <Toggle
              checked={isPublished}
              onChange={setIsPublished}
              label="Publicar prova para alunos matriculados"
            />
          </div>

          <div className="rounded-xl border border-white/10 bg-navy-950/40 px-4 py-3">
            <Toggle
              checked={requireAllLessons}
              onChange={setRequireAllLessons}
              label="Exigir 100% das aulas concluídas para liberar"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          {exam ? (
            <button type="button" className="btn-danger btn-sm" onClick={() => void deleteExam()}>
              <Trash2 className="h-4 w-4" /> Excluir prova
            </button>
          ) : (
            <span />
          )}
          <button type="submit" className="btn-primary" disabled={savingExam}>
            {savingExam ? <Spinner className="h-4 w-4 text-current" /> : <Save className="h-4 w-4" />}
            {exam ? 'Salvar configurações' : 'Criar prova'}
          </button>
        </div>
      </form>

      {/* 2. Questões da Prova */}
      {exam && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-white">Questões ({questions.length})</h3>
              <p className="text-xs text-slate-400">
                Questões de múltipla escolha com correção automática segura no servidor (o gabarito não é enviado ao aluno).
              </p>
            </div>
            <button type="button" className="btn-primary btn-sm" onClick={openNewQuestion}>
              <Plus className="h-4 w-4" /> Nova questão
            </button>
          </div>

          {questions.length === 0 ? (
            <EmptyState icon={<ClipboardList className="h-7 w-7" />} title="Nenhuma questão cadastrada">
              <p>Adicione questões de múltipla escolha para montar a prova deste curso.</p>
              <button type="button" className="btn-primary mt-4" onClick={openNewQuestion}>
                <Plus className="h-4 w-4" /> Adicionar primeira questão
              </button>
            </EmptyState>
          ) : (
            <div className="space-y-3">
              {questions.map((q, idx) => (
                <div key={q.id} className="card p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                        Questão {idx + 1}
                      </p>
                      <p className="mt-1 font-semibold text-white">{q.question_text}</p>
                      <ul className="mt-3 space-y-1.5">
                        {q.options.map((opt, oIdx) => {
                          const isCorrect = oIdx === q.correct_option_index;
                          return (
                            <li
                              key={oIdx}
                              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs ${
                                isCorrect
                                  ? 'border-emerald-400/40 bg-emerald-500/15 font-semibold text-emerald-200'
                                  : 'border-white/10 bg-navy-950/40 text-slate-300'
                              }`}
                            >
                              <span className="font-bold">{OPTION_LETTERS[oIdx] ?? oIdx + 1})</span>
                              <span className="flex-1">{opt}</span>
                              {isCorrect && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                            </li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={idx === 0}
                        onClick={() => void moveQuestion(idx, -1)}
                        aria-label="Mover questão para cima"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={idx === questions.length - 1}
                        onClick={() => void moveQuestion(idx, 1)}
                        aria-label="Mover questão para baixo"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => openEditQuestion(q)}
                        aria-label="Editar questão"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className="btn-danger btn-sm"
                        onClick={() => void deleteQuestion(q)}
                        aria-label="Excluir questão"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 3. Resultados dos Alunos */}
      {exam && (
        <section className="space-y-3">
          <h3 className="flex items-center gap-2 text-lg font-bold text-white">
            <Award className="h-5 w-5 text-sky-400" /> Resultados dos Alunos ({attempts.length})
          </h3>

          {attempts.length === 0 ? (
            <div className="card p-6 text-center text-sm text-slate-400">
              Nenhum aluno realizou esta prova ainda.
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Aluno</th>
                      <th className="px-4 py-3">Acertos</th>
                      <th className="px-4 py-3">Nota</th>
                      <th className="px-4 py-3">Resultado</th>
                      <th className="px-4 py-3">Enviada em</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {attempts.map((a) => {
                      const st = profileMap.get(a.user_id);
                      return (
                        <tr key={a.id} className="hover:bg-white/[0.02]">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-white">{st?.full_name || 'Aluno'}</div>
                            <div className="text-xs text-slate-400">{st?.email || '—'}</div>
                          </td>
                          <td className="px-4 py-3 tabular-nums text-slate-300">
                            {a.correct_count}/{a.total_questions}
                          </td>
                          <td className="px-4 py-3 font-bold tabular-nums text-white">{a.score_percent}%</td>
                          <td className="px-4 py-3">
                            {a.passed ? (
                              <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                                <CheckCircle2 className="h-3 w-3" /> Aprovado
                              </span>
                            ) : (
                              <span className="badge bg-red-500/15 text-red-300 ring-1 ring-red-500/30">
                                <XCircle className="h-3 w-3" /> Não atingiu
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-400">{formatDateTime(a.submitted_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Modal de Criar/Editar Questão */}
      <Modal
        open={Boolean(qModal)}
        onClose={() => !savingQuestion && setQModal(null)}
        title={qModal?.id ? 'Editar questão' : 'Nova questão'}
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" disabled={savingQuestion} onClick={() => setQModal(null)}>
              Cancelar
            </button>
            <button type="submit" form="exam-question-form" className="btn-primary" disabled={savingQuestion}>
              {savingQuestion ? <Spinner className="h-4 w-4 text-current" /> : <Save className="h-4 w-4" />} Salvar questão
            </button>
          </>
        }
      >
        {qModal && (
          <form id="exam-question-form" onSubmit={saveQuestion} className="space-y-4">
            <div>
              <label className="label" htmlFor="q-text">
                Enunciado da questão
              </label>
              <textarea
                id="q-text"
                className="input min-h-[4.5rem] resize-y py-2"
                rows={3}
                value={qModal.question_text}
                onChange={(e) => setQModal({ ...qModal, question_text: e.target.value })}
                placeholder="Digite a pergunta..."
                required
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="label mb-0">Alternativas (marque a resposta correta)</span>
                {qModal.options.length < 6 && (
                  <button
                    type="button"
                    className="text-xs font-semibold text-sky-300 hover:underline"
                    onClick={() => setQModal({ ...qModal, options: [...qModal.options, ''] })}
                  >
                    + Adicionar alternativa
                  </button>
                )}
              </div>

              {qModal.options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correct-option"
                    checked={qModal.correct_option_index === idx}
                    onChange={() => setQModal({ ...qModal, correct_option_index: idx })}
                    aria-label={`Marcar alternativa ${OPTION_LETTERS[idx] ?? idx + 1} como correta`}
                    className="h-4 w-4 accent-sky-400"
                  />
                  <span className="w-5 text-center text-xs font-bold text-slate-300">
                    {OPTION_LETTERS[idx] ?? idx + 1})
                  </span>
                  <input
                    className="input flex-1"
                    value={opt}
                    onChange={(e) => {
                      const next = [...qModal.options];
                      next[idx] = e.target.value;
                      setQModal({ ...qModal, options: next });
                    }}
                    placeholder={`Texto da alternativa ${OPTION_LETTERS[idx] ?? idx + 1}`}
                    required
                  />
                  {qModal.options.length > 2 && (
                    <button
                      type="button"
                      className="btn-ghost btn-sm text-red-300"
                      onClick={() => {
                        const next = qModal.options.filter((_, i) => i !== idx);
                        const nextCorrect =
                          qModal.correct_option_index === idx
                            ? 0
                            : qModal.correct_option_index > idx
                              ? qModal.correct_option_index - 1
                              : qModal.correct_option_index;
                        setQModal({ ...qModal, options: next, correct_option_index: nextCorrect });
                      }}
                      aria-label="Remover alternativa"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
