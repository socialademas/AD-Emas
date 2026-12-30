import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Download,
  GraduationCap,
  Laptop,
  Layers,
  LogIn,
  MapPin,
  Megaphone,
  MonitorPlay,
  PlaySquare,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Course, Module } from '../types/database';
import Logo from '../components/Logo';
import Footer from '../components/Footer';
import { CourseStatusBadge, HiddenBadge } from '../components/Badges';
import { Alert, EmptyState } from '../components/ui';
import { assetUrl, isUuid } from '../lib/format';

/* =====================================================================
 * CONFIGURAÇÃO EDITÁVEL ESPECÍFICA DO CURSO DE INFORMÁTICA
 * Altere ou esvazie AVISOS_CURSO_INFORMATICA quando abrir novas turmas.
 * ===================================================================== */
export const AVISOS_CURSO_INFORMATICA: { texto: string; destaque?: boolean }[] = [
  { texto: 'Inscrições em breve', destaque: true },
  { texto: 'Vagas limitadas!' },
];

export const DADOS_EXTRAS_INFORMATICA = {
  slogan: 'Aprenda, conecte-se e prepare-se para o futuro!',
  flyer9x16: '/assets/flyer-informatica-9x16.jpg',
};

const INSTITUICAO = 'Assembleia de Deus — Emas - PB';
const LOCAL_PADRAO = 'Templo Central da Assembleia de Deus — Emas - PB';
const FORMATO_PADRAO = 'Aulas práticas e acompanhamento de progresso online';

function isInformaticaCourse(title: string): boolean {
  const normalized = title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return normalized.includes('informatica');
}

interface PublicModuleRow extends Module {
  lessonsCount: number | null;
}

