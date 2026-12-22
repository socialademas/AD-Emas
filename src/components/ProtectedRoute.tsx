import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { FullPageSpinner } from './ui';

interface ProtectedRouteProps {
  requireAdmin?: boolean;
}

export default function ProtectedRoute({ requireAdmin = false }: ProtectedRouteProps) {
  const { user, profile, isAdmin, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (!profile) return <Navigate to="/login" replace state={{ profileMissing: true }} />;
  if (requireAdmin && !isAdmin) return <Navigate to="/app" replace />;

  return <Outlet />;
}

/** Redireciona usuários já logados para fora das telas de login/cadastro. */
export function GuestRoute() {
  const { user, profile, loading, recoveryMode } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (user && profile && !recoveryMode) return <Navigate to="/app" replace />;
  return <Outlet />;
}
