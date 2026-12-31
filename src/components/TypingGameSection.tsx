import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Flame,
  Gamepad2,
  Hand,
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
import { assetUrl } from '../lib/format';
import type { TypingLeaderboardEntry } from '../types/database';
import TypingTutorPanel from './TypingTutorPanel';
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

const BOSS_WORDS = [
  'supercomputador', 'ciberseguranca', 'telecomunicacao', 'microprocessador',
  'desenvolvimento', 'criptografia', 'infraestrutura', 'processamento',
  'conectividade', 'armazenamento', 'interatividade', 'programacao',
  'hipervelocidade', 'constelacao', 'sincronizacao', 'inteligencia',
];

const BOSS_MINION_WORDS = [
  'bit', 'cpu', 'ram', 'web', 'net', 'url', 'api', 'sql', 'app', 'key',
  'raio', 'fogo', 'alvo', 'nave', 'onda', 'dado', 'link', 'rede', 'tela', 'luz',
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
    empBlast: () => {
      beep(140, 42, 0.42, 'sawtooth', 0.14);
      beep(880, 180, 0.32, 'sine', 0.09);
    },
    bossAlert: () => {
      beep(240, 320, 0.18, 'sawtooth', 0.09);
      window.setTimeout(() => beep(240, 320, 0.18, 'sawtooth', 0.09), 220);
    },
    bossDestroy: () => {
      beep(220, 48, 0.45, 'sawtooth', 0.14);
      window.setTimeout(() => beep(440, 110, 0.35, 'triangle', 0.11), 120);
      window.setTimeout(() => beep(660, 1046, 0.3, 'sine', 0.1), 240);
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
  speed: number;
  flash: number;
  isBoss?: boolean;
  bossLaunchCooldown?: number;
  bossPhase?: number;
}

interface LaserBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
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
  empCharges: number;
  bossActive: boolean;
}

type GamePhase = 'idle' | 'playing' | 'paused' | 'gameover';

interface TypingGameSectionProps {
  courseId: string;
  userId?: string;
}

const CANVAS_W = 860;
const CANVAS_H = 520;
const MAX_LIVES = 3;
const MAX_EMP_CHARGES = 3;
const EMP_RADIUS = 390;
const SHIP_X = CANVAS_W / 2;
const SHIP_Y = CANVAS_H - 42;

