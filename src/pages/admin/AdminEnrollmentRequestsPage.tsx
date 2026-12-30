import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Filter,
  Mail,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { sendEnrollmentApprovalEmail } from '../../lib/enrollmentEmail';
import { logActivity } from '../../lib/activityLog';
import type { Course, Enrollment, EnrollmentStatus, Profile } from '../../types/database';
import { ModalityBadge } from '../../components/Badges';
import { Alert, EmptyState, Modal, PageLoader, Spinner, useToast } from '../../components/ui';
import {
  computerKnowledgeLabel,
  educationLevelLabel,
  formatDateTime,
  isoDateToBr,
  whatsappLink,
} from '../../lib/format';

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'pending', label: 'Pendentes' },
  { value: 'approved', label: 'Aprovadas' },
  { value: 'rejected', label: 'Recusadas' },
  { value: 'all', label: 'Todas' },
];

function StatusBadge({ status }: { status: EnrollmentStatus }) {
  if (status === 'approved') {
    return (
      <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
        <CheckCircle2 className="h-3 w-3" /> Aprovada
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="badge bg-red-500/15 text-red-300 ring-1 ring-red-500/30">
        <XCircle className="h-3 w-3" /> Recusada
      </span>
    );
  }
  return (
    <span className="badge bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/35">
      <Clock className="h-3 w-3" /> Pendente
    </span>
  );
}

