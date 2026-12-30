import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useChatNotifications } from '../contexts/ChatNotificationsContext';
import { triggerRemoteChatPush } from '../lib/pushNotifications';
import { COURSE_MESSAGE_MAX_LENGTH, type CourseMessage, type LessonOutline } from '../types/database';
import { formatDateTime } from '../lib/format';
import NotificationBellToggle from './NotificationBellToggle';
import { Spinner, useToast } from './ui';

interface CourseChatBoxProps {
  courseId: string;
  studentId: string;
  instructorName?: string | null;
  /** Quando exibido dentro de uma aula específica, anexa automaticamente o vínculo da aula na pergunta */
  currentLessonId?: string | null;
  currentLessonTitle?: string | null;
  lessons?: Pick<LessonOutline, 'id' | 'title'>[];
  className?: string;
}

export default function CourseChatBox({
  courseId,
  studentId,
  instructorName,
  currentLessonId = null,
  currentLessonTitle = null,
  lessons = [],
  className = 'mt-4',
}: CourseChatBoxProps) {
  const toast = useToast();
  const { markThreadAsRead } = useChatNotifications();
  const [messages, setMessages] = useState<CourseMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const lessonTitleMap = useMemo(() => new Map(lessons.map((l) => [l.id, l.title])), [lessons]);

  const loadMessages = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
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

        // Marca automaticamente respostas não lidas do instrutor ao visualizar a conversa
        if (rows.some((m) => m.sender_role === 'instructor' && !m.read_by_student_at)) {
          void markThreadAsRead(studentId, courseId);
        }
      } catch (e) {
        setError((e as Error).message || 'Não foi possível carregar suas dúvidas.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [studentId, courseId, markThreadAsRead],
  );

  useEffect(() => {
    void loadMessages(false);
    const onUpdated = () => void loadMessages(true);
    window.addEventListener('course-messages-updated', onUpdated);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadMessages(true);
      }
    }, 25_000);
    return () => {
      window.removeEventListener('course-messages-updated', onUpdated);
      window.clearInterval(interval);
    };
  }, [loadMessages]);

  const lastMessage = messages.length > 0 ? messages[messages.length - 1] : null;
  const threadStatus: 'empty' | 'waiting' | 'answered' = !lastMessage
    ? 'empty'
    : lastMessage.sender_role === 'student'
      ? 'waiting'
      : 'answered';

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
        lesson_id: currentLessonId,
        sender_id: studentId,
        sender_role: 'student',
        message: text,
      })
      .select()
      .maybeSingle();

    setSending(false);
    if (err) {
      setError(err.message);
      toast('error', `Não foi possível enviar sua pergunta: ${err.message}`);
      return;
    }

    if (data) {
      const inserted = data as CourseMessage;
      setMessages((prev) => [...prev, inserted]);
      triggerRemoteChatPush(inserted.id);
    } else {
      await loadMessages(true);
    }
    window.dispatchEvent(new Event('course-messages-updated'));
    setDraft('');
    toast('success', 'Pergunta enviada ao instrutor!');
    window.setTimeout(() => {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  const instructorLabel = instructorName?.trim() || 'Instrutor / Coordenação';

  return (
    <section id="duvidas" className={`card scroll-mt-24 p-5 ${className}`} aria-labelledby="course-chat-heading">
      {/* Cabeçalho */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <MessageSquare className="h-4 w-4 text-sky-400" />
          <h2 id="course-chat-heading" className="font-semibold">
            Dúvidas com o instrutor
          </h2>
          <span
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] font-medium text-slate-400"
            title="Conversa privada entre você e a coordenação/instrutor"
          >
            <Lock className="h-3 w-3" /> Conversa privada
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NotificationBellToggle />
          {threadStatus === 'waiting' && (
            <span className="badge bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/35">
              <Clock className="h-3 w-3" /> Aguardando resposta
            </span>
          )}
          {threadStatus === 'answered' && (
            <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
              <CheckCircle2 className="h-3 w-3" /> Respondida
            </span>
          )}
          <button
            type="button"
            onClick={() => void loadMessages(true)}
            disabled={refreshing || loading}
            className="btn-ghost btn-sm"
            title="Atualizar mensagens"
            aria-label="Atualizar mensagens"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Histórico de mensagens */}
      {loading ? (
        <div className="flex h-36 items-center justify-center rounded-xl border border-white/10 bg-navy-950/50">
          <Spinner className="h-5 w-5" />
        </div>
      ) : messages.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/10 bg-navy-950/40 px-4 py-6 text-center">
          <p className="text-sm font-medium text-slate-200">Ficou com alguma dúvida?</p>
          <p className="mt-1 text-xs text-slate-400">
            Envie sua pergunta abaixo diretamente para <strong>{instructorLabel}</strong>. Somente você e a equipe do
            curso têm acesso a esta conversa.
          </p>
        </div>
      ) : (
        <div className="max-h-80 space-y-3 overflow-y-auto rounded-xl border border-white/10 bg-navy-950/45 p-3.5 sm:p-4">
          {messages.map((m) => {
            const isStudent = m.sender_role === 'student';
            const lessonTag = m.lesson_id ? lessonTitleMap.get(m.lesson_id) : null;

            return (
              <div key={m.id} className={`flex flex-col ${isStudent ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm sm:max-w-[80%] ${
                    isStudent
                      ? 'rounded-br-sm border border-sky-400/30 bg-sky-500/15 text-white'
                      : 'rounded-bl-sm border border-emerald-400/25 bg-emerald-500/10 text-slate-100'
                  }`}
                >
                  <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                    <span className={`font-semibold ${isStudent ? 'text-sky-300' : 'text-emerald-300'}`}>
                      {isStudent ? 'Você' : m.sender_name?.trim() || instructorLabel}
                    </span>
                    <span className="text-slate-400">{formatDateTime(m.created_at)}</span>
                  </div>

                  {lessonTag && (
                    <div
                      className="mb-1.5 inline-flex max-w-full items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-300"
                      title={lessonTag}
                    >
                      <BookOpen className="h-3 w-3 shrink-0 text-sky-300" />
                      <span className="min-w-0 truncate">{lessonTag}</span>
                    </div>
                  )}

                  <p className="whitespace-pre-line break-words leading-relaxed">{m.message}</p>
                </div>
              </div>
            );
          })}
          <div ref={listEndRef} />
        </div>
      )}

      {error && (
        <p className="mt-2 text-xs text-red-300" role="alert">
          {error}
        </p>
      )}

      {/* Formulário de envio */}
      <form onSubmit={handleSend} className="mt-3 space-y-2.5">
        {currentLessonTitle && (
          <p
            className="flex min-w-0 max-w-full items-center gap-1.5 text-xs text-slate-400"
            title={currentLessonTitle}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="shrink-0">Aula:</span>
            <strong className="min-w-0 truncate text-slate-200">{currentLessonTitle}</strong>
          </p>
        )}

        <label htmlFor={`chat-input-${courseId}`} className="sr-only">
          Escreva sua dúvida para o instrutor
        </label>
        <textarea
          id={`chat-input-${courseId}`}
          className="input min-h-[84px] resize-y"
          placeholder="Digite sua dúvida para o instrutor…"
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
            Enviar pergunta
          </button>
        </div>
      </form>
    </section>
  );
}
