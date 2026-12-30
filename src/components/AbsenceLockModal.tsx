import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Clock, Send, ShieldAlert } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChatNotifications } from '../contexts/ChatNotificationsContext';
import { triggerRemoteChatPush } from '../lib/pushNotifications';
import {
  COURSE_MESSAGE_MAX_LENGTH,
  type CourseMessage,
  type LessonOutline,
} from '../types/database';
import { ABSENCE_LOCK_MESSAGE, type AbsenceLockInfo } from '../lib/progress';
import { formatDateTime } from '../lib/format';
import { Modal, Spinner, useToast } from './ui';

interface AbsenceLockModalProps {
  open: boolean;
  onClose: () => void;
  courseId: string;
  studentId: string;
  instructorName?: string | null;
  blockedLesson: LessonOutline | null;
  absenceLock: AbsenceLockInfo;
  lessons: Pick<LessonOutline, 'id' | 'title'>[];
}

export default function AbsenceLockModal({
  open,
  onClose,
  courseId,
  studentId,
  instructorName,
  blockedLesson,
  absenceLock,
}: AbsenceLockModalProps) {
  const toast = useToast();
  const { markThreadAsRead } = useChatNotifications();

  const [messages, setMessages] = useState<CourseMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const triggerLesson = absenceLock.triggerLesson;
  const isCascade = Boolean(triggerLesson && blockedLesson && triggerLesson.id !== blockedLesson.id);
  const instructorLabel = instructorName?.trim() || 'Professor';

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('course_messages')
        .select('*')
        .eq('student_id', studentId)
        .eq('course_id', courseId)
        .order('created_at', { ascending: true });
      if (err) throw err;
      const rows = (data ?? []) as CourseMessage[];
      setMessages(rows);
      if (rows.some((m) => m.sender_role === 'instructor' && !m.read_by_student_at)) {
        void markThreadAsRead(studentId, courseId);
      }
    } catch (e) {
      setError((e as Error).message || 'Não foi possível carregar as mensagens.');
    } finally {
      setLoading(false);
    }
  }, [studentId, courseId, markThreadAsRead]);

  useEffect(() => {
    if (!open) return;
    void loadMessages();
    const onUpdated = () => void loadMessages();
    window.addEventListener('course-messages-updated', onUpdated);
    return () => window.removeEventListener('course-messages-updated', onUpdated);
  }, [open, loadMessages]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('course_messages')
      .insert({
        student_id: studentId,
        course_id: courseId,
        lesson_id: triggerLesson?.id ?? blockedLesson?.id ?? null,
        sender_id: studentId,
        sender_role: 'student',
        message: text,
      })
      .select()
      .maybeSingle();

    setSending(false);
    if (err) {
      setError(err.message);
      toast('error', `Não foi possível enviar sua mensagem: ${err.message}`);
      return;
    }

    if (data) {
      const inserted = data as CourseMessage;
      setMessages((prev) => [...prev, inserted]);
      triggerRemoteChatPush(inserted.id);
    } else {
      await loadMessages();
    }
    window.dispatchEvent(new Event('course-messages-updated'));
    setDraft('');
    toast('success', 'Justificativa enviada ao professor!');
    window.setTimeout(() => {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Acesso bloqueado"
      size="lg"
      footer={
        <button type="button" className="btn-secondary" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <div className="space-y-4">
        {/* Alerta principal com a mensagem exata exigida */}
        <div
          className="flex items-start gap-3 rounded-2xl border border-red-400/40 bg-red-500/15 p-4 text-red-100"
          role="alert"
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-500/20 text-red-300 ring-1 ring-red-400/40">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-base font-bold text-white">{ABSENCE_LOCK_MESSAGE}</p>
            <p className="mt-1 text-xs leading-relaxed text-red-100/90">
              {isCascade && triggerLesson ? (
                <>
                  A aula <strong>{triggerLesson.title}</strong> não foi concluída dentro do prazo de 24 horas após o
                  lançamento. Por isso, ela e todas as aulas seguintes permanecem bloqueadas até a liberação pelo
                  professor.
                </>
              ) : triggerLesson ? (
                <>
                  O prazo de 24 horas após o lançamento da aula <strong>{triggerLesson.title}</strong> foi encerrado sem
                  conclusão. Nenhuma aula subsequente será liberada até o contato e liberação pelo professor.
                </>
              ) : (
                'O prazo de 24 horas para conclusão foi encerrado. Fale com o professor abaixo para solicitar a liberação.'
              )}
            </p>
            {absenceLock.deadlineIso && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-red-200/90">
                <Clock className="h-3.5 w-3.5" /> Prazo encerrado em {formatDateTime(absenceLock.deadlineIso)}
              </p>
            )}
          </div>
        </div>

        {/* Espaço limpo de justificativa e conversa direta com o professor */}
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-white">Justifique sua ausência</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Explique o motivo da sua ausência para <strong>{instructorLabel}</strong> avaliar e liberar seu acesso às
              aulas.
            </p>
          </div>

          {loading ? (
            <div className="flex h-20 items-center justify-center rounded-xl border border-white/10 bg-navy-950/40">
              <Spinner className="h-4 w-4" />
            </div>
          ) : (
            messages.length > 0 && (
              <div className="max-h-56 space-y-2.5 overflow-y-auto rounded-xl border border-white/10 bg-navy-950/45 p-3">
                {messages.map((m) => {
                  const isStudent = m.sender_role === 'student';
                  return (
                    <div key={m.id} className={`flex flex-col ${isStudent ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[88%] rounded-2xl px-3.5 py-2 text-sm ${
                          isStudent
                            ? 'rounded-br-sm border border-sky-400/30 bg-sky-500/15 text-white'
                            : 'rounded-bl-sm border border-emerald-400/25 bg-emerald-500/10 text-slate-100'
                        }`}
                      >
                        <div className="mb-0.5 flex items-center gap-2 text-[11px]">
                          <span className={`font-semibold ${isStudent ? 'text-sky-300' : 'text-emerald-300'}`}>
                            {isStudent ? 'Você' : m.sender_name?.trim() || instructorLabel}
                          </span>
                          <span className="text-slate-400">{formatDateTime(m.created_at)}</span>
                        </div>
                        <p className="whitespace-pre-line break-words leading-relaxed">{m.message}</p>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>
            )
          )}

          {error && (
            <p className="text-xs text-red-300" role="alert">
              {error}
            </p>
          )}

          <form onSubmit={handleSend} className="space-y-2.5">
            <label htmlFor="absence-justification-input" className="sr-only">
              Justifique sua ausência para o professor
            </label>
            <textarea
              id="absence-justification-input"
              className="input min-h-[96px] resize-y"
              placeholder="Escreva aqui o motivo da sua ausência para o professor…"
              value={draft}
              maxLength={COURSE_MESSAGE_MAX_LENGTH}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && draft.trim() && !sending) {
                  e.preventDefault();
                  void handleSend(e);
                }
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span className="tabular-nums">
                {draft.length.toLocaleString('pt-BR')} / {COURSE_MESSAGE_MAX_LENGTH.toLocaleString('pt-BR')} caracteres
              </span>
              <button type="submit" className="btn-primary btn-sm" disabled={sending || !draft.trim()}>
                {sending ? <Spinner className="h-3.5 w-3.5 text-current" /> : <Send className="h-3.5 w-3.5" />}
                Enviar justificativa
              </button>
            </div>
          </form>
        </div>
      </div>
    </Modal>
  );
}