export default function AdminEnrollmentRequestsPage() {
  const { user: currentUser } = useAuth();
  const toast = useToast();

  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [courseFilter, setCourseFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{
    enrollment: Enrollment;
    studentName: string;
    courseTitle: string;
  } | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const [eRes, pRes, cRes] = await Promise.all([
        supabase.from('enrollments').select('*').order('requested_at', { ascending: false }),
        supabase.from('profiles').select('*'),
        supabase.from('courses').select('*').order('created_at', { ascending: true }),
      ]);
      if (eRes.error) throw eRes.error;
      if (pRes.error) throw pRes.error;
      if (cRes.error) throw cRes.error;

      const normalized = ((eRes.data ?? []) as Enrollment[]).map((row) => ({
        ...row,
        status: row.status ?? 'approved',
        requested_at: row.requested_at ?? row.created_at,
      }));
      setEnrollments(normalized);
      setProfiles((pRes.data ?? []) as Profile[]);
      setCourses((cRes.data ?? []) as Course[]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const courseMap = useMemo(() => new Map(courses.map((c) => [c.id, c])), [courses]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const e of enrollments) {
      if (e.status === 'pending') pending++;
      else if (e.status === 'approved') approved++;
      else if (e.status === 'rejected') rejected++;
    }
    return { pending, approved, rejected, all: enrollments.length };
  }, [enrollments]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrollments.filter((e) => {
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;
      if (courseFilter !== 'all' && e.course_id !== courseFilter) return false;
      if (!q) return true;
      const p = profileMap.get(e.user_id);
      const c = courseMap.get(e.course_id);
      return (
        (p?.full_name ?? '').toLowerCase().includes(q) ||
        (p?.email ?? '').toLowerCase().includes(q) ||
        (p?.phone ?? '').toLowerCase().includes(q) ||
        (c?.title ?? '').toLowerCase().includes(q)
      );
    });
  }, [enrollments, statusFilter, courseFilter, query, profileMap, courseMap]);

  const notifySidebarBadge = () => {
    window.dispatchEvent(new Event('enrollment-requests-updated'));
  };

  const approveRequest = async (enrollment: Enrollment) => {
    if (!currentUser || busyId) return;
    setBusyId(enrollment.id);
    const nowIso = new Date().toISOString();
    const student = profileMap.get(enrollment.user_id);
    const studentName = student?.full_name || 'Aluno';

    try {
      const { error: updErr } = await supabase
        .from('enrollments')
        .update({
          status: 'approved',
          reviewed_at: nowIso,
          reviewed_by: currentUser.id,
          rejection_reason: null,
        })
        .eq('id', enrollment.id);

      if (updErr) throw updErr;

      // Atualiza a UI imediatamente
      setEnrollments((prev) =>
        prev.map((item) =>
          item.id === enrollment.id
            ? {
                ...item,
                status: 'approved',
                reviewed_at: nowIso,
                reviewed_by: currentUser.id,
                rejection_reason: null,
              }
            : item,
        ),
      );
      notifySidebarBadge();

      // Dispara o e-mail automático via Edge Function sem quebrar a aprovação no banco
      const emailRes = await sendEnrollmentApprovalEmail(enrollment.id);
      void logActivity({
        action: emailRes.sent ? 'enrollment.email_sent' : 'enrollment.email_failed',
        entityType: 'system',
        entityId: enrollment.id,
        entityLabel: studentName,
        details: emailRes.sent ? { recipient: emailRes.recipient ?? student?.email } : { error: emailRes.error },
      });
      if (emailRes.sent) {
        toast('success', `Inscrição de ${studentName} aprovada e e-mail enviado para ${emailRes.recipient ?? student?.email}!`);
      } else {
        toast(
          'info',
          `Inscrição de ${studentName} aprovada! E-mail automático não enviado: ${emailRes.error ?? 'verifique a Edge Function.'}`,
        );
      }
    } catch (e) {
      toast('error', (e as Error).message || 'Não foi possível aprovar a solicitação.');
    } finally {
      setBusyId(null);
    }
  };

  const openRejectModal = (enrollment: Enrollment) => {
    const studentName = profileMap.get(enrollment.user_id)?.full_name || 'Aluno';
    const courseTitle = courseMap.get(enrollment.course_id)?.title || 'Curso';
    setRejectionReason(enrollment.rejection_reason ?? '');
    setRejectTarget({ enrollment, studentName, courseTitle });
  };

  const resendApprovalEmail = async (enrollment: Enrollment) => {
    if (busyId) return;
    setBusyId(enrollment.id);
    const student = profileMap.get(enrollment.user_id);
    try {
      const emailRes = await sendEnrollmentApprovalEmail(enrollment.id);
      if (emailRes.sent) {
        toast('success', `E-mail de confirmação enviado para ${emailRes.recipient ?? student?.email}!`);
      } else {
        toast('error', `Não foi possível enviar o e-mail: ${emailRes.error ?? 'verifique a Edge Function.'}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const confirmReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget || !currentUser || busyId) return;
    const { enrollment, studentName } = rejectTarget;
    setBusyId(enrollment.id);
    const nowIso = new Date().toISOString();
    const cleanReason = rejectionReason.trim().slice(0, 500) || null;

    try {
      const { error: updErr } = await supabase
        .from('enrollments')
        .update({
          status: 'rejected',
          reviewed_at: nowIso,
          reviewed_by: currentUser.id,
          rejection_reason: cleanReason,
        })
        .eq('id', enrollment.id);

      if (updErr) throw updErr;

      setEnrollments((prev) =>
        prev.map((item) =>
          item.id === enrollment.id
            ? {
                ...item,
                status: 'rejected',
                reviewed_at: nowIso,
                reviewed_by: currentUser.id,
                rejection_reason: cleanReason,
              }
            : item,
        ),
      );
      notifySidebarBadge();
      setRejectTarget(null);
      setRejectionReason('');
      toast('info', `Solicitação de ${studentName} marcada como recusada.`);
    } catch (err) {
      toast('error', (err as Error).message || 'Não foi possível recusar a solicitação.');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300">Aprovação de Matrículas</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Solicitações de Inscrição</h1>
          <p className="mt-1 text-sm text-slate-400">
            Aprove ou recuse pedidos feitos pelos alunos. Ao aceitar, o acesso é liberado e um e-mail automático é enviado.
          </p>
        </div>
        <button type="button" className="btn-secondary btn-sm" onClick={() => void load()}>
          <RefreshCw className="h-4 w-4" /> Atualizar
        </button>
      </div>

      {error && <Alert>{error}</Alert>}

      {/* Abas de Status */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filtrar solicitações por status">
        {STATUS_TABS.map((tab) => {
          const active = statusFilter === tab.value;
          const count = counts[tab.value];
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusFilter(tab.value)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
                active
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-navy-950/50 text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              {tab.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${
                  tab.value === 'pending' && count > 0
                    ? 'bg-amber-400/20 text-amber-200'
                    : 'bg-white/10 text-slate-300'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filtros: busca e curso */}
      <div className="card grid gap-3 p-4 md:grid-cols-[1fr_260px]">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="input pl-10"
            placeholder="Buscar por nome, e-mail, telefone ou curso..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="relative">
          <Filter className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <select
            className="input pl-10"
            value={courseFilter}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Filtrar por curso"
          >
            <option value="all">Todos os cursos</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Contador de resultados encontrados */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
        <span>
          Encontradas:{' '}
          <strong className="text-sm font-bold tabular-nums text-sky-300">{filtered.length}</strong>{' '}
          de <strong className="tabular-nums text-slate-200">{enrollments.length}</strong> solicitação(ões)
        </span>
        {(query.trim() || courseFilter !== 'all' || statusFilter !== 'all') && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCourseFilter('all');
              setStatusFilter('all');
            }}
            className="font-semibold text-sky-300 hover:underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Listagem */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-7 w-7" />}
          title={statusFilter === 'pending' ? 'Nenhuma solicitação pendente' : 'Nenhuma solicitação encontrada'}
        >
          {statusFilter === 'pending'
            ? 'Todas as solicitações de inscrição já foram analisadas.'
            : 'Ajuste os filtros acima para visualizar outros registros.'}
        </EmptyState>
      ) : (
        <>
          {/* Mobile: Cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((req) => {
              const p = profileMap.get(req.user_id);
              const c = courseMap.get(req.course_id);
              const wa = whatsappLink(p?.phone ?? null);
              const busy = busyId === req.id;

              return (
                <div key={req.id} className="card space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-white">{p?.full_name || 'Sem nome'}</p>
                        {p?.is_church_member && (
                          <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                            Membro
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-400">{p?.email || '—'}</p>
                      {p?.phone && (
                        <p className="mt-0.5 text-xs">
                          {wa ? (
                            <a href={wa} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
                              {p.phone}
                            </a>
                          ) : (
                            <span className="text-slate-300">{p.phone}</span>
                          )}
                        </p>
                      )}
                    </div>
                    <StatusBadge status={req.status} />
                  </div>

                  <div className="rounded-xl border border-white/10 bg-navy-950/50 p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-slate-400">Curso solicitado</p>
                      <ModalityBadge modality={req.study_modality} />
                    </div>
                    <Link
                      to={`/admin/cursos/${req.course_id}`}
                      className="mt-0.5 block font-semibold text-sky-300 hover:underline"
                    >
                      {c?.title || 'Curso removido'}
                    </Link>
                    <p className="mt-1 text-slate-400">Solicitado em {formatDateTime(req.requested_at)}</p>
                  </div>

                  <dl className="grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-navy-950/40 p-2.5 text-xs">
                    <div>
                      <dt className="text-slate-400">Nascimento</dt>
                      <dd className="mt-0.5 font-medium text-slate-200">{isoDateToBr(p?.birth_date) || '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Escolaridade</dt>
                      <dd className="mt-0.5 font-medium text-slate-200">{educationLevelLabel(p?.education_level)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Informática</dt>
                      <dd className="mt-0.5 font-medium text-slate-200">
                        {computerKnowledgeLabel(p?.computer_knowledge_level)}
                      </dd>
                    </div>
                  </dl>

                  {p?.course_goal && (
                    <p className="rounded-xl border border-white/10 bg-navy-950/40 px-3 py-2 text-xs text-slate-300">
                      <span className="text-slate-400">Objetivo: </span>
                      {p.course_goal}
                    </p>
                  )}

                  {req.status === 'rejected' && req.rejection_reason && (
                    <p className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                      <strong>Motivo da recusa:</strong> {req.rejection_reason}
                    </p>
                  )}

                  {req.status === 'pending' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        className="btn-primary btn-sm flex-1"
                        disabled={busy}
                        onClick={() => void approveRequest(req)}
                      >
                        {busy ? <Spinner className="h-3.5 w-3.5 text-current" /> : <Check className="h-4 w-4" />}
                        Aceitar
                      </button>
                      <button
                        type="button"
                        className="btn-danger btn-sm flex-1"
                        disabled={busy}
                        onClick={() => openRejectModal(req)}
                      >
                        <X className="h-4 w-4" /> Recusar
                      </button>
                    </div>
                  )}

                  {req.status === 'approved' && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm w-full"
                      disabled={busy}
                      onClick={() => void resendApprovalEmail(req)}
                    >
                      {busy ? <Spinner className="h-3.5 w-3.5 text-current" /> : <Mail className="h-3.5 w-3.5" />}
                      Reenviar e-mail
                    </button>
                  )}

                  {req.status === 'rejected' && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm w-full"
                      disabled={busy}
                      onClick={() => void approveRequest(req)}
                    >
                      {busy ? <Spinner className="h-3.5 w-3.5 text-current" /> : <Check className="h-4 w-4" />}
                      Aprovar mesmo assim
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop: Tabela */}
          <div className="card hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-4 py-3.5">Aluno</th>
                    <th className="px-4 py-3.5">Perfil</th>
                    <th className="px-4 py-3.5">Curso solicitado</th>
                    <th className="px-4 py-3.5">Data / Status</th>
                    <th className="px-4 py-3.5 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filtered.map((req) => {
                    const p = profileMap.get(req.user_id);
                    const c = courseMap.get(req.course_id);
                    const wa = whatsappLink(p?.phone ?? null);
                    const busy = busyId === req.id;

                    return (
                      <tr key={req.id} className="align-top hover:bg-white/[0.02]">
                        <td className="px-4 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-white">{p?.full_name || 'Sem nome'}</span>
                            {p?.is_church_member && (
                              <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                                Membro da igreja
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400">{p?.email || '—'}</div>
                          {p?.phone && (
                            <div className="mt-0.5 text-xs">
                              {wa ? (
                                <a href={wa} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
                                  {p.phone}
                                </a>
                              ) : (
                                <span className="text-slate-300">{p.phone}</span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-4 text-xs text-slate-300">
                          <div className="space-y-0.5">
                            <div>
                              <span className="text-slate-400">Nasc.: </span>
                              <span className="font-medium text-white">{isoDateToBr(p?.birth_date) || '—'}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Escolaridade: </span>
                              <span className="font-medium text-white">{educationLevelLabel(p?.education_level)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">Informática: </span>
                              <span className="font-medium text-white">
                                {computerKnowledgeLabel(p?.computer_knowledge_level)}
                              </span>
                            </div>
                            {p?.course_goal && (
                              <div className="max-w-[240px] pt-0.5" title={p.course_goal}>
                                <span className="text-slate-400">Objetivo: </span>
                                <span className="line-clamp-2 text-slate-200">{p.course_goal}</span>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <Link
                            to={`/admin/cursos/${req.course_id}`}
                            className="font-semibold text-sky-300 hover:underline"
                          >
                            {c?.title || 'Curso removido'}
                          </Link>
                          <div className="mt-1.5">
                            <ModalityBadge modality={req.study_modality} />
                          </div>
                          {c?.instructor_name && (
                            <p className="mt-0.5 text-xs text-slate-400">Instrutor: {c.instructor_name}</p>
                          )}
                        </td>

                        <td className="px-4 py-4 text-xs">
                          <StatusBadge status={req.status} />
                          <p className="mt-1.5 text-slate-300">Pedido: {formatDateTime(req.requested_at)}</p>
                          {req.reviewed_at && (
                            <p className="mt-0.5 text-slate-400">Revisado: {formatDateTime(req.reviewed_at)}</p>
                          )}
                          {req.status === 'rejected' && req.rejection_reason && (
                            <p className="mt-1 max-w-[220px] text-red-300">Motivo: {req.rejection_reason}</p>
                          )}
                        </td>

                        <td className="px-4 py-4 text-right">
                          {req.status === 'pending' && (
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                className="btn-primary btn-sm"
                                disabled={busy}
                                onClick={() => void approveRequest(req)}
                                title="Aprovar matrícula e enviar e-mail de confirmação"
                              >
                                {busy ? (
                                  <Spinner className="h-3.5 w-3.5 text-current" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                Aceitar
                              </button>
                              <button
                                type="button"
                                className="btn-danger btn-sm"
                                disabled={busy}
                                onClick={() => openRejectModal(req)}
                              >
                                <X className="h-3.5 w-3.5" /> Recusar
                              </button>
                            </div>
                          )}

                          {req.status === 'approved' && (
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => void resendApprovalEmail(req)}
                              title="Reenviar e-mail de confirmação de aprovação"
                            >
                              {busy ? (
                                <Spinner className="h-3.5 w-3.5 text-current" />
                              ) : (
                                <Mail className="h-3.5 w-3.5" />
                              )}
                              Reenviar e-mail
                            </button>
                          )}

                          {req.status === 'rejected' && (
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={busy}
                              onClick={() => void approveRequest(req)}
                            >
                              {busy ? (
                                <Spinner className="h-3.5 w-3.5 text-current" />
                              ) : (
                                <Check className="h-3.5 w-3.5" />
                              )}
                              Aceitar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Modal de confirmação de recusa */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => !busyId && setRejectTarget(null)}
        title="Recusar solicitação de inscrição"
        footer={
          <>
            <button type="button" className="btn-secondary" disabled={Boolean(busyId)} onClick={() => setRejectTarget(null)}>
              Cancelar
            </button>
            <button type="submit" form="reject-enrollment-form" className="btn-danger" disabled={Boolean(busyId)}>
              {busyId ? <Spinner className="h-4 w-4 text-current" /> : <X className="h-4 w-4" />} Confirmar recusa
            </button>
          </>
        }
      >
        {rejectTarget && (
          <form id="reject-enrollment-form" onSubmit={confirmReject} className="space-y-4">
            <p className="text-sm text-slate-300">
              Você está recusando a solicitação de <strong className="text-white">{rejectTarget.studentName}</strong> para o
              curso <strong className="text-white">{rejectTarget.courseTitle}</strong>.
            </p>
            <div>
              <label className="label" htmlFor="rejection-reason">
                Motivo da recusa (opcional — será exibido ao aluno)
              </label>
              <textarea
                id="rejection-reason"
                className="input min-h-[5rem] resize-y py-2.5"
                rows={3}
                maxLength={500}
                placeholder="Ex.: Turma atual sem vagas disponíveis; aguarde a próxima chamada..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value.slice(0, 500))}
              />
              <p className="mt-1 text-right text-xs text-slate-400">{rejectionReason.length}/500</p>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
