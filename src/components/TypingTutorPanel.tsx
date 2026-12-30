import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ChevronRight, Hand, Keyboard, RotateCcw, Sparkles, Target, Zap } from 'lucide-react';

type FingerId =
  | 'l-pinky'
  | 'l-ring'
  | 'l-middle'
  | 'l-index'
  | 'thumb'
  | 'r-index'
  | 'r-middle'
  | 'r-ring'
  | 'r-pinky';

interface FingerMeta {
  id: FingerId;
  label: string;
  hand: 'Mão esquerda' | 'Mão direita' | 'Qualquer polegar';
  dotClass: string;
  keyBg: string;
  keyActive: string;
  badgeClass: string;
}

const FINGERS: Record<FingerId, FingerMeta> = {
  'l-pinky': {
    id: 'l-pinky',
    label: 'Mindinho esquerdo',
    hand: 'Mão esquerda',
    dotClass: 'bg-rose-400',
    keyBg: 'border-rose-400/30 bg-rose-500/10 text-rose-100',
    keyActive: 'border-rose-300 bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.75)] scale-105',
    badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
  },
  'l-ring': {
    id: 'l-ring',
    label: 'Anelar esquerdo',
    hand: 'Mão esquerda',
    dotClass: 'bg-amber-400',
    keyBg: 'border-amber-400/30 bg-amber-500/10 text-amber-100',
    keyActive: 'border-amber-200 bg-amber-500 text-navy-950 shadow-[0_0_20px_rgba(245,158,11,0.75)] scale-105',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  'l-middle': {
    id: 'l-middle',
    label: 'Médio esquerdo',
    hand: 'Mão esquerda',
    dotClass: 'bg-emerald-400',
    keyBg: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100',
    keyActive: 'border-emerald-200 bg-emerald-500 text-navy-950 shadow-[0_0_20px_rgba(16,185,129,0.75)] scale-105',
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  },
  'l-index': {
    id: 'l-index',
    label: 'Indicador esquerdo',
    hand: 'Mão esquerda',
    dotClass: 'bg-sky-400',
    keyBg: 'border-sky-400/30 bg-sky-500/10 text-sky-100',
    keyActive: 'border-sky-200 bg-sky-400 text-navy-950 shadow-[0_0_20px_rgba(56,189,248,0.85)] scale-105',
    badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  },
  thumb: {
    id: 'thumb',
    label: 'Polegar',
    hand: 'Qualquer polegar',
    dotClass: 'bg-slate-300',
    keyBg: 'border-white/20 bg-white/[0.06] text-slate-200',
    keyActive: 'border-sky-200 bg-sky-400 text-navy-950 shadow-[0_0_20px_rgba(56,189,248,0.8)] scale-[1.02]',
    badgeClass: 'border-white/20 bg-white/10 text-slate-100',
  },
  'r-index': {
    id: 'r-index',
    label: 'Indicador direito',
    hand: 'Mão direita',
    dotClass: 'bg-cyan-400',
    keyBg: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-100',
    keyActive: 'border-cyan-200 bg-cyan-400 text-navy-950 shadow-[0_0_20px_rgba(34,211,238,0.85)] scale-105',
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
  },
  'r-middle': {
    id: 'r-middle',
    label: 'Médio direito',
    hand: 'Mão direita',
    dotClass: 'bg-violet-400',
    keyBg: 'border-violet-400/30 bg-violet-500/10 text-violet-100',
    keyActive: 'border-violet-200 bg-violet-500 text-white shadow-[0_0_20px_rgba(139,92,246,0.8)] scale-105',
    badgeClass: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
  },
  'r-ring': {
    id: 'r-ring',
    label: 'Anelar direito',
    hand: 'Mão direita',
    dotClass: 'bg-fuchsia-400',
    keyBg: 'border-fuchsia-400/30 bg-fuchsia-500/10 text-fuchsia-100',
    keyActive: 'border-fuchsia-200 bg-fuchsia-500 text-white shadow-[0_0_20px_rgba(217,70,239,0.8)] scale-105',
    badgeClass: 'border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200',
  },
  'r-pinky': {
    id: 'r-pinky',
    label: 'Mindinho direito',
    hand: 'Mão direita',
    dotClass: 'bg-pink-400',
    keyBg: 'border-pink-400/30 bg-pink-500/10 text-pink-100',
    keyActive: 'border-pink-200 bg-pink-500 text-white shadow-[0_0_20px_rgba(236,72,153,0.8)] scale-105',
    badgeClass: 'border-pink-400/40 bg-pink-500/15 text-pink-200',
  },
};

interface KeyDef {
  key: string;
  label: string;
  finger: FingerId;
  home?: boolean;
  bump?: boolean;
}

const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { key: 'q', label: 'Q', finger: 'l-pinky' },
    { key: 'w', label: 'W', finger: 'l-ring' },
    { key: 'e', label: 'E', finger: 'l-middle' },
    { key: 'r', label: 'R', finger: 'l-index' },
    { key: 't', label: 'T', finger: 'l-index' },
    { key: 'y', label: 'Y', finger: 'r-index' },
    { key: 'u', label: 'U', finger: 'r-index' },
    { key: 'i', label: 'I', finger: 'r-middle' },
    { key: 'o', label: 'O', finger: 'r-ring' },
    { key: 'p', label: 'P', finger: 'r-pinky' },
  ],
  [
    { key: 'a', label: 'A', finger: 'l-pinky', home: true },
    { key: 's', label: 'S', finger: 'l-ring', home: true },
    { key: 'd', label: 'D', finger: 'l-middle', home: true },
    { key: 'f', label: 'F', finger: 'l-index', home: true, bump: true },
    { key: 'g', label: 'G', finger: 'l-index' },
    { key: 'h', label: 'H', finger: 'r-index' },
    { key: 'j', label: 'J', finger: 'r-index', home: true, bump: true },
    { key: 'k', label: 'K', finger: 'r-middle', home: true },
    { key: 'l', label: 'L', finger: 'r-ring', home: true },
    { key: 'ç', label: 'Ç', finger: 'r-pinky', home: true },
  ],
  [
    { key: 'z', label: 'Z', finger: 'l-pinky' },
    { key: 'x', label: 'X', finger: 'l-ring' },
    { key: 'c', label: 'C', finger: 'l-middle' },
    { key: 'v', label: 'V', finger: 'l-index' },
    { key: 'b', label: 'B', finger: 'l-index' },
    { key: 'n', label: 'N', finger: 'r-index' },
    { key: 'm', label: 'M', finger: 'r-index' },
    { key: ',', label: ',', finger: 'r-middle' },
    { key: '.', label: '.', finger: 'r-ring' },
    { key: ';', label: ';', finger: 'r-pinky' },
  ],
];

