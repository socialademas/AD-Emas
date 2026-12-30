import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Ban,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  FileSpreadsheet,
  FileText,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { canAssignRole, ROLE_OPTIONS, roleBadgeClass, roleLabel } from '../../lib/permissions';
import { exportStudentsExcel, exportStudentsPdf, type StudentExportRow } from '../../lib/exportReports';
import { logActivity } from '../../lib/activityLog';
import {
  COMPUTER_KNOWLEDGE_OPTIONS,
  EDUCATION_LEVEL_OPTIONS,
  type ComputerKnowledgeLevel,
  type Course,
  type EducationLevel,
  type Enrollment,
  type LessonProgress,
  type Profile,
  type Role,
} from '../../types/database';
import ProgressBar from '../../components/ProgressBar';
import StudentProgressModal from '../../components/StudentProgressModal';
import { ModalityBadge, resolveStudentOverallModality, type ModalityDisplayKey } from '../../components/Badges';
import { Alert, EmptyState, Modal, PageLoader, Spinner, Toggle, useConfirm, useToast } from '../../components/ui';
import {
  computerKnowledgeLabel,
  educationLevelLabel,
  formatDate,
  isoDateToBr,
  isValidPhone,
  maskBirthDate,
  maskPhone,
  studyModalityLabel,
  validateBirthDate,
  whatsappLink,
} from '../../lib/format';
import { percent } from '../../lib/progress';

interface EditUserForm {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  birth_date_br: string;
  education_level: EducationLevel | '';
  computer_knowledge_level: ComputerKnowledgeLevel | '';
  is_church_member: boolean;
  role: Role;
}

