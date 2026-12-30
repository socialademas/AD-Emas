import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Flame,
  Gamepad2,
  Heart,
  Keyboard,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { TypingLeaderboardEntry } from '../types/database';
import { Spinner, useToast } from './ui';

/* ------------------------- Vocabulário (PT-BR + Informática) ------------------------- */

const EASY_WORDS = [
  'sol', 'luz', 'paz', 'bit', 'web', 'app', 'cor', 'som', 'voz', 'ler',
  'ver', 'dia', 'bom', 'fim', 'top', 'net', 'cpu', 'ram', 'ssd', 'usb',
  'pdf', 'zip', 'url', 'dns', 'sql', 'git', 'css', 'dom', 'api', 'key',
  'tela', 'rede', 'link', 'foto', 'foco', 'meta', 'vida', 'amor', 'aula', 'nota',
  'dado', 'item', 'menu', 'aba', 'guia', 'base', 'topo', 'area', 'hora', 'data',
  'nome', 'peso', 'tipo', 'modo', 'alfa', 'beta', 'zero', 'dois', 'tres', 'sete',
  'oito', 'nove', 'dez', 'site', 'blog', 'chat', 'game', 'nave', 'raio', 'alvo',
  'fogo', 'onda', 'mapa', 'tema', 'capa', 'selo', 'piso', 'mesa', 'cabo', 'pino',
];

const MEDIUM_WORDS = [
  'mouse', 'tecla', 'pasta', 'disco', 'nuvem', 'dados', 'texto', 'audio', 'video', 'login',
  'senha', 'email', 'curso', 'prova', 'aluno', 'turma', 'livro', 'papel', 'lapis', 'valor',
  'tempo', 'ritmo', 'plano', 'nivel', 'ponto', 'barra', 'icone', 'botao', 'lista', 'campo',
  'fonte', 'letra', 'frase', 'linha', 'bloco', 'grade', 'carta', 'sinal', 'porta', 'chave',
  'teclado', 'arquivo', 'sistema', 'digital', 'projeto', 'estudo', 'igreja', 'templo',
  'planilha', 'internet', 'mensagem', 'trabalho', 'conectar', 'escrever', 'digitar',
  'aprender', 'praticar', 'melhorar', 'velocidade', 'precisao', 'monitor', 'celular',
  'memoria', 'bateria', 'energia', 'contato', 'suporte', 'usuario', 'perfil', 'acesso',
  'modulo', 'revisao', 'desafio', 'vitoria', 'ranking', 'recorde', 'estrela', 'planeta',
  'galaxia', 'cometa', 'orbita', 'escudo', 'energia', 'missao', 'piloto', 'radar',
];

const HARD_WORDS = [
  'computador', 'informatica', 'certificado', 'plataforma', 'tecnologia', 'ferramenta',
  'aprendizado', 'desempenho', 'navegador', 'documento', 'apresentacao', 'formatacao',
  'configuracao', 'atualizacao', 'notificacao', 'seguranca', 'privacidade', 'conectividade',
  'produtividade', 'organizacao', 'comunicacao', 'colaboracao', 'desenvolvimento',
  'processador', 'armazenamento', 'dispositivo', 'aplicativo', 'inteligencia', 'criatividade',
  'responsivo', 'velocidade', 'concentracao', 'disciplina', 'dedicacao', 'excelencia',
  'constelacao', 'astronauta', 'propulsao', 'hiperespaco', 'telemetria', 'coordenada',
  'sincronizar', 'compartilhar', 'salvamento', 'biblioteca', 'gerenciador', 'administrador',
];

