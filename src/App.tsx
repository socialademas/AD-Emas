import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import ProtectedRoute, { GuestRoute } from './components/ProtectedRoute';
import Layout from './components/Layout';
import AdminLayout from './components/AdminLayout';
import { isLocalMode } from './lib/supabase';
import LocalModeBar from './components/LocalModeBar';
import InstallAppPrompt from './components/InstallAppPrompt';
import { ChatNotificationsProvider } from './contexts/ChatNotificationsContext';
import { FullPageSpinner } from './components/ui';
import HomePage from './pages/HomePage';

const CoursePresentationPage = lazy(() => import('./pages/CoursePresentationPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));
const SignUpPage = lazy(() => import('./pages/auth/SignUpPage'));
const RecoverPasswordPage = lazy(() => import('./pages/auth/RecoverPasswordPage'));
const MyCoursesPage = lazy(() => import('./pages/app/MyCoursesPage'));
const CoursePage = lazy(() => import('./pages/app/CoursePage'));
const ModulePage = lazy(() => import('./pages/app/ModulePage'));
const LessonPage = lazy(() => import('./pages/app/LessonPage'));
const ExamPage = lazy(() => import('./pages/app/ExamPage'));
const ProfilePage = lazy(() => import('./pages/app/ProfilePage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminCoursesPage = lazy(() => import('./pages/admin/AdminCoursesPage'));
const AdminCourseDetailPage = lazy(() => import('./pages/admin/AdminCourseDetailPage'));
const AdminStudentsPage = lazy(() => import('./pages/admin/AdminStudentsPage'));
const AdminEnrollmentRequestsPage = lazy(() => import('./pages/admin/AdminEnrollmentRequestsPage'));
const AdminMessagesPage = lazy(() => import('./pages/admin/AdminMessagesPage'));
const AdminLogsPage = lazy(() => import('./pages/admin/AdminLogsPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <ChatNotificationsProvider>
      <ScrollToTop />
      {isLocalMode && <LocalModeBar />}
      <InstallAppPrompt />
      <Suspense fallback={<FullPageSpinner />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/curso/:courseId" element={<CoursePresentationPage />} />

          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/cadastro" element={<SignUpPage />} />
          </Route>
          <Route path="/recuperar-senha" element={<RecoverPasswordPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/app" element={<Layout />}>
              <Route index element={<MyCoursesPage />} />
              <Route path="perfil" element={<ProfilePage />} />
              <Route path="curso/:courseId" element={<CoursePage />} />
              <Route path="curso/:courseId/prova" element={<ExamPage />} />
              <Route path="curso/:courseId/modulo/:moduleId" element={<ModulePage />} />
              <Route path="curso/:courseId/modulo/:moduleId/aula/:id" element={<LessonPage />} />
            </Route>
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['editor', 'admin', 'super_admin']} />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="cursos" element={<AdminCoursesPage />} />
              <Route path="cursos/:courseId" element={<AdminCourseDetailPage />} />

              <Route element={<ProtectedRoute allowedRoles={['admin', 'super_admin']} />}>
                <Route path="solicitacoes" element={<AdminEnrollmentRequestsPage />} />
                <Route path="duvidas" element={<AdminMessagesPage />} />
                <Route path="alunos" element={<AdminStudentsPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={['super_admin']} />}>
                <Route path="logs" element={<AdminLogsPage />} />
              </Route>
            </Route>
          </Route>

          <Route path="/inicio" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ChatNotificationsProvider>
  );
}