export default function TypingGameSection({ courseId, userId }: TypingGameSectionProps) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mobileInputRef = useRef<HTMLInputElement | null>(null);
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const soundRef = useRef(createSoundEngine());

  const [activeView, setActiveView] = useState<'cards' | 'tutor' | 'game'>('cards');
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
    empCharges: MAX_EMP_CHARGES,
    bossActive: false,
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
    shockwaves: [] as Shockwave[],
    particles: [] as Particle[],
    floats: [] as FloatingText[],
    stars: [] as Star[],
    lockedId: null as number | null,
    nextEnemyId: 1,
    shipAngle: -Math.PI / 2,
    shipRecoil: 0,
    wave: 1,
    waveQueue: [] as string[],
    bossSpawnedInWave: false,
    spawnCooldown: 0,
    waveBannerTimer: 0,
    waveBannerText: '',
    shakeTimer: 0,
    errorFlash: 0,
    empFlash: 0,
    score: 0,
    combo: 0,
    lives: MAX_LIVES,
    empCharges: MAX_EMP_CHARGES,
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
      empCharges: st.empCharges,
      bossActive: st.enemies.some((e) => e.isBoss),
    };
    setStats(snapshot);
    return snapshot;
  }, []);

  const spawnExplosion = (x: number, y: number, scale: 'small' | 'normal' | 'boss') => {
    const st = engineRef.current;
    const ringCount = scale === 'boss' ? 3 : scale === 'normal' ? 1 : 0;
    for (let i = 0; i < ringCount; i++) {
      st.shockwaves.push({
        x,
        y,
        radius: 6 + i * 10,
        maxRadius: scale === 'boss' ? 110 + i * 35 : 54,
        color: scale === 'boss' ? (i === 0 ? '#f43f5e' : '#fbbf24') : '#38bdf8',
        lineWidth: scale === 'boss' ? 4 : 2.5,
        life: scale === 'boss' ? 0.55 + i * 0.12 : 0.32,
        maxLife: scale === 'boss' ? 0.55 + i * 0.12 : 0.32,
      });
    }
    const pCount = scale === 'boss' ? 46 : scale === 'normal' ? 22 : 7;
    const palette =
      scale === 'boss'
        ? ['#f43f5e', '#fbbf24', '#38bdf8', '#ffffff']
        : scale === 'normal'
          ? ['#fbbf24', '#fb923c', '#38bdf8', '#ffffff']
          : ['#38bdf8', '#bae6fd'];
    for (let i = 0; i < pCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (scale === 'boss' ? 240 : scale === 'normal' ? 170 : 110) * (0.35 + Math.random() * 0.85);
      st.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: palette[i % palette.length],
        size: (scale === 'boss' ? 4.2 : scale === 'normal' ? 3 : 2) * (0.5 + Math.random() * 0.7),
        life: (scale === 'boss' ? 0.75 : 0.45) + Math.random() * 0.35,
        maxLife: scale === 'boss' ? 1.1 : 0.8,
      });
    }
  };

  const triggerEmpBlast = useCallback(() => {
    if (phaseRef.current !== 'playing') return;
    const st = engineRef.current;
    if (st.empCharges <= 0 || st.enemies.length === 0) return;

    const distToShip = (e: EnemyWord) => Math.hypot(e.x - SHIP_X, e.y - SHIP_Y);
    const nearbyIds = new Set(
      st.enemies.filter((e) => !e.isBoss && distToShip(e) <= EMP_RADIUS).map((e) => e.id),
    );

    // Só consome a carga se houver palavras realmente próximas da nave (dentro do raio EMP)
    if (nearbyIds.size === 0) {
      st.floats.push({
        x: SHIP_X,
        y: SHIP_Y - 56,
        text: 'Nenhuma palavra no raio do EMP!',
        color: '#94a3b8',
        life: 0.9,
      });
      return;
    }

    st.empCharges -= 1;
    st.empFlash = 0.42;
    st.shakeTimer = 0.34;

    // Onda expansiva dupla saindo da nave exatamente até o raio EMP
    st.shockwaves.push({
      x: SHIP_X,
      y: SHIP_Y,
      radius: 18,
      maxRadius: EMP_RADIUS,
      color: '#38bdf8',
      lineWidth: 6,
      life: 0.5,
      maxLife: 0.5,
    });
    st.shockwaves.push({
      x: SHIP_X,
      y: SHIP_Y,
      radius: 10,
      maxRadius: EMP_RADIUS * 0.82,
      color: '#fbbf24',
      lineWidth: 3,
      life: 0.42,
      maxLife: 0.42,
    });

    let destroyedCount = 0;
    const remaining: EnemyWord[] = [];
    for (const e of st.enemies) {
      if (nearbyIds.has(e.id)) {
        destroyedCount += 1;
        st.wordsDestroyed += 1;
        const pts = e.normalized.length * 10;
        st.score += pts;
        spawnExplosion(e.x, e.y, 'normal');
        st.floats.push({ x: e.x, y: e.y, text: `EMP +${pts}`, color: '#38bdf8', life: 0.95 });
        if (st.lockedId === e.id) st.lockedId = null;
      } else {
        remaining.push(e);
      }
    }
    st.enemies = remaining;

    st.floats.push({
      x: SHIP_X,
      y: SHIP_Y - 52,
      text: `PULSO EMP! (${destroyedCount} destruída${destroyedCount > 1 ? 's' : ''})`,
      color: '#fbbf24',
      life: 1.15,
    });
    if (!mutedRef.current) soundRef.current.empBlast();
    syncHudStats();
  }, [syncHudStats]);

  const startGame = () => {
    const st = engineRef.current;
    st.enemies = [];
    st.lasers = [];
    st.shockwaves = [];
    st.particles = [];
    st.floats = [];
    st.lockedId = null;
    st.nextEnemyId = 1;
    st.shipAngle = -Math.PI / 2;
    st.shipRecoil = 0;
    st.wave = 1;
    st.waveQueue = buildWaveQueue(1);
    st.bossSpawnedInWave = false;
    st.spawnCooldown = 0.25;
    st.waveBannerText = 'ONDA 1';
    st.waveBannerTimer = 1.6;
    st.shakeTimer = 0;
    st.errorFlash = 0;
    st.empFlash = 0;
    st.score = 0;
    st.combo = 0;
    st.lives = MAX_LIVES;
    st.empCharges = MAX_EMP_CHARGES;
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
      empCharges: MAX_EMP_CHARGES,
      bossActive: false,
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

      let target = st.lockedId !== null ? st.enemies.find((e) => e.id === st.lockedId) ?? null : null;

      if (!target) {
        // Procura o inimigo mais próximo da nave que começa com a letra digitada
        const candidates = st.enemies
          .filter((e) => e.normalized[0] === ch)
          .sort((a, b) => Math.hypot(a.x - SHIP_X, a.y - SHIP_Y) - Math.hypot(b.x - SHIP_X, b.y - SHIP_Y));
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
        target.flash = 0.16;
        st.shipRecoil = 1;

        if (!target.isBoss) {
          // Recuo na direção oposta à nave
          const ang = Math.atan2(target.y - SHIP_Y, target.x - SHIP_X);
          target.x += Math.cos(ang) * 7;
          target.y = Math.max(24, target.y + Math.sin(ang) * 7);
        }

        st.shipAngle = Math.atan2(target.y - SHIP_Y, target.x - SHIP_X);
        if (target.isBoss) {
          // Laser duplo de alta potência contra o Chefão
          st.lasers.push({ x1: SHIP_X - 8, y1: SHIP_Y - 12, x2: target.x - 6, y2: target.y, life: 0.16, color: '#fbbf24' });
          st.lasers.push({ x1: SHIP_X + 8, y1: SHIP_Y - 12, x2: target.x + 6, y2: target.y, life: 0.16, color: '#38bdf8' });
        } else {
          st.lasers.push({ x1: SHIP_X, y1: SHIP_Y - 12, x2: target.x, y2: target.y, life: 0.15, color: '#38bdf8' });
        }
        spawnExplosion(target.x, target.y, 'small');

        const multiplier = 1 + Math.min(4, Math.floor(st.combo / 10));
        st.score += 10 * multiplier;

        if (target.typed >= target.normalized.length) {
          // Palavra / Chefão destruído!
          const isBoss = Boolean(target.isBoss);
          const bonus = isBoss ? 400 + st.wave * 100 : target.normalized.length * 15 * multiplier;
          st.score += bonus;
          st.wordsDestroyed += 1;
          spawnExplosion(target.x, target.y, isBoss ? 'boss' : 'normal');
          if (isBoss) {
            st.shakeTimer = 0.55;
            st.floats.push({
              x: target.x,
              y: target.y - 10,
              text: `CHEFÃO DESTRUÍDO! +${bonus}`,
              color: '#fbbf24',
              life: 1.4,
            });
            if (!mutedRef.current) soundRef.current.bossDestroy();
          } else {
            st.floats.push({
              x: target.x,
              y: target.y,
              text: `+${bonus}`,
              color: '#34d399',
              life: 0.9,
            });
            if (!mutedRef.current) soundRef.current.destroy();
          }
          st.enemies = st.enemies.filter((e) => e.id !== target!.id);
          st.lockedId = null;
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
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        triggerEmpBlast();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length === 1 && /^[a-zA-Z0-9\u00C0-\u017F]$/.test(e.key)) {
        e.preventDefault();
        processChar(e.key);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [processChar, triggerEmpBlast]);

  /* ------------------------- Loop de Animação (60fps) ------------------------- */

  useEffect(() => {
    let rafId = 0;
    let hudTick = 0;

    const draw = (ctx: CanvasRenderingContext2D, nowMs: number) => {
      const st = engineRef.current;

      ctx.save();
      if (st.shakeTimer > 0) {
        const mag = st.shakeTimer * 20;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }

      // Fundo espacial profundo com nebulosa animada
      const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
      grad.addColorStop(0, '#030712');
      grad.addColorStop(0.55, '#07142b');
      grad.addColorStop(1, '#0c1f3d');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      const neb = ctx.createRadialGradient(
        CANVAS_W * 0.5 + Math.sin(nowMs * 0.0004) * 90,
        CANVAS_H * 0.25,
        20,
        CANVAS_W * 0.5,
        CANVAS_H * 0.35,
        380,
      );
      neb.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
      neb.addColorStop(0.55, 'rgba(99, 102, 241, 0.06)');
      neb.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

      // Flash de erro ou Pulso EMP
      if (st.errorFlash > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${st.errorFlash * 0.45})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }
      if (st.empFlash > 0) {
        ctx.fillStyle = `rgba(56, 189, 248, ${st.empFlash * 0.32})`;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      }

      // Estrelas com cintilação
      for (const star of st.stars) {
        const twinkle = 0.7 + 0.3 * Math.sin(nowMs * 0.004 + star.x);
        ctx.fillStyle = `rgba(186, 230, 253, ${star.alpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Arco de alcance exato do Pulso EMP ao redor da nave
      ctx.save();
      ctx.strokeStyle = st.empCharges > 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(148, 163, 184, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(SHIP_X, SHIP_Y, EMP_RADIUS, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Ondas de choque (explosões & Pulso EMP)
      for (const sw of st.shockwaves) {
        const ratio = Math.max(0, sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = ratio;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = sw.lineWidth * ratio + 0.5;
        ctx.shadowColor = sw.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Lasers
      for (const l of st.lasers) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, l.life * 8);
        ctx.strokeStyle = l.color;
        ctx.lineWidth = 3.5;
        ctx.shadowColor = l.color;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(l.x1, l.y1);
        ctx.lineTo(l.x2, l.y2);
        ctx.stroke();
        ctx.restore();
      }

      // Partículas de explosão
      for (const p of st.particles) {
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Inimigos (palavras convergindo na direção da nave + Chefão a partir da Onda 4)
      ctx.textBaseline = 'middle';

      for (const enemy of st.enemies) {
        const isLocked = enemy.id === st.lockedId;
        const isBoss = Boolean(enemy.isBoss);
        ctx.font = isBoss
          ? '800 18px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
          : '700 15px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

        const donePart = enemy.display.slice(0, enemy.typed);
        const restPart = enemy.display.slice(enemy.typed);
        const fullW = ctx.measureText(enemy.display).width;
        const doneW = ctx.measureText(donePart).width;
        const padX = isBoss ? 16 : 11;
        const boxW = fullW + padX * 2;
        const boxH = isBoss ? 36 : 29;
        const bx = enemy.x - boxW / 2;
        const by = enemy.y - boxH / 2;

        if (isBoss) {
          // Nave-mãe Chefão acima da cápsula
          const pulse = 0.75 + 0.25 * Math.sin(nowMs * 0.01);
          ctx.save();
          ctx.translate(enemy.x, by - 26);
          ctx.shadowColor = '#f43f5e';
          ctx.shadowBlur = 18 * pulse;
          ctx.fillStyle = '#9f1239';
          ctx.strokeStyle = '#fb7185';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, -18);
          ctx.lineTo(36, -4);
          ctx.lineTo(24, 14);
          ctx.lineTo(-24, 14);
          ctx.lineTo(-36, -4);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Núcleo pulsante do Chefão
          ctx.fillStyle = `rgba(251, 191, 36, ${pulse})`;
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          // Barra de vida do Chefão
          const hpRatio = Math.max(0, 1 - enemy.typed / enemy.normalized.length);
          const barW = Math.max(boxW, 130);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
          ctx.fillRect(enemy.x - barW / 2, by - 10, barW, 5);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(enemy.x - barW / 2, by - 10, barW * hpRatio, 5);
        } else {
          // Drone inimigo apontado na direção da nave
          const heading = Math.atan2(SHIP_Y - enemy.y, SHIP_X - enemy.x);
          ctx.save();
          ctx.translate(enemy.x, by - 10);
          ctx.rotate(heading - Math.PI / 2);
          ctx.shadowColor = isLocked ? '#f59e0b' : '#38bdf8';
          ctx.shadowBlur = 8;
          ctx.fillStyle = isLocked ? '#fbbf24' : '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(0, 9);
          ctx.lineTo(-8, -6);
          ctx.lineTo(0, -3);
          ctx.lineTo(8, -6);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Cápsula da palavra
        ctx.fillStyle =
          enemy.flash > 0
            ? 'rgba(56, 189, 248, 0.42)'
            : isBoss
              ? 'rgba(69, 10, 25, 0.94)'
              : isLocked
                ? 'rgba(15, 23, 42, 0.95)'
                : 'rgba(10, 22, 42, 0.86)';
        ctx.strokeStyle = isBoss ? '#fb7185' : isLocked ? '#fbbf24' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = isBoss || isLocked ? 2 : 1;
        ctx.beginPath();
        ctx.roundRect(bx, by, boxW, boxH, 8);
        ctx.fill();
        ctx.stroke();

        // Texto já digitado + restante
        const textStartX = bx + padX;
        if (donePart) {
          ctx.fillStyle = '#fbbf24';
          ctx.fillText(donePart, textStartX, enemy.y + 0.5);
        }
        ctx.fillStyle = isBoss ? '#ffe4e6' : isLocked ? '#ffffff' : '#e2e8f0';
        ctx.fillText(restPart, textStartX + doneW, enemy.y + 0.5);
      }

      // Textos flutuantes de pontuação
      ctx.font = '800 14px ui-sans-serif, system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const f of st.floats) {
        ctx.globalAlpha = Math.max(0, f.life);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;

      // Nave espacial do jogador com propulsores animados e recuo de disparo
      const recoilOffset = st.shipRecoil * 5;
      const hoverY = Math.sin(nowMs * 0.006) * 2;
      ctx.save();
      ctx.translate(
        SHIP_X - Math.cos(st.shipAngle) * recoilOffset,
        SHIP_Y + hoverY - Math.sin(st.shipAngle) * recoilOffset,
      );
      ctx.rotate(st.shipAngle + Math.PI / 2);

      // Aura de escudo da nave
      const shieldPulse = 0.22 + 0.1 * Math.sin(nowMs * 0.008);
      ctx.strokeStyle = `rgba(56, 189, 248, ${shieldPulse})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 2, 26, 0, Math.PI * 2);
      ctx.stroke();

      // Chamas duplas dos propulsores
      const flameLen = 11 + Math.sin(nowMs * 0.045) * 4 + Math.random() * 3;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-9, 14);
      ctx.lineTo(-5, 14);
      ctx.lineTo(-7, 14 + flameLen);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(5, 14);
      ctx.lineTo(9, 14);
      ctx.lineTo(7, 14 + flameLen);
      ctx.closePath();
      ctx.fill();

      // Asas e fuselagem futurista
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 16;
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(-20, 14);
      ctx.lineTo(-8, 10);
      ctx.lineTo(0, 16);
      ctx.lineTo(8, 10);
      ctx.lineTo(20, 14);
      ctx.closePath();
      ctx.fill();

      // Detalhe central brilhante + cabine
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(-10, 11);
      ctx.lineTo(0, 6);
      ctx.lineTo(10, 11);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.ellipse(0, -4, 3.6, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Banner de Onda / Alerta de Chefão
      if (st.waveBannerTimer > 0) {
        const isBossAlert = st.waveBannerText.includes('CHEFÃO');
        ctx.save();
        ctx.globalAlpha = Math.min(1, st.waveBannerTimer * 1.4);
        ctx.font = '800 30px ui-sans-serif, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = isBossAlert ? '#fb7185' : '#38bdf8';
        ctx.shadowColor = isBossAlert ? 'rgba(244, 63, 94, 0.85)' : 'rgba(56, 189, 248, 0.75)';
        ctx.shadowBlur = 20;
        ctx.fillText(st.waveBannerText, CANVAS_W / 2, CANVAS_H / 2 - 12);
        ctx.restore();
      }

      ctx.restore();
    };

    const spawnConvergingWord = (word: string, startX: number, startY: number, speed: number) => {
      const st = engineRef.current;
      const norm = normalizeWord(word);
      const ang = Math.atan2(SHIP_Y - startY, SHIP_X - startX);
      st.enemies.push({
        id: st.nextEnemyId++,
        display: word,
        normalized: norm,
        typed: 0,
        x: startX,
        y: startY,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        speed,
        flash: 0,
      });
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
        star.y += star.speed * dt * (phaseRef.current === 'playing' ? 1.5 : 0.5);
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
        st.empFlash = Math.max(0, st.empFlash - dt);
        st.shipRecoil = Math.max(0, st.shipRecoil - dt * 7);

        // A partir da Onda 4, invoca um Chefão que lança palavras!
        if (st.wave >= 4 && !st.bossSpawnedInWave && st.waveQueue.length <= Math.ceil(st.wave)) {
          st.bossSpawnedInWave = true;
          const bossWord = BOSS_WORDS[(st.wave - 4 + Math.floor(Math.random() * BOSS_WORDS.length)) % BOSS_WORDS.length];
          st.enemies.push({
            id: st.nextEnemyId++,
            display: bossWord,
            normalized: normalizeWord(bossWord),
            typed: 0,
            x: CANVAS_W / 2,
            y: -36,
            vx: 0,
            vy: 38,
            speed: 38,
            flash: 0,
            isBoss: true,
            bossLaunchCooldown: 2.2,
            bossPhase: 0,
          });
          st.waveBannerText = `⚠ CHEFÃO DA ONDA ${st.wave}!`;
          st.waveBannerTimer = 2.2;
          st.shakeTimer = 0.25;
          if (!mutedRef.current) soundRef.current.bossAlert();
          syncHudStats();
        }

        // Spawn de palavras espalhadas ao redor do topo/laterais superiores convergindo para a nave
        st.spawnCooldown -= dt;
        const maxSimultaneous = Math.min(9, 3 + Math.floor(st.wave / 2));
        if (st.spawnCooldown <= 0 && st.waveQueue.length > 0 && st.enemies.length < maxSimultaneous) {
          const word = st.waveQueue.shift()!;
          const spreadRoll = Math.random();
          let sx: number;
          let sy: number;
          if (spreadRoll < 0.72) {
            // Topo bem espalhado
            sx = 55 + Math.random() * (CANVAS_W - 110);
            sy = -18;
          } else if (spreadRoll < 0.86) {
            // Lateral superior esquerda
            sx = 22;
            sy = 30 + Math.random() * 140;
          } else {
            // Lateral superior direita
            sx = CANVAS_W - 22;
            sy = 30 + Math.random() * 140;
          }
          const baseSpeed = 30 + st.wave * 5 + Math.random() * 12;
          spawnConvergingWord(word, sx, sy, baseSpeed);
          st.spawnCooldown = Math.max(0.62, 1.9 - st.wave * 0.11);
        }

        // Atualiza inimigos (e ataques do Chefão)
        let tookDamage = false;
        const survivors: EnemyWord[] = [];
        const bossMinionsToSpawn: Array<{ word: string; x: number; y: number; speed: number }> = [];

        for (const e of st.enemies) {
          e.flash = Math.max(0, e.flash - dt);

          if (e.isBoss) {
            // Chefão desce até y = 92, patrulha na horizontal e dispara palavras espalhadas em direção à nave
            if (e.y < 92) {
              e.y += e.vy * dt;
            } else {
              e.bossPhase = (e.bossPhase ?? 0) + dt * 1.15;
              e.x = CANVAS_W / 2 + Math.sin(e.bossPhase) * 210;
              e.bossLaunchCooldown = (e.bossLaunchCooldown ?? 2.5) - dt;
              if (e.bossLaunchCooldown <= 0 && st.enemies.length < 9) {
                const mWord = BOSS_MINION_WORDS[Math.floor(Math.random() * BOSS_MINION_WORDS.length)];
                const wingOffset = (Math.random() < 0.5 ? -1 : 1) * (55 + Math.random() * 90);
                const mx = Math.min(CANVAS_W - 65, Math.max(65, e.x + wingOffset));
                bossMinionsToSpawn.push({
                  word: mWord,
                  x: mx,
                  y: e.y + 26,
                  speed: 44 + st.wave * 4.5,
                });
                spawnExplosion(mx, e.y + 26, 'small');
                e.bossLaunchCooldown = Math.max(2.0, 3.6 - st.wave * 0.15);
              }
            }
            survivors.push(e);
          } else {
            // Todas as palavras seguem de forma espalhada convergindo para a nave
            const ang = Math.atan2(SHIP_Y - e.y, SHIP_X - e.x);
            e.vx = Math.cos(ang) * e.speed;
            e.vy = Math.sin(ang) * e.speed;
            e.x += e.vx * dt;
            e.y += e.vy * dt;

            const distToShip = Math.hypot(e.x - SHIP_X, e.y - SHIP_Y);
            if (distToShip <= 38 || e.y >= SHIP_Y + 6) {
              tookDamage = true;
              st.lives -= 1;
              st.combo = 0;
              st.shakeTimer = 0.4;
              st.errorFlash = 0.42;
              spawnExplosion(e.x, e.y, 'normal');
              if (st.lockedId === e.id) st.lockedId = null;
            } else {
              survivors.push(e);
            }
          }
        }
        st.enemies = survivors;

        for (const m of bossMinionsToSpawn) {
          spawnConvergingWord(m.word, m.x, m.y, m.speed);
        }

        if (tookDamage) {
          if (!mutedRef.current) soundRef.current.damage();
          const snap = syncHudStats();
          if (st.lives <= 0) {
            setPhase('gameover');
            void persistScore(snap);
          }
        }

        // Próxima onda se limpou todos os inimigos e chefão
        if (st.lives > 0 && st.waveQueue.length === 0 && st.enemies.length === 0) {
          st.wave += 1;
          st.score += 100 * st.wave;
          st.waveQueue = buildWaveQueue(st.wave);
          st.bossSpawnedInWave = false;
          st.spawnCooldown = 1.1;
          st.waveBannerText = st.wave >= 4 ? `ONDA ${st.wave} · CHEFÃO A CAMINHO` : `ONDA ${st.wave}`;
          st.waveBannerTimer = 2.0;
          if (!mutedRef.current) soundRef.current.waveClear();
          syncHudStats();
        }

        // Atualiza lasers, ondas de choque, partículas e textos flutuantes
        st.lasers = st.lasers.filter((l) => {
          l.life -= dt;
          return l.life > 0;
        });
        st.shockwaves = st.shockwaves.filter((sw) => {
          sw.life -= dt;
          const progress = 1 - Math.max(0, sw.life / sw.maxLife);
          sw.radius = sw.maxRadius * progress;
          return sw.life > 0;
        });
        st.particles = st.particles.filter((p) => {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.985;
          p.vy *= 0.985;
          p.life -= dt;
          return p.life > 0;
        });
        st.floats = st.floats.filter((f) => {
          f.y -= 34 * dt;
          f.life -= dt;
          return f.life > 0;
        });

        hudTick += dt;
        if (hudTick >= 0.4) {
          hudTick = 0;
          syncHudStats();
        }
      }

      if (ctx) draw(ctx, now);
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
            <Gamepad2 className="h-5 w-5 text-sky-400" /> Área de Jogos e Treino de Digitação
          </h2>
          <p className="mt-0.5 text-sm text-slate-400">
            Escolha entre aprender a posição correta dos dedos ou desafiar a turma no ranking de velocidade!
          </p>
        </div>

        {activeView !== 'cards' && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (phaseRef.current === 'playing') setPhase('paused');
                setActiveView('cards');
              }}
              className="btn-secondary btn-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Voltar aos jogos
            </button>

            <div className="inline-flex rounded-xl border border-white/10 bg-navy-900/90 p-1">
              <button
                type="button"
                onClick={() => {
                  if (phaseRef.current === 'playing') setPhase('paused');
                  setActiveView('tutor');
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeView === 'tutor'
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5" /> Posição dos Dedos
              </button>
              <button
                type="button"
                onClick={() => setActiveView('game')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeView === 'game'
                    ? 'bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Gamepad2 className="h-3.5 w-3.5" /> Defesa de Digitação
              </button>
            </div>

            {activeView === 'game' && (
              <>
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
              </>
            )}
          </div>
        )}
      </div>

      {activeView === 'cards' ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {/* Card 1: Treino Guiado de Posição dos Dedos */}
          <button
            type="button"
            onClick={() => setActiveView('tutor')}
            className="card group flex cursor-pointer flex-col overflow-hidden text-left transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-sky-400/50 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-navy-950">
              <img
                src={assetUrl('/images/game-finger-tutor.jpg')}
                alt="Capa do Treino Guiado de Posição dos Dedos no teclado"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-900/90 via-navy-900/20 to-transparent" />
              <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                <span className="badge bg-navy-950/85 text-sky-300 ring-1 ring-sky-400/40 backdrop-blur-sm">
                  <Hand className="h-3 w-3" /> 5 Lições
                </span>
                <span className="badge bg-navy-950/85 text-emerald-300 ring-1 ring-emerald-400/35 backdrop-blur-sm">
                  ABNT2
                </span>
              </div>
            </div>

            <div className="flex flex-1 flex-col p-4 sm:p-5">
              <h3 className="text-base font-bold text-white transition-colors group-hover:text-sky-300 sm:text-lg">
                Posição dos Dedos
              </h3>
              <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Aprenda a digitar sem olhar para o teclado usando a posição correta nas teclas guia{' '}
                <strong className="text-sky-300">F</strong> e <strong className="text-sky-300">J</strong>, com mapa
                colorido das mãos em tempo real.
              </p>
              <div className="mt-auto pt-4">
                <span className="btn-primary w-full justify-center">
                  <Keyboard className="h-4 w-4" /> Começar treino
                </span>
              </div>
            </div>
          </button>

          {/* Card 2: Jogo Defesa de Digitação + Ranking */}
          <button
            type="button"
            onClick={() => setActiveView('game')}
            className="card group flex cursor-pointer flex-col overflow-hidden text-left transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-sky-400/50 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-navy-950">
              <img
                src={assetUrl('/images/game-typing-defense.jpg')}
                alt="Capa do Jogo Defesa de Digitação Espacial"
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-900/90 via-navy-900/20 to-transparent" />
              <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                <span className="badge bg-navy-950/85 text-amber-300 ring-1 ring-amber-400/40 backdrop-blur-sm">
                  <Trophy className="h-3 w-3" /> Ranking
                </span>
                <span className="badge bg-navy-950/85 text-sky-300 ring-1 ring-sky-400/40 backdrop-blur-sm">
                  Arcade · PPM
                </span>
              </div>
              {myRankEntry && (
                <div className="absolute bottom-2.5 right-2.5">
                  <span className="badge bg-navy-950/90 text-amber-200 ring-1 ring-amber-400/45 backdrop-blur-sm">
                    #{myRankEntry.rank_position} · {myRankEntry.best_score.toLocaleString('pt-BR')} pts
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col p-4 sm:p-5">
              <h3 className="text-base font-bold text-white transition-colors group-hover:text-sky-300 sm:text-lg">
                Defesa de Digitação
              </h3>
              <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-300 sm:text-sm">
                Destrua as palavras espaciais que avançam para sua nave, enfrente Chefões e suba no{' '}
                <strong className="text-amber-300">Ranking da Turma</strong>!
              </p>
              <div className="mt-auto pt-4">
                <span className="btn-primary w-full justify-center">
                  <Play className="h-4 w-4" /> Jogar e ver ranking
                </span>
              </div>
            </div>
          </button>
        </div>
      ) : activeView === 'tutor' ? (
        <TypingTutorPanel userId={userId} />
      ) : (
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
              {stats.bossActive && (
                <span className="badge animate-pulse bg-rose-500/20 text-rose-200 ring-1 ring-rose-400/50">
                  ⚠ Chefão ativo
                </span>
              )}
              {stats.combo >= 5 && (
                <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                  <Flame className="h-3.5 w-3.5" /> {stats.combo}x
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={triggerEmpBlast}
                disabled={phase !== 'playing' || stats.empCharges <= 0}
                title="Destrói todas as palavras próximas da nave (atalho: Enter)"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition-all ${
                  phase === 'playing' && stats.empCharges > 0
                    ? 'border-sky-400/60 bg-sky-500/20 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.35)] hover:bg-sky-500/30'
                    : 'cursor-not-allowed border-white/10 bg-white/5 text-slate-500'
                }`}
              >
                <Zap className="h-3.5 w-3.5 text-amber-300" />
                EMP ({stats.empCharges}/{MAX_EMP_CHARGES})
              </button>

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
                  As palavras avançam de todos os lados em direção à sua nave! A partir da{' '}
                  <strong className="text-rose-300">Onda 4</strong>, enfrente Chefões que lançam novas palavras. Use os{' '}
                  <strong className="text-sky-300">3 Pulsos EMP</strong> para destruir palavras próximas!
                </p>
                <button type="button" onClick={startGame} className="btn-primary mt-5 px-7 py-3 text-base">
                  <Play className="h-4 w-4" /> Jogar agora
                </button>
                <p className="mt-3 text-xs text-slate-400">
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]">Enter</kbd> dispara Pulso EMP ·{' '}
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[11px]">Esc</kbd> pausa · Não precisa acentos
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
      )}
    </section>
  );
}