function normalizeChar(ch: string): string {
  return ch
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function normalizeWord(word: string): string {
  return normalizeChar(word).replace(/[^a-z0-9]/g, '');
}

/* ------------------------- Áudio Sintetizado (Web Audio) ------------------------- */

function createSoundEngine() {
  let ctx: AudioContext | null = null;
  const ensure = () => {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  };

  const beep = (freq: number, endFreq: number, duration: number, type: OscillatorType, gainVal: number) => {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  };

  return {
    laser: () => beep(780, 260, 0.06, 'triangle', 0.07),
    destroy: () => {
      beep(340, 90, 0.14, 'sawtooth', 0.08);
      beep(620, 980, 0.09, 'sine', 0.05);
    },
    miss: () => beep(160, 110, 0.09, 'square', 0.06),
    damage: () => beep(190, 55, 0.28, 'sawtooth', 0.12),
    waveClear: () => {
      beep(523, 659, 0.12, 'triangle', 0.08);
      window.setTimeout(() => beep(659, 784, 0.14, 'triangle', 0.08), 110);
      window.setTimeout(() => beep(784, 1046, 0.22, 'triangle', 0.09), 220);
    },
  };
}

/* ------------------------- Tipos internos do jogo ------------------------- */

interface EnemyWord {
  id: number;
  display: string;
  normalized: string;
  typed: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  flash: number;
}

interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  speed: number;
  alpha: number;
}

interface GameStats {
  score: number;
  wpm: number;
  accuracy: number;
  wave: number;
  wordsDestroyed: number;
  combo: number;
  lives: number;
}

type GamePhase = 'idle' | 'playing' | 'paused' | 'gameover';

interface TypingGameSectionProps {
  courseId: string;
  userId?: string;
}

const CANVAS_W = 860;
const CANVAS_H = 520;
const MAX_LIVES = 3;

