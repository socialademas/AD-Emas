import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Activity, ArrowLeftRight, BookOpen, ClipboardCheck, LayoutDashboard, LogOut, Menu, MessageSquare, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import {
  canManageEnrollmentRequests,
  canManageMessages,
  canManageStudents,
  canViewLogs,
  roleBadgeClass,
  roleLabel,
} from '../lib/permissions';
import Logo from './Logo';

export default function AdminLayout() {
  const { profile, role, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [unansweredCount, setUnansweredCount] = useState(0);

  const allowRequests = canManageEnrollmentRequests(role);
  const allowMessages = canManageMessages(role);
  const allowStudents = canManageStudents(role);
  const allowLogs = canViewLogs(role);

  const visibleLinks = useMemo(
    () => [
      { to: '/admin', label: 'Painel', icon: LayoutDashboard, end: true, badgeCount: 0, badgeLabel: '' },
      { to: '/admin/cursos', label: 'Cursos', icon: BookOpen, end: false, badgeCount: 0, badgeLabel: '' },
      ...(allowRequests
        ? [{ to: '/admin/solicitacoes', label: 'Solicitações', icon: ClipboardCheck, end: false, badgeCount: pendingCount, badgeLabel: 'solicitação(ões) pendente(s)' }]
        : []),
      ...(allowMessages
        ? [{ to: '/admin/duvidas', label: 'Dúvidas', icon: MessageSquare, end: false, badgeCount: unansweredCount, badgeLabel: 'dúvida(s) aguardando resposta' }]
        : []),
      ...(allowStudents
        ? [{ to: '/admin/alunos', label: 'Alunos', icon: Users, end: false, badgeCount: 0, badgeLabel: '' }]
        : []),
      ...(allowLogs
        ? [{ to: '/admin/logs', label: 'Logs', icon: Activity, end: false, badgeCount: 0, badgeLabel: '' }]
        : []),
    ],
    [allowRequests, allowMessages, allowStudents, allowLogs, pendingCount, unansweredCount],
  );

  const loadPendingCount = useCallback(async () => {
    if (!allowRequests) {
      setPendingCount(0);
      return;
    }
    const { count, error } = await supabase
      .from('enrollments')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending');
    if (!error && typeof count === 'number') setPendingCount(count);
  }, [allowRequests]);

  const loadUnansweredCount = useCallback(async () => {
    if (!allowMessages) {
      setUnansweredCount(0);
      return;
    }
    const { data, error } = await supabase
      .from('course_messages')
      .select('student_id, course_id, sender_role, created_at')
      .order('created_at', { ascending: true });
    if (error || !data) return;
    const latestByThread = new Map<string, string>();
    for (const row of data as { student_id: string; course_id: string; sender_role: string }[]) {
      latestByThread.set(`${row.student_id}:${row.course_id}`, row.sender_role);
    }
    let waiting = 0;
    for (const senderRole of latestByThread.values()) {
      if (senderRole === 'student') waiting++;
    }
    setUnansweredCount(waiting);
  }, [allowMessages]);

  useEffect(() => {
    void loadPendingCount();
    void loadUnansweredCount();
  }, [loadPendingCount, loadUnansweredCount, location.pathname]);

  useEffect(() => {
    const onUpdated = () => void loadPendingCount();
    const onMsgUpdated = () => void loadUnansweredCount();
    window.addEventListener('enrollment-requests-updated', onUpdated);
    window.addEventListener('course-messages-updated', onMsgUpdated);
    return () => {
      window.removeEventListener('enrollment-requests-updated', onUpdated);
      window.removeEventListener('course-messages-updated', onMsgUpdated);
    };
  }, [loadPendingCount, loadUnansweredCount]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${isActive ? 'bg-sky-500/15 text-sky-300' : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  const nav = (
    <>
      <div className="mb-6 flex items-center justify-between px-1">
        <div>
          <Link to="/admin" onClick={() => setOpen(false)}>
            <Logo size={36} />
          </Link>
          <div className={`mt-3 inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${roleBadgeClass(role)}`}>
            {roleLabel(role)}
          </div>
        </div>
        {open && (
          <button type="button" className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <nav className="flex flex-col gap-1" aria-label="Menu do Gerenciador">
        {visibleLinks.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={linkClass} onClick={() => setOpen(false)}>
            <l.icon className="h-4 w-4 shrink-0" />
            <span className="flex-1">{l.label}</span>
            {l.badgeCount > 0 && (
              <span
                className="rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold tabular-nums text-amber-200 ring-1 ring-amber-400/40"
                aria-label={`${l.badgeCount} ${l.badgeLabel}`}
              >
                {l.badgeCount}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-1 border-t border-white/10 pt-4">
        <Link
          to="/app"
          onClick={() => setOpen(false)}
          className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5 hover:text-white"
        >
          <ArrowLeftRight className="h-4 w-4" /> Ver Área do Aluno
        </Link>
        <button
          type="button"
          onClick={async () => {
            setOpen(false);
            await signOut();
            navigate('/');
          }}
          className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-red-300 hover:bg-white/5"
        >
          <LogOut className="h-4 w-4" /> Sair
        </button>
        <p className="mt-2 truncate px-3 text-xs text-slate-400">{profile?.email}</p>
      </div>
    </>
  );

  return (
    <div className="flex min-h-dvh bg-navy-900">
      <aside className="safe-top safe-bottom sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-white/10 bg-navy-950/70 p-4 lg:flex">{nav}</aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu de navegação do Gerenciador">
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="animate-fade-up safe-top safe-bottom absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-white/10 bg-navy-950 p-4">
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 flex min-h-14 items-center justify-between border-b border-white/10 bg-navy-900/90 px-4 backdrop-blur lg:hidden">
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setOpen(true)}
            aria-label="Abrir menu do Gerenciador"
            aria-expanded={open}
          >
            <Menu className="h-5 w-5" />
          </button>
          <Logo size={30} />
          <span className="w-9" />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          <Outlet />
        </main>
        <footer className="safe-bottom space-y-1 border-t border-white/10 px-6 py-4 text-center text-xs text-slate-400">
          <p>
            Templo Central da Assembleia de Deus — Emas - PB · "Tudo o que fizerem, façam de todo o coração, como para o Senhor." — Colossenses 3:23
          </p>
          <p>
            Developed by <span className="font-semibold text-sky-300/90">Nexus Desenvolvimento</span>
          </p>
        </footer>
      </div>
    </div>
  );
}
