import { useEffect, useRef, type CSSProperties, type MouseEvent } from 'react';
import { Award, CheckCircle2, Monitor, PlayCircle } from 'lucide-react';
import { assetUrl } from '../lib/format';

/**
 * Composição visual da coluna direita do Hero:
 * Notebook inclinado em perspectiva 3D com prévia da plataforma AD Emas,
 * marca d'água sutil da igreja e 4 cards flutuantes.
 * - Em repouso: flutuação lenta, orgânica e suave (ondas senoidais defasadas).
 * - Ao passar o mouse: reação 3D fluida (parallax + inclinação + energia de movimento + destaque nos cards).
 */
export default function HeroMockup() {
  const logoSrc = assetUrl('/assets/logo-ad-emas.png');
  const bannerSrc = assetUrl('/assets/banner-informatica-16x9.jpg');

  const containerRef = useRef<HTMLDivElement>(null);
  const targetRef = useRef({ x: 0, y: 0, active: 0 });
  const currentRef = useRef({ x: 0, y: 0, active: 0 });

  useEffect(() => {
    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = (now - startTime) / 1000;
      const target = targetRef.current;
      const current = currentRef.current;

      // Interpolação suave da posição do mouse e do nível de atividade (hover)
      current.x += (target.x - current.x) * 0.09;
      current.y += (target.y - current.y) * 0.09;
      current.active += (target.active - current.active) * 0.07;

      // Amplitude cresce suavemente quando o mouse está sobre a composição
      const boost = 1 + current.active * 0.45;
      const speed = 1 + current.active * 0.25;

      // Flutuação lenta e suave com períodos e fases diferentes para cada elemento
      const fl = Math.sin(t * 0.85 * speed) * 5 * boost;
      const fy1 = Math.sin(t * 0.95 * speed + 0.0) * 6.5 * boost;
      const fy2 = Math.sin(t * 0.82 * speed + 1.6) * 7.0 * boost;
      const fy3 = Math.sin(t * 0.76 * speed + 3.1) * 6.5 * boost;
      const fy4 = Math.sin(t * 0.90 * speed + 4.5) * 7.0 * boost;

      const el = containerRef.current;
      if (el) {
        el.style.setProperty('--mx', current.x.toFixed(4));
        el.style.setProperty('--my', current.y.toFixed(4));
        el.style.setProperty('--fl', `${fl.toFixed(2)}px`);
        el.style.setProperty('--fy1', `${fy1.toFixed(2)}px`);
        el.style.setProperty('--fy2', `${fy2.toFixed(2)}px`);
        el.style.setProperty('--fy3', `${fy3.toFixed(2)}px`);
        el.style.setProperty('--fy4', `${fy4.toFixed(2)}px`);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleMouseMove = (event: MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    targetRef.current = {
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
      active: 1,
    };
  };

  const handleMouseLeave = () => {
    targetRef.current = { x: 0, y: 0, active: 0 };
  };

  const rootStyle = {
    '--mx': '0',
    '--my': '0',
    '--fl': '0px',
    '--fy1': '0px',
    '--fy2': '0px',
    '--fy3': '0px',
    '--fy4': '0px',
  } as CSSProperties;

  return (
    <div
      ref={containerRef}
      style={rootStyle}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative mx-auto w-full max-w-[560px] py-6 sm:py-10 lg:py-8"
    >
      {/* Glow radial ciano/azul atrás da composição (reage suavemente ao mouse) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-full bg-[radial-gradient(circle,rgba(0,184,255,0.24)_0%,rgba(14,165,233,0.08)_42%,transparent_72%)] blur-2xl"
        style={{
          transform: 'translate3d(calc(var(--mx) * 22px), calc(var(--my) * 16px), 0)',
          willChange: 'transform',
        }}
      />

      {/* Marca d'água sutil da logo oficial atrás do notebook */}
      <img
        src={logoSrc}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 select-none rounded-full object-contain opacity-[0.06] sm:h-80 sm:w-80"
        style={{
          transform: 'translate3d(calc(var(--mx) * -12px), calc(var(--my) * -12px), 0)',
          willChange: 'transform',
        }}
      />

      {/* Container em perspectiva com flutuação suave + inclinação 3D reativa ao mouse */}
      <div className="relative mx-auto w-full max-w-[440px] sm:max-w-[470px]" style={{ perspective: '1200px' }}>
        <div
          style={{
            transform:
              'translate3d(calc(var(--mx) * 8px), calc(var(--fl) + var(--my) * 8px), 0) rotateY(calc(-6deg + var(--mx) * 10deg)) rotateX(calc(2deg - var(--my) * 8deg))',
            transformStyle: 'preserve-3d',
            willChange: 'transform',
          }}
        >
          {/* Tampa / Tela do Notebook */}
          <div className="relative overflow-hidden rounded-t-2xl border border-white/15 bg-slate-950 p-2 shadow-2xl shadow-black/70 ring-1 ring-[#00B8FF]/20">
            {/* Câmera superior */}
            <div className="mb-1.5 flex items-center justify-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-700" />
            </div>

            {/* Conteúdo da tela (prévia estilizada da plataforma) */}
            <div className="relative overflow-hidden rounded-lg border border-white/10 bg-[#07142b] p-3 sm:p-4">
              {/* Marca d'água interna da igreja */}
              <img
                src={logoSrc}
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute right-2 top-1/2 h-36 w-36 -translate-y-1/2 select-none rounded-full object-contain opacity-[0.06]"
              />

              {/* Barra superior da tela */}
              <div className="relative flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <img
                    src={logoSrc}
                    alt="Assembleia de Deus — Emas - PB"
                    className="h-6 w-6 rounded-full object-cover ring-1 ring-white/25"
                  />
                  <div className="leading-none">
                    <p className="text-[10px] font-bold tracking-wide text-white">ASSEMBLEIA DE DEUS</p>
                    <p className="mt-0.5 text-[8px] font-semibold uppercase tracking-[0.16em] text-[#00B8FF]">
                      Emas - PB • Portal do Aluno
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00B8FF]/35 bg-[#00B8FF]/15 px-2 py-0.5 text-[9px] font-semibold text-sky-200">
                  <span className="animate-pulse-dot h-1.5 w-1.5 rounded-full bg-[#00B8FF]" />
                  Turma Aberta: Informática Básica
                </span>
              </div>

              {/* Corpo da tela: miniatura do curso + progresso */}
              <div className="relative mt-3 grid grid-cols-[1.1fr_1fr] gap-2.5 sm:gap-3">
                <div className="overflow-hidden rounded-lg border border-white/10 bg-slate-900/80">
                  <div className="relative aspect-video overflow-hidden">
                    <img
                      src={bannerSrc}
                      alt="Prévia do Curso de Informática"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                    <div className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-slate-950/80 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                      <PlayCircle className="h-2.5 w-2.5 text-[#00B8FF]" /> Aula Prática
                    </div>
                  </div>
                  <div className="p-2">
                    <p className="truncate text-[10px] font-bold text-white">Curso de Informática</p>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                      <div className="h-full w-3/5 rounded-full bg-gradient-to-r from-[#00B8FF] to-sky-300" />
                    </div>
                    <p className="mt-1 text-[8px] text-slate-400">Evolução por módulo • 60%</p>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-1.5">
                  {[
                    { title: 'Módulo 01 • Primeiros Passos', done: true },
                    { title: 'Módulo 02 • Windows e Pastas', done: true },
                    { title: 'Módulo 03 • Internet Segura', done: false },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/65 px-2 py-1.5"
                    >
                      <CheckCircle2
                        className={`h-3 w-3 shrink-0 ${item.done ? 'text-[#00B8FF]' : 'text-slate-500'}`}
                      />
                      <span className="truncate text-[9px] font-medium text-slate-200">{item.title}</span>
                    </div>
                  ))}
                  <div className="rounded-lg border border-[#00B8FF]/25 bg-[#00B8FF]/10 px-2 py-1.5 text-center text-[9px] font-semibold text-sky-200">
                    Templo Central • Emas - PB
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Base metálica do Notebook */}
          <div className="relative mx-auto h-3.5 w-[106%] -translate-x-[3%] rounded-b-xl border border-t-0 border-white/15 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 shadow-xl shadow-black/60">
            <div className="mx-auto h-1 w-16 rounded-b-md bg-slate-600/80" />
          </div>
        </div>

        {/* ============================================================
            4 CARDS FLUTUANTES — Desktop / Tablet
            Em repouso: flutuação lenta e suave (--fy1..4)
            Com mouse: parallax 3D + destaque luminoso e elevação no hover
           ============================================================ */}

        {/* 1. Topo esquerdo: miniatura de aula + legenda */}
        <div
          className="absolute -left-8 -top-6 hidden sm:block"
          style={{
            transform: 'translate3d(calc(var(--mx) * -26px), calc(var(--fy1) + var(--my) * -20px), 0)',
            willChange: 'transform',
          }}
        >
          <div className="hero-float-card w-48 cursor-default overflow-hidden rounded-xl border border-white/15 bg-slate-900/85 p-2 shadow-xl shadow-black/50 backdrop-blur-md">
            <div className="flex items-center gap-2.5">
              <img
                src={bannerSrc}
                alt=""
                className="h-11 w-14 shrink-0 rounded-lg object-cover ring-1 ring-white/15"
              />
              <p className="text-[11px] font-semibold leading-snug text-white">Aulas Práticas no Templo Central</p>
            </div>
          </div>
        </div>

        {/* 2. Meio esquerdo: Projeto Social • Assembleia de Deus */}
        <div
          className="absolute -left-10 bottom-14 hidden sm:block"
          style={{
            transform: 'translate3d(calc(var(--mx) * 22px), calc(var(--fy2) + var(--my) * -16px), 0)',
            willChange: 'transform',
          }}
        >
          <div className="hero-float-card flex cursor-default items-center gap-2 rounded-full border border-[#00B8FF]/30 bg-slate-900/85 px-3 py-2 shadow-xl shadow-black/50 backdrop-blur-md">
            <img src={logoSrc} alt="" className="h-6 w-6 rounded-full object-cover ring-1 ring-white/20" />
            <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-sky-200">
              Projeto Social • Assembleia de Deus
            </span>
          </div>
        </div>

        {/* 3. Meio direito: Certificação Oficial AD Emas */}
        <div
          className="absolute -right-8 top-8 hidden sm:block"
          style={{
            transform: 'translate3d(calc(var(--mx) * 28px), calc(var(--fy3) + var(--my) * 18px), 0)',
            willChange: 'transform',
          }}
        >
          <div className="hero-float-card flex w-48 cursor-default items-center gap-2.5 rounded-xl border border-white/15 bg-slate-900/85 p-2.5 shadow-xl shadow-black/50 backdrop-blur-md">
            <div className="relative shrink-0">
              <img src={logoSrc} alt="" className="h-9 w-9 rounded-full object-cover ring-1 ring-[#00B8FF]/40" />
              <Award className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-slate-950 p-0.5 text-[#00B8FF]" />
            </div>
            <div className="leading-tight">
              <p className="text-[11px] font-bold text-white">Certificação Oficial</p>
              <p className="mt-0.5 text-[10px] font-medium text-[#00B8FF]">AD Emas - PB</p>
            </div>
          </div>
        </div>

        {/* 4. Base direita: Aulas Presenciais • Computadores Individuais */}
        <div
          className="absolute -bottom-6 -right-6 hidden sm:block"
          style={{
            transform: 'translate3d(calc(var(--mx) * -20px), calc(var(--fy4) + var(--my) * 22px), 0)',
            willChange: 'transform',
          }}
        >
          <div className="hero-float-card flex cursor-default items-center gap-2.5 rounded-xl border border-white/15 bg-slate-900/85 px-3.5 py-2.5 shadow-xl shadow-black/50 backdrop-blur-md">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#00B8FF]/15 text-[#00B8FF] ring-1 ring-[#00B8FF]/30">
              <Monitor className="h-4 w-4" />
            </div>
            <div className="leading-tight">
              <p className="text-[11px] font-bold text-white">Aulas Presenciais</p>
              <p className="text-[10px] text-slate-300">Computadores Individuais</p>
            </div>
          </div>
        </div>
      </div>

      {/* Versão compacta dos 4 selos no mobile (< 640px) sem quebrar largura */}
      <div className="mt-6 grid grid-cols-2 gap-2.5 pt-2 sm:hidden">
        <div
          className="hero-float-card flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2.5 backdrop-blur-md"
          style={{ transform: 'translate3d(0, calc(var(--fy1) * 0.45), 0)' }}
        >
          <img src={bannerSrc} alt="" className="h-8 w-10 shrink-0 rounded-md object-cover" />
          <span className="text-[11px] font-semibold leading-tight text-slate-100">Aulas Práticas no Templo Central</span>
        </div>
        <div
          className="hero-float-card flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2.5 backdrop-blur-md"
          style={{ transform: 'translate3d(0, calc(var(--fy3) * 0.45), 0)' }}
        >
          <img src={logoSrc} alt="" className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-[#00B8FF]/30" />
          <span className="text-[11px] font-semibold leading-tight text-slate-100">Certificação Oficial AD Emas</span>
        </div>
        <div
          className="hero-float-card flex items-center gap-2 rounded-xl border border-[#00B8FF]/25 bg-slate-900/70 p-2.5 backdrop-blur-md"
          style={{ transform: 'translate3d(0, calc(var(--fy2) * 0.45), 0)' }}
        >
          <img src={logoSrc} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-200">Projeto Social AD</span>
        </div>
        <div
          className="hero-float-card flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-2.5 backdrop-blur-md"
          style={{ transform: 'translate3d(0, calc(var(--fy4) * 0.45), 0)' }}
        >
          <Monitor className="h-5 w-5 shrink-0 text-[#00B8FF]" />
          <span className="text-[11px] font-semibold leading-tight text-slate-100">Computadores Individuais</span>
        </div>
      </div>
    </div>
  );
}
