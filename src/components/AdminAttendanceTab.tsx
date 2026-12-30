import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  CalendarClock,
  Check,
  CheckCheck,
  Clock,
  MapPin,
  Search,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { logActivity } from '../lib/activityLog';
import type { Course, Lesson, LessonProgress, Module, Profile, StudyModality } from '../types/database';
import { ModalityBadge, ReleaseBadge } from './Badges';
import { EmptyState, Spinner, useConfirm, useToast } from './ui';
import { formatDateTime, formatSessionDateTime, whatsappLink } from '../lib/format';
import { percent } from '../lib/progress';
import ProgressBar from './ProgressBar';

type AttendanceFilter = 'all' | 'present' | 'pending';

interface AdminAttendanceTabProps {
  course: Course;
  modules: Module[];
  lessons: Lesson[];
  enrolledProfiles: Profile[];
  courseProgress: LessonProgress[];
  modalityByUserId?: Map<string, StudyModality | null>;
  initialLessonId?: string | null;
  onGoToContent: () => void;
  onProgressUpdated: (updated: LessonProgress) => void;
  onBulkReload: () => Promise<void>;
}

export default function AdminAttendanceTab({
  course,
  modules,
  lessons,
  enrolledProfiles,
  courseProgress,
  modalityByUserId,
  initialLessonId,
  onGoToContent,
  onProgressUpdated,
  onBulkReload,
}: AdminAttendanceTabProps) {
  const toast = useToast();
  const confirm = useConfirm();

  const moduleMap = useMemo(() => new Map(modules.map((m, idx) => [m.id, { mod: m, index: idx }])), [modules]);

  const inPersonLessons = useMemo(() => {
    return lessons
      .filter((l) => l.lesson_type === 'in_person')
      .sort((a, b) => {
        const ma = moduleMap.get(a.module_id)?.index ?? 0;
        const mb = moduleMap.get(b.module_id)?.index ?? 0;
        return ma !== mb ? ma - mb : a.order_index - b.order_index;
      });
  }, [lessons, moduleMap]);

  const [selectedLessonId, setSelectedLessonId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AttendanceFilter>('all');
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  // Sincroniza aula selecionada quando initialLessonId muda ou lista de aulas muda
  useEffect(() => {
    if (initialLessonId && inPersonLessons.some((l) => l.id === initialLessonId)) {
      setSelectedLessonId(initialLessonId);
      return;
    }
    if (!inPersonLessons.some((l) => l.id === selectedLessonId)) {
      setSelectedLessonId(inPersonLessons[0]?.id ?? '');
    }
  }, [initialLessonId, inPersonLessons, selectedLessonId]);

  const selectedLesson = useMemo(
    () => inPersonLessons.find((l) => l.id === selectedLessonId) ?? null,
    [inPersonLessons, selectedLessonId],
  );

  // Mapa rápido: `${lessonId}:${userId}` -> LessonProgress
  const progressByKey = useMemo(() => {
    const map = new Map<string, LessonProgress>();
    for (const p of courseProgress) {
      map.set(`${p.lesson_id}:${p.user_id}`, p);
    }
    return map;
  }, [courseProgress]);

  const presentCountByLesson = useMemo(() => {
    const counts = new Map<string, number>();
    const enrolledIds = new Set(enrolledProfiles.map((p) => p.id));
    for (const p of courseProgress) {
      if (p.completed && enrolledIds.has(p.user_id)) {
        counts.set(p.lesson_id, (counts.get(p.lesson_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [courseProgress, enrolledProfiles]);

  const filteredStudents = useMemo(() => {
    if (!selectedLesson) return [];
    const q = search.trim().toLowerCase();
    return enrolledProfiles
      .map((student) => {
        const prog = progressByKey.get(`${selectedLesson.id}:${student.id}`);
        const present = Boolean(prog?.completed);
        return { student, prog, present };
      })
      .filter(({ present }) => {
        if (statusFilter === 'present') return present;
        if (statusFilter === 'pending') return !present;
        return true;
      })
      .filter(({ student }) => {
        if (!q) return true;
        return (
          student.full_name.toLowerCase().includes(q) ||
          (student.email ?? '').toLowerCase().includes(q) ||
          (student.phone ?? '').toLowerCase().includes(q)
        );
      });
  }, [enrolledProfiles, selectedLesson, progressByKey, statusFilter, search]);

  const toggleAttendance = async (student: Profile, currentPresent: boolean) => {
    if (!selectedLesson) return;
    const nextPresent = !currentPresent;
    setBusyUserId(student.id);

    const { data, error } = await supabase
      .from('lesson_progress')
      .upsert(
        {
          user_id: student.id,
          lesson_id: selectedLesson.id,
          watched_seconds: 0,
          completed: nextPresent,
          completed_at: nextPresent ? new Date().toISOString() : null,
        },
        { onConflict: 'user_id,lesson_id' },
      )
      .select()
      .maybeSingle();

    setBusyUserId(null);

    if (error) {
      toast('error', `Não foi possível atualizar a presença: ${error.message}`);
      return;
    }

    if (data) {
      onProgressUpdated(data as LessonProgress);
    }

    void logActivity({
      action: 'attendance.update',
      entityType: 'lessons',
      entityId: selectedLesson.id,
      entityLabel: `${selectedLesson.title} — ${student.full_name}`,
      details: {
        course: course.title,
        student: student.full_name,
        status: nextPresent ? 'presente' : 'pendente',
      },
    });

    toast(
      'success',
      nextPresent
        ? `Presença confirmada para ${student.full_name}.`
        : `Presença desmarcada para ${student.full_name}.`,
    );
  };

  const markAllPresent = async () => {
    if (!selectedLesson) return;
    const pendingStudents = enrolledProfiles.filter(
      (s) => !progressByKey.get(`${selectedLesson.id}:${s.id}`)?.completed,
    );
    if (pendingStudents.length === 0) {
      toast('info', 'Todos os alunos matriculados já estão com presença confirmada nesta aula.');
      return;
    }

    const ok = await confirm({
      title: 'Confirmar presença em massa',
      message: (
        <>
          Deseja marcar presença confirmada para <strong>{pendingStudents.length} aluno(s)</strong> pendente(s) na aula{' '}
          <strong>{selectedLesson.title}</strong>?
        </>
      ),
      confirmLabel: 'Confirmar todos',
    });
    if (!ok) return;

    setMarkingAll(true);
    const nowIso = new Date().toISOString();
    const rows = pendingStudents.map((s) => ({
      user_id: s.id,
      lesson_id: selectedLesson.id,
      watched_seconds: 0,
      completed: true,
      completed_at: nowIso,
    }));

    const { error } = await supabase
      .from('lesson_progress')
      .upsert(rows, { onConflict: 'user_id,lesson_id' });

    setMarkingAll(false);
    if (error) {
      toast('error', `Falha ao confirmar presenças em massa: ${error.message}`);
      return;
    }

    void logActivity({
      action: 'attendance.update',
      entityType: 'lessons',
      entityId: selectedLesson.id,
      entityLabel: `${selectedLesson.title} (em massa)`,
      details: {
        course: course.title,
        quantidade: pendingStudents.length,
        status: 'presente',
      },
    });

    toast('success', `Presença confirmada para ${pendingStudents.length} aluno(s)!`);
    await onBulkReload();
  };

  if (inPersonLessons.length === 0) {
    return (
      <EmptyState icon={<MapPin className="h-7 w-7" />} title="Nenhuma aula presencial cadastrada">
        <p>
          Para registrar presença das aulas presenciais (como os encontros de sábado), crie ou edite uma aula na aba{' '}
          <strong>Conteúdo</strong> e marque o tipo como <strong>Presencial</strong>.
        </p>
        <button type="button" className="btn-primary mt-5" onClick={onGoToContent}>
          Ir para Conteúdo
        </button>
      </EmptyState>
    );
  }

  const totalEnrolled = enrolledProfiles.length;
  const selectedPresentCount = selectedLesson ? (presentCountByLesson.get(selectedLesson.id) ?? 0) : 0;
  const selectedPendingCount = Math.max(0, totalEnrolled - selectedPresentCount);
  const selectedPercent = percent(selectedPresentCount, totalEnrolled);

  return (
    <div className="space-y-5">
      {/* Seletor de aula presencial */}
      <div className="card p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <label htmlFor="attendance-lesson-select" className="label flex items-center gap-1.5">
              <MapPin className="h-4 w-4 text-amber-300" /> Selecione a aula presencial
            </label>
            <select
              id="attendance-lesson-select"
              className="input"
              value={selectedLessonId}
              onChange={(e) => setSelectedLessonId(e.target.value)}
            >
              {inPersonLessons.map((l) => {
                const modInfo = moduleMap.get(l.module_id);
                const count = presentCountByLesson.get(l.id) ?? 0;
                const modPrefix = modInfo ? `Módulo ${String(modInfo.index + 1).padStart(2, '0')}` : 'Módulo';
                const when = l.session_at ? ` · ${formatSessionDateTime(l.session_at)}` : '';
                return (
                  <option key={l.id} value={l.id}>
                    {modPrefix} — {l.title}{when} ({count}/{totalEnrolled} presentes)
                  </option>
                );
              })}
            </select>
          </div>

          {selectedLesson && (
            <div className="flex flex-wrap items-center gap-2">
              {selectedLesson.session_at && (
                <span className="badge bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
                  <CalendarClock className="h-3 w-3" /> {formatSessionDateTime(selectedLesson.session_at)}
                </span>
              )}
              {selectedLesson.session_location && (
                <span className="badge bg-white/5 text-slate-200 ring-1 ring-white/15">
                  <MapPin className="h-3 w-3 text-amber-300" /> {selectedLesson.session_location}
                </span>
              )}
              <ReleaseBadge mode={selectedLesson.release_mode} releaseAt={selectedLesson.release_at} />
              {totalEnrolled > 0 && selectedPendingCount > 0 && (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => void markAllPresent()}
                  disabled={markingAll}
                >
                  {markingAll ? <Spinner className="h-3.5 w-3.5" /> : <CheckCheck className="h-3.5 w-3.5 text-emerald-300" />}
                  Marcar todos presentes ({selectedPendingCount})
                </button>
              )}
            </div>
          )}
        </div>

        {selectedLesson && (
          <div className="mt-4 border-t border-white/10 pt-4">
            <ProgressBar
              value={selectedPercent}
              size="sm"
              label={`Presença confirmada: ${selectedPresentCount} de ${totalEnrolled} aluno(s)`}
              detail={
                selectedPendingCount === 0 && totalEnrolled > 0
                  ? 'Todos os alunos matriculados já estão confirmados nesta aula.'
                  : `${selectedPendingCount} pendente(s) · A aula conta no progresso do aluno somente após a confirmação.`
              }
            />
          </div>
        )}
      </div>

      {/* Lista de alunos matriculados para marcação */}
      {totalEnrolled === 0 ? (
        <EmptyState icon={<Users className="h-7 w-7" />} title="Nenhum aluno matriculado neste curso">
          <p>Matricule alunos na aba "Alunos Inscritos no Curso" para registrar a presença nas aulas presenciais.</p>
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                className="input pl-9"
                placeholder="Buscar aluno por nome, e-mail ou WhatsApp…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Todos (${totalEnrolled})` },
                  { id: 'present', label: `Presentes (${selectedPresentCount})` },
                  { id: 'pending', label: `Pendentes (${selectedPendingCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === f.id
                      ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                      : 'bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Encontrados:{' '}
              <strong className="text-sm font-bold tabular-nums text-sky-300">{filteredStudents.length}</strong>{' '}
              de <strong className="tabular-nums text-slate-200">{totalEnrolled}</strong> aluno(s)
            </span>
            {(search.trim() || statusFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
                className="font-semibold text-sky-300 hover:underline"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {filteredStudents.length === 0 ? (
            <div className="card p-8 text-center text-sm text-slate-400">
              Nenhum aluno encontrado com os filtros selecionados.
            </div>
          ) : (
            <div className="card divide-y divide-white/10 overflow-hidden">
              {filteredStudents.map(({ student, prog, present }) => {
                const isBusy = busyUserId === student.id;
                const wa = whatsappLink(student.phone);

                return (
                  <div
                    key={student.id}
                    className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">{student.full_name || 'Sem nome'}</span>
                        {modalityByUserId && <ModalityBadge modality={modalityByUserId.get(student.id)} />}
                        {present ? (
                          <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                            <CalendarCheck2 className="h-3 w-3" /> Presente
                          </span>
                        ) : (
                          <span className="badge bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/30">
                            <Clock className="h-3 w-3" /> Pendente
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-400">
                        {student.email && <span>{student.email}</span>}
                        {student.phone &&
                          (wa ? (
                            <a href={wa} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
                              {student.phone}
                            </a>
                          ) : (
                            <span>{student.phone}</span>
                          ))}
                        {present && prog?.completed_at && (
                          <span className="text-emerald-300/80">
                            Confirmada em {formatDateTime(prog.completed_at)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <button
                        type="button"
                        disabled={isBusy || markingAll}
                        onClick={() => void toggleAttendance(student, present)}
                        className={`btn btn-sm w-full sm:w-auto ${
                          present
                            ? 'border border-emerald-500/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                            : 'btn-primary'
                        }`}
                      >
                        {isBusy ? (
                          <Spinner className="h-3.5 w-3.5 text-current" />
                        ) : present ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <CalendarCheck2 className="h-3.5 w-3.5" />
                        )}
                        {present ? 'Presente (desmarcar)' : 'Confirmar presença'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
