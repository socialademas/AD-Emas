import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BookOpen, LogOut, Menu, ShieldCheck, User, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import Logo from './Logo';
import Footer from './Footer';
import { initials } from '../lib/format';

export default function Layout() {
  const { profile, isAdmin, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive ? 'bg-sky-500/15 text-sky-300' : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  return (
    <div className="flex min-h-dvh flex-col circuit-bg">
      {isAdmin && (
        <div className="border-b border-amber-500/20 bg-amber-500/10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs text-amber-200">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5" />
              <strong>Modo Admin ativo</strong>
              <span className="hidden text-amber-200/70 sm:inline">— você vê conteúdos ocultos, bloqueados e agendados.</span>
            </span>
            <Link to="/admin" className="font-semibold underline-offset-2 hover:underline">
              Ir para o Gerenciador →
            </Link>
          </div>
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-900/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/app" className="shrink-0">
            <Logo size={38} />
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            <NavLink to="/app" end className={linkClass}>
              <BookOpen className="h-4 w-4" /> Meus Cursos
            </NavLink>
            <NavLink to="/app/perfil" className={linkClass}>
              <User className="h-4 w-4" /> Perfil
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={linkClass}>
                <ShieldCheck className="h-4 w-4" /> Admin
              </NavLink>
            )}
            <div className="mx-2 h-6 w-px bg-white/10" />
            <div className="flex items-center gap-2 pl-1">
              <div className="grid h-8 w-8 place-items-center rounded-full bg-sky-500/20 text-xs font-bold text-sky-200">
                {initials(profile?.full_name)}
              </div>
              <span className="max-w-[140px] truncate text-sm text-slate-300">{profile?.full_name?.split(' ')[0]}</span>
            </div>
            <button onClick={handleSignOut} className="btn-ghost btn-sm" title="Sair">
              <LogOut className="h-4 w-4" />
            </button>
          </nav>

          <button className="btn-ghost btn-sm md:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {open && (
          <nav className="animate-fade-up border-t border-white/10 px-4 py-3 md:hidden" onClick={() => setOpen(false)}>
            <div className="mb-2 px-3 text-xs text-slate-400">Olá, {profile?.full_name}</div>
            <NavLink to="/app" end className={linkClass}>
              <BookOpen className="h-4 w-4" /> Meus Cursos
            </NavLink>
            <NavLink to="/app/perfil" className={linkClass}>
              <User className="h-4 w-4" /> Perfil
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={linkClass}>
                <ShieldCheck className="h-4 w-4" /> Admin
              </NavLink>
            )}
            <button onClick={handleSignOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-red-300 hover:bg-white/5">
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </nav>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