export default function CoursePresentationPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { user, profile, isAdmin, loading: authLoading } = useAuth();

  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<PublicModuleRow[]>([]);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loggedIn = Boolean(user && profile);

  useEffect(() => {
    if (authLoading) return;
    if (!isUuid(courseId)) {
      setCourse(null);
      setModules([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        let courseQuery = supabase.from('courses').select('*').eq('id', courseId);
        if (!isAdmin) courseQuery = courseQuery.eq('is_hidden', false);

        let modulesQuery = supabase
          .from('modules')
          .select('*')
          .eq('course_id', courseId)
          .order('order_index', { ascending: true })
          .order('created_at', { ascending: true });
        if (!isAdmin) modulesQuery = modulesQuery.eq('is_hidden', false);

        const [courseRes, modulesRes, countsRes, enrollRes] = await Promise.all([
          courseQuery.maybeSingle(),
          modulesQuery,
          supabase.rpc('get_public_module_lesson_counts', { p_course_id: courseId }),
          user
            ? supabase.from('enrollments').select('id, status').eq('user_id', user.id).eq('course_id', courseId).maybeSingle()
            : Promise.resolve({ data: null, error: null }),
        ]);

        // UUID inválido no parâmetro de rota retorna erro 22P02 → tratamos como "não encontrado"
        if (courseRes.error) {
          if (courseRes.error.code === '22P02') {
            if (!cancelled) {
              setCourse(null);
              setModules([]);
            }
            return;
          }
          throw courseRes.error;
        }
        if (modulesRes.error) throw modulesRes.error;

        const countMap = new Map<string, number>();
        if (!countsRes.error && Array.isArray(countsRes.data)) {
          for (const row of countsRes.data as { module_id: string; lessons_count: number }[]) {
            countMap.set(row.module_id, Number(row.lessons_count ?? 0));
          }
        }

        const modRows = ((modulesRes.data ?? []) as Module[]).map((m) => ({
          ...m,
          lessonsCount: countsRes.error ? null : (countMap.get(m.id) ?? 0),
        }));

        if (!cancelled) {
          setCourse((courseRes.data as Course | null) ?? null);
          setModules(modRows);
          setIsEnrolled(Boolean(enrollRes.data && ((enrollRes.data as { status?: string }).status ?? 'approved') === 'approved'));
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [courseId, user, isAdmin, authLoading]);

  useEffect(() => {
    const defaultTitle = 'Plataforma de Cursos — Assembleia de Deus — Emas - PB';
    document.title = course ? `${course.title} — Assembleia de Deus — Emas - PB` : defaultTitle;
    return () => {
      document.title = defaultTitle;
    };
  }, [course]);

  const isInformatica = course ? isInformaticaCourse(course.title) : false;
  const avisos = isInformatica ? AVISOS_CURSO_INFORMATICA : [];

  // Destino inteligente do botão "Acessar Área do Aluno"
  const studentAreaTarget = loggedIn
    ? isEnrolled || isAdmin
      ? `/app/curso/${course?.id}`
      : '/app'
    : '/login';

  const signupTarget = course ? `/cadastro?curso=${course.id}` : '/cadastro';

  const totalLessons = modules.reduce((acc, m) => acc + (m.lessonsCount ?? 0), 0);

  return (
    <div className="flex min-h-dvh flex-col bg-navy-900 circuit-bg">
      {/* Faixa discreta de Modo Admin */}
      {isAdmin && (
        <div className="border-b border-amber-500/20 bg-amber-500/10">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-1.5 text-xs text-amber-200">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <strong>Modo Admin ativo</strong>
            </span>
            {course && (
              <Link to={`/admin/cursos/${course.id}`} className="shrink-0 font-semibold underline-offset-2 hover:underline">
                Editar no Gerenciador →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Cabeçalho Institucional */}
      <header className="safe-top sticky top-0 z-40 border-b border-white/10 bg-navy-900/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
          <Link to="/" aria-label={INSTITUICAO} className="shrink-0">
            <Logo size={38} />
          </Link>
          <div className="flex items-center gap-2">
            {loggedIn ? (
              <Link to={studentAreaTarget} className="btn-primary btn-sm">
                Área do Aluno <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link to="/login" state={course ? { from: `/app/curso/${course.id}` } : undefined} className="btn-ghost btn-sm">
                  Entrar
                </Link>
                <Link to={signupTarget} className="btn-primary btn-sm">
                  Inscreva-se
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Faixa de avisos editáveis (Curso de Informática) */}
        {!loading && course && avisos.length > 0 && (
          <div className="border-b border-sky-400/25 bg-gradient-to-r from-navy-950/80 via-sky-500/15 to-navy-950/80">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-2.5 px-4 py-2.5 text-sm">
              <Megaphone className="h-4 w-4 shrink-0 text-sky-300" />
              {avisos.map((aviso, idx) => (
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

        <div className="mx-auto max-w-6xl px-4 pt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg py-1.5 text-sm font-medium text-slate-300 transition-colors hover:text-sky-300"
          >
            <ArrowLeft className="h-4 w-4" /> Voltar para a página inicial
          </Link>
        </div>

        {error && (
          <div className="mx-auto max-w-6xl px-4 py-6">
            <Alert>{error}</Alert>
          </div>
        )}

        {loading ? (
          <CoursePresentationSkeleton />
        ) : !course ? (
          <div className="mx-auto max-w-2xl px-4 py-12">
            <EmptyState icon={<BookOpen className="h-7 w-7" />} title="Curso não encontrado">
              <p>O curso solicitado não existe ou não está disponível no momento.</p>
              <Link to="/" className="btn-primary mt-6">
                <ArrowLeft className="h-4 w-4" /> Voltar para a página inicial
              </Link>
            </EmptyState>
          </div>
        ) : (
          <>
            {/* Hero de Apresentação do Curso */}
            <section className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-6 sm:py-10 lg:grid-cols-[1.1fr_1fr] lg:gap-12">
              <div className="animate-fade-up order-2 lg:order-1">
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    {INSTITUICAO}
                  </span>
                  <CourseStatusBadge status={course.enrollment_status} />
                  {course.is_hidden && <HiddenBadge />}
                </div>

                <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl">{course.title}</h1>

                {isInformatica && (
                  <p className="mt-3 text-lg font-medium text-sky-200 sm:text-xl">{DADOS_EXTRAS_INFORMATICA.slogan}</p>
                )}

                {course.description && (
                  <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-300">{course.description}</p>
                )}

                {/* Selos de apoio */}
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <span className="inline-flex items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-sm font-semibold text-white">
                    <Users className="h-4 w-4 text-sky-300" />
                    Capacitação para a Comunidade
                  </span>
                  <span className="inline-flex items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-sm font-semibold text-white">
                    <Laptop className="h-4 w-4 text-sky-300" />
                    Aulas Práticas
                  </span>
                </div>

                {/* CTAs principais */}
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link
                    to={loggedIn ? studentAreaTarget : signupTarget}
                    className="btn-primary px-6 py-3.5 text-base"
                  >
                    <UserPlus className="h-5 w-5" />
                    {loggedIn && (isEnrolled || isAdmin) ? 'Continuar meus estudos' : 'Inscreva-se neste curso'}
                  </Link>
                  <Link
                    to={studentAreaTarget}
                    state={!loggedIn ? { from: `/app/curso/${course.id}` } : undefined}
                    className="btn-secondary px-6 py-3.5 text-base"
                  >
                    <LogIn className="h-5 w-5" /> Acessar Área do Aluno
                  </Link>
                </div>
              </div>

              {/* Capa 16:9 */}
              <div className="animate-fade-up order-1 lg:order-2">
                <div className="relative overflow-hidden rounded-2xl border border-sky-400/25 bg-navy-950 shadow-2xl shadow-black/50">
                  {course.thumbnail_url ? (
                    <img
                      src={assetUrl(course.thumbnail_url)}
                      alt={`Capa oficial do curso ${course.title}`}
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div className="grid aspect-video w-full place-items-center bg-gradient-to-br from-navy-800 to-navy-950 text-sky-400/60">
                      <BookOpen className="h-16 w-16" />
                    </div>
                  )}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-2xl ring-1 ring-inset ring-white/10"
                  />
                </div>
              </div>
            </section>

            {/* Informações Rápidas (Cards: Instrutor, Local, Formato) */}
            <section className="mx-auto max-w-6xl px-4 pb-12">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="card flex items-start gap-4 border-sky-400/20 p-5">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25">
                    <GraduationCap className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Instrutor</p>
                    <p className="mt-0.5 text-lg font-bold text-white">{course.instructor_name || 'Equipe Institucional'}</p>
                    <p className="text-xs text-slate-400">Acompanhamento prático</p>
                  </div>
                </div>

                <div className="card flex items-start gap-4 border-sky-400/20 p-5">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25">
                    <MapPin className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Local</p>
                    <p className="mt-0.5 text-base font-bold leading-snug text-white">{LOCAL_PADRAO}</p>
                  </div>
                </div>

                <div className="card flex items-start gap-4 border-sky-400/20 p-5">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25">
                    <MonitorPlay className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">Formato</p>
                    <p className="mt-0.5 text-base font-bold leading-snug text-white">{FORMATO_PADRAO}</p>
                  </div>
                </div>
              </div>
            </section>

            {/* Grade / Módulos do Curso (Preview Público sem expor links de vídeo) */}
            <section className="mx-auto max-w-6xl px-4 pb-14">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Conteúdo Programático</p>
                  <h2 className="mt-1 flex items-center gap-2 text-2xl font-bold tracking-tight sm:text-3xl">
                    <Layers className="h-6 w-6 text-sky-400" /> Grade de Módulos do Curso
                  </h2>
                </div>
                {modules.length > 0 && (
                  <p className="text-sm text-slate-400">
                    {modules.length} {modules.length === 1 ? 'módulo' : 'módulos'}
                    {totalLessons > 0 && ` · ${totalLessons} ${totalLessons === 1 ? 'aula prevista' : 'aulas previstas'}`}
                  </p>
                )}
              </div>

              {modules.length === 0 ? (
                <div className="card p-8 text-center">
                  <Layers className="mx-auto mb-3 h-8 w-8 text-sky-400/70" />
                  <p className="font-semibold text-white">Grade de módulos em atualização</p>
                  <p className="mt-1 text-sm text-slate-400">
                    Os módulos e aulas deste curso estão sendo organizados pela coordenação e aparecerão aqui em breve.
                  </p>
                </div>
              ) : (
                <ol className="grid gap-4">
                  {modules.map((mod, idx) => (
                    <li key={mod.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-start gap-4">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-500/15 text-base font-bold text-sky-300 ring-1 ring-sky-400/25">
                          {String(idx + 1).padStart(2, '0')}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-white sm:text-lg">{mod.title}</h3>
                            {isAdmin && mod.is_hidden && <HiddenBadge />}
                          </div>
                          {mod.description && (
                            <p className="mt-1 text-sm leading-relaxed text-slate-300">{mod.description}</p>
                          )}
                        </div>
                      </div>

                      {mod.lessonsCount !== null && (
                        <div className="flex shrink-0 items-center gap-1.5 self-start rounded-full border border-white/10 bg-navy-950/70 px-3 py-1.5 text-xs font-semibold text-sky-300 sm:self-center">
                          <PlaySquare className="h-3.5 w-3.5" />
                          {mod.lessonsCount} {mod.lessonsCount === 1 ? 'aula' : 'aulas'}
                        </div>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Seção Sobre o Instrutor (Arte vertical 9:16 quando Curso de Informática) */}
            {isInformatica && (
              <section className="border-t border-white/10 bg-navy-950/50">
                <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 md:grid-cols-[260px_1fr] md:gap-12">
                  <div className="mx-auto w-56 md:w-full">
                    <div className="overflow-hidden rounded-2xl border border-white/15 bg-navy-900 shadow-2xl shadow-black/50">
                      <img
                        src={assetUrl(DADOS_EXTRAS_INFORMATICA.flyer9x16)}
                        alt={`Cartaz oficial do ${course.title} — Instrutor ${course.instructor_name ?? 'Edinaldo Rodrigues'}`}
                        loading="lazy"
                        className="aspect-[9/16] w-full object-cover"
                      />
                    </div>
                    <a
                      href={assetUrl(DADOS_EXTRAS_INFORMATICA.flyer9x16)}
                      download="flyer-curso-de-informatica-ad-emas.jpg"
                      className="btn-ghost btn-sm mt-2.5 w-full text-xs text-slate-400 hover:text-sky-300"
                    >
                      <Download className="h-3.5 w-3.5" /> Baixar cartaz oficial (9:16)
                    </a>
                  </div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300">Sobre o Instrutor</p>
                    <h2 className="mt-2 text-2xl font-bold tracking-tight text-white sm:text-3xl">
                      Aulas práticas com o instrutor {course.instructor_name || 'Edinaldo Rodrigues'}
                    </h2>
                    <p className="mt-4 leading-relaxed text-slate-300">
                      Realizado pela <strong className="text-white">{INSTITUICAO}</strong> no{' '}
                      <strong className="text-white">Templo Central</strong>, o <strong className="text-white">{course.title}</strong>{' '}
                      oferece capacitação tecnológica gratuita, com aulas práticas voltadas ao uso real do computador e ferramentas
                      essenciais para o dia a dia, estudos e mercado de trabalho.
                    </p>
                    <div className="mt-8 flex flex-wrap gap-3">
                      <Link to={loggedIn ? studentAreaTarget : signupTarget} className="btn-primary">
                        <UserPlus className="h-4 w-4" />
                        {loggedIn && (isEnrolled || isAdmin) ? 'Acessar aulas do curso' : 'Inscreva-se neste curso'}
                      </Link>
                      <Link to={studentAreaTarget} className="btn-secondary">
                        <LogIn className="h-4 w-4" /> Acessar Área do Aluno
                      </Link>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}

function CoursePresentationSkeleton() {
  return (
    <div className="mx-auto max-w-6xl animate-pulse space-y-10 px-4 py-8" aria-label="Carregando apresentação do curso">
      <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div className="order-2 space-y-4 lg:order-1">
          <div className="h-4 w-52 rounded bg-white/10" />
          <div className="h-11 w-4/5 rounded-xl bg-white/10" />
          <div className="h-6 w-3/4 rounded bg-white/10" />
          <div className="h-16 w-full rounded bg-white/10" />
          <div className="flex gap-3 pt-2">
            <div className="h-12 w-48 rounded-xl bg-white/10" />
            <div className="h-12 w-48 rounded-xl bg-white/10" />
          </div>
        </div>
        <div className="order-1 aspect-video w-full rounded-2xl bg-white/10 lg:order-2" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="h-24 rounded-2xl bg-white/10" />
        <div className="h-24 rounded-2xl bg-white/10" />
        <div className="h-24 rounded-2xl bg-white/10" />
      </div>
      <div className="space-y-3">
        <div className="h-8 w-64 rounded bg-white/10" />
        <div className="h-20 rounded-2xl bg-white/10" />
        <div className="h-20 rounded-2xl bg-white/10" />
      </div>
    </div>
  );
}
