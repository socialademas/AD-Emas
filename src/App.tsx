import { Navigate, Route, Routes } from 'react-router-dom';
import ProtectedRoute, { GuestRoute } from './components/ProtectedRoute';
import Layout from './components/Layout';
import AdminLayout from './components/AdminLayout';
import { isLocalMode } from './lib/supabase';
import LocalModeBar from './components/LocalModeBar';
import HomePage from './pages/HomePage';
import CoursePresentationPage from './pages/CoursePresentationPage';
import LoginPage from './pages/auth/LoginPage';
import SignUpPage from './pages/auth/SignUpPage';
import RecoverPasswordPage from './pages/auth/RecoverPasswordPage';
import MyCoursesPage from './pages/app/MyCoursesPage';
import CoursePage from './pages/app/CoursePage';
import ModulePage from './pages/app/ModulePage';
import LessonPage from './pages/app/LessonPage';
import ProfilePage from './pages/app/ProfilePage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminCoursesPage from './pages/admin/AdminCoursesPage';
import AdminCourseDetailPage from './pages/admin/AdminCourseDetailPage';
import AdminStudentsPage from './pages/admin/AdminStudentsPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <>
      {isLocalMode && <LocalModeBar />}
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
            <Route path="curso/:courseId/modulo/:moduleId" element={<ModulePage />} />
            <Route path="curso/:courseId/modulo/:moduleId/aula/:id" element={<LessonPage />} />
          </Route>
        </Route>

        <Route element={<ProtectedRoute requireAdmin />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="cursos" element={<AdminCoursesPage />} />
            <Route path="cursos/:courseId" element={<AdminCourseDetailPage />} />
            <Route path="alunos" element={<AdminStudentsPage />} />
          </Route>
        </Route>

        <Route path="/inicio" element={<Navigate to="/" replace />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
