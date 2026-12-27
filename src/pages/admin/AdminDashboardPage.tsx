import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight, BookOpen, ClipboardCheck, Layers, PlaySquare, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { canManageStudents, canViewLogs, roleBadgeClass, roleLabel } from '../../lib/permissions';
import type { Course, Profile } from '../../types/database';
import { Alert, PageLoader } from '../../components/ui';
import { HiddenBadge } from '../../components/Badges';
import { formatDate } from '../../lib/format';

interface Stats {
  courses: number;
  modules: number;
  lessons: number;
  students: number;
  pendingRequests: number;
}

export default function AdminDashboardPage() {
  const { role } = useAuth();
  const allowStudents = canManageStudents(role);
  const allowLogs = canViewLogs(role);
  const [stats, setStats] = useState<Stats>({ courses: 0, modules: 0, lessons: 0, students: 0, pendingRequests: 0 });
  const [recentStudents, setRecentStudents] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [cCount, mCount, lCount, sCount, pendingCountRes, recentRes, coursesRes] = await Promise.all([
          supabase.from('courses').select('*', { count: 'exact', head: true }),
          supabase.from('modules').select('*', { count: 'exact', head: true }),
          supabase.from('lessons').select('*', { count: 'exact', head: true }),
          allowStudents
            ? supabase.from('profiles').select('*', { count: 'exact', head: true }).eq('role', 'student')
            : Promise.resolve({ count: 0, error: null }),
          allowStudents
            ? supabase.from('enrollments').select('*', { count: 'exact', head: true }).eq('status', 'pending')
            : Promise.resolve({ count: 0, error: null }),
          allowStudents
            ? supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(6)
            : Promise.resolve({ data: [], error: null }),
          supabase.from('courses').select('*').order('created_at', { ascending: false }).limit(6),
        ]);

        if (cCount.error) throw cCount.error;
        if (mCount.error) throw mCount.error;
        if (lCount.error) throw lCount.error;
        if (sCount.error) throw sCount.error;
        if (recentRes.error) throw recentRes.error;
        if (coursesRes.error) throw coursesRes.error;

        if (!cancelled) {
          setStats({
            courses: cCount.count ?? 0,
            modules: mCount.count ?? 0,
            lessons: lCount.count ?? 0,
            students: sCount.count ?? 0,
            pendingRequests: pendingCountRes.error ? 0 : (pendingCountRes.count ?? 0),
          });
          setRecentStudents((recentRes.data ?? []) as Profile[]);
          setCourses((coursesRes.data ?? []) as Course[]);
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [allowStudents]);

  if (loading) return <PageLoader />;

  const cards = [
    { label: 'Cursos', value: stats.courses, icon: BookOpen, to: '/admin/cursos', color: 'text-sky-300 bg-sky-500/15' },
    { label: 'Módulos', value: stats.modules, icon: Layers, to: '/admin/cursos', color: 'text-cyan-300 bg-cyan-500/15' },
    { label: 'Aulas', value: stats.lessons, icon: PlaySquare, to: '/admin/cursos', color: 'text-emerald-300 bg-emerald-500/15' },
    ...(allowStudents
      ? [{ label: 'Alunos', value: stats.students, icon: Users, to: '/admin/alunos', color: 'text-amber-300 bg-amber-500/15' }]
      : []),
  ];

  return (
    <div className="animate-fade-up space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">Assembleia de Deus — Emas - PB</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Painel do Gerenciador</h1>
          <p className="mt-1 text-sm text-slate-400">Visão geral dos cursos, conteúdos e alunos cadastrados.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {allowStudents && (
            <Link to="/admin/solicitacoes" className="btn-secondary">
              <ClipboardCheck className="h-4 w-4" /> Solicitações
              {stats.pendingRequests > 0 && (
                <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-xs font-bold text-amber-200">
                  {stats.pendingRequests}
                </span>
              )}
            </Link>
          )}
          <Link to="/admin/cursos" className="btn-primary">
            <BookOpen className="h-4 w-4" /> Gerenciar Cursos
          </Link>
          {allowStudents && (
            <Link to="/admin/alunos" className="btn-secondary">
              <Users className="h-4 w-4" /> Gerenciar Alunos
            </Link>
          )}
          {allowLogs && (
            <Link to="/admin/logs" className="btn-secondary">
              <Activity className="h-4 w-4 text-purple-300" /> Logs
            </Link>
          )}
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      <div className={`grid gap-4 sm:grid-cols-2 ${allowStudents ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
        {cards.map((c) => (
          <Link
            key={c.label}
            to={c.to}
            className="card group flex items-center gap-4 p-5 transition-colors hover:border-sky-400/40"
          >
            <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl ${c.color}`}>
              <c.icon className="h-6 w-6" />
            </div>
            <div>
              <p className="text-sm text-slate-400">{c.label}</p>
              <p className="text-2xl font-extrabold tabular-nums">{c.value}</p>
            </div>
          </Link>
        ))}
      </div>

      <div className={`grid gap-6 ${allowStudents ? 'lg:grid-cols-2' : ''}`}>
        {/* Cursos */}
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-bold">Cursos cadastrados</h2>
            <Link to="/admin/cursos" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:text-sky-200">
              Ver todos <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {courses.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">Nenhum curso cadastrado ainda.</p>
          ) : (
            <ul className="divide-y divide-white/10">
              {courses.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/admin/cursos/${c.id}`} className="truncate font-semibold hover:text-sky-300">
                        {c.title}
                      </Link>
                      {c.is_hidden && <HiddenBadge />}
                    </div>
                    <p className="text-xs text-slate-400">Instrutor: {c.instructor_name || '—'}</p>
                  </div>
                  <Link to={`/admin/cursos/${c.id}`} className="btn-secondary btn-sm shrink-0">
                    Gerenciar
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Últimos usuários (somente Admin / Super Admin) */}
        {allowStudents && (
          <section className="card p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-bold">Últimos cadastros</h2>
              <Link to="/admin/alunos" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:text-sky-200">
                Ver todos <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            {recentStudents.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-400">Nenhum cadastro ainda.</p>
            ) : (
              <ul className="divide-y divide-white/10">
                {recentStudents.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {u.full_name || 'Sem nome'}{' '}
                        {u.role !== 'student' && (
                          <span className={`badge ml-1 ${roleBadgeClass(u.role)}`}>{roleLabel(u.role)}</span>
                        )}
                        {!u.is_active && (
                          <span className="badge ml-1 bg-red-500/15 text-red-300 ring-1 ring-red-500/30">Inativo</span>
                        )}
                      </p>
                      <p className="truncate text-xs text-slate-400">
                        {u.email} {u.phone ? `· ${u.phone}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">{formatDate(u.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
