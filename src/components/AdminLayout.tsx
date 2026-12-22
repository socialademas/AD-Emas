import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { ArrowLeftRight, BookOpen, LayoutDashboard, LogOut, Menu, Users, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import Logo from './Logo';

const links = [
  { to: '/admin', label: 'Painel', icon: LayoutDashboard, end: true },
  { to: '/admin/cursos', label: 'Cursos', icon: BookOpen, end: false },
  { to: '/admin/alunos', label: 'Alunos', icon: Users, end: false },
];

export default function AdminLayout() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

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
    `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive ? 'bg-sky-500/15 text-sky-300' : 'text-slate-300 hover:bg-white/5 hover:text-white'
    }`;

  const nav = (
    <>
      <div className="mb-6 flex items-center justify-between px-1">
        <div>
          <Link to="/admin" onClick={() => setOpen(false)}>
            <Logo size={36} />
          </Link>
          <div className="mt-3 inline-flex rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
            Gerenciador
          </div>
        </div>
        {open && (
          <button type="button" className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen(false)} aria-label="Fechar menu">
            <X className="h-5 w-5" />
          </button>
        )}
      </div>
      <nav className="flex flex-col gap-1" aria-label="Menu do Gerenciador">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.end} className={linkClass} onClick={() => setOpen(false)}>
            <l.icon className="h-4 w-4" /> {l.label}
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
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-white/10 bg-navy-950/70 p-4 lg:flex">{nav}</aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu de navegação do Gerenciador">
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <aside className="animate-fade-up absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-white/10 bg-navy-950 p-4">
            {nav}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/10 bg-navy-900/90 px-4 backdrop-blur lg:hidden">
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
        <footer className="space-y-1 border-t border-white/10 px-6 py-4 text-center text-xs text-slate-400">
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