const CHAR_TO_FINGER: Record<string, FingerId> = {
  ' ': 'thumb',
};
for (const row of KEYBOARD_ROWS) {
  for (const k of row) CHAR_TO_FINGER[k.key] = k.finger;
}

interface TutorLesson {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  tip: string;
  text: string;
}

const TUTOR_LESSONS: TutorLesson[] = [
  {
    id: 'home-row',
    number: 1,
    title: 'Fileira Base',
    subtitle: 'A S D F · J K L Ç',
    tip: 'Repouse os dedos indicadores nas teclas F e J (sinta o pequeno relevo). Cada dedo fica sobre sua tecla base.',
    text: 'asdf jklç fds a jklç ff jj dd kk ss ll aa çç fala sala fada cada laça falsa',
  },
  {
    id: 'center-reach',
    number: 2,
    title: 'Alcançando G e H',
    subtitle: 'Indicadores no centro',
    tip: 'Use o indicador esquerdo para alcançar G e o indicador direito para H, voltando sempre para F e J.',
    text: 'fgf jhj ghgh fala gala haja folha galho falha calha laje gafe faja salda',
  },
  {
    id: 'top-row',
    number: 3,
    title: 'Fileira Superior',
    subtitle: 'Q W E R T · Y U I O P',
    tip: 'Suba apenas o dedo correspondente até a fileira superior e retorne suavemente à fileira base.',
    text: 'qwert yuiop quero ler texto rede site estudo digital teclado arquivo curso',
  },
  {
    id: 'bottom-row',
    number: 4,
    title: 'Fileira Inferior',
    subtitle: 'Z X C V B · N M , .',
    tip: 'Desça o dedo certo para a fileira inferior sem tirar os outros dedos da posição de descanso.',
    text: 'zxcvb nm,. casa vida paz luz bem bom livro nome tempo nuvem, cena, base, zona.',
  },
  {
    id: 'full-sentences',
    number: 5,
    title: 'Frases Completas',
    subtitle: 'Todas as fileiras',
    tip: 'Olhe para a tela, mantenha o ritmo constante e priorize a precisão antes da velocidade.',
    text: 'a pratica diaria traz agilidade e precisao no teclado. mantenha os dedos em f e j e olhe para a tela.',
  },
];

