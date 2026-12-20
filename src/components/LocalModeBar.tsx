import { useNavigate } from 'react-router-dom';
import { Database, LogOut, RotateCcw, ShieldCheck, User } from 'lucide-react';
import { LOCAL_TEST_ACCOUNTS, quickLocalLogin, resetLocalDatabase } from '../lib/localSupabase';
import { useAuth } from '../contexts/AuthContext';
import { useConfirm, useToast } from './ui';

export default function LocalModeBar() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const confirm = useConfirm();

  const switchTo = (email: string, goAdmin = false) => {
    quickLocalLogin(email);
    toast('info', `Sessão local alterada para ${email}`);
    navigate(goAdmin ? '/admin' : '/app');
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Resetar dados locais de teste',
      message: 'Isso restaurará os cursos, módulos, aulas, matrículas e usuários padrão do Modo Local.',
      confirmLabel: 'Resetar agora',
      danger: true,
    });
    if (!ok) return;
    resetLocalDatabase();
    toast('success', 'Banco local restaurado ao estado inicial!');
    navigate('/');
  };

  return (
    <div className="border-b border-sky-400/25 bg-navy-950/95 text-xs text-slate-300">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-1.5">
        <span className="inline-flex items-center gap-1.5 font-medium text-sky-300">
          <Database className="h-3.5 w-3.5 shrink-0" />
          <strong>Modo Local (sem Supabase)</strong>
          <span className="hidden text-slate-400 md:inline">— dados salvos no navegador</span>
        </span>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden text-slate-500 sm:inline">Troca rápida:</span>
          {LOCAL_TEST_ACCOUNTS.map((acc) => {
            const active = user?.email?.toLowerCase() === acc.email.toLowerCase();
            const isAdm = acc.email.startsWith('admin@');
            return (
              <button
                key={acc.email}
                type="button"
                onClick={() => switchTo(acc.email, isAdm)}
                title={`${acc.email} / senha: ${acc.password} — ${acc.description}`}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold transition-colors ${
                  active
                    ? 'border-sky-400 bg-sky-500/20 text-white'
                    : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                }`}
              >
                {isAdm ? <ShieldCheck className="h-3 w-3 text-amber-300" /> : <User className="h-3 w-3 text-sky-300" />}
                {acc.label}
              </button>
            );
          })}

          {user && (
            <button
              type="button"
              onClick={async () => {
                await signOut();
                navigate('/');
              }}
              className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
              title="Deslogar (ver como visitante)"
            >
              <LogOut className="h-3 w-3" /> Visitante
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleReset()}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-slate-400 hover:bg-red-500/15 hover:text-red-200"
            title="Restaurar dados iniciais de fábrica"
          >
            <RotateCcw className="h-3 w-3" /> Resetar
          </button>
        </div>
      </div>
    </div>
  );
}
