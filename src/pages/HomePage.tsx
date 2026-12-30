import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  GraduationCap,
  MapPin,
  Menu,
  Monitor,
  Plus,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import type { Course } from '../types/database';
import Footer from '../components/Footer';
import HeroMockup from '../components/HeroMockup';
import CoursesMarquee from '../components/CoursesMarquee';
import { Alert } from '../components/ui';
import { assetUrl } from '../lib/format';

/* =====================================================================
 * CONFIGURAÇÃO EDITÁVEL DA FAIXA DE AVISO NA HOME
 * ===================================================================== */
export const AVISO_HOME = {
  badge: 'INSCRIÇÕES ABERTAS',
  texto: 'Novas vagas para as turmas de Informática',
};

export default function HomePage() {
  const { user, profile, isAdmin, loading: authLoading } = useAuth();
  const loggedIn = Boolean(user && profile);
  const studentAreaHref = loggedIn ? '/app' : '/login';

  const [courses, setCourses] = useState<Course[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [coursesError, setCoursesError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const logoSrc = assetUrl('/assets/logo-ad-emas.png');

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    setLoadingCourses(true);
    setCoursesError(null);

    (async () => {
      try {
        let query = supabase
          .from('courses')
          .select('id, title, description, instructor_name, thumbnail_url, enrollment_status, is_hidden, created_at')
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
    <div id="inicio" className="landing-bg flex min-h-dvh flex-col text-white">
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

      {/* Header fixo e limpo */}
      <header className="safe-top sticky top-0 z-40 border-b border-white/10 bg-[#050d1e]/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          {/* Esquerda: Logo + Identidade institucional */}
          <Link to="/" className="flex min-w-0 items-center gap-3">
            <img
              src={logoSrc}
              alt="Logo oficial da Assembleia de Deus — Emas - PB"
              width={40}
              height={40}
              className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-white/20"
            />
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-extrabold tracking-wide text-white sm:text-[15px]">
                ASSEMBLEIA DE DEUS
              </div>
              <div className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-[#00B8FF]">
                EMAS - PB • PLATAFORMA DE CURSOS
              </div>
            </div>
          </Link>

          {/* Centro: Links de navegação */}
          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-300 lg:flex" aria-label="Navegação principal">
            <a href="#inicio" className="text-[#00B8FF] transition-colors hover:text-white">
              Início
            </a>
            <a href="#cursos" className="transition-colors hover:text-[#00B8FF]">
              Cursos
            </a>
            <a href="#sobre" className="transition-colors hover:text-[#00B8FF]">
              Sobre
            </a>
            <a href="#contato" className="transition-colors hover:text-[#00B8FF]">
              Contato
            </a>
            <Link to={studentAreaHref} className="transition-colors hover:text-[#00B8FF]">
              Área do Aluno
            </Link>
          </nav>

          {/* Direita: Entrar + Criar conta gratuita (ou Área do Aluno se logado) */}
          <div className="hidden items-center gap-3 md:flex">
            {loggedIn ? (
              <Link
                to="/app"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00B8FF] px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-[#00B8FF]/20 transition-colors hover:bg-[#33c8ff]"
              >
                Área do Aluno <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link to="/login" className="px-2 py-2 text-sm font-medium text-slate-200 transition-colors hover:text-white">
                  Entrar
                </Link>
                <Link
                  to="/cadastro"
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#00B8FF]/70 bg-[#00B8FF]/10 px-4 py-2 text-xs font-semibold text-[#38bdf8] transition-colors hover:bg-[#00B8FF] hover:text-slate-950"
                >
                  <Plus className="h-3.5 w-3.5" /> Criar conta gratuita
                </Link>
              </>
            )}
          </div>

          {/* Botão menu mobile */}
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-slate-900/60 text-slate-200 md:hidden"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Drawer mobile */}
        {mobileMenuOpen && (
          <div className="border-t border-white/10 bg-[#050d1e]/95 px-4 py-4 backdrop-blur-md md:hidden">
            <nav className="flex flex-col gap-1 text-sm font-medium text-slate-200">
              <a
                href="#inicio"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-white/5"
              >
                Início
              </a>
              <a
                href="#cursos"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-white/5"
              >
                Cursos
              </a>
              <a
                href="#sobre"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-white/5"
              >
                Sobre
              </a>
              <a
                href="#contato"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 hover:bg-white/5"
              >
                Contato
              </a>
              <Link
                to={studentAreaHref}
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-[#00B8FF] hover:bg-white/5"
              >
                Área do Aluno
              </Link>
            </nav>
            <div className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3">
              {loggedIn ? (
                <Link
                  to="/app"
                  onClick={() => setMobileMenuOpen(false)}
                  className="btn w-full rounded-full bg-[#00B8FF] font-bold text-slate-950"
                >
                  Acessar Área do Aluno <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <>
                  <Link
                    to="/cadastro"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn w-full rounded-full border border-[#00B8FF]/70 bg-[#00B8FF]/15 text-[#38bdf8]"
                  >
                    <Plus className="h-4 w-4" /> Criar conta gratuita
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="btn-secondary w-full rounded-full"
                  >
                    Entrar
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        {/* Faixa de aviso discreta em pílula centralizada */}
        <div className="mx-auto flex max-w-6xl justify-center px-4 pt-6 sm:pt-8">
          <a
            href="#cursos"
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-full border border-white/10 bg-slate-900/65 px-4 py-1.5 text-center text-xs backdrop-blur-md transition-colors hover:border-[#00B8FF]/40"
          >
            <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-[0.14em] text-[#00B8FF]">
              <span className="animate-pulse-dot h-2 w-2 rounded-full bg-[#00B8FF] shadow-[0_0_10px_#00B8FF]" />
              {AVISO_HOME.badge}
            </span>
            <span className="hidden text-slate-600 sm:inline">•</span>
            <span className="text-slate-300">{AVISO_HOME.texto}</span>
          </a>
        </div>

        {/* Seção Hero (2 colunas equilibradas) */}
        <section className="relative overflow-x-clip border-b border-white/10">
          <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-14 pt-8 sm:pb-20 sm:pt-12 lg:grid-cols-12 lg:gap-8">
            {/* Coluna Esquerda: Textos e CTAs */}
            <div className="animate-fade-up lg:col-span-6">
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">
                ASSEMBLEIA DE DEUS — EMAS - PB
              </p>

              <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
                <span className="block">Cursos Gratuitos de</span>
                <span className="mt-1 block text-[#00B8FF]">Capacitação &amp; Tecnologia</span>
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Aprenda informática na prática, desenvolva novas habilidades e conquiste novas oportunidades. Aulas presenciais
                gratuitas no Templo Central de Emas - PB.
              </p>

              {/* 3 badges informativos discretos (não clicáveis) */}
              <div className="mt-6 flex flex-wrap gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/60 px-3.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#00B8FF]" /> 100% Gratuito
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/60 px-3.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md">
                  <MapPin className="h-3.5 w-3.5 text-[#00B8FF]" /> No Templo Central
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/60 px-3.5 py-1.5 text-xs font-medium text-slate-200 backdrop-blur-md">
                  <Award className="h-3.5 w-3.5 text-[#00B8FF]" /> Certificado Oficial AD Emas
                </span>
              </div>

              {/* Botões de ação lado a lado */}
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link
                  to="/cadastro"
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#00B8FF] px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-[#00B8FF]/25 transition-[background-color,transform,box-shadow] duration-150 hover:bg-[#33c8ff] hover:shadow-[#00B8FF]/35 active:scale-[0.98] sm:text-base"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" /> Inscreva-se Agora
                </Link>
                <Link
                  to={studentAreaHref}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-900/65 px-6 py-3 text-sm font-semibold text-white backdrop-blur-md transition-colors hover:border-white/30 hover:bg-slate-800/80 active:scale-[0.98] sm:text-base"
                >
                  <ArrowRight className="h-4 w-4 text-[#00B8FF]" /> Acessar Área do Aluno
                </Link>
              </div>

              {/* Nota de rodapé do Hero */}
              <p className="mt-4 text-xs font-medium text-slate-400">
                Próxima turma iniciando em breve • Vagas limitadas por turma
              </p>
            </div>

            {/* Coluna Direita: Mockup Animado + Logo da Igreja */}
            <div className="lg:col-span-6">
              <HeroMockup />
            </div>
          </div>
        </section>

        {/* Erro ao consultar cursos (se houver) */}
        {coursesError && (
          <div className="mx-auto max-w-6xl px-4 pt-6">
            <Alert>{coursesError}</Alert>
          </div>
        )}

        {/* Seção Cursos Disponíveis (Carrossel Infinito) */}
        <CoursesMarquee courses={courses} loading={loadingCourses} />

        {/* Seção Sobre o Projeto Social */}
        <section id="sobre" className="border-t border-white/10 bg-slate-950/35">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#00B8FF]">Projeto Social</p>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Capacitação aberta para toda a comunidade
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300 sm:text-base">
                A plataforma de cursos da Assembleia de Deus em Emas - PB une aulas presenciais com computadores individuais no
                Templo Central e acompanhamento online de módulos e progresso para cada aluno.
              </p>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 backdrop-blur-md">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#00B8FF]/15 text-[#00B8FF]">
                  <Monitor className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-bold text-white">Aulas 100% Práticas</h3>
                <p className="mt-1.5 text-sm text-slate-300">
                  Conteúdo direto ao ponto para uso no dia a dia, estudos e mercado de trabalho.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 backdrop-blur-md">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#00B8FF]/15 text-[#00B8FF]">
                  <GraduationCap className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-bold text-white">Acompanhamento de Progresso</h3>
                <p className="mt-1.5 text-sm text-slate-300">
                  Portal do Aluno exclusivo com revisão de aulas, materiais e evolução por módulo.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 backdrop-blur-md">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#00B8FF]/15 text-[#00B8FF]">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-bold text-white">Para Todos os Níveis</h3>
                <p className="mt-1.5 text-sm text-slate-300">
                  Do iniciante absoluto ao avançado, com orientação próxima da nossa equipe de instrutores.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Seção Contato / Localização */}
        <section id="contato" className="border-t border-white/10">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:py-14">
            <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-white/10 bg-slate-900/60 p-6 backdrop-blur-md sm:flex-row sm:items-center sm:p-8">
              <div className="max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#00B8FF]">Local e Inscrições</p>
                <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                  Templo Central da Assembleia de Deus — Emas - PB
                </h2>
                <p className="mt-2 text-sm text-slate-300">
                  Crie sua conta gratuita na plataforma e solicite sua inscrição no curso desejado. Assim que sua vaga for
                  aprovada pela coordenação, você recebe a confirmação por e-mail.
                </p>
              </div>
              <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row">
                <Link
                  to="/cadastro"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#00B8FF] px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-[#33c8ff]"
                >
                  <Plus className="h-4 w-4 stroke-[2.5]" /> Criar conta gratuita
                </Link>
                <Link to={studentAreaHref} className="btn-secondary min-h-[44px]">
                  Área do Aluno
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