interface SavedLessonResult {
  bestWpm: number;
  bestAccuracy: number;
  completedAt: string;
}

interface TypingTutorPanelProps {
  userId?: string;
}

export default function TypingTutorPanel({ userId }: TypingTutorPanelProps) {
  const storageKey = `ad_emas_typing_tutor_${userId ?? 'guest'}`;
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  const [lessonIndex, setLessonIndex] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [errors, setErrors] = useState(0);
  const [totalTyped, setTotalTyped] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [wrongKey, setWrongKey] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  const [completedMap, setCompletedMap] = useState<Record<string, SavedLessonResult>>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as Record<string, SavedLessonResult>) : {};
    } catch {
      return {};
    }
  });

  const lesson = TUTOR_LESSONS[lessonIndex];
  const isFinished = cursor >= lesson.text.length;
  const expectedChar = isFinished ? '' : lesson.text[cursor];
  const expectedFinger: FingerId = CHAR_TO_FINGER[expectedChar.toLowerCase()] ?? 'l-index';
  const fingerMeta = FINGERS[expectedFinger];

  const resetLesson = useCallback((nextIndex?: number) => {
    if (typeof nextIndex === 'number') setLessonIndex(nextIndex);
    setCursor(0);
    setErrors(0);
    setTotalTyped(0);
    setStartedAt(null);
    setFinishedAt(null);
    setWrongKey(null);
    setFocused(true);
    window.setTimeout(() => mobileInputRef.current?.focus(), 20);
  }, []);

  const stats = useMemo(() => {
    const endTime = finishedAt ?? (startedAt ? Date.now() : null);
    const elapsedMin = startedAt && endTime ? Math.max(0.05, (endTime - startedAt) / 60_000) : 0;
    const wpm = elapsedMin > 0 ? Math.min(250, Math.round(cursor / 5 / elapsedMin)) : 0;
    const accuracy = totalTyped > 0 ? Math.max(0, Math.round(((totalTyped - errors) / totalTyped) * 100)) : 100;
    const progress = Math.round((cursor / lesson.text.length) * 100);
    return { wpm, accuracy, progress };
  }, [cursor, errors, totalTyped, startedAt, finishedAt, lesson.text.length]);

  const handleCharInput = useCallback(
    (rawKey: string) => {
      if (isFinished) return;
      const pressed = rawKey.toLowerCase();
      if (pressed.length !== 1) return;

      const now = Date.now();
      const effectiveStart = startedAt ?? now;
      if (startedAt === null) setStartedAt(now);

      setTotalTyped((t) => t + 1);

      const target = lesson.text[cursor].toLowerCase();
      if (pressed === target) {
        setWrongKey(null);
        const nextCursor = cursor + 1;
        setCursor(nextCursor);

        if (nextCursor >= lesson.text.length) {
          setFinishedAt(now);
          const minutes = Math.max(0.05, (now - effectiveStart) / 60_000);
          const finalWpm = Math.min(250, Math.round(lesson.text.length / 5 / minutes));
          const finalTotal = totalTyped + 1;
          const finalAcc = Math.max(0, Math.round(((finalTotal - errors) / finalTotal) * 100));

          setCompletedMap((prev) => {
            const existing = prev[lesson.id];
            const updated: Record<string, SavedLessonResult> = {
              ...prev,
              [lesson.id]: {
                bestWpm: Math.max(existing?.bestWpm ?? 0, finalWpm),
                bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, finalAcc),
                completedAt: new Date().toISOString(),
              },
            };
            try {
              window.localStorage.setItem(storageKey, JSON.stringify(updated));
            } catch {
              // ignore storage errors
            }
            return updated;
          });
        }
      } else {
        setErrors((e) => e + 1);
        setWrongKey(pressed);
        window.setTimeout(() => setWrongKey((cur) => (cur === pressed ? null : cur)), 320);
      }
    },
    [cursor, errors, isFinished, lesson.id, lesson.text, startedAt, storageKey, totalTyped],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!focused || isFinished) return;
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
      if (
        (activeTag === 'INPUT' || activeTag === 'TEXTAREA') &&
        document.activeElement !== mobileInputRef.current
      ) {
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ') {
        e.preventDefault();
        handleCharInput(' ');
        return;
      }
      if (e.key.length === 1) {
        e.preventDefault();
        handleCharInput(e.key);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focused, isFinished, handleCharInput]);

  const completedCount = Object.keys(completedMap).length;

  return (
    <div className="space-y-4">
      {/* Seletor de Lições */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {TUTOR_LESSONS.map((l, idx) => {
          const active = idx === lessonIndex;
          const saved = completedMap[l.id];
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => resetLesson(idx)}
              className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors ${
                active
                  ? 'border-sky-400 bg-sky-500/15 text-white ring-1 ring-sky-400/40'
                  : saved
                    ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:border-emerald-400/60'
                    : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-white/20 hover:bg-white/[0.06]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Lição {l.number}
                </span>
                {saved && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
              </div>
              <p className="mt-0.5 text-sm font-semibold">{l.title}</p>
              <p className="mt-0.5 text-[11px] text-slate-400">{l.subtitle}</p>
              {saved && (
                <p className="mt-1 text-[10px] font-medium text-emerald-300">
                  Recorde: {saved.bestWpm} PPM · {saved.bestAccuracy}%
                </p>
              )}
            </button>
          );
        })}
      </div>

      {/* Área principal de digitação guiada */}
      <div className="card overflow-hidden">
        {/* Barra de status */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-navy-900/90 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-semibold text-white">
              Lição {lesson.number}: {lesson.title}
            </span>
            <span className="inline-flex items-center gap-1 text-sky-300">
              <Zap className="h-3.5 w-3.5" /> <strong className="tabular-nums">{stats.wpm}</strong> PPM
            </span>
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Target className="h-3.5 w-3.5" /> <strong className="tabular-nums">{stats.accuracy}%</strong> precisão
            </span>
            <span className="text-slate-400">
              Progresso: <strong className="tabular-nums text-white">{stats.progress}%</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-[11px] text-slate-400 sm:inline">
              {completedCount}/{TUTOR_LESSONS.length} lições concluídas
            </span>
            <button type="button" onClick={() => resetLesson()} className="btn-secondary btn-sm">
              <RotateCcw className="h-3.5 w-3.5" /> Reiniciar
            </button>
          </div>
        </div>

        <div className="space-y-5 p-4 sm:p-6">
          {/* Dica de postura + indicação do dedo atual */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-navy-950/60 px-4 py-3 text-xs">
            <p className="flex items-start gap-2 text-slate-300">
              <Hand className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
              <span>{lesson.tip}</span>
            </p>
            {!isFinished && (
              <span
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1 font-semibold ${fingerMeta.badgeClass}`}
              >
                <span className={`h-2.5 w-2.5 rounded-full ${fingerMeta.dotClass}`} />
                {fingerMeta.label} →{' '}
                <kbd className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-xs text-white">
                  {expectedChar === ' ' ? 'ESPAÇO' : expectedChar.toUpperCase()}
                </kbd>
              </span>
            )}
          </div>

          {/* Caixa de texto para digitar */}
          <div
            onClick={() => {
              setFocused(true);
              mobileInputRef.current?.focus();
            }}
            className={`relative cursor-text rounded-2xl border p-5 font-mono text-lg leading-loose tracking-wide transition-colors sm:text-xl ${
              focused
                ? 'border-sky-400/60 bg-navy-950/80 ring-2 ring-sky-400/20'
                : 'border-white/15 bg-navy-950/60 hover:border-sky-400/40'
            }`}
          >
            <input
              ref={mobileInputRef}
              type="text"
              inputMode="text"
              autoCapitalize="none"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              aria-label="Campo de treino de digitação"
              className="pointer-events-none absolute left-2 top-2 h-1 w-1 opacity-0"
              value=""
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onChange={(e) => {
                for (const ch of e.target.value) handleCharInput(ch);
              }}
            />

            {!focused && !isFinished && (
              <div className="mb-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-500/15 px-2.5 py-1 font-sans text-xs font-semibold text-sky-300 ring-1 ring-sky-400/30">
                <Keyboard className="h-3.5 w-3.5" /> Clique aqui e comece a digitar no seu teclado
              </div>
            )}

            <p className="select-none break-words" aria-live="off">
              {lesson.text.split('').map((ch, idx) => {
                const isDone = idx < cursor;
                const isCurrent = idx === cursor;
                const display = ch === ' ' ? (isCurrent ? '␣' : ' ') : ch;
                return (
                  <span
                    key={idx}
                    className={
                      isDone
                        ? 'text-emerald-400'
                        : isCurrent
                          ? wrongKey
                            ? 'rounded bg-red-500/35 px-0.5 text-red-200 underline decoration-red-400 decoration-2 underline-offset-4'
                            : 'rounded bg-sky-500/30 px-0.5 text-white underline decoration-sky-300 decoration-2 underline-offset-4'
                          : 'text-slate-400'
                    }
                  >
                    {display}
                  </span>
                );
              })}
            </p>

            {/* Conclusão da lição */}
            {isFinished && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-400/35 bg-emerald-500/15 p-4 font-sans">
                <div className="flex items-center gap-3">
                  <Sparkles className="h-6 w-6 shrink-0 text-emerald-300" />
                  <div>
                    <p className="text-sm font-bold text-white">Lição {lesson.number} concluída! 🎉</p>
                    <p className="text-xs text-emerald-100/90">
                      Velocidade: <strong>{stats.wpm} PPM</strong> · Precisão: <strong>{stats.accuracy}%</strong> ·{' '}
                      {errors} erro(s)
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => resetLesson()} className="btn-secondary btn-sm">
                    <RotateCcw className="h-3.5 w-3.5" /> Praticar de novo
                  </button>
                  {lessonIndex < TUTOR_LESSONS.length - 1 && (
                    <button
                      type="button"
                      onClick={() => resetLesson(lessonIndex + 1)}
                      className="btn-primary btn-sm"
                    >
                      Próxima lição <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Teclado Visual ABNT2 Colorido por Dedo */}
          <div className="overflow-x-auto pb-1">
            <div className="mx-auto flex min-w-[540px] max-w-2xl flex-col gap-2">
              {KEYBOARD_ROWS.map((row, rowIdx) => (
                <div
                  key={rowIdx}
                  className="flex justify-center gap-1.5"
                  style={{ paddingLeft: rowIdx === 1 ? '18px' : rowIdx === 2 ? '36px' : '0px' }}
                >
                  {row.map((k) => {
                    const meta = FINGERS[k.finger];
                    const isTarget = !isFinished && expectedChar.toLowerCase() === k.key;
                    const isWrong = wrongKey === k.key;
                    return (
                      <div
                        key={k.key}
                        title={`${k.label} — ${meta.label}`}
                        className={`relative flex h-11 w-11 flex-col items-center justify-center rounded-xl border font-mono text-sm font-bold transition-all duration-100 sm:h-12 sm:w-12 ${
                          isWrong
                            ? 'border-red-400 bg-red-500 text-white shadow-[0_0_18px_rgba(239,68,68,0.8)]'
                            : isTarget
                              ? meta.keyActive
                              : meta.keyBg
                        }`}
                      >
                        <span>{k.label}</span>
                        {k.bump && (
                          <span
                            className={`mt-0.5 h-0.5 w-3 rounded-full ${
                              isTarget ? 'bg-navy-950' : 'bg-white/60'
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}

              {/* Barra de Espaço */}
              <div className="mt-0.5 flex justify-center">
                <div
                  className={`flex h-10 w-64 items-center justify-center rounded-xl border font-sans text-xs font-semibold tracking-wider transition-all sm:w-72 ${
                    !isFinished && expectedChar === ' '
                      ? FINGERS.thumb.keyActive
                      : FINGERS.thumb.keyBg
                  }`}
                >
                  ESPAÇO (Polegar)
                </div>
              </div>
            </div>
          </div>

          {/* Legenda visual das duas mãos */}
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            {(
              [
                {
                  title: 'Mão Esquerda (base: A S D F)',
                  fingers: ['l-pinky', 'l-ring', 'l-middle', 'l-index'] as FingerId[],
                },
                {
                  title: 'Mão Direita (base: J K L Ç)',
                  fingers: ['r-index', 'r-middle', 'r-ring', 'r-pinky'] as FingerId[],
                },
              ] as const
            ).map((hand) => (
              <div key={hand.title} className="rounded-xl border border-white/10 bg-navy-950/50 p-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{hand.title}</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {hand.fingers.map((fid) => {
                    const f = FINGERS[fid];
                    const active = !isFinished && expectedFinger === fid;
                    return (
                      <div
                        key={fid}
                        className={`flex flex-col items-center rounded-lg border px-1.5 py-2 text-center text-[11px] transition-all ${
                          active
                            ? `${f.badgeClass} scale-[1.03] font-bold shadow-md`
                            : 'border-white/5 bg-white/[0.02] text-slate-400'
                        }`}
                      >
                        <span className={`mb-1 h-2.5 w-2.5 rounded-full ${f.dotClass}`} />
                        <span className="leading-tight">{f.label.split(' ')[0]}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
