import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, KeyRound, Mail } from 'lucide-react';
import AuthShell from './AuthShell';
import { useAuth } from '../../contexts/AuthContext';
import { Alert, Spinner, useToast } from '../../components/ui';

export default function RecoverPasswordPage() {
  const { sendPasswordReset, updatePassword, recoveryMode, user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // Usuário chegou pelo link do e-mail → define nova senha
  if (recoveryMode && user) {
    const onReset = async (e: FormEvent) => {
      e.preventDefault();
      setError(null);
      if (password.length < 6) return setError('A senha deve ter pelo menos 6 caracteres.');
      if (password !== confirm) return setError('As senhas não conferem.');
      setLoading(true);
      try {
        await updatePassword(password);
        toast('success', 'Senha alterada com sucesso!');
        navigate('/app', { replace: true });
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };

    return (
      <AuthShell title="Definir nova senha" subtitle="Escolha uma nova senha para sua conta">
        {error && (
          <Alert className="mb-4" type="error">
            {error}
          </Alert>
        )}
        <form onSubmit={onReset} className="space-y-4">
          <div>
            <label className="label" htmlFor="np">
              Nova senha
            </label>
            <div className="relative">
              <input
                id="np"
                type={show ? 'text' : 'password'}
                className="input pr-11"
                autoComplete="new-password"
                placeholder="Mín. 6 caracteres"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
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
          <div>
            <label className="label" htmlFor="nc">
              Confirmar nova senha
            </label>
            <input
              id="nc"
              type={show ? 'text' : 'password'}
              className="input"
              autoComplete="new-password"
              placeholder="Repita a nova senha"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
            {loading ? <Spinner className="h-4 w-4 text-current" /> : <KeyRound className="h-4 w-4" />}
            Salvar nova senha
          </button>
        </form>
      </AuthShell>
    );
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await sendPasswordReset(email);
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Recuperar senha" subtitle="Enviaremos um link para você criar uma nova senha">
      {error && (
        <Alert className="mb-4" type="error">
          {error}
        </Alert>
      )}
      {sent ? (
        <Alert type="success">
          Se existir uma conta com <strong>{email}</strong>, você receberá um e-mail com o link para redefinir a senha. Verifique também a
          caixa de spam.
        </Alert>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="label" htmlFor="email">
              E-mail cadastrado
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
          <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
            {loading ? <Spinner className="h-4 w-4 text-current" /> : <Mail className="h-4 w-4" />}
            Enviar link de recuperação
          </button>
        </form>
      )}
      <p className="mt-6 text-center text-sm text-slate-300">
        Lembrou a senha?{' '}
        <Link to="/login" className="font-semibold text-sky-300 hover:text-sky-200">
          Voltar ao login
        </Link>
      </p>
    </AuthShell>
  );
}
