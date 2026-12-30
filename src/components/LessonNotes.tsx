import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, CloudOff, Lock, NotebookPen, Save, Trash2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { LESSON_NOTE_MAX_LENGTH, type LessonNote } from '../types/database';
import { Spinner, useConfirm, useToast } from './ui';

type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const AUTOSAVE_DELAY_MS = 850;

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

interface LessonNotesProps {
  lessonId: string;
  userId: string;
  className?: string;
  textareaClassName?: string;
}

export default function LessonNotes({
  lessonId,
  userId,
  className = 'mt-4',
  textareaClassName = 'min-h-[140px]',
}: LessonNotesProps) {
  const toast = useToast();
  const confirm = useConfirm();

  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const savedContentRef = useRef('');
  const latestContentRef = useRef('');
  const timerRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const lessonIdRef = useRef(lessonId);
  const userIdRef = useRef(userId);

  lessonIdRef.current = lessonId;
  userIdRef.current = userId;

  const persistNote = useCallback(async (textToSave: string, targetLessonId: string, targetUserId: string) => {
    if (savingRef.current) return;
    if (textToSave === savedContentRef.current) {
      setSaveState(textToSave.length > 0 ? 'saved' : 'idle');
      return;
    }

    savingRef.current = true;
    setSaveState('saving');
    setErrorMessage(null);

    try {
      if (textToSave.trim().length === 0) {
        const { error } = await supabase
          .from('lesson_notes')
          .delete()
          .eq('user_id', targetUserId)
          .eq('lesson_id', targetLessonId);
        if (error) throw error;

        if (lessonIdRef.current === targetLessonId) {
          savedContentRef.current = '';
          setLastSavedAt(new Date().toISOString());
          setSaveState('saved');
        }
      } else {
        const { data, error } = await supabase
          .from('lesson_notes')
          .upsert(
            {
              user_id: targetUserId,
              lesson_id: targetLessonId,
              content: textToSave,
            },
            { onConflict: 'user_id,lesson_id' },
          )
          .select('content, updated_at')
          .maybeSingle();

        if (error) throw error;

        if (lessonIdRef.current === targetLessonId) {
          const row = data as Pick<LessonNote, 'content' | 'updated_at'> | null;
          savedContentRef.current = row?.content ?? textToSave;
          setLastSavedAt(row?.updated_at ?? new Date().toISOString());
          setSaveState(latestContentRef.current === savedContentRef.current ? 'saved' : 'dirty');
        }
      }
    } catch (e) {
      if (lessonIdRef.current === targetLessonId) {
        setSaveState('error');
        setErrorMessage((e as Error).message || 'Não foi possível salvar suas anotações.');
      }
    } finally {
      savingRef.current = false;
    }
  }, []);

  // Carrega anotação da aula atual ao entrar ou trocar de aula
  useEffect(() => {
    let cancelled = false;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    setLoading(true);
    setContent('');
    setSaveState('idle');
    setLastSavedAt(null);
    setErrorMessage(null);
    savedContentRef.current = '';
    latestContentRef.current = '';

    supabase
      .from('lesson_notes')
      .select('content, updated_at')
      .eq('user_id', userId)
      .eq('lesson_id', lessonId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setErrorMessage('Não foi possível carregar suas anotações.');
          setSaveState('error');
        } else if (data) {
          const row = data as Pick<LessonNote, 'content' | 'updated_at'>;
          setContent(row.content ?? '');
          savedContentRef.current = row.content ?? '';
          latestContentRef.current = row.content ?? '';
          setLastSavedAt(row.updated_at ?? null);
          setSaveState(row.content ? 'saved' : 'idle');
        }
        setLoading(false);
      });

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      // Garante salvamento pendente ao trocar de aula ou sair da página
      if (latestContentRef.current !== savedContentRef.current) {
        void persistNote(latestContentRef.current, lessonId, userId);
      }
    };
  }, [lessonId, userId, persistNote]);

  // Salva pendentes caso o aluno feche a aba ou troque de aplicativo no celular
  useEffect(() => {
    const flushIfDirty = () => {
      if (latestContentRef.current !== savedContentRef.current) {
        void persistNote(latestContentRef.current, lessonIdRef.current, userIdRef.current);
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushIfDirty();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flushIfDirty);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flushIfDirty);
    };
  }, [persistNote]);

  const handleChange = (nextValue: string) => {
    const trimmedMax = nextValue.slice(0, LESSON_NOTE_MAX_LENGTH);
    setContent(trimmedMax);
    latestContentRef.current = trimmedMax;
    setErrorMessage(null);

    if (trimmedMax === savedContentRef.current) {
      setSaveState(trimmedMax.length > 0 ? 'saved' : 'idle');
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    setSaveState('dirty');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      void persistNote(latestContentRef.current, lessonIdRef.current, userIdRef.current);
    }, AUTOSAVE_DELAY_MS);
  };

  const handleManualSave = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    void persistNote(latestContentRef.current, lessonId, userId);
  };

  const handleClear = async () => {
    if (!content.trim()) return;
    const ok = await confirm({
      title: 'Apagar anotações desta aula',
      message: 'Deseja apagar todo o texto das suas anotações nesta aula? Esta ação não pode ser desfeita.',
      confirmLabel: 'Apagar anotações',
      danger: true,
    });
    if (!ok) return;

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setContent('');
    latestContentRef.current = '';
    await persistNote('', lessonId, userId);
    toast('info', 'Anotações desta aula apagadas.');
  };

  return (
    <section className={`card p-5 ${className}`} aria-labelledby="lesson-notes-heading">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <NotebookPen className="h-4 w-4 text-sky-400" />
          <h2 id="lesson-notes-heading" className="font-semibold">
            Minhas anotações
          </h2>
          <span
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-400"
            title="Somente você tem acesso às suas anotações"
          >
            <Lock className="h-3 w-3" /> Privado
          </span>
        </div>

        {/* Status discreto de salvamento */}
        <div className="flex items-center gap-2 text-xs" aria-live="polite">
          {saveState === 'saving' && (
            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <Spinner className="h-3.5 w-3.5" /> Salvando…
            </span>
          )}
          {saveState === 'dirty' && <span className="text-slate-400">Alterações não salvas…</span>}
          {saveState === 'saved' && (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <Check className="h-3.5 w-3.5" />
              Salvo{lastSavedAt ? ` às ${formatTime(lastSavedAt)}` : ''}
            </span>
          )}
          {saveState === 'error' && (
            <span className="inline-flex items-center gap-1 text-red-300">
              <CloudOff className="h-3.5 w-3.5" /> Erro ao salvar
            </span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex h-36 items-center justify-center rounded-xl border border-white/10 bg-navy-950/50">
          <Spinner className="h-5 w-5" />
        </div>
      ) : (
        <>
          <label htmlFor="lesson-notes-textarea" className="sr-only">
            Suas anotações privadas sobre esta aula
          </label>
          <textarea
            id="lesson-notes-textarea"
            className={`input resize-y leading-relaxed ${textareaClassName}`}
            placeholder="Escreva aqui seus resumos, dúvidas, atalhos ou pontos importantes desta aula… Tudo é salvo automaticamente na sua conta."
            value={content}
            maxLength={LESSON_NOTE_MAX_LENGTH}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={() => {
              if (latestContentRef.current !== savedContentRef.current) {
                handleManualSave();
              }
            }}
          />

          {errorMessage && (
            <p className="mt-2 text-xs text-red-300" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span className="tabular-nums">
              {content.length.toLocaleString('pt-BR')} / {LESSON_NOTE_MAX_LENGTH.toLocaleString('pt-BR')} caracteres
            </span>

            <div className="flex items-center gap-2">
              {content.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleClear()}
                  disabled={saveState === 'saving'}
                  className="btn-ghost btn-sm text-slate-400 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Apagar
                </button>
              )}
              <button
                type="button"
                onClick={handleManualSave}
                disabled={saveState === 'saving' || (saveState !== 'dirty' && saveState !== 'error')}
                className="btn-secondary btn-sm"
              >
                <Save className="h-3.5 w-3.5" /> Salvar
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
