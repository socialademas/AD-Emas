import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import type { Role } from '../types/database';
import { isStaffRole } from '../lib/permissions';
import { FullPageSpinner } from './ui';

interface ProtectedRouteProps {
  /** Compatibilidade: exige acesso administrativo (`admin` ou `super_admin`). */
  requireAdmin?: boolean;
  /** Lista explícita de papéis permitidos para esta rota (RBAC). */
  allowedRoles?: Role[];
}

export default function ProtectedRoute({ requireAdmin = false, allowedRoles }: ProtectedRouteProps) {
  const { user, profile, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (!profile) return <Navigate to="/login" replace state={{ profileMissing: true }} />;

  if (allowedRoles && !allowedRoles.includes(profile.role)) {
    // Se for membro da equipe (ex.: Editor tentando /admin/alunos ou Admin tentando /admin/logs), volta para /admin
    return <Navigate to={isStaffRole(profile.role) ? '/admin' : '/app'} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/app" replace />;
  }

  return <Outlet />;
}

/** Redireciona usuários já logados para fora das telas de login/cadastro. */
export function GuestRoute() {
  const { user, profile, loading, recoveryMode } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (user && profile && !recoveryMode) return <Navigate to="/app" replace />;
  return <Outlet />;
}
