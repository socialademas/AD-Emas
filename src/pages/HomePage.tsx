import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  GraduationCap,
  Laptop,
  LogIn,
  MapPin,
  Megaphone,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Course } from '../types/database';
import Logo from '../components/Logo';
import Footer from '../components/Footer';
import { HiddenBadge } from '../components/Badges';
import { Alert, EmptyState } from '../components/ui';
import { assetUrl } from '../lib/format';

/* =====================================================================
 * CONFIGURAÇÃO EDITÁVEL DA HOME INSTITUCIONAL (fora da estrutura fixa)
 * Altere ou remova os avisos abaixo quando abrir novas turmas.
 * Para ocultar a faixa de avisos, deixe a lista vazia: []
 * ===================================================================== */
export const AVISOS_TEMPORARIOS: { texto: string; destaque?: boolean }[] = [
  { texto: 'Inscrições em breve', destaque: true },
  { texto: 'Vagas limitadas!' },
];

export const CURSO_DESTAQUE = {
  title: 'Curso de Informática',
  subtitle: 'Aprenda, conecte-se e prepare-se para o futuro!',
  description: 'Capacitação para a comunidade com aulas práticas.',
  institution: 'Assembleia de Deus — Emas - PB',
  instructor: 'Ednaldo',
  location: 'Templo Central da Assembleia de Deus — Emas - PB',
  banner16x9: '/assets/banner-informatica-16x9.jpg',
  flyer9x16: '/assets/flyer-informatica-9x16.jpg',
  seals: ['Capacitação para a Comunidade', 'Aulas Práticas'] as const,
};

