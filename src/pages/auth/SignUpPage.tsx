import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BookOpen, CheckCircle2, Eye, EyeOff, UserPlus } from 'lucide-react';
import AuthShell from './AuthShell';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { Alert, Spinner } from '../../components/ui';
import { isValidPhone, maskPhone } from '../../lib/format';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function SignUpPage() {
  const { signUp } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawCurso = searchParams.get('curso');
  const preferredCourseId = rawCurso && UUID_REGEX.test(rawCurso) ? rawCurso : undefined;
  const [courseTitle, setCourseTitle] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [touched, setTouched] = useState<Record<string, boolean>>({});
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

  const nameHint =
    touched.fullName && fullName.trim().length > 0 && fullName.trim().split(/\s+/).length < 2
      ? 'Informe nome e sobrenome.'
      : null;
  const phoneHint = touched.phone && phone.length > 0 && !isValidPhone(phone) ? 'Informe DDD + número válido.' : null;
  const passwordHint =
    touched.password && password.length > 0 && password.length < 6 ? 'Mínimo de 6 caracteres.' : null;
  const confirmHint =
    touched.confirm && confirm.length > 0 && password !== confirm ? 'As senhas não conferem.' : null;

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
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <BookOpen className="h-4 w-4 shrink-0 text-sky-300" />
            <span className="truncate">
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
            onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
            aria-invalid={Boolean(nameHint)}
            required
          />
          {nameHint && <p className="mt-1 text-xs text-amber-300">{nameHint}</p>}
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
            onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
            aria-invalid={Boolean(phoneHint)}
            required
          />
          {phoneHint && <p className="mt-1 text-xs text-amber-300">{phoneHint}</p>}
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
                className="input pr-11"
                autoComplete="new-password"
                placeholder="Mín. 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                aria-invalid={Boolean(passwordHint)}
                required
                minLength={6}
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
            {passwordHint && <p className="mt-1 text-xs text-amber-300">{passwordHint}</p>}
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
              onBlur={() => setTouched((t) => ({ ...t, confirm: true }))}
              aria-invalid={Boolean(confirmHint)}
              required
            />
            {confirmHint && <p className="mt-1 text-xs text-amber-300">{confirmHint}</p>}
          </div>
        </div>
        <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
          {loading ? <Spinner className="h-4 w-4 text-current" /> : <UserPlus className="h-4 w-4" />}
          Criar minha conta
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-300">
        Já tem conta?{' '}
        <Link to="/login" className="font-semibold text-sky-300 hover:text-sky-200">
          Entrar
        </Link>
      </p>
    </AuthShell>
  );
}