export default function TypingGameSection({ courseId, userId }: TypingGameSectionProps) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const soundRef = useRef(createSoundEngine());

  const [phase, setPhase] = useState<GamePhase>('idle');
  const [muted, setMuted] = useState(false);
  const [stats, setStats] = useState<GameStats>({
    score: 0,
    wpm: 0,
    accuracy: 100,
    wave: 1,
    wordsDestroyed: 0,
    combo: 0,
    lives: MAX_LIVES,
  });
  const [savingScore, setSavingScore] = useState(false);
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [leaderboard, setLeaderboard] = useState<TypingLeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const phaseRef = useRef<GamePhase>(phase);
  phaseRef.current = phase;

  // Estado mutável de alta frequência (60fps) fora do ciclo de re-render do React
  const engineRef = useRef({
    enemies: [] as EnemyWord[],
    lasers: [] as LaserBeam[],
    particles: [] as Particle[],
    floats: [] as FloatingText[],
    stars: [] as Star[],
    lockedId: null as number | null,
    nextEnemyId: 1,
    shipAngle: -Math.PI / 2,
    wave: 1,
    waveQueue: [] as string[],
    spawnCooldown: 0,
    waveBannerTimer: 0,
    waveBannerText: '',
    shakeTimer: 0,
    errorFlash: 0,
    score: 0,
    combo: 0,
    lives: MAX_LIVES,
    wordsDestroyed: 0,
    correctChars: 0,
    totalKeystrokes: 0,
    startedAtMs: 0,
    elapsedActiveMs: 0,
    lastFrameMs: 0,
  });

  // Inicializa estrelas uma vez
  useEffect(() => {
    const stars: Star[] = [];
    for (let i = 0; i < 85; i++) {
      stars.push({
        x: Math.random() * CANVAS_W,
        y: Math.random() * CANVAS_H,
        r: Math.random() * 1.6 + 0.4,
        speed: Math.random() * 24 + 8,
        alpha: Math.random() * 0.65 + 0.25,
      });
    }
    engineRef.current.stars = stars;
  }, []);

  /* ------------------------- Ranking (Supabase) ------------------------- */

  const loadLeaderboard = useCallback(async () => {
    setLoadingBoard(true);
    setBoardError(null);
    const { data, error } = await supabase.rpc('get_course_typing_leaderboard', {
      p_course_id: courseId,
    });
    if (error) {
      setBoardError('Ranking ainda não ativado no banco de dados.');
      setLeaderboard([]);
    } else {
      setLeaderboard((data ?? []) as TypingLeaderboardEntry[]);
    }
    setLoadingBoard(false);
  }, [courseId]);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  const myRankEntry = useMemo(
    () => (userId ? leaderboard.find((e) => e.user_id === userId) ?? null : null),
    [leaderboard, userId],
  );

  const persistScore = useCallback(
    async (finalStats: GameStats) => {
      if (!userId || finalStats.score <= 0) return;
      const previousBest = myRankEntry?.best_score ?? 0;
      setSavingScore(true);
      try {
        const { error } = await supabase.from('typing_scores').insert({
          course_id: courseId,
          user_id: userId,
          score: finalStats.score,
          wpm: finalStats.wpm,
          accuracy: finalStats.accuracy,
          wave: finalStats.wave,
          words_destroyed: finalStats.wordsDestroyed,
        });
        if (error) throw error;
        if (finalStats.score > previousBest) {
          setIsNewRecord(true);
          toast('success', `Novo recorde pessoal! ${finalStats.score.toLocaleString('pt-BR')} pontos 🏆`);
        }
        await loadLeaderboard();
      } catch (e) {
        console.warn('Falha ao salvar pontuação do jogo:', (e as Error).message);
      } finally {
        setSavingScore(false);
      }
    },
    [courseId, userId, myRankEntry?.best_score, loadLeaderboard, toast],
  );

  /* ------------------------- Helpers do Jogo ------------------------- */

  const buildWaveQueue = (waveNum: number): string[] => {
    const count = Math.min(26, 6 + waveNum * 2);
    const pool: string[] = [];
    const easyWeight = waveNum <= 2 ? 0.75 : waveNum <= 4 ? 0.35 : 0.15;
    const medWeight = waveNum <= 2 ? 0.25 : waveNum <= 5 ? 0.5 : 0.45;

    const usedFirstLetters = new Set<string>();
    const pickFrom = (arr: string[]) => arr[Math.floor(Math.random() * arr.length)];

    for (let i = 0; i < count; i++) {
      let word = '';
      for (let tries = 0; tries < 10; tries++) {
        const r = Math.random();
        const candidate =
          r < easyWeight ? pickFrom(EASY_WORDS) : r < easyWeight + medWeight ? pickFrom(MEDIUM_WORDS) : pickFrom(HARD_WORDS);
        const first = normalizeWord(candidate)[0];
        if (!usedFirstLetters.has(first) || tries >= 6) {
          word = candidate;
          if (usedFirstLetters.size < 14) usedFirstLetters.add(first);
          break;
        }
      }
      pool.push(word);
    }
    return pool;
  };

  const syncHudStats = useCallback((): GameStats => {
    const st = engineRef.current;
    const minutes = Math.max(0.08, st.elapsedActiveMs / 60_000);
    const wpm = Math.min(300, Math.round(st.correctChars / 5 / minutes));
    const accuracy = st.totalKeystrokes > 0 ? Math.round((st.correctChars / st.totalKeystrokes) * 100) : 100;
    const snapshot: GameStats = {
      score: st.score,
      wpm,
      accuracy,
      wave: st.wave,
      wordsDestroyed: st.wordsDestroyed,
      combo: st.combo,
      lives: st.lives,
    };
    setStats(snapshot);
    return snapshot;
  }, []);

  const spawnParticles = (x: number, y: number, color: string, count: number) => {
    const st = engineRef.current;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = Math.random() * 140 + 40;
      st.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        size: Math.random() * 3 + 1.5,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
      });
    }
  };

  const startGame = () => {
    const st = engineRef.current;
    st.enemies = [];
    st.lasers = [];
    st.particles = [];
    st.floats = [];
    st.lockedId = null;
    st.nextEnemyId = 1;
    st.shipAngle = -Math.PI / 2;
    st.wave = 1;
    st.waveQueue = buildWaveQueue(1);
    st.spawnCooldown = 0.25;
    st.waveBannerText = 'ONDA 1';
    st.waveBannerTimer = 1.6;
    st.shakeTimer = 0;
    st.errorFlash = 0;
    st.score = 0;
    st.combo = 0;
    st.lives = MAX_LIVES;
    st.wordsDestroyed = 0;
    st.correctChars = 0;
    st.totalKeystrokes = 0;
    st.startedAtMs = performance.now();
    st.elapsedActiveMs = 0;
    st.lastFrameMs = performance.now();

    setIsNewRecord(false);
    setStats({
      score: 0,
      wpm: 0,
      accuracy: 100,
      wave: 1,
      wordsDestroyed: 0,
      combo: 0,
      lives: MAX_LIVES,
    });
    setPhase('playing');
    mobileInputRef.current?.focus();
  };

  const togglePause = () => {
    if (phaseRef.current === 'playing') {
      setPhase('paused');
    } else if (phaseRef.current === 'paused') {
      engineRef.current.lastFrameMs = performance.now();
      setPhase('playing');
      mobileInputRef.current?.focus();
    }
  };

  /* ------------------------- Entrada do Teclado ------------------------- */

  const processChar = useCallback(
    (rawChar: string) => {
      if (phaseRef.current !== 'playing') return;
      const ch = normalizeChar(rawChar);
      if (!/^[a-z0-9]$/.test(ch)) return;

      const st = engineRef.current;
      st.totalKeystrokes += 1;

      const shipX = CANVAS_W / 2;
      const shipY = CANVAS_H - 36;

      let target = st.lockedId !== null ? st.enemies.find((e) => e.id === st.lockedId) ?? null : null;

      if (!target) {
        // Procura o inimigo mais próximo da base que começa com a letra digitada
        const candidates = st.enemies
          .filter((e) => e.normalized[0] === ch)
          .sort((a, b) => b.y - a.y);
        if (candidates.length > 0) {
          target = candidates[0];
          st.lockedId = target.id;
        }
      }

      if (target && target.normalized[target.typed] === ch) {
        // ACERTO!
        st.correctChars += 1;
        st.combo += 1;
        target.typed += 1;
        target.flash = 0.14;
        target.y = Math.max(24, target.y - 7); // leve recuo com o impacto do laser

        st.shipAngle = Math.atan2(target.y - shipY, target.x - shipX);
        st.lasers.push({ x1: shipX, y1: shipY - 12, x2: target.x, y2: target.y, life: 0.14 });
        spawnParticles(target.x, target.y, '#38bdf8', 6);

        const multiplier = 1 + Math.min(4, Math.floor(st.combo / 10));
        st.score += 10 * multiplier;

        if (target.typed >= target.normalized.length) {
          // Palavra destruída!
          const bonus = target.normalized.length * 15 * multiplier;
          st.score += bonus;
          st.wordsDestroyed += 1;
          spawnParticles(target.x, target.y, '#fbbf24', 18);
          spawnParticles(target.x, target.y, '#38bdf8', 12);
          st.floats.push({
            x: target.x,
            y: target.y,
            text: `+${bonus}`,
            color: '#34d399',
            life: 0.9,
          });
          st.enemies = st.enemies.filter((e) => e.id !== target!.id);
          st.lockedId = null;
          if (!mutedRef.current) soundRef.current.destroy();
        } else {
          if (!mutedRef.current) soundRef.current.laser();
        }
      } else {
        // ERRO
        st.combo = 0;
        st.errorFlash = 0.22;
        if (!mutedRef.current) soundRef.current.miss();
      }

      syncHudStats();
    },
    [syncHudStats],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing' && phaseRef.current !== 'paused') return;
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      // Não intercepta se o aluno estiver digitando no chat ou outro campo fora do input oculto do jogo
      if (
        (activeTag === 'INPUT' || activeTag === 'TEXTAREA') &&
        document.activeElement !== mobileInputRef.current
      ) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (phaseRef.current !== 'playing') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1 && /^[a-zA-Z0-9\u00C0-\u017F]$/.test(e.key)) {
        e.preventDefault();
        processChar(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [processChar]);

  /* ------------------------- Loop de Animação (60fps) ------------------------- */

  useEffect(() => {
    let rafId = 0;
    let hudTick = 0;

    const draw = (ctx: CanvasRenderingContext2D) => {
      const st = engineRef.current;

      ctx.save();
      if (st.shakeTimer > 0) {
        const mag = st.shakeTimer * 18;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Fundo espacial profundo
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, '#040914');
      grad.addColorStop(1, '#0b1930');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Flash sutil de erro
      if (st.errorFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${st.errorFlash * 0.45})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // Estrelas
      for (const star of st.stars) {
        ctx.fillStyle = `rgba(186, 230, 253, ${star.alpha})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Linha de defesa inferior
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(20, CANVAS_H - 64);
      ctx.lineTo(CANVAS_W - 20, CANVAS_H - 64);
      ctx.stroke();
      ctx.setLineDash([]);

      // Lasers
      for (const l of st.lasers) {
        ctx.save();
        ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(1, l.life * 8)})`;
        ctx.lineWidth = 3;
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Partículas
      for (const p of st.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Inimigos (palavras caindo)
      ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      ctx.textBaseline = 'middle';

      for (const enemy of st.enemies) {
        const isLocked = enemy.id === st.lockedId;
        const donePart = enemy.display.slice(0, enemy.typed);
        const restPart = enemy.display.slice(enemy.typed);
        const fullW = ctx.measureText(enemy.display).width;
        const doneW = ctx.measureText(donePart).width;
        const padX = 12;
        const boxW = fullW + padX * 2;
        const boxH = 30;
        const bx = enemy.x - boxW / 2;
        const by = enemy.y - boxH / 2;

        // Navezinha inimiga acima da palavra
        ctx.fillStyle = isLocked ? '#f59e0b' : '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(enemy.x, by - 11);
        ctx.lineTo(enemy.x - 8, by - 2);
        ctx.lineTo(enemy.x + 8, by - 2);
        ctx.closePath();
        ctx.fill();

        // Cápsula da palavra
        ctx.fillStyle = enemy.flash > 0 ? 'rgba(56, 189, 248, 0.35)' : isLocked ? 'rgba(15, 23, 42, 0.94)' : 'rgba(10, 22, 42, 0.86)';
        ctx.strokeStyle = isLocked ? '#fbbf24' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = isLocked ? 2 : 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 8);
        ctx.fill();
        ctx.stroke();

        // Texto já digitado (destaque laranja/dourado) + restante (branco)
        const textStartX = bx + padX;
        if (donePart) {
          ctx.fillStyle = '#fbbf24';
          ctx.fillText(donePart, textStartX, enemy.y + 0.5);
        }
        ctx.fillStyle = isLocked ? '#ffffff' : '#e2e8f0';
        ctx.fillText(restPart, textStartX + doneW, enemy.y + 0.5);
      }

      // Textos flutuantes de pontuação
      ctx.font = '700 14px ui-sans-serif, system-ui, sans-serif';
      for (const f of st.floats) {
        ctx.globalAlpha = Math.max(0, f.life);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x - 16, f.y);
      }
      ctx.globalAlpha = 1;

      // Nave do jogador na base
      const shipX = CANVAS_W / 2;
      const shipY = CANVAS_H - 34;
      ctx.save();
      ctx.translate(shipX, shipY);
      ctx.rotate(st.shipAngle + Math.PI / 2);
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(-14, 14);
      ctx.lineTo(0, 8);
      ctx.lineTo(14, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(-5, 6);
      ctx.lineTo(5, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Banner de Onda
      if (st.waveBannerTimer > 0) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, st.waveBannerTimer * 1.4);
        ctx.font = '800 32px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#38bdf8';
        ctx.shadowColor = 'rgba(56, 189, 248, 0.7)';
        ctx.shadowBlur = 18;
        ctx.fillText(st.waveBannerText, CANVAS_W / 2, CANVAS_H / 2 - 12);
        ctx.restore();
      }

      ctx.restore();
    };

    const step = (now: number) => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const st = engineRef.current;

      const rawDt = st.lastFrameMs ? (now - st.lastFrameMs) / 1000 : 0.016;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      st.lastFrameMs = now;

      // Estrelas sempre se movem suavemente
      for (const star of st.stars) {
        star.y += star.speed * dt * (phaseRef.current === 'playing' ? 1.4 : 0.5);
        if (star.y > CANVAS_H) {
          star.y = -2;
          star.x = Math.random() * CANVAS_W;
        }
      }

      if (phaseRef.current === 'playing') {
        st.elapsedActiveMs += dt * 1000;
        st.waveBannerTimer = Math.max(0, st.waveBannerTimer - dt);
        st.shakeTimer = Math.max(0, st.shakeTimer - dt);
        st.errorFlash = Math.max(0, st.errorFlash - dt);

        // Spawn de novas palavras da onda atual
        st.spawnCooldown -= dt;
        const maxSimultaneous = Math.min(8, 3 + Math.floor(st.wave / 2));
        if (st.spawnCooldown <= 0 && st.waveQueue.length > 0 && st.enemies.length < maxSimultaneous) {
          const word = st.waveQueue.shift()!;
          const norm = normalizeWord(word);
          const margin = 95;
          const x = margin + Math.random() * (CANVAS_W - margin * 2);
          const baseSpeed = 28 + st.wave * 5.2 + Math.random() * 10;
          const drift = ((CANVAS_W / 2 - x) / CANVAS_W) * 14;
          st.enemies.push({
            id: st.nextEnemyId++,
            display: word,
            normalized: norm,
            typed: 0,
            x,
            y: -16,
            vx: drift,
            vy: baseSpeed,
            flash: 0,
          });
          st.spawnCooldown = Math.max(0.65, 1.95 - st.wave * 0.11);
        }

        // Atualiza inimigos
        let tookDamage = false;
        const survivors: EnemyWord[] = [];
        for (const e of st.enemies) {
          e.x = Math.min(CANVAS_W - 75, Math.max(75, e.x + e.vx * dt));
          e.y += e.vy * dt;
          e.flash = Math.max(0, e.flash - dt);

          if (e.y >= CANVAS_H - 64) {
            tookDamage = true;
            st.lives -= 1;
            st.combo = 0;
            st.shakeTimer = 0.35;
            st.errorFlash = 0.4;
            spawnParticles(e.x, CANVAS_H - 64, '#ef4444', 22);
            if (st.lockedId === e.id) st.lockedId = null;
          } else {
            survivors.push(e);
          }
        }
        st.enemies = survivors;

        if (tookDamage) {
          if (!mutedRef.current) soundRef.current.damage();
          const snap = syncHudStats();
          if (st.lives <= 0) {
            setPhase('gameover');
            void persistScore(snap);
          }
        }

        // Próxima onda se limpou todos os inimigos
        if (st.lives > 0 && st.waveQueue.length === 0 && st.enemies.length === 0) {
          st.wave += 1;
          st.score += 100 * st.wave;
          st.waveQueue = buildWaveQueue(st.wave);
          st.spawnCooldown = 1.1;
          st.waveBannerText = `ONDA ${st.wave}`;
          st.waveBannerTimer = 1.8;
          if (!mutedRef.current) soundRef.current.waveClear();
          syncHudStats();
        }

        // Atualiza lasers, partículas e textos flutuantes
        st.lasers = st.lasers.filter((l) => {
          l.life -= dt;
          return l.life > 0;
        });
        st.particles = st.particles.filter((p) => {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life -= dt;
          return p.life > 0;
        });
        st.floats = st.floats.filter((f) => {
          f.y -= 32 * dt;
          f.life -= dt;
          return f.life > 0;
        });

        hudTick += dt;
        if (hudTick >= 0.4) {
          hudTick = 0;
          syncHudStats();
        }
      }

      if (ctx) draw(ctx);
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [persistScore, syncHudStats]);

  const handleFullscreen = () => {
    const el = stageWrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (el.requestFullscreen) {
      void el.requestFullscreen();
    }
  };

  return (
    <section className="mt-8" aria-labelledby="typing-game-heading">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="typing-game-heading" className="flex items-center gap-2 text-xl font-bold">
            <Gamepad2 className="h-5 w-5 text-sky-400" /> Área de Jogo — Digitação Rápida
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Destrua as palavras antes que alcancem sua nave. Seu desempenho entra automaticamente no ranking da turma!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="btn-secondary btn-sm"
            aria-label={muted ? 'Ativar som do jogo' : 'Silenciar som do jogo'}
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {muted ? 'Sem som' : 'Som'}
          </button>
          {(phase === 'playing' || phase === 'paused') && (
            <button type="button" onClick={togglePause} className="btn-secondary btn-sm">
              {phase === 'paused' ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {phase === 'paused' ? 'Continuar' : 'Pausar'}
            </button>
          )}
          <button type="button" onClick={handleFullscreen} className="btn-secondary btn-sm">
            <Maximize2 className="h-3.5 w-3.5" /> Tela cheia
          </button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Coluna do Jogo */}
        <div ref={stageWrapRef} className="card overflow-hidden bg-navy-950">
          {/* HUD Superior */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-navy-900/90 px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                <Trophy className="h-3.5 w-3.5 text-amber-400" />
                <span className="tabular-nums text-sm">{stats.score.toLocaleString('pt-BR')}</span>
                <span className="text-slate-400">pts</span>
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300">
                <Zap className="h-3.5 w-3.5" />
                <strong className="tabular-nums">{stats.wpm}</strong> PPM
              </span>
              <span className="text-slate-300">
                Precisão: <strong className="tabular-nums text-emerald-300">{stats.accuracy}%</strong>
              </span>
              <span className="badge bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/30">
                Onda {stats.wave}
              </span>
              {stats.combo >= 5 && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <Flame className="h-3.5 w-3.5" /> {stats.combo}x
                </span>
              )}
            </div>

            <div className="flex items-center gap-1" aria-label={`Escudos restantes: ${stats.lives}`}>
              {Array.from({ length: MAX_LIVES }).map((_, idx) => (
                <Heart
                  key={idx}
                  className={`h-4 w-4 transition-all ${
                    idx < stats.lives ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Palco Canvas */}
          <div
            className="relative select-none"
            onClick={() => {
              if (phase === 'playing') mobileInputRef.current?.focus();
            }}
          >
            <canvas
              ref={canvasRef}
              width={CANVAS_W}
              height={CANVAS_H}
              className="block aspect-[860/520] w-full bg-[#040914]"
            />

            {/* Input invisível para abrir o teclado no celular/tablet */}
            <input
              ref={mobileInputRef}
              type="text"
              inputMode="text"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              aria-label="Campo de digitação do jogo"
              className="pointer-events-none absolute bottom-2 left-2 h-1 w-1 opacity-0"
              value=""
              onChange={(e) => {
                const v = e.target.value;
                for (const ch of v) processChar(ch);
              }}
            />

            {/* Overlay: Tela Inicial */}
            {phase === 'idle' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-navy-950/75 p-6 text-center backdrop-blur-[2px]">
                <div className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40">
                  <Keyboard className="h-7 w-7" />
                </div>
                <h3 className="text-2xl font-extrabold tracking-tight text-white">Defesa de Digitação</h3>
                <p className="mt-2 max-w-md text-sm text-slate-300">
                  Digite as palavras que caem do espaço para disparar lasers. Quanto mais rápido e sem erros você digitar,
                  maior o multiplicador de pontos!
                </p>
                <button type="button" onClick={startGame} className="btn-primary mt-5 px-7 py-3 text-base">
                  <Play className="h-4 w-4" /> Jogar agora
                </button>
                <p className="mt-3 text-xs text-slate-400">
                  Não precisa usar acentos · Pressione <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]">Esc</kbd> para pausar
                </p>
              </div>
            )}

            {/* Overlay: Pausado */}
            {phase === 'paused' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-navy-950/80 p-6 text-center backdrop-blur-sm">
                <h3 className="text-2xl font-bold text-white">Jogo pausado</h3>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <button type="button" onClick={togglePause} className="btn-primary">
                    <Play className="h-4 w-4" /> Continuar
                  </button>
                  <button type="button" onClick={startGame} className="btn-secondary">
                    <RotateCcw className="h-4 w-4" /> Reiniciar
                  </button>
                </div>
              </div>
            )}

            {/* Overlay: Fim de Jogo */}
            {phase === 'gameover' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-navy-950/88 p-6 text-center backdrop-blur-sm">
                {isNewRecord && (
                  <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300 ring-1 ring-amber-400/40">
                    <Award className="h-3.5 w-3.5" /> Novo recorde pessoal!
                  </span>
                )}
                <h3 className="text-2xl font-extrabold text-white">Fim da partida!</h3>

                <div className="mt-4 grid w-full max-w-md grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                    <p className="text-[11px] text-slate-400">Pontuação</p>
                    <p className="text-lg font-extrabold tabular-nums text-amber-300">
                      {stats.score.toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                    <p className="text-[11px] text-slate-400">Velocidade</p>
                    <p className="text-lg font-extrabold tabular-nums text-sky-300">{stats.wpm} PPM</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                    <p className="text-[11px] text-slate-400">Precisão</p>
                    <p className="text-lg font-extrabold tabular-nums text-emerald-300">{stats.accuracy}%</p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/[0.04] p-2.5">
                    <p className="text-[11px] text-slate-400">Onda</p>
                    <p className="text-lg font-extrabold tabular-nums text-white">{stats.wave}</p>
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  {savingScore ? (
                    <span className="inline-flex items-center gap-1.5 text-sky-300">
                      <Spinner className="h-3.5 w-3.5" /> Salvando resultado no ranking…
                    </span>
                  ) : (
                    `${stats.wordsDestroyed} palavra(s) destruída(s) · Resultado registrado no ranking`
                  )}
                </p>

                <button type="button" onClick={startGame} className="btn-primary mt-5 px-6 py-2.5">
                  <RotateCcw className="h-4 w-4" /> Jogar novamente
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Coluna do Ranking da Turma */}
        <aside className="card p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <h3 className="font-bold text-white">Ranking da Turma</h3>
            </div>
            <button
              type="button"
              onClick={() => void loadLeaderboard()}
              disabled={loadingBoard}
              className="btn-ghost btn-sm"
              title="Atualizar ranking"
              aria-label="Atualizar ranking"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingBoard ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {myRankEntry && (
            <div className="mb-3 rounded-xl border border-sky-400/30 bg-sky-500/10 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sky-200">Seu melhor desempenho</span>
                <span className="badge bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40">
                  #{myRankEntry.rank_position} lugar
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-300">
                <span>
                  <strong className="tabular-nums text-white">
                    {myRankEntry.best_score.toLocaleString('pt-BR')}
                  </strong>{' '}
                  pts
                </span>
                <span>
                  <strong className="tabular-nums text-sky-300">{myRankEntry.best_wpm}</strong> PPM
                </span>
                <span>
                  <strong className="tabular-nums text-emerald-300">{myRankEntry.best_accuracy}%</strong>
                </span>
                <span>Onda {myRankEntry.best_wave}</span>
              </div>
            </div>
          )}

          {loadingBoard ? (
            <div className="flex h-40 items-center justify-center">
              <Spinner className="h-5 w-5" />
            </div>
          ) : boardError ? (
            <p className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-slate-400">
              {boardError}
            </p>
          ) : leaderboard.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-navy-950/40 px-4 py-8 text-center">
              <Trophy className="mx-auto h-7 w-7 text-slate-500" />
              <p className="mt-2 text-sm font-medium text-slate-200">Nenhuma pontuação ainda</p>
              <p className="mt-1 text-xs text-slate-400">
                Jogue uma partida para inaugurar o ranking deste curso!
              </p>
            </div>
          ) : (
            <ol className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
              {leaderboard.slice(0, 15).map((entry) => {
                const isMe = entry.user_id === userId;
                const medal =
                  entry.rank_position === 1
                    ? 'bg-amber-400/20 text-amber-300 ring-amber-400/50'
                    : entry.rank_position === 2
                      ? 'bg-slate-300/20 text-slate-200 ring-slate-300/40'
                      : entry.rank_position === 3
                        ? 'bg-orange-400/20 text-orange-300 ring-orange-400/40'
                        : 'bg-white/5 text-slate-400 ring-white/10';

                return (
                  <li
                    key={entry.user_id}
                    className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-xs ${
                      isMe
                        ? 'border-sky-400/45 bg-sky-500/15'
                        : 'border-white/10 bg-white/[0.02]'
                    }`}
                  >
                    <span
                      className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg font-bold tabular-nums ring-1 ${medal}`}
                    >
                      {entry.rank_position}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-white">
                        {entry.student_name}
                        {isMe && <span className="ml-1.5 text-[10px] font-bold text-sky-300">(Você)</span>}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {entry.best_wpm} PPM · {entry.best_accuracy}% · Onda {entry.best_wave}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold tabular-nums text-amber-300">
                        {entry.best_score.toLocaleString('pt-BR')}
                      </p>
                      <p className="text-[10px] text-slate-500">pts</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </aside>
      </div>
    </section>
  );
}