export default function AdminStudentsPage() {
  const { user: currentUser, role: currentRole, isSuperAdmin } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [lessonCourseMap, setLessonCourseMap] = useState<Map<string, string>>(new Map());
  const [courseLessonCounts, setCourseLessonCounts] = useState<Map<string, number>>(new Map());
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [query, setQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('all'); // 'all' | 'unenrolled' | courseId
  const [memberFilter, setMemberFilter] = useState<'all' | 'members' | 'non_members'>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all'); // 'all' | 'student' | 'admin'
  const [modalityFilter, setModalityFilter] = useState<'all' | ModalityDisplayKey>('all');

  // Modal de edição + matrículas do usuário
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [editForm, setEditForm] = useState<EditUserForm | null>(null);
  const [savingUser, setSavingUser] = useState(false);
  const [busyCourseId, setBusyCourseId] = useState<string | null>(null);
  const [togglingMemberId, setTogglingMemberId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'excel' | 'pdf' | null>(null);

  // Modal de progresso por curso
  const [progressInspect, setProgressInspect] = useState<{ student: Profile; course: Course } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [pRes, cRes, eRes, mRes, lRes, prRes] = await Promise.all([
        supabase.from('profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('courses').select('*').order('created_at', { ascending: true }),
        supabase.from('enrollments').select('*'),
        supabase.from('modules').select('id, course_id'),
        supabase.from('lessons').select('id, module_id'),
        supabase.from('lesson_progress').select('user_id, lesson_id, completed').eq('completed', true),
      ]);
      if (pRes.error) throw pRes.error;
      if (cRes.error) throw cRes.error;
      if (eRes.error) throw eRes.error;
      if (mRes.error) throw mRes.error;
      if (lRes.error) throw lRes.error;
      if (prRes.error) throw prRes.error;

      const modToCourse = new Map<string, string>();
      for (const m of mRes.data ?? []) modToCourse.set(m.id, m.course_id);

      const lessonToCourse = new Map<string, string>();
      const counts = new Map<string, number>();
      for (const l of lRes.data ?? []) {
        const cid = modToCourse.get(l.module_id);
        if (cid) {
          lessonToCourse.set(l.id, cid);
          counts.set(cid, (counts.get(cid) ?? 0) + 1);
        }
      }

      const nextProfiles = (pRes.data ?? []) as Profile[];
      setProfiles(nextProfiles);
      setCourses((cRes.data ?? []) as Course[]);
      setEnrollments((eRes.data ?? []) as Enrollment[]);
      setLessonCourseMap(lessonToCourse);
      setCourseLessonCounts(counts);
      setProgress((prRes.data ?? []) as LessonProgress[]);
      setSelectedUser((prev) => (prev ? nextProfiles.find((x) => x.id === prev.id) ?? null : null));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // userId -> Set<courseId> (somente matrículas aprovadas)
  const enrollmentsByUser = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const e of enrollments) {
      if ((e.status ?? 'approved') !== 'approved') continue;
      let s = map.get(e.user_id);
      if (!s) {
        s = new Set();
        map.set(e.user_id, s);
      }
      s.add(e.course_id);
    }
    return map;
  }, [enrollments]);

  // userId -> modalidade consolidada das matrículas aprovadas
  const overallModalityByUser = useMemo(() => {
    const grouped = new Map<string, (Enrollment['study_modality'])[]>();
    for (const e of enrollments) {
      if ((e.status ?? 'approved') !== 'approved') continue;
      const list = grouped.get(e.user_id);
      if (list) list.push(e.study_modality);
      else grouped.set(e.user_id, [e.study_modality]);
    }
    const result = new Map<string, ModalityDisplayKey>();
    for (const [uid, mods] of grouped.entries()) {
      result.set(uid, resolveStudentOverallModality(mods));
    }
    return result;
  }, [enrollments]);

  // `${userId}:${courseId}` -> completed lessons count
  const completedCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of progress) {
      if (!p.completed) continue;
      const cid = lessonCourseMap.get(p.lesson_id);
      if (!cid) continue;
      const key = `${p.user_id}:${cid}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [progress, lessonCourseMap]);

  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const getUserCourseProgress = useCallback(
    (userId: string, courseId: string) => {
      const total = courseLessonCounts.get(courseId) ?? 0;
      const done = completedCountMap.get(`${userId}:${courseId}`) ?? 0;
      return { done, total, percent: percent(done, total) };
    },
    [courseLessonCounts, completedCountMap],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (memberFilter === 'members' && !p.is_church_member) return false;
      if (memberFilter === 'non_members' && p.is_church_member) return false;

      const userCourses = enrollmentsByUser.get(p.id);
      if (courseFilter === 'unenrolled' && userCourses && userCourses.size > 0) return false;
      if (courseFilter !== 'all' && courseFilter !== 'unenrolled' && !userCourses?.has(courseFilter)) return false;

      if (modalityFilter !== 'all') {
        const mod = overallModalityByUser.get(p.id) ?? 'indefinido';
        if (mod !== modalityFilter) return false;
      }

      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        (p.email ?? '').toLowerCase().includes(q) ||
        (p.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [profiles, query, courseFilter, memberFilter, roleFilter, modalityFilter, enrollmentsByUser, overallModalityByUser]);

  /* ---------------------------- AÇÕES ---------------------------- */

  const openManage = (p: Profile) => {
    setSelectedUser(p);
    setEditForm({
      id: p.id,
      full_name: p.full_name,
      email: p.email ?? '',
      phone: maskPhone(p.phone ?? ''),
      birth_date_br: isoDateToBr(p.birth_date),
      education_level: p.education_level ?? '',
      computer_knowledge_level: p.computer_knowledge_level ?? '',
      is_church_member: Boolean(p.is_church_member),
      role: p.role,
    });
  };

  const toggleChurchMember = async (p: Profile, next: boolean) => {
    setTogglingMemberId(p.id);
    setProfiles((prev) => prev.map((item) => (item.id === p.id ? { ...item, is_church_member: next } : item)));
    if (editForm?.id === p.id) {
      setEditForm((prev) => (prev ? { ...prev, is_church_member: next } : prev));
    }

    const { error: err } = await supabase.from('profiles').update({ is_church_member: next }).eq('id', p.id);
    setTogglingMemberId(null);

    if (err) {
      // Reverte estado otimista em caso de falha
      setProfiles((prev) => prev.map((item) => (item.id === p.id ? { ...item, is_church_member: !next } : item)));
      toast('error', err.message);
      return;
    }
    toast('success', next ? `${p.full_name} marcado(a) como membro da igreja.` : `Flag de membro removida de ${p.full_name}.`);
  };

  const saveUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editForm) return;
    if (!editForm.full_name.trim()) return toast('error', 'Informe o nome completo.');
    if (editForm.phone && !isValidPhone(editForm.phone)) {
      return toast('error', 'Informe um telefone válido com DDD ou deixe em branco.');
    }

    let birthDateIso: string | null = null;
    if (editForm.birth_date_br.trim()) {
      const parsed = validateBirthDate(editForm.birth_date_br);
      if (parsed.error || !parsed.iso) {
        return toast('error', parsed.error ?? 'Data de nascimento inválida.');
      }
      birthDateIso = parsed.iso;
    }

    if (editForm.id === currentUser?.id && editForm.role !== currentRole) {
      return toast('error', 'Você não pode alterar o seu próprio nível de privilégio.');
    }
    if (selectedUser?.role === 'super_admin' && !isSuperAdmin) {
      return toast('error', 'Apenas um Super Admin pode editar outro Super Admin.');
    }
    if (!canAssignRole(currentRole, editForm.role)) {
      return toast('error', 'Você não tem permissão para atribuir o nível Super Admin.');
    }

    setSavingUser(true);
    const { error: err } = await supabase
      .from('profiles')
      .update({
        full_name: editForm.full_name.trim(),
        phone: editForm.phone.trim() || null,
        birth_date: birthDateIso,
        education_level: editForm.education_level || null,
        computer_knowledge_level: editForm.computer_knowledge_level || null,
        is_church_member: editForm.is_church_member,
        role: editForm.role,
      })
      .eq('id', editForm.id);
    setSavingUser(false);

    if (err) return toast('error', err.message);
    toast('success', 'Dados do usuário atualizados!');
    await load();
  };

  const toggleEnrollment = async (userId: string, courseId: string, enrolled: boolean) => {
    setBusyCourseId(courseId);
    const nowIso = new Date().toISOString();
    const { error: err } = enrolled
      ? await supabase.from('enrollments').delete().eq('user_id', userId).eq('course_id', courseId)
      : await supabase.from('enrollments').upsert(
          {
            user_id: userId,
            course_id: courseId,
            status: 'approved',
            reviewed_at: nowIso,
            reviewed_by: currentUser?.id ?? null,
            rejection_reason: null,
          },
          { onConflict: 'user_id,course_id' },
        );
    setBusyCourseId(null);
    if (err) return toast('error', err.message);
    window.dispatchEvent(new Event('enrollment-requests-updated'));
    toast('success', enrolled ? 'Matrícula removida.' : 'Aluno matriculado!');
    await load();
  };

  const toggleActive = async (p: Profile) => {
    if (p.id === currentUser?.id) return toast('error', 'Você não pode desativar sua própria conta.');
    const next = !p.is_active;
    const ok = await confirm({
      title: next ? 'Reativar conta' : 'Desativar conta',
      message: next ? (
        <>
          Deseja reativar o acesso de <strong>{p.full_name}</strong>?
        </>
      ) : (
        <>
          Deseja desativar a conta de <strong>{p.full_name}</strong>? O usuário não poderá fazer login até ser reativado.
        </>
      ),
      confirmLabel: next ? 'Reativar' : 'Desativar',
      danger: !next,
    });
    if (!ok) return;

    const { error: err } = await supabase.rpc('admin_set_user_active', { p_user_id: p.id, p_active: next });
    if (err) return toast('error', err.message);
    toast('success', next ? 'Conta reativada!' : 'Conta desativada.');
    await load();
  };

  const deleteUser = async (p: Profile) => {
    if (p.id === currentUser?.id) return toast('error', 'Você não pode excluir sua própria conta.');
    const ok = await confirm({
      title: 'Excluir conta permanentemente',
      message: (
        <>
          Tem certeza que deseja excluir <strong>{p.full_name}</strong> ({p.email})? Todas as matrículas e progressos deste usuário serão
          apagados definitivamente.
        </>
      ),
      confirmLabel: 'Excluir conta',
      danger: true,
    });
    if (!ok) return;

    const { error: err } = await supabase.rpc('admin_delete_user', { p_user_id: p.id });
    if (err) return toast('error', err.message);
    toast('success', 'Conta excluída.');
    if (selectedUser?.id === p.id) {
      setSelectedUser(null);
      setEditForm(null);
    }
    await load();
  };

  const buildExportRows = (): StudentExportRow[] =>
    filtered.map((p) => {
      const enrolledIds = Array.from(enrollmentsByUser.get(p.id) ?? []);
      const cursosText =
        enrolledIds.length === 0
          ? 'Sem matrícula'
          : enrolledIds
              .map((cid) => {
                const c = courseMap.get(cid);
                const prog = getUserCourseProgress(p.id, cid);
                return `${c?.title ?? 'Curso'} (${prog.percent}%)`;
              })
              .join('; ');
      return {
        nome: p.full_name || 'Sem nome',
        email: p.email || '—',
        telefone: p.phone || '—',
        modalidade: studyModalityLabel(overallModalityByUser.get(p.id)),
        nascimento: isoDateToBr(p.birth_date) || '—',
        escolaridade: educationLevelLabel(p.education_level),
        informatica: computerKnowledgeLabel(p.computer_knowledge_level),
        membroIgreja: p.is_church_member ? 'Sim' : 'Não',
        privilegio: roleLabel(p.role),
        status: p.is_active ? 'Ativo' : 'Desativado',
        cursosProgresso: cursosText,
        objetivo: p.course_goal || 'Não informado',
        cadastro: formatDate(p.created_at),
      };
    });

  const handleExport = async (kind: 'excel' | 'pdf') => {
    if (exporting || filtered.length === 0) return;
    setExporting(kind);
    try {
      const rows = buildExportRows();
      const filterDesc: string[] = [];
      if (courseFilter === 'unenrolled') filterDesc.push('Sem matrícula');
      else if (courseFilter !== 'all') filterDesc.push(`Curso: ${courseMap.get(courseFilter)?.title ?? ''}`);
      if (memberFilter === 'members') filterDesc.push('Somente membros da igreja');
      else if (memberFilter === 'non_members') filterDesc.push('Não membros');
      if (roleFilter !== 'all') filterDesc.push(`Perfil: ${roleLabel(roleFilter)}`);

      const meta = {
        title: 'Relatório de Alunos e Usuários',
        subtitle: filterDesc.length > 0 ? `Filtros: ${filterDesc.join(' · ')}` : 'Todos os usuários cadastrados',
        fileBaseName: 'relatorio-alunos-ad-emas',
        includeRoleAndStatus: true,
      };

      if (kind === 'excel') await exportStudentsExcel(rows, meta);
      else await exportStudentsPdf(rows, meta);

      void logActivity({
        action: 'report.export',
        entityType: 'profiles',
        entityLabel: kind === 'excel' ? 'Relatório Alunos (Excel)' : 'Relatório Alunos (PDF)',
        details: { format: kind, count: rows.length },
      });
      toast('success', `Relatório em ${kind === 'excel' ? 'Excel (.xlsx)' : 'PDF (.pdf)'} gerado com ${rows.length} registro(s)!`);
    } catch (err) {
      toast('error', (err as Error).message || 'Não foi possível gerar o relatório.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="animate-fade-up">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Gerenciar Alunos e Usuários</h1>
          <p className="mt-1 text-sm text-slate-400">
            Consulte todos os cadastrados, perfil socioeducacional, controle interno de membros, matrículas e permissões.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={loading || filtered.length === 0 || exporting !== null}
            onClick={() => void handleExport('excel')}
          >
            {exporting === 'excel' ? <Spinner className="h-4 w-4" /> : <FileSpreadsheet className="h-4 w-4 text-emerald-400" />}
            Exportar Excel
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={loading || filtered.length === 0 || exporting !== null}
            onClick={() => void handleExport('pdf')}
          >
            {exporting === 'pdf' ? <Spinner className="h-4 w-4" /> : <FileText className="h-4 w-4 text-sky-400" />}
            Exportar PDF
          </button>
        </div>
      </div>

      {error && <Alert className="mb-6">{error}</Alert>}

      {/* Filtros */}
      <div className="card mb-6 grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_195px_175px_175px_165px]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-10"
            aria-label="Buscar usuários por nome, e-mail ou telefone"
            placeholder="Buscar por nome, e-mail ou telefone…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="input"
          aria-label="Filtrar usuários por curso"
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
        >
          <option value="all">Todos os cursos</option>
          <option value="unenrolled">Sem matrícula em cursos</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              Curso: {c.title}
            </option>
          ))}
        </select>
        <select
          className="input"
          aria-label="Filtrar por modalidade"
          value={modalityFilter}
          onChange={(e) => setModalityFilter(e.target.value as 'all' | ModalityDisplayKey)}
        >
          <option value="all">Todas modalidades</option>
          <option value="presencial">Presencial</option>
          <option value="online">Online</option>
          <option value="hibrido">Híbrido</option>
          <option value="mista">Mista</option>
          <option value="indefinido">Sem modalidade</option>
        </select>
        <select
          className="input"
          aria-label="Filtrar por vínculo com a igreja"
          value={memberFilter}
          onChange={(e) => setMemberFilter(e.target.value as 'all' | 'members' | 'non_members')}
        >
          <option value="all">Todos (membros ou não)</option>
          <option value="members">Membros da igreja</option>
          <option value="non_members">Não membros</option>
        </select>
        <select
          className="input"
          aria-label="Filtrar usuários por perfil de acesso"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="all">Todos os perfis</option>
          <option value="student">Apenas alunos</option>
          <option value="editor">Apenas editores</option>
          <option value="admin">Apenas administradores</option>
          <option value="super_admin">Apenas Super Admins</option>
        </select>
      </div>

      {/* Contador de resultados encontrados */}
      {!loading && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
          <span>
            Encontrados:{' '}
            <strong className="text-sm font-bold tabular-nums text-sky-300">{filtered.length}</strong>{' '}
            de <strong className="tabular-nums text-slate-200">{profiles.length}</strong> usuário(s)
          </span>
          {(query.trim() || courseFilter !== 'all' || modalityFilter !== 'all' || memberFilter !== 'all' || roleFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCourseFilter('all');
                setModalityFilter('all');
                setMemberFilter('all');
                setRoleFilter('all');
              }}
              className="font-semibold text-sky-300 hover:underline"
            >
              Limpar filtros
            </button>
          )}
        </div>
      )}

      {loading ? (
        <PageLoader />
      ) : filtered.length === 0 ? (
        <EmptyState icon={<Users className="h-7 w-7" />} title="Nenhum usuário encontrado">
          Ajuste os filtros de busca para visualizar outros cadastros.
        </EmptyState>
      ) : (
        <>
          {/* Mobile: Cards responsivos */}
          <div className="space-y-3 md:hidden">
            {filtered.map((p) => {
              const enrolledIds = Array.from(enrollmentsByUser.get(p.id) ?? []);
              const wa = whatsappLink(p.phone);
              const preferredCourse =
                p.preferred_course_id && !enrollmentsByUser.get(p.id)?.has(p.preferred_course_id)
                  ? courseMap.get(p.preferred_course_id) ?? null
                  : null;

              return (
                <div key={p.id} className="card space-y-3 p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold">{p.full_name || 'Sem nome'}</span>
                      {enrolledIds.length > 0 && <ModalityBadge modality={overallModalityByUser.get(p.id)} />}
                      {p.role !== 'student' && (
                        <span className={`badge ${roleBadgeClass(p.role)}`}>
                          <ShieldCheck className="h-3 w-3" /> {roleLabel(p.role)}
                        </span>
                      )}
                      {!p.is_active && (
                        <span className="badge bg-red-500/15 text-red-300 ring-1 ring-red-500/30">Desativado</span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-400">{p.email}</p>
                    <p className="mt-1 text-xs text-slate-300">
                      {p.phone ? (
                        wa ? (
                          <a href={wa} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
                            {p.phone}
                          </a>
                        ) : (
                          p.phone
                        )
                      ) : (
                        <span className="text-slate-400">Sem telefone</span>
                      )}{' '}
                      · Cadastro: {formatDate(p.created_at)}
                    </p>
                  </div>

                  {/* Dados do perfil do aluno */}
                  <dl className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-navy-950/50 p-2.5 text-xs">
                    <div>
                      <dt className="text-slate-400">Nascimento</dt>
                      <dd className="mt-0.5 font-medium text-slate-200">{isoDateToBr(p.birth_date) || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Escolaridade</dt>
                      <dd className="mt-0.5 font-medium text-slate-200">{educationLevelLabel(p.education_level)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Informática</dt>
                      <dd className="mt-0.5 font-medium text-slate-200">
                        {computerKnowledgeLabel(p.computer_knowledge_level)}
                      </dd>
                    </div>
                  </dl>

                  {/* Objetivo com o curso (opcional) */}
                  <div className="rounded-xl border border-white/10 bg-navy-950/40 px-3 py-2 text-xs">
                    <p className="text-slate-400">Objetivo com o curso</p>
                    <p
                      className={`mt-0.5 whitespace-pre-line break-words ${
                        p.course_goal ? 'text-slate-200' : 'italic text-slate-500'
                      }`}
                    >
                      {p.course_goal || 'Não informado'}
                    </p>
                  </div>

                  {/* Controle interno: Membro da igreja */}
                  <div className="flex items-center justify-between rounded-xl border border-white/10 bg-navy-950/40 px-3 py-1.5">
                    <span className="text-xs font-medium text-slate-200">Membro da igreja</span>
                    <Toggle
                      checked={Boolean(p.is_church_member)}
                      disabled={togglingMemberId === p.id}
                      onChange={(next) => void toggleChurchMember(p, next)}
                    />
                  </div>

                  {preferredCourse && (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-400/25 bg-sky-500/10 px-3 py-2 text-xs">
                      <span className="min-w-0 truncate text-sky-100">
                        Interesse: <strong className="text-white">{preferredCourse.title}</strong>
                      </span>
                      <button
                        type="button"
                        disabled={busyCourseId === preferredCourse.id}
                        onClick={() => void toggleEnrollment(p.id, preferredCourse.id, false)}
                        className="btn-primary btn-sm shrink-0"
                      >
                        <UserPlus className="h-3 w-3" /> Matricular
                      </button>
                    </div>
                  )}

                  {enrolledIds.length === 0 ? (
                    <p className="text-xs text-slate-400">Sem matrícula ativa</p>
                  ) : (
                    <div className="space-y-2">
                      {enrolledIds.map((cid) => {
                        const c = courseMap.get(cid);
                        if (!c) return null;
                        const stats = getUserCourseProgress(p.id, cid);
                        return (
                          <div key={cid} className="rounded-lg border border-white/10 bg-navy-950/40 p-2.5">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <span className="truncate text-xs font-semibold text-white">{c.title}</span>
                              <button
                                type="button"
                                onClick={() => setProgressInspect({ student: p, course: c })}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:underline"
                              >
                                <CheckSquare className="h-3 w-3" /> {stats.done}/{stats.total} ({stats.percent}%)
                              </button>
                            </div>
                            <ProgressBar size="sm" value={stats.percent} showValue={false} />
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button type="button" className="btn-secondary btn-sm flex-1" onClick={() => openManage(p)}>
                      <Pencil className="h-3.5 w-3.5" /> Gerenciar
                    </button>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      disabled={p.id === currentUser?.id}
                      onClick={() => void toggleActive(p)}
                      aria-label={p.is_active ? `Desativar conta de ${p.full_name}` : `Reativar conta de ${p.full_name}`}
                      title={p.is_active ? 'Desativar conta' : 'Reativar conta'}
                    >
                      {p.is_active ? <Ban className="h-3.5 w-3.5 text-amber-300" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-300" />}
                    </button>
                    <button
                      type="button"
                      className="btn-danger btn-sm"
                      disabled={p.id === currentUser?.id}
                      onClick={() => void deleteUser(p)}
                      aria-label={`Excluir conta de ${p.full_name}`}
                      title="Excluir conta"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tablet e Desktop: Tabela */}
          <div className="card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Usuário</th>
                    <th className="px-4 py-3">Perfil do Aluno</th>
                    <th className="px-4 py-3">Membro da Igreja</th>
                    <th className="px-4 py-3 min-w-[240px]">Cursos e Progresso</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filtered.map((p) => {
                    const enrolledIds = Array.from(enrollmentsByUser.get(p.id) ?? []);
                    const wa = whatsappLink(p.phone);
                    const preferredCourse =
                      p.preferred_course_id && !enrollmentsByUser.get(p.id)?.has(p.preferred_course_id)
                        ? courseMap.get(p.preferred_course_id) ?? null
                        : null;

                    return (
                      <tr key={p.id} className="align-top hover:bg-white/[0.02]">
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">{p.full_name || 'Sem nome'}</span>
                            {enrolledIds.length > 0 && <ModalityBadge modality={overallModalityByUser.get(p.id)} />}
                            {p.role !== 'student' && (
                              <span className={`badge ${roleBadgeClass(p.role)}`}>
                                <ShieldCheck className="h-3 w-3" /> {roleLabel(p.role)}
                              </span>
                            )}
                            {!p.is_active && (
                              <span className="badge bg-red-500/15 text-red-300 ring-1 ring-red-500/30">Desativado</span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400">{p.email}</div>
                          <div className="mt-1 text-xs text-slate-300">
                            {p.phone ? (
                              wa ? (
                                <a href={wa} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
                                  {p.phone}
                                </a>
                              ) : (
                                p.phone
                              )
                            ) : (
                              <span className="text-slate-400">Sem telefone</span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-400">Cadastro: {formatDate(p.created_at)}</div>
                        </td>

                        <td className="px-4 py-4 text-xs text-slate-300">
                          <div className="space-y-1">
                            <div>
                              <span className="text-slate-400">Nascimento: </span>
                              <span className="font-medium text-white">{isoDateToBr(p.birth_date) || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Escolaridade: </span>
                              <span className="font-medium text-white">{educationLevelLabel(p.education_level)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Informática: </span>
                              <span className="font-medium text-white">
                                {computerKnowledgeLabel(p.computer_knowledge_level)}
                              </span>
                            </div>
                            <div className="max-w-[260px]" title={p.course_goal || undefined}>
                              <span className="text-slate-400">Objetivo: </span>
                              <span
                                className={`line-clamp-2 break-words ${
                                  p.course_goal ? 'font-medium text-white' : 'italic text-slate-500'
                                }`}
                              >
                                {p.course_goal || 'Não informado'}
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <Toggle
                            checked={Boolean(p.is_church_member)}
                            disabled={togglingMemberId === p.id}
                            onChange={(next) => void toggleChurchMember(p, next)}
                            label={
                              <span className={`text-xs font-semibold ${p.is_church_member ? 'text-emerald-300' : 'text-slate-400'}`}>
                                {p.is_church_member ? 'Sim' : 'Não'}
                              </span>
                            }
                          />
                        </td>

                        <td className="px-4 py-4">
                          {preferredCourse && (
                            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-sky-400/25 bg-sky-500/10 px-2.5 py-1.5 text-xs">
                              <span className="truncate text-sky-100">
                                Interesse: <strong className="text-white">{preferredCourse.title}</strong>
                              </span>
                              <button
                                type="button"
                                disabled={busyCourseId === preferredCourse.id}
                                onClick={() => void toggleEnrollment(p.id, preferredCourse.id, false)}
                                className="btn-primary btn-sm shrink-0"
                              >
                                <UserPlus className="h-3 w-3" /> Matricular
                              </button>
                            </div>
                          )}
                          {enrolledIds.length === 0 ? (
                            <span className="text-xs text-slate-400">Sem matrícula ativa</span>
                          ) : (
                            <div className="space-y-2.5">
                              {enrolledIds.map((cid) => {
                                const c = courseMap.get(cid);
                                if (!c) return null;
                                const stats = getUserCourseProgress(p.id, cid);
                                return (
                                  <div key={cid} className="rounded-lg border border-white/10 bg-navy-950/40 p-2.5">
                                    <div className="mb-1 flex items-center justify-between gap-2">
                                      <span className="truncate text-xs font-semibold text-white">{c.title}</span>
                                      <button
                                        type="button"
                                        onClick={() => setProgressInspect({ student: p, course: c })}
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:underline"
                                      >
                                        <CheckSquare className="h-3 w-3" /> {stats.done}/{stats.total} ({stats.percent}%)
                                      </button>
                                    </div>
                                    <ProgressBar size="sm" value={stats.percent} showValue={false} />
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-4">
                          <div className="flex flex-wrap justify-end gap-2">
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => openManage(p)}
                              title="Editar dados, perfil e matrículas"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Gerenciar
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={p.id === currentUser?.id}
                              onClick={() => void toggleActive(p)}
                              aria-label={p.is_active ? `Desativar conta de ${p.full_name}` : `Reativar conta de ${p.full_name}`}
                              title={p.is_active ? 'Desativar conta' : 'Reativar conta'}
                            >
                              {p.is_active ? <Ban className="h-3.5 w-3.5 text-amber-300" /> : <UserCheck className="h-3.5 w-3.5 text-emerald-300" />}
                            </button>
                            <button
                              type="button"
                              className="btn-danger btn-sm"
                              disabled={p.id === currentUser?.id}
                              onClick={() => void deleteUser(p)}
                              aria-label={`Excluir conta de ${p.full_name}`}
                              title="Excluir conta"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* MODAL GERENCIAR USUÁRIO (dados básicos + perfil + is_church_member + role + matrículas) */}
      <Modal
        open={Boolean(selectedUser && editForm)}
        onClose={() => {
          setSelectedUser(null);
          setEditForm(null);
        }}
        title={selectedUser ? `Gerenciar — ${selectedUser.full_name}` : 'Gerenciar usuário'}
        size="lg"
        footer={
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setSelectedUser(null);
                setEditForm(null);
              }}
            >
              Fechar
            </button>
            <button type="submit" form="edit-user-form" className="btn-primary" disabled={savingUser}>
              {savingUser && <Spinner className="h-4 w-4 text-current" />} Salvar alterações
            </button>
          </>
        }
      >
        {selectedUser && editForm && (
          <div className="space-y-6">
            <form id="edit-user-form" onSubmit={saveUser} className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="label" htmlFor="edit-user-name">
                  Nome completo *
                </label>
                <input
                  id="edit-user-name"
                  className="input"
                  value={editForm.full_name}
                  onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="label" htmlFor="edit-user-email">
                  E-mail
                </label>
                <input id="edit-user-email" className="input" value={editForm.email} disabled />
              </div>
              <div>
                <label className="label" htmlFor="edit-user-phone">
                  Telefone / WhatsApp
                </label>
                <input
                  id="edit-user-phone"
                  className="input"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: maskPhone(e.target.value) })}
                  placeholder="(83) 99999-9999"
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-user-birth">
                  Data de nascimento
                </label>
                <input
                  id="edit-user-birth"
                  type="text"
                  inputMode="numeric"
                  className="input"
                  value={editForm.birth_date_br}
                  onChange={(e) => setEditForm({ ...editForm, birth_date_br: maskBirthDate(e.target.value) })}
                  placeholder="DD/MM/AAAA"
                />
              </div>

              <div>
                <label className="label" htmlFor="edit-user-edu">
                  Nível de escolaridade
                </label>
                <select
                  id="edit-user-edu"
                  className="input"
                  value={editForm.education_level}
                  onChange={(e) => setEditForm({ ...editForm, education_level: e.target.value as EducationLevel | '' })}
                >
                  <option value="">Não informado</option>
                  {EDUCATION_LEVEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label" htmlFor="edit-user-comp">
                  Nível em informática
                </label>
                <select
                  id="edit-user-comp"
                  className="input"
                  value={editForm.computer_knowledge_level}
                  onChange={(e) =>
                    setEditForm({
                      ...editForm,
                      computer_knowledge_level: e.target.value as ComputerKnowledgeLevel | '',
                    })
                  }
                >
                  <option value="">Não informado</option>
                  {COMPUTER_KNOWLEDGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label" htmlFor="edit-user-role">
                  Nível de privilégio (RBAC)
                </label>
                <select
                  id="edit-user-role"
                  className="input"
                  value={editForm.role}
                  disabled={editForm.id === currentUser?.id || (selectedUser.role === 'super_admin' && !isSuperAdmin)}
                  onChange={(e) => setEditForm({ ...editForm, role: e.target.value as Role })}
                >
                  {ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} disabled={!canAssignRole(currentRole, opt.value)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 rounded-xl border border-white/10 bg-navy-950/40 px-4 py-3">
                <p className="label mb-1">Objetivo com o curso (informado pelo aluno)</p>
                <p
                  className={`whitespace-pre-line break-words text-sm ${
                    selectedUser.course_goal ? 'text-slate-200' : 'italic text-slate-500'
                  }`}
                >
                  {selectedUser.course_goal || 'Não informado'}
                </p>
              </div>

              <div className="sm:col-span-2 rounded-xl border border-sky-400/20 bg-navy-950/60 px-4 py-2.5">
                <Toggle
                  checked={editForm.is_church_member}
                  onChange={(v) => setEditForm({ ...editForm, is_church_member: v })}
                  label={
                    <span>
                      <strong className="text-white">Membro da igreja</strong>{' '}
                      <span className="text-xs text-slate-400">(controle interno visível apenas para administradores)</span>
                    </span>
                  }
                />
              </div>
            </form>

            {/* Matrículas em cursos */}
            <div className="border-t border-white/10 pt-5">
              <h3 className="mb-3 flex items-center gap-2 font-semibold">
                <BookOpen className="h-4 w-4 text-sky-400" /> Matrículas e Progresso nos Cursos
              </h3>
              {courses.length === 0 ? (
                <p className="text-sm text-slate-400">Nenhum curso cadastrado.</p>
              ) : (
                <ul className="space-y-2.5">
                  {courses.map((c) => {
                    const enrolled = Boolean(enrollmentsByUser.get(selectedUser.id)?.has(c.id));
                    const stats = getUserCourseProgress(selectedUser.id, c.id);
                    const busy = busyCourseId === c.id;
                    return (
                      <li key={c.id} className="rounded-xl border border-white/10 bg-navy-950/50 p-3.5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm">{c.title}</span>
                              {enrolled && (
                                <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                                  <CheckCircle2 className="h-3 w-3" /> Matriculado
                                </span>
                              )}
                            </div>
                            {enrolled && (
                              <p className="mt-0.5 text-xs text-slate-400">
                                {stats.done} de {stats.total} aulas concluídas ({stats.percent}%)
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {enrolled && (
                              <button
                                type="button"
                                className="btn-secondary btn-sm"
                                onClick={() => setProgressInspect({ student: selectedUser, course: c })}
                              >
                                <CheckSquare className="h-3.5 w-3.5" /> Aulas
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void toggleEnrollment(selectedUser.id, c.id, enrolled)}
                              className={enrolled ? 'btn-danger btn-sm' : 'btn-primary btn-sm'}
                            >
                              {busy ? (
                                <Spinner className="h-3.5 w-3.5 text-current" />
                              ) : enrolled ? (
                                <>
                                  <UserMinus className="h-3.5 w-3.5" /> Desmatricular
                                </>
                              ) : (
                                <>
                                  <UserPlus className="h-3.5 w-3.5" /> Matricular
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                        {enrolled && <ProgressBar className="mt-2.5" size="sm" value={stats.percent} showValue={false} />}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL DETALHE DE PROGRESSO EM UM CURSO */}
      <StudentProgressModal
        open={Boolean(progressInspect)}
        onClose={() => setProgressInspect(null)}
        student={progressInspect?.student ?? null}
        course={progressInspect?.course ?? null}
        onChanged={() => void load()}
      />
    </div>
  );
}
