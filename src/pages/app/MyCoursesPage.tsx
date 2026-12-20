import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, ChevronRight, GraduationCap, Hourglass } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import type { Course, LessonOutline } from '../../types/database';
import { fetchUserProgress } from '../../hooks/useCourseData';
import ProgressBar from '../../components/ProgressBar';
import { HiddenBadge } from '../../components/Badges';
import { Alert, EmptyState, PageLoader } from '../../components/ui';
import { percent } from '../../lib/progress';
import { assetUrl } from '../../lib/format';

interface CourseCard extends Course {
  total: number;
  completed: number;
  percent: number;
  enrolled: boolean;
}

export default function MyCoursesPage() {
  const { user, profile, isAdmin } = useAuth();
  const [courses, setCourses] = useState<CourseCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [{ data: courseRows, error: cErr }, { data: enr, error: eErr }] = await Promise.all([
          supabase.from('courses').select('*').order('created_at'),
          supabase.from('enrollments').select('course_id').eq('user_id', user.id),
        ]);
        if (cErr) throw cErr;
        if (eErr) throw eErr;
        const enrolledIds = new Set((enr ?? []).map((e) => e.course_id as string));

        const list = ((courseRows ?? []) as Course[]).filter((c) => isAdmin || enrolledIds.has(c.id));
        const lessonsByCourse = await Promise.all(
          list.map(async (c) => {
            const { data, error } = await supabase.rpc('get_course_lessons', { p_course_id: c.id });
            if (error) throw error;
            return (data ?? []) as LessonOutline[];
          }),
        );
        const allIds = lessonsByCourse.flat().map((l) => l.id);
        const progress = await fetchUserProgress(user.id, allIds);
        const doneSet = new Set(progress.filter((p) => p.completed).map((p) => p.lesson_id));

        const cards = list.map((c, i) => {
          const ls = lessonsByCourse[i];
          const done = ls.filter((l) => doneSet.has(l.id)).length;
          return { ...c, total: ls.length, completed: done, percent: percent(done, ls.length), enrolled: enrolledIds.has(c.id) };
        });
        if (!cancelled) setCourses(cards);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, isAdmin]);

  return (
    <div className="animate-fade-up">
      <div className="mb-8">
        <p className="text-sm text-slate-400">Olá, {profile?.full_name?.split(' ')[0]} 👋</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Meus Cursos</h1>
        {isAdmin && <p className="mt-1 text-sm text-amber-200/80">Como admin, você vê todos os cursos da plataforma.</p>}
      </div>

      {error && <Alert className="mb-6">{error}</Alert>}

      {loading ? (
        <PageLoader />
      ) : courses.length === 0 ? (
        <EmptyState icon={<Hourglass className="h-7 w-7" />} title="Nenhum curso por aqui ainda">
          <p>Sua inscrição foi recebida! Assim que a administração liberar sua matrícula, o curso aparecerá nesta página.</p>
          <Link to="/" className="btn-secondary mt-5">
            Ver cursos disponíveis
          </Link>
        </EmptyState>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <Link
              key={c.id}
              to={`/app/curso/${c.id}`}
              className="card group flex flex-col overflow-hidden transition-[transform,border-color] duration-200 ease-out hover:-translate-y-0.5 hover:border-sky-400/40"
            >
              <div className="relative aspect-video overflow-hidden bg-navy-950">
                {c.thumbnail_url ? (
                  <img src={assetUrl(c.thumbnail_url)} alt={c.title} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                ) : (
                  <div className="grid h-full place-items-center text-sky-400/50">
                    <BookOpen className="h-12 w-12" />
                  </div>
                )}
                <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                  {c.is_hidden && <HiddenBadge />}
                  {isAdmin && !c.enrolled && (
                    <span className="badge bg-navy-900/80 text-slate-300 ring-1 ring-white/15">Não matriculado</span>
                  )}
                </div>
              </div>
              <div className="flex flex-1 flex-col p-5">
                <h2 className="text-lg font-bold leading-snug">{c.title}</h2>
                {c.instructor_name && (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-300">
                    <GraduationCap className="h-4 w-4 text-sky-400" /> Instrutor: {c.instructor_name}
                  </p>
                )}
                {c.description && <p className="mt-2 line-clamp-2 text-xs text-slate-400">{c.description}</p>}
                <div className="mt-auto pt-5">
                  <ProgressBar value={c.percent} label="Evolução do curso" detail={`${c.completed} de ${c.total} aulas concluídas`} />
                  <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-sky-300 group-hover:gap-2 transition-[gap]">
                    {c.completed > 0 ? 'Continuar' : 'Começar'} <ChevronRight className="h-4 w-4" />
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
