import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BookOpen, LogOut, Menu, MessageSquare, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useChatNotifications } from '../contexts/ChatNotificationsContext';
import { roleLabel } from '../lib/permissions';
import Logo from './Logo';
import Footer from './Footer';
import NotificationBellToggle from './NotificationBellToggle';
import { initials } from '../lib/format';

export default function Layout() {
  const { profile, role, isStaff, signOut } = useAuth();
  const { studentUnreadTotal, firstUnreadCourseId } = useChatNotifications();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive ? 'bg-sky-500/15 text-sky-300' : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  return (
    <div className="flex min-h-dvh flex-col circuit-bg">
      <div className="sticky top-0 z-40">
        {isStaff && (
          <div className="border-b border-amber-500/20 bg-navy-950/95 backdrop-blur-md">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-200">
              <span className="flex min-w-0 items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                <strong>Modo {roleLabel(role)} ativo</strong>
                <span className="hidden truncate text-amber-200/75 sm:inline">
                  — você vê conteúdos ocultos, bloqueados e agendados.
                </span>
              </span>
              <Link to="/admin" className="shrink-0 whitespace-nowrap font-semibold underline-offset-2 hover:underline">
                Ir para o Gerenciador →
              </Link>
            </div>
          </div>
        )}

        <header className="safe-top border-b border-white/10 bg-navy-900/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
            <Link to="/app" className="shrink-0">
              <Logo size={38} />
            </Link>

            <nav className="hidden items-center gap-1 md:flex" aria-label="Menu principal do aluno">
              <NavLink to="/app" end className={linkClass}>
                <BookOpen className="h-4 w-4" /> Meus Cursos
                {studentUnreadTotal > 0 && (
                  <span
                    className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-amber-200 ring-1 ring-amber-400/40"
                    aria-label={`${studentUnreadTotal} resposta(s) não lida(s)`}
                  >
                    {studentUnreadTotal}
                  </span>
                )}
              </NavLink>
              {studentUnreadTotal > 0 && firstUnreadCourseId && (
                <Link
                  to={`/app/curso/${firstUnreadCourseId}#duvidas`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/15 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/25"
                  title="Ver novas respostas do instrutor"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>{studentUnreadTotal} resposta{studentUnreadTotal > 1 ? 's' : ''}</span>
                </Link>
              )}
              <NavLink to="/app/perfil" className={linkClass}>
                <User className="h-4 w-4" /> Perfil
              </NavLink>
              {isStaff && (
                <NavLink to="/admin" className={linkClass}>
                  <ShieldCheck className="h-4 w-4" /> Painel
                </NavLink>
              )}
              <div className="mx-2 h-6 w-px bg-white/10" />
              <NotificationBellToggle compact />
              <div className="flex items-center gap-2 pl-1">
                <div className="grid h-8 w-8 place-items-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-200">
                  {initials(profile?.full_name)}
                </div>
                <span className="max-w-[140px] truncate text-sm text-slate-300">{profile?.full_name?.split(' ')[0]}</span>
              </div>
              <button type="button" onClick={handleSignOut} className="btn-ghost btn-sm" aria-label="Sair da conta" title="Sair">
                <LogOut className="h-4 w-4" />
              </button>
            </nav>

            <div className="flex items-center gap-2 md:hidden">
              {studentUnreadTotal > 0 && firstUnreadCourseId && (
                <Link
                  to={`/app/curso/${firstUnreadCourseId}#duvidas`}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-200"
                  aria-label={`${studentUnreadTotal} nova(s) resposta(s) do instrutor`}
                >
                  <MessageSquare className="h-3.5 w-3.5" /> {studentUnreadTotal}
                </Link>
              )}
              <button
                type="button"
                className="btn-ghost btn-sm"
                onClick={() => setOpen((o) => !o)}
                aria-label={open ? 'Fechar menu' : 'Abrir menu'}
                aria-expanded={open}
              >
                {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {open && (
            <nav
              className="animate-fade-up border-t border-white/10 px-4 py-3 md:hidden"
              aria-label="Menu mobile do aluno"
              onClick={() => setOpen(false)}
            >
              <div className="mb-2 truncate px-3 text-xs text-slate-400">Olá, {profile?.full_name}</div>
              <NavLink to="/app" end className={linkClass}>
                <BookOpen className="h-4 w-4" /> Meus Cursos
                {studentUnreadTotal > 0 && (
                  <span className="ml-auto rounded-full bg-amber-400/20 px-2 py-0.5 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40">
                    {studentUnreadTotal}
                  </span>
                )}
              </NavLink>
              <div className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                <NotificationBellToggle />
              </div>
              <NavLink to="/app/perfil" className={linkClass}>
                <User className="h-4 w-4" /> Perfil
              </NavLink>
              {isStaff && (
                <NavLink to="/admin" className={linkClass}>
                  <ShieldCheck className="h-4 w-4" /> Painel
                </NavLink>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-300 hover:bg-white/5"
              >
                <LogOut className="h-4 w-4" /> Sair
              </button>
            </nav>
          )}
        </header>
      </div>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