export default function HomePage() {
  const { user, profile, isAdmin, loading: authLoading } = useAuth();
  const loggedIn = Boolean(user && profile);
  const studentAreaHref = loggedIn ? '/app' : '/login';

  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoadingCourses(true);
    setCoursesError(null);

    (async () => {
      try {
        let query = supabase
          .from('courses')
          .select('id, title, description, instructor_name, thumbnail_url, is_hidden, created_at')
          .order('created_at', { ascending: true });

        if (!isAdmin) {
          query = query.eq('is_hidden', false);
        }

        const { data, error } = await query;
        if (error) throw error;
        if (!cancelled) setCourses((data ?? []) as Course[]);
      } catch (e) {
        if (!cancelled) setCoursesError((e as Error).message);
      } finally {
        if (!cancelled) setLoadingCourses(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAdmin, authLoading]);

  return (
    <div className="flex min-h-dvh flex-col bg-navy-900 circuit-bg">
      {/* Faixa Modo Admin quando logado como administrador */}
      {isAdmin && (
        <div className="border-b border-amber-500/20 bg-amber-500/10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs text-amber-200">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <strong>Modo Admin ativo</strong>
              <span className="hidden text-amber-200/75 sm:inline">— cursos ocultos também são exibidos para você.</span>
            </span>
            <Link to="/admin/cursos" className="shrink-0 font-semibold underline-offset-2 hover:underline">
              Gerenciar cursos →
            </Link>
          </div>
        </div>
      )}

      {/* Cabeçalho Institucional */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-navy-900/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link to="/" aria-label={CURSO_DESTAQUE.institution} className="shrink-0">
            <Logo size={38} />
          </Link>
          <div className="flex items-center gap-2">
            {loggedIn ? (
              <Link to="/app" className="btn-primary btn-sm">
                Área do Aluno <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost btn-sm">
                  Entrar
                </Link>
                <Link to="/cadastro" className="btn-primary btn-sm">
                  Inscreva-se
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Faixa de Avisos Editáveis / Temporários */}
        {AVISOS_TEMPORARIOS.length > 0 && (
          <div className="border-b border-sky-400/25 bg-gradient-to-r from-navy-950/80 via-sky-500/15 to-navy-950/80">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-2.5 px-4 py-2.5 text-sm">
              <Megaphone className="h-4 w-4 shrink-0 text-sky-300" />
              {AVISOS_TEMPORARIOS.map((aviso, idx) => (
                <span
                  key={aviso.texto}
                  className={
                    aviso.destaque
                      ? 'rounded-full bg-sky-500/20 px-3 py-0.5 text-xs font-bold uppercase tracking-wider text-white ring-1 ring-sky-400/40'
                      : 'font-medium text-sky-200'
                  }
                >
                  {idx > 0 && !aviso.destaque ? `• ${aviso.texto}` : aviso.texto}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Hero Institucional da Plataforma */}
        <section className="relative overflow-hidden border-b border-white/10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-sky-500/[0.07] via-transparent to-navy-950/60"
          />

          <div className="relative mx-auto max-w-6xl px-4 py-7 sm:py-16">
            <div className="animate-fade-up max-w-3xl">
              <p className="mb-2.5 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                {CURSO_DESTAQUE.institution}
              </p>

              <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.25rem] lg:leading-[1.12]">
                Plataforma Institucional de Cursos e Capacitação
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:mt-4 sm:text-lg">
                Ensino gratuito, aulas práticas e desenvolvimento para toda a comunidade de Emas - PB. Conheça nossos cursos disponíveis,
                faça sua inscrição e acompanhe sua evolução módulo a módulo.
              </p>

              {/* Pilares institucionais */}
              <div className="mt-4 flex flex-wrap gap-2 sm:mt-5">
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-200 sm:text-sm">
                  <Users className="h-4 w-4 text-sky-300" /> Capacitação para a Comunidade
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/30 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-200 sm:text-sm">
                  <Laptop className="h-4 w-4 text-sky-300" /> Aulas Práticas e Online
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-300 sm:text-sm">
                  <MapPin className="h-4 w-4 text-sky-300" /> Templo Central — Emas - PB
                </span>
              </div>

              {/* CTAs Principais */}
              <div className="mt-6 flex flex-col gap-2.5 sm:mt-7 sm:flex-row sm:gap-3">
                <Link to="/cadastro" className="btn-primary px-6 py-3.5 text-base">
                  <UserPlus className="h-5 w-5" /> Inscreva-se
                </Link>
                <Link to={studentAreaHref} className="btn-secondary px-6 py-3.5 text-base">
                  <LogIn className="h-5 w-5" /> Acessar Área do Aluno
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Seção: Cursos da Instituição */}
        <section id="cursos" className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Cursos da Instituição</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">Cursos Disponíveis</h2>
              <p className="mt-1 text-sm text-slate-400">
                Clique em um curso para ver a apresentação completa, informações do instrutor e a grade de módulos.
              </p>
            </div>
          </div>

          {coursesError && <Alert className="mb-6">{coursesError}</Alert>}

          {loadingCourses ? (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Carregando cursos disponíveis">
              {[0, 1].map((n) => (
                <div key={n} className="card animate-pulse overflow-hidden">
                  <div className="aspect-video bg-white/10" />
                  <div className="space-y-3 p-5">
                    <div className="h-5 w-2/3 rounded bg-white/10" />
                    <div className="h-4 w-full rounded bg-white/10" />
                    <div className="h-4 w-1/2 rounded bg-white/10" />
                  </div>
                </div>
              ))}
            </div>
          ) : courses.length === 0 ? (
            <EmptyState icon={<BookOpen className="h-7 w-7" />} title="Novos cursos em preparação">
              Os cursos da plataforma estão sendo preparados pela coordenação e serão publicados em breve.
            </EmptyState>
          ) : (
            <div className={`grid gap-6 ${courses.length === 1 ? 'max-w-2xl' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
              {courses.map((course) => (
                <Link
                  key={course.id}
                  to={`/curso/${course.id}`}
                  className="card group flex flex-col overflow-hidden transition-[transform,border-color,box-shadow] duration-200 ease-out hover:-translate-y-1 hover:border-sky-400/50 hover:shadow-2xl hover:shadow-sky-950/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  {/* Capa 16:9 */}
                  <div className="relative aspect-video overflow-hidden bg-navy-950">
                    {course.thumbnail_url ? (
                      <img
                        src={assetUrl(course.thumbnail_url)}
                        alt={`Capa do ${course.title}`}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="grid h-full place-items-center bg-gradient-to-br from-navy-800 to-navy-950 text-sky-400/50">
                        <BookOpen className="h-12 w-12" />
                      </div>
                    )}

                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <span className="badge bg-navy-950/85 text-sky-200 ring-1 ring-sky-400/35 backdrop-blur-sm">
                        Gratuito · Capacitação para a Comunidade
                      </span>
                      {course.is_hidden && <HiddenBadge />}
                    </div>
                  </div>

                  {/* Corpo do Card */}
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <h3 className="text-xl font-bold leading-snug text-white group-hover:text-sky-200 transition-colors">
                      {course.title}
                    </h3>

                    {course.description && (
                      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-slate-300">{course.description}</p>
                    )}

                    {course.instructor_name && (
                      <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-300">
                        <GraduationCap className="h-4 w-4 shrink-0 text-sky-400" />
                        <span>
                          Instrutor: <strong className="font-semibold text-white">{course.instructor_name}</strong>
                        </span>
                      </p>
                    )}

                    <div className="mt-auto flex items-center justify-between border-t border-white/10 pt-4 mt-5">
                      <span className="text-xs font-medium text-slate-400">Templo Central — Emas - PB</span>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-300 transition-[gap] group-hover:gap-2.5">
                        Ver apresentação <ArrowRight className="h-4 w-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
