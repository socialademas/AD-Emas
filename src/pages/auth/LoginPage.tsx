import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LogIn } from 'lucide-react';
import AuthShell from './AuthShell';
import { useAuth } from '../../contexts/AuthContext';
import { isLocalMode } from '../../lib/supabase';
import { LOCAL_TEST_ACCOUNTS } from '../../lib/localSupabase';
import { Alert, Spinner } from '../../components/ui';

export default function LoginPage() {
  const { signIn, signOut, user, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state ?? {}) as { from?: string; registered?: boolean; profileMissing?: boolean };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signIn(email, password);
      const from = state.from;
      const target = from && (from.startsWith('/app') || from.startsWith('/admin')) ? from : '/app';
      navigate(target, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Entrar na Área do Aluno" subtitle="Acesse seus cursos e acompanhe sua evolução">
      {user && !profile && (
        <Alert type="warning" className="mb-4">
          Sua conta está autenticada, mas o perfil não foi encontrado (o banco de dados pode não estar configurado ou a conta foi
          desativada).{' '}
          <button type="button" className="font-semibold underline" onClick={() => void signOut()}>
            Sair
          </button>
        </Alert>
      )}
      {state.registered && (
        <Alert type="success" className="mb-4">
          Cadastro realizado! Confirme seu e-mail (se solicitado) e faça login.
        </Alert>
      )}
      {error && (
        <Alert className="mb-4" type="error">
          {error}
        </Alert>
      )}

      {isLocalMode && (
        <div className="mb-4 rounded-xl border border-sky-400/25 bg-sky-500/10 p-3 text-xs">
          <p className="mb-2 font-semibold text-sky-200">Contas de teste prontas (clique para preencher):</p>
          <div className="grid gap-1.5">
            {LOCAL_TEST_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.password);
                }}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-navy-950/60 px-2.5 py-1.5 text-left transition-colors hover:border-sky-400/50"
              >
                <span className="font-semibold text-white">{acc.label}</span>
                <span className="font-mono text-[11px] text-sky-300">
                  {acc.email} / {acc.password}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">
            E-mail
          </label>
          <input
            id="email"
            type="email"
            className="input"
            autoComplete="email"
            placeholder="seu@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div>
          <div className="flex items-center justify-between">
            <label className="label" htmlFor="password">
              Senha
            </label>
            <Link to="/recuperar-senha" className="mb-1 inline-flex items-center py-1 text-xs font-medium text-sky-300 hover:text-sky-200">
              Esqueci minha senha
            </Link>
          </div>
          <div className="relative">
            <input
              id="password"
              type={show ? 'text' : 'password'}
              className="input pr-11"
              autoComplete="current-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button
              type="button"
              className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-300 hover:text-white"
              onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
          {loading ? <Spinner className="h-4 w-4 text-current" /> : <LogIn className="h-4 w-4" />}
          Entrar
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-400">
        Ainda não tem conta?{' '}
        <Link to="/cadastro" className="font-semibold text-sky-300 hover:text-sky-200">
          Inscreva-se
        </Link>
      </p>
    </AuthShell>
  );
}
