import type { Role } from '../types/database';

/**
 * Matriz centralizada de permissões (RBAC em 3 camadas administrativas + Aluno):
 *
 * - super_admin: acesso total e irrestrito, incluindo visualização e gestão dos Logs.
 * - admin:       acesso a todas as áreas e funcionalidades, EXCETO Logs.
 * - editor:      acesso restrito ao Dashboard e à seção de Cursos (apenas Conteúdo:
 *                módulos e aulas; SEM acesso a Alunos Inscritos nem Provas).
 * - student:     apenas Área do Aluno (/app).
 */

export const ROLE_OPTIONS: { value: Role; label: string; description: string }[] = [
  { value: 'student', label: 'Aluno', description: 'Acessa apenas a Área do Aluno (/app).' },
  {
    value: 'editor',
    label: 'Editor',
    description: 'Acessa o Dashboard e o Conteúdo dos Cursos (sem Alunos Inscritos, Provas ou Logs).',
  },
  {
    value: 'admin',
    label: 'Administrador',
    description: 'Acesso completo ao painel, cursos, provas, solicitações e alunos (exceto Logs).',
  },
  {
    value: 'super_admin',
    label: 'Super Admin',
    description: 'Acesso total e irrestrito, incluindo visualização e gestão dos Logs de atividade.',
  },
];

export function isSuperAdminRole(role: Role | string | null | undefined): boolean {
  return role === 'super_admin';
}

export function isAdminRole(role: Role | string | null | undefined): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function isEditorRole(role: Role | string | null | undefined): boolean {
  return role === 'editor';
}

export function isStaffRole(role: Role | string | null | undefined): boolean {
  return role === 'editor' || role === 'admin' || role === 'super_admin';
}

export function canAccessAdminPanel(role: Role | string | null | undefined): boolean {
  return isStaffRole(role);
}

export function canManageCourses(role: Role | string | null | undefined): boolean {
  return isStaffRole(role);
}

export function canManageCourseStudents(role: Role | string | null | undefined): boolean {
  return isAdminRole(role);
}

export function canManageCourseExams(role: Role | string | null | undefined): boolean {
  return isAdminRole(role);
}

export function canManageEnrollmentRequests(role: Role | string | null | undefined): boolean {
  return isAdminRole(role);
}

export function canManageStudents(role: Role | string | null | undefined): boolean {
  return isAdminRole(role);
}

export function canManageMessages(role: Role | string | null | undefined): boolean {
  return isAdminRole(role);
}

export function canViewLogs(role: Role | string | null | undefined): boolean {
  return isSuperAdminRole(role);
}

export function canAssignRole(actorRole: Role | string | null | undefined, targetRole: Role): boolean {
  if (isSuperAdminRole(actorRole)) return true;
  if (isAdminRole(actorRole)) return targetRole !== 'super_admin';
  return false;
}

export function roleLabel(role: Role | string | null | undefined): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Administrador';
    case 'editor':
      return 'Editor';
    case 'student':
      return 'Aluno';
    default:
      return role || 'Sistema';
  }
}

export function roleBadgeClass(role: Role | string | null | undefined): string {
  switch (role) {
    case 'super_admin':
      return 'bg-purple-500/20 text-purple-200 ring-1 ring-purple-400/40';
    case 'admin':
      return 'bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/35';
    case 'editor':
      return 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35';
    default:
      return 'bg-white/10 text-slate-300 ring-1 ring-white/15';
  }
}
