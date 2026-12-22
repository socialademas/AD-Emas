import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Course, LessonOutline, LessonProgress, Module } from '../types/database';
import { completedCount, percent } from '../lib/progress';
import { isUuid } from '../lib/format';

export interface ModuleWithLessons extends Module {
  lessons: LessonOutline[];
  completed: number;
  total: number;
  percent: number;
}

export async function fetchUserProgress(userId: string, lessonIds: string[]): Promise<LessonProgress[]> {
  if (lessonIds.length === 0) return [];
  const { data, error } = await supabase
    .from('lesson_progress')
    .select('*')
    .eq('user_id', userId)
    .in('lesson_id', lessonIds);
  if (error) throw error;
  return (data ?? []) as LessonProgress[];
}

export function useCourseData(courseId: string | undefined) {
  const { user, isAdmin } = useAuth();
  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<LessonOutline[]>([]);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!courseId || !user) return;
    if (!isUuid(courseId)) {
      setCourse(null);
      setModules([]);
      setLessons([]);
      setProgress([]);
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [c, m, l, enr] = await Promise.all([
        supabase.from('courses').select('*').eq('id', courseId).maybeSingle(),
        supabase.from('modules').select('*').eq('course_id', courseId).order('order_index').order('created_at'),
        supabase.rpc('get_course_lessons', { p_course_id: courseId }),
        supabase.from('enrollments').select('id').eq('user_id', user.id).eq('course_id', courseId).maybeSingle(),
      ]);
      if (c.error) {
        if (c.error.code === '22P02') {
          setCourse(null);
          setModules([]);
          setLessons([]);
          setProgress([]);
          return;
        }
        throw c.error;
      }
      if (m.error) throw m.error;
      if (l.error) throw l.error;
      if (enr.error) throw enr.error;

      if (!isAdmin && !enr.data) {
        setCourse(null);
        setModules([]);
        setLessons([]);
        setProgress([]);
        return;
      }
      const lessonRows = (l.data ?? []) as LessonOutline[];
      const prog = await fetchUserProgress(
        user.id,
        lessonRows.map((x) => x.id),
      );
      setCourse((c.data as Course | null) ?? null);
      setModules((m.data ?? []) as Module[]);
      setLessons(lessonRows);
      setProgress(prog);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [courseId, user, isAdmin]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const progressMap = useMemo(() => new Map(progress.map((p) => [p.lesson_id, p])), [progress]);

  const modulesWithLessons = useMemo<ModuleWithLessons[]>(
    () =>
      modules.map((mod) => {
        const ls = lessons.filter((l) => l.module_id === mod.id).sort((a, b) => a.order_index - b.order_index);
        const done = completedCount(
          ls.map((x) => x.id),
          progressMap,
        );
        return { ...mod, lessons: ls, completed: done, total: ls.length, percent: percent(done, ls.length) };
      }),
    [modules, lessons, progressMap],
  );

  const totals = useMemo(() => {
    const visibleIds = modulesWithLessons.flatMap((m) => m.lessons.map((l) => l.id));
    const done = completedCount(visibleIds, progressMap);
    return { total: visibleIds.length, completed: done, percent: percent(done, visibleIds.length) };
  }, [modulesWithLessons, progressMap]);

  const upsertLocalProgress = useCallback((p: LessonProgress) => {
    setProgress((prev) => {
      const idx = prev.findIndex((x) => x.lesson_id === p.lesson_id);
      if (idx === -1) return [...prev, p];
      const copy = [...prev];
      copy[idx] = p;
      return copy;
    });
  }, []);

  return {
    course,
    modules: modulesWithLessons,
    lessons,
    progressMap,
    totals,
    loading,
    error,
    reload: load,
    upsertLocalProgress,
  };
}
