import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Unlock,
  User,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { useChatNotifications } from '../../contexts/ChatNotificationsContext';
import { triggerRemoteChatPush } from '../../lib/pushNotifications';
import { logActivity } from '../../lib/activityLog';
import NotificationBellToggle from '../../components/NotificationBellToggle';
import {
  COURSE_MESSAGE_MAX_LENGTH,
  type Course,
  type CourseMessage,
  type Lesson,
  type Profile,
} from '../../types/database';
import { formatDateTime, whatsappLink } from '../../lib/format';
import { Alert, EmptyState, PageLoader, Spinner, useToast } from '../../components/ui';

type StatusFilter = 'all' | 'waiting' | 'answered';

interface ThreadSummary {
  key: string; // `${student_id}:${course_id}`
  studentId: string;
  courseId: string;
  student: Profile | null;
  course: Course | null;
  messages: CourseMessage[];
  lastMessage: CourseMessage;
  status: 'waiting' | 'answered';
  unansweredCount: number;
}

export default function AdminMessagesPage() {
  const { user: currentUser } = useAuth();
  const { adminUnreadByThread, markThreadAsRead } = useChatNotifications();
  const toast = useToast();

  const [messages, setMessages] = useState<CourseMessage[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [lessons, setLessons] = useState<Pick<Lesson, 'id' | 'title'>[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [unlockingAbsence, setUnlockingAbsence] = useState(false);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setError(null);
    try {
      const [mRes, pRes, cRes, lRes] = await Promise.all([
        supabase.from('course_messages').select('*').order('created_at', { ascending: true }),
        supabase.from('profiles').select('*'),
        supabase.from('courses').select('*').order('title'),
        supabase.from('lessons').select('id, title'),
      ]);
      if (mRes.error) throw mRes.error;
      if (pRes.error) throw pRes.error;
      if (cRes.error) throw cRes.error;
      if (lRes.error) throw lRes.error;

      setMessages((mRes.data ?? []) as CourseMessage[]);
      setProfiles((pRes.data ?? []) as Profile[]);
      setCourses((cRes.data ?? []) as Course[]);
      setLessons((lRes.data ?? []) as Pick<Lesson, 'id' | 'title'>[]);
    } catch (e) {
      setError((e as Error).message || 'Não foi possível carregar as dúvidas.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
    const onUpdated = () => void load(true);
    window.addEventListener('course-messages-updated', onUpdated);
    return () => window.removeEventListener('course-messages-updated', onUpdated);
  }, [load]);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);
  const lessonMap = useMemo(() => new Map(lessons.map((l) => [l.id, l.title])), [lessons]);

  // Agrupa mensagens em conversas privadas por (aluno, curso)
  const allThreads = useMemo<ThreadSummary[]>(() => {
    const grouped = new Map<string, CourseMessage[]>();
    for (const msg of messages) {
      const key = `${msg.student_id}:${msg.course_id}`;
      const list = grouped.get(key);
      if (list) list.push(msg);
      else grouped.set(key, [msg]);
    }

    const result: ThreadSummary[] = [];
    for (const [key, list] of grouped.entries()) {
      const lastMessage = list[list.length - 1];
      const status: 'waiting' | 'answered' = lastMessage.sender_role === 'student' ? 'waiting' : 'answered';

      // Conta quantas mensagens seguidas do aluno estão no final da conversa aguardando resposta
      let unansweredCount = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        if (list[i].sender_role === 'student') unansweredCount++;
        else break;
      }

      result.push({
        key,
        studentId: lastMessage.student_id,
        courseId: lastMessage.course_id,
        student: profileMap.get(lastMessage.student_id) ?? null,
        course: courseMap.get(lastMessage.course_id) ?? null,
        messages: list,
        lastMessage,
        status,
        unansweredCount,
      });
    }

    // Ordena: não respondidas primeiro, depois mais recentes
    return result.sort((a, b) => {
      if (a.status !== b.status) return a.status === 'waiting' ? -1 : 1;
      return new Date(b.lastMessage.created_at).getTime() - new Date(a.lastMessage.created_at).getTime();
    });
  }, [messages, profileMap, courseMap]);

  const waitingTotal = useMemo(() => allThreads.filter((t) => t.status === 'waiting').length, [allThreads]);
  const answeredTotal = useMemo(() => allThreads.filter((t) => t.status === 'answered').length, [allThreads]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allThreads
      .filter((t) => (statusFilter === 'all' ? true : t.status === statusFilter))
      .filter((t) => (courseFilter === 'all' ? true : t.courseId === courseFilter))
      .filter((t) => {
        if (!q) return true;
        const studentName = (t.student?.full_name ?? '').toLowerCase();
        const studentEmail = (t.student?.email ?? '').toLowerCase();
        const courseTitle = (t.course?.title ?? '').toLowerCase();
        const hasMsgMatch = t.messages.some((m) => m.message.toLowerCase().includes(q));
        return studentName.includes(q) || studentEmail.includes(q) || courseTitle.includes(q) || hasMsgMatch;
      });
  }, [allThreads, statusFilter, courseFilter, search]);

  // Seleciona automaticamente a primeira conversa visível no desktop
  useEffect(() => {
    if (filteredThreads.length === 0) {
      setSelectedKey(null);
      return;
    }
    if (!selectedKey || !filteredThreads.some((t) => t.key === selectedKey)) {
      setSelectedKey(filteredThreads[0].key);
    }
  }, [filteredThreads, selectedKey]);

  const activeThread = useMemo(
    () => allThreads.find((t) => t.key === selectedKey) ?? null,
    [allThreads, selectedKey],
  );

  // Marca automaticamente como lida ao abrir/visualizar uma conversa com mensagens não lidas
  useEffect(() => {
    if (!activeThread) return;
    const hasUnread =
      (adminUnreadByThread.get(activeThread.key) ?? 0) > 0 ||
      activeThread.messages.some((m) => m.sender_role === 'student' && !m.read_by_admin_at);
    if (hasUnread) {
      void markThreadAsRead(activeThread.studentId, activeThread.courseId);
    }
  }, [activeThread, adminUnreadByThread, markThreadAsRead]);

  const handleSelectThread = (key: string) => {
    setSelectedKey(key);
    setMobileShowThread(true);
    setReplyText('');
  };

  const handleUnlockAbsence = async () => {
    if (!activeThread || unlockingAbsence) return;
    setUnlockingAbsence(true);
    const unlockUntil = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const { error: err } = await supabase
      .from('enrollments')
      .update({ absence_unlocked_until: unlockUntil })
      .eq('user_id', activeThread.studentId)
      .eq('course_id', activeThread.courseId);
    setUnlockingAbsence(false);
    if (err) {
      toast('error', `Não foi possível liberar o bloqueio: ${err.message}`);
      return;
    }
    void logActivity({
      action: 'enrollment.modality_change',
      entityType: 'enrollments',
      entityId: activeThread.courseId,
      entityLabel: `Desbloqueio +24h — ${activeThread.student?.full_name ?? 'Aluno'}`,
      details: {
        course: activeThread.course?.title ?? activeThread.courseId,
        unlocked_until: unlockUntil,
      },
    });
    toast(
      'success',
      `Bloqueio por ausência liberado por +24h para ${activeThread.student?.full_name || 'o aluno'}!`,
    );
  };

  const handleSendReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeThread || !currentUser) return;
    const text = replyText.trim();
    if (!text || sending) return;

    setSending(true);
    const { data, error: err } = await supabase
      .from('course_messages')
      .insert({
        student_id: activeThread.studentId,
        course_id: activeThread.courseId,
        lesson_id: activeThread.lastMessage.lesson_id,
        sender_id: currentUser.id,
        sender_role: 'instructor',
        message: text,
      })
      .select()
      .maybeSingle();

    setSending(false);
    if (err) {
      toast('error', `Não foi possível enviar a resposta: ${err.message}`);
      return;
    }

    if (data) {
      const inserted = data as CourseMessage;
      setMessages((prev) => [...prev, inserted]);
      triggerRemoteChatPush(inserted.id);
    } else {
      await load(true);
    }

    setReplyText('');
    window.dispatchEvent(new Event('course-messages-updated'));

    void logActivity({
      action: 'message.reply',
      entityType: 'courses',
      entityId: activeThread.courseId,
      entityLabel: `${activeThread.course?.title ?? 'Curso'} — ${activeThread.student?.full_name ?? 'Aluno'}`,
      details: {
        student: activeThread.student?.full_name ?? activeThread.studentId,
        course: activeThread.course?.title ?? activeThread.courseId,
      },
    });

    toast('success', 'Resposta enviada ao aluno!');
    window.setTimeout(() => {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
  };

  if (loading) return <PageLoader />;

  return (
    <div className="animate-fade-up space-y-6">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Dúvidas dos Alunos</h1>
          <p className="mt-1 text-sm text-slate-400">
            Conversas privadas entre alunos e instrutores ·{' '}
            <strong className={waitingTotal > 0 ? 'text-amber-300' : 'text-emerald-300'}>
              {waitingTotal} aguardando resposta
            </strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <NotificationBellToggle />
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => void load(true)}
            disabled={refreshing}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} /> Atualizar
          </button>
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {/* Filtros */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Todas (${allThreads.length})` },
              { id: 'waiting', label: `Aguardando resposta (${waitingTotal})` },
              { id: 'answered', label: `Respondidas (${answeredTotal})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === f.id
                  ? f.id === 'waiting'
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/45'
                    : 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/40'
                  : 'bg-white/5 text-slate-300 hover:bg-white/10'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            className="input sm:w-56"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filtrar dúvidas por curso"
          >
            <option value="all">Todos os cursos</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-9"
              placeholder="Buscar aluno ou mensagem…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          Encontradas:{' '}
          <strong className="text-sm font-bold tabular-nums text-sky-300">{filteredThreads.length}</strong>{' '}
          de <strong className="tabular-nums text-slate-200">{allThreads.length}</strong> conversa(s)
        </span>
        {(search.trim() || courseFilter !== 'all' || statusFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCourseFilter('all');
              setStatusFilter('all');
            }}
            className="font-semibold text-sky-300 hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Conteúdo principal: Lista + Conversa */}
      {allThreads.length === 0 ? (
        <EmptyState icon={<MessageSquare className="h-7 w-7" />} title="Nenhuma dúvida recebida ainda">
          <p>
            Quando um aluno enviar uma pergunta na tela da aula ou do curso, a conversa aparecerá aqui para você
            responder.
          </p>
        </EmptyState>
      ) : filteredThreads.length === 0 ? (
        <div className="card p-8 text-center text-sm text-slate-400">
          Nenhuma conversa encontrada com os filtros selecionados.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* Coluna esquerda: lista de conversas */}
          <div
            className={`card flex flex-col divide-y divide-white/10 overflow-hidden lg:max-h-[680px] lg:overflow-y-auto ${
              mobileShowThread ? 'hidden lg:flex' : 'flex'
            }`}
          >
            {filteredThreads.map((t) => {
              const isSelected = t.key === activeThread?.key;
              const isWaiting = t.status === 'waiting';
              const unreadInThread = adminUnreadByThread.get(t.key) ?? 0;
              const lastLessonTitle = t.lastMessage.lesson_id ? lessonMap.get(t.lastMessage.lesson_id) : null;

              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => handleSelectThread(t.key)}
                  className={`flex w-full flex-col gap-1.5 px-4 py-3.5 text-left transition-colors ${
                    isSelected
                      ? 'bg-sky-500/15'
                      : isWaiting
                        ? 'bg-amber-500/[0.04] hover:bg-amber-500/[0.08]'
                        : 'hover:bg-white/[0.03]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 truncate font-semibold text-white">
                      {unreadInThread > 0 && (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]"
                          title="Nova mensagem não lida"
                        />
                      )}
                      <span className="truncate">{t.student?.full_name || 'Aluno'}</span>
                    </span>
                    {isWaiting ? (
                      <span className="badge shrink-0 bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40">
                        <Clock className="h-3 w-3" /> Aguardando
                        {t.unansweredCount > 1 ? ` (${t.unansweredCount})` : ''}
                      </span>
                    ) : (
                      <span className="badge shrink-0 bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                        <CheckCircle2 className="h-3 w-3" /> Respondida
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-sky-300">
                    <span className="truncate font-medium">{t.course?.title || 'Curso'}</span>
                    {lastLessonTitle && (
                      <span className="truncate text-slate-400">· {lastLessonTitle}</span>
                    )}
                  </div>

                  <p className="line-clamp-2 text-xs text-slate-300">
                    <span className="font-medium text-slate-400">
                      {t.lastMessage.sender_role === 'instructor' ? 'Você: ' : ''}
                    </span>
                    {t.lastMessage.message}
                  </p>

                  <span className="text-[11px] text-slate-400">{formatDateTime(t.lastMessage.created_at)}</span>
                </button>
              );
            })}
          </div>

          {/* Coluna direita: conversa ativa */}
          <div
            className={`card flex flex-col overflow-hidden lg:h-[680px] ${
              mobileShowThread ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {activeThread ? (
              <>
                {/* Cabeçalho da conversa */}
                <div className="border-b border-white/10 bg-navy-950/60 px-4 py-3.5 sm:px-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setMobileShowThread(false)}
                        className="btn-ghost btn-sm lg:hidden"
                        aria-label="Voltar à lista de dúvidas"
                      >
                        <ArrowLeft className="h-4 w-4" />
                      </button>
                      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sky-500/20 text-sky-300">
                        <User className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <h2 className="truncate font-bold text-white">
                          {activeThread.student?.full_name || 'Aluno'}
                        </h2>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                          <span className="text-sky-300">{activeThread.course?.title || 'Curso'}</span>
                          {activeThread.student?.email && <span>· {activeThread.student.email}</span>}
                          {activeThread.student?.phone && whatsappLink(activeThread.student.phone) && (
                            <a
                              href={whatsappLink(activeThread.student.phone)!}
                              target="_blank"
                              rel="noreferrer"
                              className="text-sky-300 hover:underline"
                            >
                              · {activeThread.student.phone}
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleUnlockAbsence()}
                        disabled={unlockingAbsence}
                        className="btn-secondary btn-sm"
                        title="Conceder +24h para o aluno concluir aulas bloqueadas por ausência"
                      >
                        {unlockingAbsence ? <Spinner className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5 text-emerald-300" />}
                        Liberar +24h
                      </button>
                      {activeThread.status === 'waiting' ? (
                        <span className="badge bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40">
                          <Clock className="h-3 w-3" /> Aguardando resposta
                        </span>
                      ) : (
                        <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                          <CheckCircle2 className="h-3 w-3" /> Respondida
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Mensagens da conversa */}
                <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
                  {activeThread.messages.map((m) => {
                    const isInstructor = m.sender_role === 'instructor';
                    const lessonTag = m.lesson_id ? lessonMap.get(m.lesson_id) : null;

                    return (
                      <div key={m.id} className={`flex flex-col ${isInstructor ? 'items-end' : 'items-start'}`}>
                        <div
                          className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm sm:max-w-[78%] ${
                            isInstructor
                              ? 'rounded-br-sm border border-emerald-400/30 bg-emerald-500/15 text-white'
                              : 'rounded-bl-sm border border-white/10 bg-white/[0.04] text-slate-100'
                          }`}
                        >
                          <div className="mb-1 flex flex-wrap items-center gap-x-2 text-[11px]">
                            <span className={`font-semibold ${isInstructor ? 'text-emerald-300' : 'text-sky-300'}`}>
                              {m.sender_name?.trim() ||
                                profileMap.get(m.sender_id)?.full_name?.trim() ||
                                (isInstructor
                                  ? activeThread.course?.instructor_name?.trim() || 'Instrutor'
                                  : activeThread.student?.full_name?.trim() || 'Aluno')}
                            </span>
                            <span className="text-slate-400">{formatDateTime(m.created_at)}</span>
                          </div>

                          {lessonTag && (
                            <div className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                              <BookOpen className="h-3 w-3 shrink-0 text-sky-300" />
                              <span className="truncate">{lessonTag}</span>
                            </div>
                          )}

                          <p className="whitespace-pre-line break-words leading-relaxed">{m.message}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={threadEndRef} />
                </div>

                {/* Caixa de resposta */}
                <form onSubmit={handleSendReply} className="border-t border-white/10 bg-navy-950/50 p-4">
                  <label htmlFor="admin-reply-input" className="sr-only">
                    Escreva sua resposta para o aluno
                  </label>
                  <textarea
                    id="admin-reply-input"
                    className="input min-h-[82px] resize-y"
                    placeholder={`Responder para ${activeThread.student?.full_name || 'o aluno'}… (Ctrl+Enter para enviar)`}
                    value={replyText}
                    maxLength={COURSE_MESSAGE_MAX_LENGTH}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && replyText.trim() && !sending) {
                        e.preventDefault();
                        void handleSendReply(e);
                      }
                    }}
                  />
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                    <span className="tabular-nums">
                      {replyText.length.toLocaleString('pt-BR')} / {COURSE_MESSAGE_MAX_LENGTH.toLocaleString('pt-BR')} caracteres
                    </span>
                    <button type="submit" className="btn-primary btn-sm" disabled={sending || !replyText.trim()}>
                      {sending ? <Spinner className="h-3.5 w-3.5 text-current" /> : <Send className="h-3.5 w-3.5" />}
                      Enviar resposta
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="grid flex-1 place-items-center p-8 text-center text-sm text-slate-400">
                Selecione uma conversa à esquerda para visualizar e responder.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
