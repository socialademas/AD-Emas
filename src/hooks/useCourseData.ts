import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Course, Enrollment, LessonOutline, LessonProgress, Module } from '../types/database';
import { completedCount, computeAbsenceLock, percent } from '../lib/progress';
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
  const [publicCourse, setPublicCourse] = useState<Course | null>(null);
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<LessonOutline[]>([]);
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!courseId || !user) return;
    if (!isUuid(courseId)) {
      setCourse(null);
      setPublicCourse(null);
      setEnrollment(null);
      setModules([]);
      setLessons([]);
      setProgress([]);
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [c, enr] = await Promise.all([
        supabase.from('courses').select('*').eq('id', courseId).maybeSingle(),
        supabase.from('enrollments').select('*').eq('user_id', user.id).eq('course_id', courseId).maybeSingle(),
      ]);
      if (c.error) {
        if (c.error.code === '22P02') {
          setCourse(null);
          setPublicCourse(null);
          setEnrollment(null);
          setModules([]);
          setLessons([]);
          setProgress([]);
          return;
        }
        throw c.error;
      }
      if (enr.error) throw enr.error;

      const courseData = (c.data as Course | null) ?? null;
      const enrData = (enr.data as Enrollment | null) ?? null;
      const isApproved = enrData ? (enrData.status ?? 'approved') === 'approved' : false;

      setPublicCourse(courseData);
      setEnrollment(enrData);

      if (!courseData || (!isAdmin && !isApproved)) {
        setCourse(null);
        setModules([]);
        setLessons([]);
        setProgress([]);
        return;
      }

      const [m, l] = await Promise.all([
        supabase.from('modules').select('*').eq('course_id', courseId).order('order_index').order('created_at'),
        supabase.rpc('get_course_lessons', { p_course_id: courseId }),
      ]);
      if (m.error) throw m.error;
      if (l.error) throw l.error;

      const lessonRows = (l.data ?? []) as LessonOutline[];
      const prog = await fetchUserProgress(
        user.id,
        lessonRows.map((x) => x.id),
      );
      setCourse(courseData);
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

  const orderedLessons = useMemo(
    () => modulesWithLessons.flatMap((m) => m.lessons),
    [modulesWithLessons],
  );

  const absenceLock = useMemo(
    () =>
      computeAbsenceLock(orderedLessons, progressMap, {
        isAdmin,
        enrollmentStartIso: enrollment?.reviewed_at ?? enrollment?.created_at ?? null,
        absenceUnlockedUntil: enrollment?.absence_unlocked_until ?? null,
      }),
    [orderedLessons, progressMap, isAdmin, enrollment],
  );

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
    publicCourse,
    enrollment,
    setEnrollment,
    modules: modulesWithLessons,
    lessons,
    orderedLessons,
    progressMap,
    totals,
    absenceLock,
    loading,
    error,
    reload: load,
    upsertLocalProgress,
  };
}
