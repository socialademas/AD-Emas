import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import AuthShell from './AuthShell';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Alert, Spinner } from '../../components/ui';
import { isValidPhone, maskPhone } from '../../lib/format';

export default function SignUpPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preferredCourseId = searchParams.get('curso') ?? undefined;
  const [courseTitle, setCourseTitle] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!preferredCourseId) {
      setCourseTitle(null);
      return;
    }
    let cancelled = false;
    supabase
      .from('courses')
      .select('title')
      .eq('id', preferredCourseId)
      .eq('is_hidden', false)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setCourseTitle((data as { title?: string } | null)?.title ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [preferredCourseId]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().split(/\s+/).length < 2) return setError('Informe seu nome completo (nome e sobrenome).');
    if (!isValidPhone(phone)) return setError('Informe um telefone/WhatsApp válido com DDD.');
    if (password.length < 6) return setError('A senha deve ter pelo menos 6 caracteres.');
    if (password !== confirm) return setError('As senhas não conferem.');

    setLoading(true);
    try {
      const { needsConfirmation } = await signUp({ fullName, email, password, phone, preferredCourseId });
      if (needsConfirmation) setDone(true);
      else navigate('/app', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <AuthShell title="Cadastro realizado!">
        <div className="text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-400" />
          <p className="mt-4 text-slate-300">
            Enviamos um link de confirmação para <strong className="text-white">{email}</strong>. Abra seu e-mail, confirme o cadastro e
            depois faça login.
          </p>
          <Link to="/login" className="btn-primary mt-6 w-full">
            Ir para o login
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Criar conta" subtitle="Inscreva-se para acessar os cursos da plataforma">
      {courseTitle && preferredCourseId && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-sky-400/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-100">
          <span className="flex items-center gap-2 font-medium">
            <BookOpen className="h-4 w-4 shrink-0 text-sky-300" />
            <span>
              Inscrição de interesse: <strong className="text-white">{courseTitle}</strong>
            </span>
          </span>
          <Link to={`/curso/${preferredCourseId}`} className="shrink-0 font-semibold text-sky-300 hover:underline">
            Ver curso
          </Link>
        </div>
      )}
      {error && (
        <Alert className="mb-4" type="error">
          {error}
        </Alert>
      )}
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="name">
            Nome completo
          </label>
          <input
            id="name"
            className="input"
            autoComplete="name"
            placeholder="Seu nome e sobrenome"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        </div>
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
          <label className="label" htmlFor="phone">
            Telefone / WhatsApp
          </label>
          <input
            id="phone"
            type="tel"
            inputMode="numeric"
            className="input"
            autoComplete="tel-national"
            placeholder="(83) 99999-9999"
            value={phone}
            onChange={(e) => setPhone(maskPhone(e.target.value))}
            required
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="password">
              Senha
            </label>
            <div className="relative">
              <input
                id="password"
                type={show ? 'text' : 'password'}
                className="input pr-10"
                autoComplete="new-password"
                placeholder="Mín. 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
              />
              <button
                type="button"
                className="absolute inset-y-0 right-0 px-3 text-slate-400 hover:text-white"
                onClick={() => setShow((s) => !s)}
                aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="confirm">
              Confirmar senha
            </label>
            <input
              id="confirm"
              type={show ? 'text' : 'password'}
              className="input"
              autoComplete="new-password"
              placeholder="Repita a senha"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
        </div>
        <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
          {loading ? <Spinner className="h-4 w-4 text-white" /> : <UserPlus className="h-4 w-4" />}
          Criar minha conta
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-400">
        Já tem conta?{' '}
        <Link to="/login" className="font-semibold text-sky-300 hover:text-sky-200">
          Entrar
        </Link>
      </p>
    </AuthShell>
  );
}
