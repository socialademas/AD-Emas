import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { appUrl, normalizeCourseGoal } from '../lib/format';
import { isAdminRole, isEditorRole, isStaffRole, isSuperAdminRole } from '../lib/permissions';
import type { ComputerKnowledgeLevel, EducationLevel, Profile, Role } from '../types/database';

export interface SignUpData {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  birthDateIso: string;
  educationLevel: EducationLevel;
  computerKnowledgeLevel: ComputerKnowledgeLevel;
  /** Opcional: objetivo/motivação com o curso (até 300 caracteres). */
  courseGoal?: string | null;
  preferredCourseId?: string;
}

// Colunas públicas do perfil (NUNCA incluir is_church_member, exclusivo do /admin).
// A lista é tentada em ordem: se uma migration ainda não foi aplicada no Supabase
// (erro 42703 = coluna inexistente), cai para a próxima versão compatível.
const PROFILE_COLUMN_FALLBACKS = [
  'id, full_name, email, phone, birth_date, education_level, computer_knowledge_level, course_goal, role, is_active, preferred_course_id, created_at',
  'id, full_name, email, phone, birth_date, education_level, computer_knowledge_level, role, is_active, preferred_course_id, created_at',
  'id, full_name, email, phone, role, is_active, created_at',
];

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  role: Role | null;
  /** True para admin e super_admin (acesso administrativo completo, exceto logs que exige isSuperAdmin). */
  isAdmin: boolean;
  /** True apenas para super_admin (acesso irrestrito + Logs). */
  isSuperAdmin: boolean;
  /** True para editor (Dashboard + Conteúdo de Cursos). */
  isEditor: boolean;
  /** True para editor, admin ou super_admin (pode acessar /admin e revisar conteúdos). */
  isStaff: boolean;
  loading: boolean;
  recoveryMode: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (data: SignUpData) => Promise<{ needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  deleteOwnAccount: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function translateAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.';
  if (m.includes('email not confirmed')) return 'Confirme seu e-mail antes de entrar (verifique sua caixa de entrada).';
  if (m.includes('user already registered') || m.includes('already been registered'))
    return 'Este e-mail já está cadastrado.';
  if (m.includes('password should be at least')) return 'A senha deve ter pelo menos 6 caracteres.';
  if (m.includes('user is banned') || m.includes('banned')) return 'Esta conta está desativada. Procure a administração.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  if (m.includes('same password') || m.includes('different from the old'))
    return 'A nova senha deve ser diferente da atual.';
  if (m.includes('failed to fetch')) return 'Não foi possível conectar ao servidor. Verifique sua internet.';
  return message;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [loadedProfileFor, setLoadedProfileFor] = useState<string | null>(null);
  const [recoveryMode, setRecoveryMode] = useState(false);

  const user = session?.user ?? null;
  const userId = user?.id ?? null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setSessionLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryMode(true);
      setSession(newSession);
      setSessionLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadProfile = useCallback(async (id: string) => {
    let row: Profile | null = null;
    let error: { message: string; code?: string } | null = null;
    for (const columns of PROFILE_COLUMN_FALLBACKS) {
      const res = await supabase.from('profiles').select(columns).eq('id', id).maybeSingle();
      row = (res.data as Profile | null) ?? null;
      error = res.error;
      // Fallback compatível caso alguma migration ainda não tenha sido aplicada
      if (!error || error.code !== '42703') break;
    }
    if (error) console.error('Erro ao carregar perfil:', error.message);
    const p = row;
    if (p && p.is_active === false) {
      await supabase.auth.signOut();
      setProfile(null);
    } else {
      setProfile(p);
    }
    setLoadedProfileFor(id);
  }, []);

  useEffect(() => {
    if (userId) {
      void loadProfile(userId);
    } else {
      setProfile(null);
      setLoadedProfileFor(null);
    }
  }, [userId, loadProfile]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(translateAuthError(error.message));
  }, []);

  const signUp = useCallback(
    async ({
      fullName,
      email,
      password,
      phone,
      birthDateIso,
      educationLevel,
      computerKnowledgeLevel,
      courseGoal,
      preferredCourseId,
    }: SignUpData) => {
      const normalizedGoal = normalizeCourseGoal(courseGoal);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            phone,
            birth_date: birthDateIso,
            education_level: educationLevel,
            computer_knowledge_level: computerKnowledgeLevel,
            course_goal: normalizedGoal,
            ...(preferredCourseId ? { preferred_course_id: preferredCourseId } : {}),
          },
          emailRedirectTo: appUrl('/login'),
        },
      });
    if (error) throw new Error(translateAuthError(error.message));
    // Supabase retorna usuário sem identities quando o e-mail já existe
    if (data.user && data.user.identities && data.user.identities.length === 0) {
      throw new Error('Este e-mail já está cadastrado.');
    }
    return { needsConfirmation: !data.session };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setProfile(null);
    setLoadedProfileFor(null);
    setRecoveryMode(false);
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: appUrl('/recuperar-senha'),
    });
    if (error) throw new Error(translateAuthError(error.message));
  }, []);

  const updatePassword = useCallback(async (password: string) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw new Error(translateAuthError(error.message));
    setRecoveryMode(false);
  }, []);

  const deleteOwnAccount = useCallback(async () => {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) throw new Error(error.message);
    try {
      await supabase.auth.signOut({ scope: 'local' });
    } catch {
      /* sessão já removida */
    }
    setSession(null);
    setProfile(null);
    setLoadedProfileFor(null);
    setRecoveryMode(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (userId) await loadProfile(userId);
  }, [userId, loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => {
      const role = profile?.role ?? null;
      return {
        session,
        user,
        profile,
        role,
        isAdmin: isAdminRole(role),
        isSuperAdmin: isSuperAdminRole(role),
        isEditor: isEditorRole(role),
        isStaff: isStaffRole(role),
        loading: sessionLoading || (userId !== null && loadedProfileFor !== userId),
        recoveryMode,
        signIn,
        signUp,
        signOut,
        sendPasswordReset,
        updatePassword,
        deleteOwnAccount,
        refreshProfile,
      };
    },
    [session, user, profile, sessionLoading, loadedProfileFor, userId, recoveryMode, signIn, signUp, signOut, sendPasswordReset, updatePassword, deleteOwnAccount, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth deve ser usado dentro de <AuthProvider>');
  return ctx;
}
