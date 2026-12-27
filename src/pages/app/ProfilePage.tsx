import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, KeyRound, Save, Trash2, UserCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { translateAuthError, useAuth } from '../../contexts/AuthContext';
import { roleLabel } from '../../lib/permissions';
import { Alert, Modal, Spinner, useToast } from '../../components/ui';
import {
  formatDate,
  initials,
  isoDateToBr,
  isValidPhone,
  maskBirthDate,
  maskPhone,
  normalizeCourseGoal,
  validateBirthDate,
} from '../../lib/format';
import {
  COMPUTER_KNOWLEDGE_OPTIONS,
  COURSE_GOAL_MAX_LENGTH,
  EDUCATION_LEVEL_OPTIONS,
  type ComputerKnowledgeLevel,
  type EducationLevel,
} from '../../types/database';

export default function ProfilePage() {
  const { profile, user, refreshProfile, deleteOwnAccount } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [educationLevel, setEducationLevel] = useState<EducationLevel | ''>('');
  const [computerKnowledgeLevel, setComputerKnowledgeLevel] = useState<ComputerKnowledgeLevel | ''>('');
  const [courseGoal, setCourseGoal] = useState('');
  const [saving, setSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [savingPwd, setSavingPwd] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [confirmWord, setConfirmWord] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? '');
      setPhone(maskPhone(profile.phone ?? ''));
      setBirthDate(isoDateToBr(profile.birth_date));
      setEducationLevel(profile.education_level ?? '');
      setComputerKnowledgeLevel(profile.computer_knowledge_level ?? '');
      setCourseGoal(profile.course_goal ?? '');
    }
  }, [profile]);

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setProfileError(null);
    if (fullName.trim().split(/\s+/).length < 2) return setProfileError('Informe seu nome completo (nome e sobrenome).');
    if (!isValidPhone(phone)) return setProfileError('Informe um telefone/WhatsApp válido com DDD.');

    const parsedBirth = validateBirthDate(birthDate);
    if (parsedBirth.error || !parsedBirth.iso) {
      return setProfileError(parsedBirth.error ?? 'Informe uma data de nascimento válida.');
    }
    if (!educationLevel) return setProfileError('Selecione seu nível de escolaridade.');
    if (!computerKnowledgeLevel) return setProfileError('Selecione seu nível de conhecimento em informática.');

    setSaving(true);
    const payload = {
      full_name: fullName.trim(),
      phone,
      birth_date: parsedBirth.iso,
      education_level: educationLevel,
      computer_knowledge_level: computerKnowledgeLevel,
      course_goal: normalizeCourseGoal(courseGoal, COURSE_GOAL_MAX_LENGTH),
    };

    const { error } = await supabase.from('profiles').update(payload).eq('id', profile.id);
    if (!error) {
      await supabase.auth.updateUser({ data: payload });
      await refreshProfile();
      toast('success', 'Dados atualizados!');
    } else if (error.code === '42703') {
      setProfileError(
        'O campo "Objetivo com o curso" ainda não está disponível no banco de dados. Peça à administração para aplicar a atualização.',
      );
    } else {
      setProfileError(error.message);
    }
    setSaving(false);
  };

  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (password.length < 6) return setPwdError('A senha deve ter pelo menos 6 caracteres.');
    if (password !== confirm) return setPwdError('As senhas não conferem.');
    setSavingPwd(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPwd(false);
    if (error) return setPwdError(translateAuthError(error.message));
    setPassword('');
    setConfirm('');
    toast('success', 'Senha alterada com sucesso!');
  };

  const openDeleteModal = () => {
    setConfirmWord('');
    setDeleteError(null);
    setDeleteModalOpen(true);
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (confirmWord.trim().toUpperCase() !== 'EXCLUIR') {
      setDeleteError('Digite a palavra EXCLUIR para confirmar.');
      return;
    }
    setDeleting(true);
    try {
      await deleteOwnAccount();
      setDeleteModalOpen(false);
      toast('info', 'Seu perfil e todos os seus dados foram excluídos permanentemente.');
      navigate('/', { replace: true });
    } catch (err) {
      setDeleteError((err as Error).message);
      setDeleting(false);
    }
  };

  const canConfirmDelete = confirmWord.trim().toUpperCase() === 'EXCLUIR' && !deleting;

  return (
    <div className="animate-fade-up mx-auto max-w-3xl">
      <div className="mb-8 flex items-center gap-4">
        <div className="grid h-16 w-16 place-items-center rounded-2xl bg-sky-500/20 text-xl font-bold text-sky-200">
          {initials(profile?.full_name)}
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Meu Perfil</h1>
          <p className="text-sm text-slate-400">
            {roleLabel(profile?.role)}
            {profile?.created_at && ` · desde ${formatDate(profile.created_at)}`}
          </p>
        </div>
      </div>

      <form onSubmit={saveProfile} className="card mb-6 p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 font-semibold">
          <UserCircle className="h-5 w-5 text-sky-400" /> Dados pessoais
        </h2>
        {profileError && <Alert className="mb-4">{profileError}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="name">
              Nome completo
            </label>
            <input
              id="name"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="email">
              E-mail
            </label>
            <input id="email" className="input" value={user?.email ?? ''} disabled />
            <p className="mt-1 text-xs text-slate-400">Para alterar o e-mail, fale com a administração.</p>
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
              value={phone}
              onChange={(e) => setPhone(maskPhone(e.target.value))}
              placeholder="(83) 99999-9999"
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="profile-birth-date">
              Data de nascimento
            </label>
            <input
              id="profile-birth-date"
              type="text"
              inputMode="numeric"
              className="input"
              autoComplete="bday"
              value={birthDate}
              onChange={(e) => setBirthDate(maskBirthDate(e.target.value))}
              placeholder="DD/MM/AAAA"
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="profile-education">
              Nível de escolaridade
            </label>
            <select
              id="profile-education"
              className="input"
              value={educationLevel}
              onChange={(e) => setEducationLevel(e.target.value as EducationLevel)}
              required
            >
              <option value="" disabled>
                Selecione...
              </option>
              {EDUCATION_LEVEL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="label" htmlFor="profile-computer-knowledge">
              Nível de conhecimento em informática
            </label>
            <select
              id="profile-computer-knowledge"
              className="input"
              value={computerKnowledgeLevel}
              onChange={(e) => setComputerKnowledgeLevel(e.target.value as ComputerKnowledgeLevel)}
              required
            >
              <option value="" disabled>
                Selecione...
              </option>
              {COMPUTER_KNOWLEDGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="label" htmlFor="profile-course-goal">
              O que você espera aprender ou alcançar com este curso? (opcional)
            </label>
            <textarea
              id="profile-course-goal"
              className="input min-h-[4.5rem] resize-y py-2.5 leading-relaxed"
              rows={3}
              maxLength={COURSE_GOAL_MAX_LENGTH}
              placeholder="Ex.: conseguir um emprego, usar no dia a dia, ajudar na escola..."
              value={courseGoal}
              onChange={(e) => setCourseGoal(e.target.value.slice(0, COURSE_GOAL_MAX_LENGTH))}
              aria-describedby="profile-course-goal-counter"
            />
            <p id="profile-course-goal-counter" className="mt-1 text-right text-xs text-slate-400" aria-live="polite">
              {courseGoal.length}/{COURSE_GOAL_MAX_LENGTH}
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? <Spinner className="h-4 w-4 text-current" /> : <Save className="h-4 w-4" />} Salvar dados
          </button>
        </div>
      </form>

      <form onSubmit={savePassword} className="card mb-6 p-5 sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 font-semibold">
          <KeyRound className="h-5 w-5 text-sky-400" /> Alterar senha
        </h2>
        {pwdError && <Alert className="mb-4">{pwdError}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="np">
              Nova senha
            </label>
            <input
              id="np"
              type="password"
              className="input"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="nc">
              Confirmar nova senha
            </label>
            <input
              id="nc"
              type="password"
              className="input"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
        </div>
        <div className="mt-5 flex justify-end">
          <button type="submit" className="btn-primary" disabled={savingPwd || !password}>
            {savingPwd ? <Spinner className="h-4 w-4 text-current" /> : <KeyRound className="h-4 w-4" />} Alterar senha
          </button>
        </div>
      </form>

      {/* Zona de Exclusão de Conta e Dados (LGPD) */}
      <section className="card border-red-500/25 bg-red-950/15 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-red-200">
              <AlertTriangle className="h-5 w-5 text-red-400" /> Excluir perfil e todos os meus dados
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
              Remove permanentemente sua conta de acesso, dados pessoais (nome, e-mail e telefone), matrículas em cursos e todo o seu
              progresso de aulas assistidas.
            </p>
          </div>
          <button type="button" onClick={openDeleteModal} className="btn-danger shrink-0">
            <Trash2 className="h-4 w-4" /> Excluir minha conta
          </button>
        </div>
      </section>

      <Modal
        open={deleteModalOpen}
        onClose={() => !deleting && setDeleteModalOpen(false)}
        title="Excluir perfil e todos os dados"
        footer={
          <>
            <button type="button" className="btn-secondary" disabled={deleting} onClick={() => setDeleteModalOpen(false)}>
              Cancelar
            </button>
            <button type="submit" form="delete-account-form" className="btn-danger" disabled={!canConfirmDelete}>
              {deleting ? <Spinner className="h-4 w-4 text-current" /> : <Trash2 className="h-4 w-4" />}
              Excluir permanentemente
            </button>
          </>
        }
      >
        <form id="delete-account-form" onSubmit={handleDeleteAccount} className="space-y-4">
          <Alert type="warning">
            <strong>Atenção: esta ação não pode ser desfeita.</strong> Todos os dados abaixo serão apagados definitivamente:
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
              <li>Conta de login e perfil pessoal ({user?.email})</li>
              <li>Todas as matrículas nos cursos da plataforma</li>
              <li>Todo o histórico de tempo assistido e aulas concluídas</li>
            </ul>
          </Alert>

          {deleteError && <Alert type="error">{deleteError}</Alert>}

          <div>
            <label className="label" htmlFor="confirm-delete-input">
              Para confirmar, digite <strong className="font-mono text-red-300">EXCLUIR</strong> no campo abaixo:
            </label>
            <input
              id="confirm-delete-input"
              className="input"
              placeholder="EXCLUIR"
              autoComplete="off"
              value={confirmWord}
              onChange={(e) => setConfirmWord(e.target.value)}
              disabled={deleting}
              required
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
