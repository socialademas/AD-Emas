import { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Clock, Square } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { Course, Lesson, LessonProgress, Module, Profile } from '../types/database';
import { LessonTypeBadge } from './Badges';
import ProgressBar from './ProgressBar';
import { Alert, Modal, Spinner, useToast } from './ui';
import { formatSeconds } from '../lib/format';
import { percent, usefulDuration } from '../lib/progress';

interface StudentProgressModalProps {
  open: boolean;
  onClose: () => void;
  student: Profile | null;
  course: Course | null;
  onChanged?: () => void;
}

export default function StudentProgressModal({ open, onClose, student, course, onChanged }: StudentProgressModalProps) {
  const toast = useToast();
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [progressMap, setProgressMap] = useState<Map<string, LessonProgress>>(new Map());
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!student || !course) return;
    setLoading(true);
    setError(null);
    try {
      const { data: mods, error: mErr } = await supabase
        .from('modules')
        .select('*')
        .eq('course_id', course.id)
        .order('order_index')
        .order('created_at');
      if (mErr) throw mErr;
      const modRows = (mods ?? []) as Module[];
      const modIds = modRows.map((m) => m.id);

      let lessonRows: Lesson[] = [];
      if (modIds.length > 0) {
        const { data: ls, error: lErr } = await supabase
          .from('lessons')
          .select('*')
          .in('module_id', modIds)
          .order('order_index')
          .order('created_at');
        if (lErr) throw lErr;
        lessonRows = (ls ?? []) as Lesson[];
      }

      let progRows: LessonProgress[] = [];
      if (lessonRows.length > 0) {
        const { data: pr, error: pErr } = await supabase
          .from('lesson_progress')
          .select('*')
          .eq('user_id', student.id)
          .in(
            'lesson_id',
            lessonRows.map((l) => l.id),
          );
        if (pErr) throw pErr;
        progRows = (pr ?? []) as LessonProgress[];
      }

      setModules(modRows);
      setLessons(lessonRows);
      setProgressMap(new Map(progRows.map((p) => [p.lesson_id, p])));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [student, course]);

  useEffect(() => {
    if (open && student && course) {
      void load();
    }
  }, [open, student, course, load]);

  const toggleLesson = async (lesson: Lesson) => {
    if (!student) return;
    const current = progressMap.get(lesson.id);
    const nextCompleted = !current?.completed;
    setBusyId(lesson.id);

    const useful = usefulDuration(lesson);
    const nextWatched = nextCompleted
      ? Math.max(current?.watched_seconds ?? 0, useful)
      : (current?.watched_seconds ?? 0);

    const { data, error: err } = await supabase
      .from('lesson_progress')
      .upsert(
        {
          user_id: student.id,
          lesson_id: lesson.id,
          watched_seconds: nextWatched,
          completed: nextCompleted,
        },
        { onConflict: 'user_id,lesson_id' },
      )
      .select()
      .maybeSingle();

    setBusyId(null);
    if (err) {
      toast('error', err.message);
      return;
    }
    if (data) {
      setProgressMap((prev) => {
        const copy = new Map(prev);
        copy.set(lesson.id, data as LessonProgress);
        return copy;
      });
    }
    onChanged?.();
  };

  const total = lessons.length;
  const done = lessons.filter((l) => progressMap.get(l.id)?.completed).length;
  const pct = percent(done, total);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={student && course ? `Progresso — ${student.full_name}` : 'Progresso do aluno'}
      size="lg"
      footer={
        <button type="button" className="btn-secondary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      {course && <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-sky-300">{course.title}</p>}
      {error && <Alert className="mb-4">{error}</Alert>}
      {loading ? (
        <div className="grid py-12 place-items-center">
          <Spinner className="h-7 w-7" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-xl border border-white/10 bg-navy-950/60 p-4">
            <ProgressBar value={pct} size="md" label="Evolução no curso" detail={`${done} de ${total} aulas concluídas`} />
          </div>

          {modules.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Este curso ainda não possui módulos/aulas.</p>
          ) : (
            <div className="space-y-4">
              {modules.map((m, idx) => {
                const modLessons = lessons.filter((l) => l.module_id === m.id);
                const modDone = modLessons.filter((l) => progressMap.get(l.id)?.completed).length;
                return (
                  <div key={m.id} className="rounded-xl border border-white/10 bg-navy-950/40 p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h4 className="font-semibold text-sm">
                        {idx + 1}. {m.title}
                      </h4>
                      <span className="text-xs text-slate-400">
                        {modDone}/{modLessons.length}
                      </span>
                    </div>
                    {modLessons.length === 0 ? (
                      <p className="text-xs text-slate-500">Sem aulas neste módulo.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {modLessons.map((l, li) => {
                          const prog = progressMap.get(l.id);
                          const completed = Boolean(prog?.completed);
                          const isBusy = busyId === l.id;
                          return (
                            <li key={l.id}>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void toggleLesson(l)}
                                className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                                  completed
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100'
                                    : 'border-white/5 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]'
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2.5">
                                  {isBusy ? (
                                    <Spinner className="h-4 w-4 shrink-0" />
                                  ) : completed ? (
                                    <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                                  ) : (
                                    <Square className="h-4 w-4 shrink-0 text-slate-500" />
                                  )}
                                  <span className="truncate">
                                    {li + 1}. {l.title}
                                  </span>
                                  {l.lesson_type === 'in_person' && <LessonTypeBadge type="in_person" />}
                                </span>
                                {l.lesson_type === 'in_person' ? (
                                  <span className={`shrink-0 text-xs font-medium ${completed ? 'text-emerald-300' : 'text-amber-300'}`}>
                                    {completed ? 'Presença confirmada' : 'Presença pendente'}
                                  </span>
                                ) : (
                                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-slate-400">
                                    <Clock className="h-3 w-3" />
                                    {formatSeconds(prog?.watched_seconds ?? 0)} / {formatSeconds(usefulDuration(l))}
                                  </span>
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
