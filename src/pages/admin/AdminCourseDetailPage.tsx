import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarCheck2,
  CalendarClock,
  CheckSquare,
  ClipboardList,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Layers,
  Lock,
  MapPin,
  MonitorPlay,
  Pencil,
  PlaySquare,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { canManageCourseExams, canManageCourseStudents } from '../../lib/permissions';
import { exportStudentsExcel, exportStudentsPdf, type StudentExportRow } from '../../lib/exportReports';
import { logActivity } from '../../lib/activityLog';
import type { Course, Enrollment, Lesson, LessonProgress, LessonType, LessonVideoItem, Module, Profile, ReleaseMode, StudyModality } from '../../types/database';
import { STUDY_MODALITY_OPTIONS } from '../../types/database';
import Breadcrumbs from '../../components/Breadcrumbs';
import VideoPlayer from '../../components/VideoPlayer';
import ProgressBar from '../../components/ProgressBar';
import StudentProgressModal from '../../components/StudentProgressModal';
import AdminCourseExamTab from '../../components/AdminCourseExamTab';
import AdminAttendanceTab from '../../components/AdminAttendanceTab';
import { CourseStatusBadge, HiddenBadge, LessonTypeBadge, ModalityBadge, ReleaseBadge } from '../../components/Badges';
import { Alert, EmptyState, Modal, PageLoader, Spinner, Toggle, useConfirm, useToast } from '../../components/ui';
import {
  computerKnowledgeLabel,
  educationLevelLabel,
  formatSeconds,
  formatSessionDateTime,
  isoDateToBr,
  isoToLocalInput,
  localInputToIso,
  studyModalityLabel,
  whatsappLink,
} from '../../lib/format';
import { hasClip, percent, usefulDuration } from '../../lib/progress';

type Tab = 'content' | 'attendance' | 'students' | 'exam';

interface ModuleForm {
  id?: string;
  title: string;
  description: string;
  is_hidden: boolean;
}

interface ExtraVideoForm {
  id: string;
  title: string;
  url: string;
  duration_seconds: string;
  start_seconds: string;
  end_seconds: string;
}

interface LessonForm {
  id?: string;
  module_id: string;
  title: string;
  description: string;
  lesson_type: LessonType;
  session_at_local: string;
  session_location: string;
  video_embed_url: string;
  extra_videos: ExtraVideoForm[];
  material_url: string;
  duration_seconds: string;
  start_seconds: string;
  end_seconds: string;
  release_mode: ReleaseMode;
  release_at_local: string;
}

const EMPTY_MODULE: ModuleForm = { title: '', description: '', is_hidden: false };

function emptyLesson(moduleId: string): LessonForm {
  return {
    module_id: moduleId,
    title: '',
    description: '',
    lesson_type: 'online',
    session_at_local: '',
    session_location: '',
    video_embed_url: '',
    extra_videos: [],
    material_url: '',
    duration_seconds: '0',
    start_seconds: '',
    end_seconds: '',
    release_mode: 'locked',
    release_at_local: '',
  };
}

function parseOptionalInt(raw: string): number | null {
  const v = raw.trim();
  if (!v) return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export default function AdminCourseDetailPage() {
  const { courseId } = useParams();
  const { user: currentUser, role } = useAuth();
  const allowStudentsTab = canManageCourseStudents(role);
  const allowExamTab = canManageCourseExams(role);
  const toast = useToast();
  const confirm = useConfirm();

  const [tab, setTab] = useState<Tab>('content');
  const [course, setCourse] = useState<Course | null>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [allProfiles, setAllProfiles] = useState<Profile[]>([]);
  const [courseProgress, setCourseProgress] = useState<LessonProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Module modal
  const [modModal, setModModal] = useState(false);
  const [modForm, setModForm] = useState<ModuleForm>(EMPTY_MODULE);
  const [savingMod, setSavingMod] = useState(false);
  const [seedingStarter, setSeedingStarter] = useState(false);

  // Lesson modal
  const [lessonModal, setLessonModal] = useState(false);
  const [lessonForm, setLessonForm] = useState<LessonForm>(() => emptyLesson(''));
  const [savingLesson, setSavingLesson] = useState(false);

  // Enroll modal & student search
  const [enrollModal, setEnrollModal] = useState(false);
  const [enrollSearch, setEnrollSearch] = useState('');
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [studentFilter, setStudentFilter] = useState('');
  const [modalityFilter, setModalityFilter] = useState<'all' | StudyModality | 'indefinido'>('all');
  const [updatingModalityId, setUpdatingModalityId] = useState<string | null>(null);

  // Progress adjustment modal
  const [progressTarget, setProgressTarget] = useState<Profile | null>(null);
  const [exportingStudents, setExportingStudents] = useState<'excel' | 'pdf' | null>(null);
  const [attendanceLessonId, setAttendanceLessonId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!courseId) return;
    setError(null);
    try {
      const [cRes, mRes, eRes, pRes] = await Promise.all([
        supabase.from('courses').select('*').eq('id', courseId).maybeSingle(),
        supabase.from('modules').select('*').eq('course_id', courseId).order('order_index').order('created_at'),
        allowStudentsTab
          ? supabase.from('enrollments').select('*').eq('course_id', courseId).order('created_at', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
        allowStudentsTab
          ? supabase.from('profiles').select('*').order('full_name')
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (cRes.error) throw cRes.error;
      if (mRes.error) throw mRes.error;
      if (eRes.error) throw eRes.error;
      if (pRes.error) throw pRes.error;

      const modRows = (mRes.data ?? []) as Module[];
      const modIds = modRows.map((m) => m.id);

      let lessonRows: Lesson[] = [];
      if (modIds.length > 0) {
        const { data: lData, error: lErr } = await supabase
          .from('lessons')
          .select('*')
          .in('module_id', modIds)
          .order('order_index')
          .order('created_at');
        if (lErr) throw lErr;
        lessonRows = (lData ?? []) as Lesson[];
      }

      let progRows: LessonProgress[] = [];
      if (allowStudentsTab && lessonRows.length > 0) {
        const { data: prData, error: prErr } = await supabase
          .from('lesson_progress')
          .select('*')
          .in(
            'lesson_id',
            lessonRows.map((l) => l.id),
          );
        if (prErr) throw prErr;
        progRows = (prData ?? []) as LessonProgress[];
      }

      setCourse((cRes.data as Course | null) ?? null);
      setModules(modRows);
      setLessons(lessonRows);
      setEnrollments(
        ((eRes.data ?? []) as Enrollment[]).filter((e) => (e.status ?? 'approved') === 'approved'),
      );
      setAllProfiles((pRes.data ?? []) as Profile[]);
      setCourseProgress(progRows);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [courseId, allowStudentsTab]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  /* ----------------------------- MÓDULOS ----------------------------- */

  const openNewModule = () => {
    setModForm(EMPTY_MODULE);
    setModModal(true);
  };

  const openEditModule = (m: Module) => {
    setModForm({ id: m.id, title: m.title, description: m.description ?? '', is_hidden: m.is_hidden });
    setModModal(true);
  };

  const saveModule = async (e: FormEvent) => {
    e.preventDefault();
    if (!courseId || !modForm.title.trim()) return;
    setSavingMod(true);
    const payload = {
      title: modForm.title.trim(),
      description: modForm.description.trim() || null,
      is_hidden: modForm.is_hidden,
    };

    const { error: err } = modForm.id
      ? await supabase.from('modules').update(payload).eq('id', modForm.id)
      : await supabase.from('modules').insert({
          ...payload,
          course_id: courseId,
          order_index: modules.length > 0 ? Math.max(...modules.map((m) => m.order_index)) + 1 : 0,
        });

    setSavingMod(false);
    if (err) {
      toast('error', err.message);
      return;
    }
    toast('success', modForm.id ? 'Módulo atualizado!' : 'Módulo criado!');
    setModModal(false);
    await load();
  };

  const toggleModuleHidden = async (m: Module) => {
    const { error: err } = await supabase.from('modules').update({ is_hidden: !m.is_hidden }).eq('id', m.id);
    if (err) return toast('error', err.message);
    await load();
  };

  const moveModule = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= modules.length) return;
    const reordered = [...modules];
    const [item] = reordered.splice(index, 1);
    reordered.splice(target, 0, item);
    setModules(reordered);

    await Promise.all(reordered.map((m, idx) => supabase.from('modules').update({ order_index: idx }).eq('id', m.id)));
    await load();
  };

  const deleteModule = async (m: Module) => {
    const count = lessons.filter((l) => l.module_id === m.id).length;
    const ok = await confirm({
      title: 'Excluir módulo',
      message: (
        <>
          Deseja excluir o módulo <strong>{m.title}</strong> e suas {count} aula(s)?
        </>
      ),
      confirmLabel: 'Excluir módulo',
      danger: true,
    });
    if (!ok) return;
    const { error: err } = await supabase.from('modules').delete().eq('id', m.id);
    if (err) return toast('error', err.message);
    toast('success', 'Módulo excluído.');
    await load();
  };

  const createStarterStructure = async () => {
    if (!courseId || !course) return;
    setSeedingStarter(true);
    try {
      const { data: createdMod, error: mErr } = await supabase
        .from('modules')
        .insert({
          course_id: courseId,
          title: 'Módulo 01 — Boas-vindas e Introdução',
          description: `Apresentação do ${course.title}, orientações gerais e primeiros passos práticos.`,
          order_index: 0,
          is_hidden: false,
        })
        .select()
        .single();
      if (mErr) throw mErr;
      const modRow = createdMod as Module;
      const { error: lErr } = await supabase.from('lessons').insert([
        {
          module_id: modRow.id,
          title: 'Aula 01 — Boas-vindas e Apresentação do Curso',
          description: 'Aula inicial liberada para apresentação. Edite para adicionar o link do vídeo.',
          video_embed_url: null,
          material_url: null,
          duration_seconds: 300,
          start_seconds: null,
          end_seconds: null,
          order_index: 0,
          release_mode: 'unlocked',
          release_at: null,
        },
        {
          module_id: modRow.id,
          title: 'Aula 02 — Primeiros Passos na Prática',
          description: 'Aula de exemplo inicialmente bloqueada até a liberação pelo instrutor.',
          video_embed_url: null,
          material_url: null,
          duration_seconds: 600,
          start_seconds: null,
          end_seconds: null,
          order_index: 1,
          release_mode: 'locked',
          release_at: null,
        },
      ]);
      if (lErr) throw lErr;
      toast('success', 'Estrutura inicial criada! Edite as aulas para inserir os vídeos.');
      await load();
    } catch (e) {
      toast('error', (e as Error).message);
    } finally {
      setSeedingStarter(false);
    }
  };

  /* ------------------------------ AULAS ------------------------------ */

  const openNewLesson = (moduleId: string) => {
    setLessonForm(emptyLesson(moduleId));
    setLessonModal(true);
  };

  const openEditLesson = (l: Lesson) => {
    setLessonForm({
      id: l.id,
      module_id: l.module_id,
      title: l.title,
      description: l.description ?? '',
      lesson_type: l.lesson_type ?? 'online',
      session_at_local: isoToLocalInput(l.session_at ?? null),
      session_location: l.session_location ?? '',
      video_embed_url: l.video_embed_url ?? '',
      extra_videos: (l.extra_videos ?? []).map((v, idx) => ({
        id: v.id || `vid-${idx + 2}`,
        title: v.title ?? '',
        url: v.url ?? '',
        duration_seconds: String(v.duration_seconds ?? 0),
        start_seconds: v.start_seconds != null ? String(v.start_seconds) : '',
        end_seconds: v.end_seconds != null ? String(v.end_seconds) : '',
      })),
      material_url: l.material_url ?? '',
      duration_seconds: String(l.duration_seconds ?? 0),
      start_seconds: l.start_seconds != null ? String(l.start_seconds) : '',
      end_seconds: l.end_seconds != null ? String(l.end_seconds) : '',
      release_mode: l.release_mode,
      release_at_local: isoToLocalInput(l.release_at),
    });
    setLessonModal(true);
  };

  const saveLesson = async (e: FormEvent) => {
    e.preventDefault();
    if (!lessonForm.title.trim()) return toast('error', 'Informe o título da aula.');

    const duration = parseOptionalInt(lessonForm.duration_seconds) ?? 0;
    const startSec = parseOptionalInt(lessonForm.start_seconds);
    const endSec = parseOptionalInt(lessonForm.end_seconds);

    if ((startSec != null && endSec == null) || (startSec == null && endSec != null)) {
      return toast('error', 'Para usar recorte de intervalo, preencha tanto o segundo inicial quanto o final (ou deixe ambos em branco).');
    }
    if (startSec != null && endSec != null && endSec <= startSec) {
      return toast('error', 'O segundo final deve ser maior que o segundo inicial.');
    }
    const hasClipRange = startSec != null && endSec != null && endSec > startSec;
    if (lessonForm.lesson_type === 'online' && lessonForm.video_embed_url.trim() && !hasClipRange && duration <= 0) {
      return toast('error', 'Informe a duração total da aula em segundos (ou aguarde o player detectar automaticamente).');
    }

    let releaseAtIso: string | null = null;
    if (lessonForm.release_mode === 'scheduled') {
      releaseAtIso = localInputToIso(lessonForm.release_at_local);
      if (!releaseAtIso) return toast('error', 'Escolha a data e hora de liberação programada.');
    }

    let sessionAtIso: string | null = null;
    let sessionLocation: string | null = null;
    if (lessonForm.lesson_type === 'in_person') {
      if (lessonForm.session_at_local.trim()) {
        sessionAtIso = localInputToIso(lessonForm.session_at_local);
      }
      sessionLocation = lessonForm.session_location.trim() || null;
    }

    // Valida e normaliza vídeos adicionais da aula
    const extraVideosClean: LessonVideoItem[] = [];
    for (let i = 0; i < lessonForm.extra_videos.length; i++) {
      const ev = lessonForm.extra_videos[i];
      const urlClean = ev.url.trim();
      if (!urlClean) continue;
      const evDur = parseOptionalInt(ev.duration_seconds) ?? 0;
      const evStart = parseOptionalInt(ev.start_seconds);
      const evEnd = parseOptionalInt(ev.end_seconds);
      if ((evStart != null && evEnd == null) || (evStart == null && evEnd != null)) {
        return toast('error', `Vídeo ${i + 2}: preencha tanto o início quanto o fim do trecho (ou deixe ambos em branco).`);
      }
      if (evStart != null && evEnd != null && evEnd <= evStart) {
        return toast('error', `Vídeo ${i + 2}: o segundo final deve ser maior que o inicial.`);
      }
      extraVideosClean.push({
        id: ev.id || `vid-${Date.now()}-${i + 2}`,
        title: ev.title.trim() || `Vídeo ${i + 2}`,
        url: urlClean,
        duration_seconds: evDur,
        start_seconds: evStart,
        end_seconds: evEnd,
      });
    }

    setSavingLesson(true);
    const modLessons = lessons.filter((x) => x.module_id === lessonForm.module_id);
    const payload = {
      module_id: lessonForm.module_id,
      title: lessonForm.title.trim(),
      description: lessonForm.description.trim() || null,
      lesson_type: lessonForm.lesson_type,
      session_at: sessionAtIso,
      session_location: sessionLocation,
      video_embed_url: lessonForm.video_embed_url.trim() || null,
      extra_videos: extraVideosClean,
      material_url: lessonForm.material_url.trim() || null,
      duration_seconds: duration,
      start_seconds: startSec,
      end_seconds: endSec,
      release_mode: lessonForm.release_mode,
      release_at: releaseAtIso,
    };

    const { error: err } = lessonForm.id
      ? await supabase.from('lessons').update(payload).eq('id', lessonForm.id)
      : await supabase.from('lessons').insert({
          ...payload,
          order_index: modLessons.length > 0 ? Math.max(...modLessons.map((x) => x.order_index)) + 1 : 0,
        });

    setSavingLesson(false);
    if (err) {
      toast('error', err.message);
      return;
    }
    toast('success', lessonForm.id ? 'Aula atualizada!' : 'Aula criada!');
    setLessonModal(false);
    await load();
  };

  const moveLesson = async (moduleId: string, index: number, dir: -1 | 1) => {
    const modLessons = lessons.filter((l) => l.module_id === moduleId);
    const target = index + dir;
    if (target < 0 || target >= modLessons.length) return;
    const reordered = [...modLessons];
    const [item] = reordered.splice(index, 1);
    reordered.splice(target, 0, item);

    await Promise.all(reordered.map((l, idx) => supabase.from('lessons').update({ order_index: idx }).eq('id', l.id)));
    await load();
  };

  const quickToggleRelease = async (l: Lesson) => {
    const next: ReleaseMode = l.release_mode === 'unlocked' ? 'locked' : 'unlocked';
    const { error: err } = await supabase
      .from('lessons')
      .update({ release_mode: next, release_at: null })
      .eq('id', l.id);
    if (err) return toast('error', err.message);
    toast('success', next === 'unlocked' ? 'Aula liberada!' : 'Aula bloqueada.');
    await load();
  };

  const deleteLesson = async (l: Lesson) => {
    const ok = await confirm({
      title: 'Excluir aula',
      message: (
        <>
          Deseja excluir a aula <strong>{l.title}</strong>?
        </>
      ),
      confirmLabel: 'Excluir aula',
      danger: true,
    });
    if (!ok) return;
    const { error: err } = await supabase.from('lessons').delete().eq('id', l.id);
    if (err) return toast('error', err.message);
    toast('success', 'Aula excluída.');
    await load();
  };

  /* --------------------------- MATRÍCULAS ---------------------------- */

  const profileMap = useMemo(() => new Map(allProfiles.map((p) => [p.id, p])), [allProfiles]);
  const enrolledUserIds = useMemo(() => new Set(enrollments.map((e) => e.user_id)), [enrollments]);

  const completedByUser = useMemo(() => {
    const map = new Map<string, number>();
    const validLessonIds = new Set(lessons.map((l) => l.id));
    for (const p of courseProgress) {
      if (p.completed && validLessonIds.has(p.lesson_id)) {
        map.set(p.user_id, (map.get(p.user_id) ?? 0) + 1);
      }
    }
    return map;
  }, [courseProgress, lessons]);

  const modalityByUserId = useMemo(
    () => new Map(enrollments.map((e) => [e.user_id, e.study_modality ?? null])),
    [enrollments],
  );

  const enrolledStudents = useMemo(() => {
    const q = studentFilter.trim().toLowerCase();
    return enrollments
      .map((e) => {
        const profile = profileMap.get(e.user_id);
        if (!profile) return null;
        const done = completedByUser.get(profile.id) ?? 0;
        const pct = percent(done, lessons.length);
        return { enrollment: e, profile, done, total: lessons.length, percent: pct };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .filter(({ enrollment }) => {
        if (modalityFilter === 'all') return true;
        if (modalityFilter === 'indefinido') return !enrollment.study_modality;
        return enrollment.study_modality === modalityFilter;
      })
      .filter(({ profile }) => {
        if (!q) return true;
        return (
          profile.full_name.toLowerCase().includes(q) ||
          (profile.email ?? '').toLowerCase().includes(q) ||
          (profile.phone ?? '').toLowerCase().includes(q)
        );
      });
  }, [enrollments, profileMap, completedByUser, lessons.length, studentFilter, modalityFilter]);

  const updateEnrollmentModality = async (enrollment: Enrollment, profile: Profile, next: StudyModality | '') => {
    const nextValue: StudyModality | null = next || null;
    setUpdatingModalityId(enrollment.id);
    const { error: err } = await supabase
      .from('enrollments')
      .update({ study_modality: nextValue })
      .eq('id', enrollment.id);
    setUpdatingModalityId(null);
    if (err) {
      toast('error', `Não foi possível alterar a modalidade: ${err.message}`);
      return;
    }
    setEnrollments((prev) =>
      prev.map((e) => (e.id === enrollment.id ? { ...e, study_modality: nextValue } : e)),
    );
    void logActivity({
      action: 'enrollment.modality_change',
      entityType: 'enrollments',
      entityId: enrollment.id,
      entityLabel: `${profile.full_name} — ${course?.title ?? ''}`,
      details: {
        from: studyModalityLabel(enrollment.study_modality),
        to: studyModalityLabel(nextValue),
      },
    });
    toast('success', `Modalidade de ${profile.full_name} atualizada para ${studyModalityLabel(nextValue)}.`);
  };

  const availableToEnroll = useMemo(() => {
    const q = enrollSearch.trim().toLowerCase();
    return allProfiles
      .filter((p) => !enrolledUserIds.has(p.id))
      .filter((p) => {
        if (!q) return true;
        return (
          p.full_name.toLowerCase().includes(q) ||
          (p.email ?? '').toLowerCase().includes(q) ||
          (p.phone ?? '').toLowerCase().includes(q)
        );
      });
  }, [allProfiles, enrolledUserIds, enrollSearch]);

  const enrollUser = async (userId: string) => {
    if (!courseId) return;
    setEnrollingId(userId);
    const nowIso = new Date().toISOString();
    const { error: err } = await supabase.from('enrollments').upsert(
      {
        user_id: userId,
        course_id: courseId,
        status: 'approved',
        reviewed_at: nowIso,
        reviewed_by: currentUser?.id ?? null,
        rejection_reason: null,
      },
      { onConflict: 'user_id,course_id' },
    );
    setEnrollingId(null);
    if (err) return toast('error', err.message);
    window.dispatchEvent(new Event('enrollment-requests-updated'));
    toast('success', 'Aluno matriculado no curso!');
    await load();
  };

  const unenrollUser = async (profile: Profile) => {
    if (!courseId) return;
    const ok = await confirm({
      title: 'Remover matrícula',
      message: (
        <>
          Deseja remover <strong>{profile.full_name}</strong> deste curso?
        </>
      ),
      confirmLabel: 'Remover do curso',
      danger: true,
    });
    if (!ok) return;
    const { error: err } = await supabase.from('enrollments').delete().eq('course_id', courseId).eq('user_id', profile.id);
    if (err) return toast('error', err.message);
    toast('success', 'Matrícula removida.');
    await load();
  };

  const handleExportCourseStudents = async (kind: 'excel' | 'pdf') => {
    if (!course || exportingStudents || enrolledStudents.length === 0) return;
    setExportingStudents(kind);
    try {
      const rows: StudentExportRow[] = enrolledStudents.map(({ enrollment, profile, done, total, percent: pct }) => ({
        nome: profile.full_name || 'Sem nome',
        email: profile.email || '—',
        telefone: profile.phone || '—',
        modalidade: studyModalityLabel(enrollment.study_modality),
        nascimento: isoDateToBr(profile.birth_date) || '—',
        escolaridade: educationLevelLabel(profile.education_level),
        informatica: computerKnowledgeLabel(profile.computer_knowledge_level),
        membroIgreja: profile.is_church_member ? 'Sim' : 'Não',
        cursosProgresso: `${done}/${total} aulas (${pct}%)`,
        objetivo: profile.course_goal || 'Não informado',
      }));
      const slug = course.title
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      const meta = {
        title: `Alunos Inscritos — ${course.title}`,
        subtitle: `Instrutor: ${course.instructor_name || '—'} · ${rows.length} aluno(s)`,
        fileBaseName: `alunos-${slug || 'curso'}`,
        includeRoleAndStatus: false,
      };
      if (kind === 'excel') await exportStudentsExcel(rows, meta);
      else await exportStudentsPdf(rows, meta);

      void logActivity({
        action: 'report.export',
        entityType: 'courses',
        entityId: course.id,
        entityLabel: `${course.title} (${kind.toUpperCase()})`,
        details: { format: kind, count: rows.length },
      });
      toast('success', `Relatório em ${kind === 'excel' ? 'Excel (.xlsx)' : 'PDF (.pdf)'} gerado!`);
    } catch (err) {
      toast('error', (err as Error).message || 'Não foi possível gerar o relatório.');
    } finally {
      setExportingStudents(null);
    }
  };

  /* ----------------------------- RENDER ------------------------------ */

  if (loading) return <PageLoader />;
  if (error) return <Alert>{error}</Alert>;
  if (!course) {
    return (
      <EmptyState icon={<BookOpen className="h-7 w-7" />} title="Curso não encontrado">
        <Link to="/admin/cursos" className="text-sky-300 underline">
          Voltar para Cursos
        </Link>
      </EmptyState>
    );
  }

  const previewStart = parseOptionalInt(lessonForm.start_seconds);
  const previewEnd = parseOptionalInt(lessonForm.end_seconds);
  const previewDur = parseOptionalInt(lessonForm.duration_seconds) ?? 0;

  return (
    <div className="animate-fade-up">
      <Breadcrumbs items={[{ label: 'Cursos', to: '/admin/cursos' }, { label: course.title }]} />

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{course.title}</h1>
            <CourseStatusBadge status={course.enrollment_status} />
            {course.is_hidden && <HiddenBadge />}
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Instrutor: {course.instructor_name || '—'} · {modules.length} módulo(s) · {lessons.length} aula(s)
            {allowStudentsTab ? ` · ${enrollments.length} inscrito(s)` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/curso/${course.id}`} className="btn-secondary btn-sm">
            <ExternalLink className="h-3.5 w-3.5" /> Página pública
          </Link>
          <Link to={`/app/curso/${course.id}`} className="btn-secondary btn-sm">
            <ExternalLink className="h-3.5 w-3.5" /> Ver como aluno
          </Link>
        </div>
      </div>

      {/* Abas (Editor vê exclusivamente a aba Conteúdo) */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-white/10">
        <button
          type="button"
          onClick={() => setTab('content')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
            tab === 'content' ? 'border-sky-400 text-sky-300' : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          <Layers className="h-4 w-4" /> Conteúdo ({modules.length})
        </button>
        {allowStudentsTab && (
          <button
            type="button"
            onClick={() => setTab('attendance')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
              tab === 'attendance' ? 'border-sky-400 text-sky-300' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <CalendarCheck2 className="h-4 w-4" /> Presença ({lessons.filter((l) => l.lesson_type === 'in_person').length})
          </button>
        )}
        {allowStudentsTab && (
          <button
            type="button"
            onClick={() => setTab('students')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
              tab === 'students' ? 'border-sky-400 text-sky-300' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <Users className="h-4 w-4" /> Alunos Inscritos no Curso ({enrollments.length})
          </button>
        )}
        {allowExamTab && (
          <button
            type="button"
            onClick={() => setTab('exam')}
            className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition-colors ${
              tab === 'exam' ? 'border-sky-400 text-sky-300' : 'border-transparent text-slate-400 hover:text-white'
            }`}
          >
            <ClipboardList className="h-4 w-4" /> Prova
          </button>
        )}
      </div>

      {tab === 'exam' && allowExamTab ? (
        <AdminCourseExamTab courseId={course.id} courseTitle={course.title} profiles={allProfiles} />
      ) : tab === 'attendance' && allowStudentsTab ? (
        <AdminAttendanceTab
          course={course}
          modules={modules}
          lessons={lessons}
          enrolledProfiles={enrollments
            .map((e) => profileMap.get(e.user_id))
            .filter((p): p is Profile => Boolean(p))
            .sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '', 'pt-BR'))}
          courseProgress={courseProgress}
          modalityByUserId={modalityByUserId}
          initialLessonId={attendanceLessonId}
          onGoToContent={() => setTab('content')}
          onProgressUpdated={(updated) => {
            setCourseProgress((prev) => {
              const idx = prev.findIndex((p) => p.lesson_id === updated.lesson_id && p.user_id === updated.user_id);
              if (idx === -1) return [...prev, updated];
              const copy = [...prev];
              copy[idx] = updated;
              return copy;
            });
          }}
          onBulkReload={load}
        />
      ) : tab === 'content' || !allowStudentsTab ? (
        <div className="space-y-5">
          <div className="flex justify-end">
            <button type="button" className="btn-primary" onClick={openNewModule}>
              <Plus className="h-4 w-4" /> Novo Módulo
            </button>
          </div>

          {modules.length === 0 ? (
            <EmptyState icon={<Layers className="h-7 w-7" />} title="Nenhum módulo neste curso">
              <p>Crie o primeiro módulo manualmente ou gere uma estrutura inicial de boas-vindas editável.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <button type="button" className="btn-secondary" onClick={() => void createStarterStructure()} disabled={seedingStarter}>
                  {seedingStarter ? <Spinner className="h-4 w-4" /> : <Sparkles className="h-4 w-4 text-sky-300" />}
                  Criar módulo inicial de exemplo
                </button>
                <button type="button" className="btn-primary" onClick={openNewModule}>
                  <Plus className="h-4 w-4" /> Novo Módulo
                </button>
              </div>
            </EmptyState>
          ) : (
            modules.map((m, mi) => {
              const modLessons = lessons.filter((l) => l.module_id === m.id);
              return (
                <section key={m.id} className="card overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-navy-950/50 px-5 py-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-sky-500/15 px-2 py-0.5 text-xs font-bold text-sky-300">
                          Módulo {String(mi + 1).padStart(2, '0')}
                        </span>
                        <h2 className="font-bold">{m.title}</h2>
                        {m.is_hidden && <HiddenBadge />}
                      </div>
                      {m.description && <p className="mt-1 text-xs text-slate-400">{m.description}</p>}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={mi === 0}
                        onClick={() => void moveModule(mi, -1)}
                        aria-label={`Subir módulo ${m.title}`}
                        title="Subir módulo"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        disabled={mi === modules.length - 1}
                        onClick={() => void moveModule(mi, 1)}
                        aria-label={`Descer módulo ${m.title}`}
                        title="Descer módulo"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        onClick={() => void toggleModuleHidden(m)}
                        aria-label={m.is_hidden ? `Exibir módulo ${m.title}` : `Ocultar módulo ${m.title}`}
                        title={m.is_hidden ? 'Exibir módulo' : 'Ocultar módulo'}
                      >
                        {m.is_hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                      </button>
                      <button type="button" className="btn-secondary btn-sm" onClick={() => openEditModule(m)}>
                        <Pencil className="h-3.5 w-3.5" /> Editar
                      </button>
                      <button
                        type="button"
                        className="btn-danger btn-sm"
                        onClick={() => void deleteModule(m)}
                        aria-label={`Excluir módulo ${m.title}`}
                        title="Excluir módulo"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" className="btn-primary btn-sm" onClick={() => openNewLesson(m.id)}>
                        <Plus className="h-3.5 w-3.5" /> Nova Aula
                      </button>
                    </div>
                  </div>

                  {modLessons.length === 0 ? (
                    <p className="px-5 py-6 text-center text-sm text-slate-400">Nenhuma aula neste módulo.</p>
                  ) : (
                    <ul className="divide-y divide-white/10">
                      {modLessons.map((l, li) => (
                        <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold tabular-nums text-slate-500">
                                {String(li + 1).padStart(2, '0')}
                              </span>
                              <span className="font-medium">{l.title}</span>
                              <LessonTypeBadge type={l.lesson_type} showOnline />
                              <ReleaseBadge mode={l.release_mode} releaseAt={l.release_at} />
                              {(l.extra_videos?.length ?? 0) > 0 && (
                                <span className="badge bg-sky-500/15 text-sky-200 ring-1 ring-sky-400/35">
                                  <PlaySquare className="h-3 w-3" /> {(l.video_embed_url?.trim() ? 1 : 0) + (l.extra_videos?.length ?? 0)} vídeos
                                </span>
                              )}
                              {hasClip(l) && (
                                <span className="badge bg-sky-500/10 text-sky-300 ring-1 ring-sky-500/25">
                                  Recorte {formatSeconds(l.start_seconds)}–{formatSeconds(l.end_seconds)}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                              {l.lesson_type === 'in_person' ? (
                                <>
                                  {l.session_at && (
                                    <span className="inline-flex items-center gap-1 font-medium text-amber-300">
                                      <CalendarClock className="h-3 w-3" /> {formatSessionDateTime(l.session_at)}
                                    </span>
                                  )}
                                  {l.session_location && (
                                    <span className="inline-flex items-center gap-1 text-slate-300">
                                      <MapPin className="h-3 w-3 text-amber-300" /> {l.session_location}
                                    </span>
                                  )}
                                  <span className="inline-flex items-center gap-1 text-amber-300/80">
                                    Conclusão por confirmação de presença
                                  </span>
                                </>
                              ) : (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3" /> Tempo útil: {formatSeconds(usefulDuration(l))}
                                </span>
                              )}
                              {l.material_url && (
                                <span className="inline-flex items-center gap-1 text-sky-300">
                                  <FileText className="h-3 w-3" /> Material anexado
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {allowStudentsTab && l.lesson_type === 'in_person' && (
                              <button
                                type="button"
                                className="btn-secondary btn-sm"
                                onClick={() => {
                                  setAttendanceLessonId(l.id);
                                  setTab('attendance');
                                }}
                                title="Registrar presença dos alunos nesta aula presencial"
                              >
                                <CalendarCheck2 className="h-3.5 w-3.5 text-amber-300" />
                                Presença (
                                {
                                  courseProgress.filter(
                                    (p) => p.lesson_id === l.id && p.completed && enrolledUserIds.has(p.user_id),
                                  ).length
                                }
                                /{enrollments.length})
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={li === 0}
                              onClick={() => void moveLesson(m.id, li, -1)}
                              aria-label={`Subir aula ${l.title}`}
                              title="Subir aula"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={li === modLessons.length - 1}
                              onClick={() => void moveLesson(m.id, li, 1)}
                              aria-label={`Descer aula ${l.title}`}
                              title="Descer aula"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => void quickToggleRelease(l)}
                              aria-label={l.release_mode === 'unlocked' ? `Bloquear aula ${l.title}` : `Liberar aula ${l.title}`}
                              title={l.release_mode === 'unlocked' ? 'Bloquear aula' : 'Liberar aula imediatamente'}
                            >
                              {l.release_mode === 'unlocked' ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                            </button>
                            <button type="button" className="btn-secondary btn-sm" onClick={() => openEditLesson(l)}>
                              <Pencil className="h-3.5 w-3.5" /> Editar
                            </button>
                            <button
                              type="button"
                              className="btn-danger btn-sm"
                              onClick={() => void deleteLesson(l)}
                              aria-label={`Excluir aula ${l.title}`}
                              title="Excluir aula"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })
          )}
        </div>
      ) : (
        /* ABA ALUNOS INSCRITOS NO CURSO */
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  className="input pl-10"
                  aria-label="Filtrar alunos matriculados neste curso"
                  placeholder="Filtrar por nome, e-mail ou telefone…"
                  value={studentFilter}
                  onChange={(e) => setStudentFilter(e.target.value)}
                />
              </div>
              <select
                className="input w-auto min-w-[165px]"
                aria-label="Filtrar por modalidade"
                value={modalityFilter}
                onChange={(e) => setModalityFilter(e.target.value as 'all' | StudyModality | 'indefinido')}
              >
                <option value="all">Todas as modalidades</option>
                <option value="presencial">Presencial</option>
                <option value="online">Online</option>
                <option value="hibrido">Híbrido</option>
                <option value="indefinido">Sem modalidade</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={enrolledStudents.length === 0 || exportingStudents !== null}
                onClick={() => void handleExportCourseStudents('excel')}
              >
                {exportingStudents === 'excel' ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
                )}
                Excel
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={enrolledStudents.length === 0 || exportingStudents !== null}
                onClick={() => void handleExportCourseStudents('pdf')}
              >
                {exportingStudents === 'pdf' ? (
                  <Spinner className="h-4 w-4" />
                ) : (
                  <FileText className="h-4 w-4 text-sky-400" />
                )}
                PDF
              </button>
              <button type="button" className="btn-primary" onClick={() => setEnrollModal(true)}>
                <UserPlus className="h-4 w-4" /> Matricular Aluno
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Encontrados:{' '}
              <strong className="text-sm font-bold tabular-nums text-sky-300">{enrolledStudents.length}</strong>{' '}
              de <strong className="tabular-nums text-slate-200">{enrollments.length}</strong> aluno(s) inscrito(s)
            </span>
            {(studentFilter.trim() || modalityFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setStudentFilter('');
                  setModalityFilter('all');
                }}
                className="font-semibold text-sky-300 hover:underline"
              >
                Limpar filtros
              </button>
            )}
          </div>

          {enrolledStudents.length === 0 ? (
            <EmptyState icon={<Users className="h-7 w-7" />} title="Nenhum aluno matriculado encontrado">
              Clique em <strong>Matricular Aluno</strong> para liberar este curso para os alunos cadastrados.
            </EmptyState>
          ) : (
            <>
              {/* Mobile: Cards responsivos */}
              <div className="space-y-3 md:hidden">
                {enrolledStudents.map(({ enrollment, profile, done, total, percent: pct }) => {
                  const wa = whatsappLink(profile.phone);
                  return (
                    <div key={profile.id} className="card space-y-3 p-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold">{profile.full_name || 'Sem nome'}</p>
                          <ModalityBadge modality={enrollment.study_modality} />
                          {profile.is_church_member && (
                            <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                              Membro da igreja
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-slate-400">{profile.email}</p>
                        <div className="mt-2 flex items-center gap-2">
                          <label className="text-xs text-slate-400" htmlFor={`mod-mob-${enrollment.id}`}>
                            Modalidade:
                          </label>
                          <select
                            id={`mod-mob-${enrollment.id}`}
                            className="input py-1 text-xs"
                            disabled={updatingModalityId === enrollment.id}
                            value={enrollment.study_modality ?? ''}
                            onChange={(e) =>
                              void updateEnrollmentModality(enrollment, profile, e.target.value as StudyModality | '')
                            }
                          >
                            <option value="">Sem modalidade</option>
                            {STUDY_MODALITY_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">
                          Nasc.: {isoDateToBr(profile.birth_date) || '—'} · Esc.: {educationLevelLabel(profile.education_level)} · Inf.:{' '}
                          {computerKnowledgeLabel(profile.computer_knowledge_level)}
                        </p>
                        <p className="mt-1 break-words text-xs text-slate-400">
                          Objetivo:{' '}
                          <span className={profile.course_goal ? 'text-slate-200' : 'italic text-slate-500'}>
                            {profile.course_goal || 'Não informado'}
                          </span>
                        </p>
                        {profile.phone && (
                          <p className="mt-1 text-xs">
                            {wa ? (
                              <a href={wa} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
                                {profile.phone}
                              </a>
                            ) : (
                              <span className="text-slate-300">{profile.phone}</span>
                            )}
                          </p>
                        )}
                      </div>
                      <ProgressBar size="sm" value={pct} label={`${done}/${total} aulas concluídas`} />
                      <div className="flex gap-2 pt-1">
                        <button type="button" className="btn-secondary btn-sm flex-1" onClick={() => setProgressTarget(profile)}>
                          <CheckSquare className="h-3.5 w-3.5" /> Ajustar aulas
                        </button>
                        <button
                          type="button"
                          className="btn-danger btn-sm"
                          onClick={() => void unenrollUser(profile)}
                          aria-label={`Remover ${profile.full_name} do curso`}
                        >
                          <UserMinus className="h-3.5 w-3.5" /> Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Tablet e Desktop: Tabela */}
              <div className="card hidden overflow-hidden md:block">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-white/10 bg-navy-950/60 text-xs uppercase tracking-wider text-slate-400">
                      <tr>
                        <th className="px-4 py-3">Aluno</th>
                        <th className="px-4 py-3">Modalidade</th>
                        <th className="px-4 py-3">Telefone / WhatsApp</th>
                        <th className="px-4 py-3 min-w-[190px]">Progresso no curso</th>
                        <th className="px-4 py-3 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {enrolledStudents.map(({ enrollment, profile, done, total, percent: pct }) => {
                        const wa = whatsappLink(profile.phone);
                        return (
                          <tr key={profile.id} className="hover:bg-white/[0.02]">
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold">{profile.full_name || 'Sem nome'}</span>
                                {profile.is_church_member && (
                                  <span className="badge bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                                    Membro da igreja
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-400">{profile.email}</div>
                              <div className="mt-0.5 text-[11px] text-slate-400">
                                Nasc.: {isoDateToBr(profile.birth_date) || '—'} · Esc.: {educationLevelLabel(profile.education_level)} · Inf.:{' '}
                                {computerKnowledgeLabel(profile.computer_knowledge_level)}
                              </div>
                              <div
                                className="mt-0.5 line-clamp-2 max-w-[320px] break-words text-[11px] text-slate-400"
                                title={profile.course_goal || undefined}
                              >
                                Objetivo:{' '}
                                <span className={profile.course_goal ? 'text-slate-200' : 'italic text-slate-500'}>
                                  {profile.course_goal || 'Não informado'}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-col items-start gap-1.5">
                                <ModalityBadge modality={enrollment.study_modality} />
                                <select
                                  aria-label={`Alterar modalidade de ${profile.full_name}`}
                                  className="rounded-lg border border-white/15 bg-navy-950/70 px-2 py-1 text-xs text-slate-200 outline-none focus:border-sky-400"
                                  disabled={updatingModalityId === enrollment.id}
                                  value={enrollment.study_modality ?? ''}
                                  onChange={(e) =>
                                    void updateEnrollmentModality(
                                      enrollment,
                                      profile,
                                      e.target.value as StudyModality | '',
                                    )
                                  }
                                >
                                  <option value="">Sem modalidade</option>
                                  {STUDY_MODALITY_OPTIONS.map((o) => (
                                    <option key={o.value} value={o.value}>
                                      {o.label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-slate-300">
                              {profile.phone ? (
                                wa ? (
                                  <a href={wa} target="_blank" rel="noreferrer" className="text-sky-300 hover:underline">
                                    {profile.phone}
                                  </a>
                                ) : (
                                  profile.phone
                                )
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <ProgressBar size="sm" value={pct} label={`${done}/${total} aulas`} />
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  className="btn-secondary btn-sm"
                                  onClick={() => setProgressTarget(profile)}
                                  title="Ver e ajustar aulas concluídas"
                                >
                                  <CheckSquare className="h-3.5 w-3.5" /> Aulas
                                </button>
                                <button
                                  type="button"
                                  className="btn-danger btn-sm"
                                  onClick={() => void unenrollUser(profile)}
                                  aria-label={`Remover ${profile.full_name} do curso`}
                                  title="Remover do curso"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                </button>
                              </div>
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
        </div>
      )}

      {/* MODAL MÓDULO */}
      <Modal
        open={modModal}
        onClose={() => setModModal(false)}
        title={modForm.id ? 'Editar módulo' : 'Novo módulo'}
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModModal(false)}>
              Cancelar
            </button>
            <button type="submit" form="module-form" className="btn-primary" disabled={savingMod}>
              {savingMod && <Spinner className="h-4 w-4 text-current" />} Salvar módulo
            </button>
          </>
        }
      >
        <form id="module-form" onSubmit={saveModule} className="space-y-4">
          <div>
            <label className="label" htmlFor="module-title">
              Título do módulo *
            </label>
            <input
              id="module-title"
              className="input"
              value={modForm.title}
              onChange={(e) => setModForm({ ...modForm, title: e.target.value })}
              placeholder="Ex.: Introdução à Informática"
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="module-description">
              Descrição
            </label>
            <textarea
              id="module-description"
              className="input min-h-[80px]"
              value={modForm.description}
              onChange={(e) => setModForm({ ...modForm, description: e.target.value })}
              placeholder="Resumo opcional do que será aprendido neste módulo"
            />
          </div>
          <Toggle
            checked={modForm.is_hidden}
            onChange={(v) => setModForm({ ...modForm, is_hidden: v })}
            label="Ocultar módulo para os alunos"
          />
        </form>
      </Modal>

      {/* MODAL AULA (com preview do player ao vivo) */}
      <Modal
        open={lessonModal}
        onClose={() => setLessonModal(false)}
        title={lessonForm.id ? 'Editar aula' : 'Nova aula'}
        size="xl"
        draggable
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setLessonModal(false)}>
              Cancelar
            </button>
            <button type="submit" form="lesson-form" className="btn-primary" disabled={savingLesson}>
              {savingLesson && <Spinner className="h-4 w-4 text-current" />} Salvar aula
            </button>
          </>
        }
      >
        <form id="lesson-form" onSubmit={saveLesson} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="lesson-title">
                Título da aula *
              </label>
              <input
                id="lesson-title"
                className="input"
                value={lessonForm.title}
                onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                placeholder="Ex.: Aula 01 — Conhecendo o Computador"
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="label" htmlFor="lesson-description">
                Descrição
              </label>
              <textarea
                id="lesson-description"
                className="input min-h-[75px]"
                value={lessonForm.description}
                onChange={(e) => setLessonForm({ ...lessonForm, description: e.target.value })}
                placeholder="Conteúdo abordado e orientações para o aluno"
              />
            </div>

            <div className="sm:col-span-2">
              <span className="label mb-2">Modalidade da aula *</span>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    {
                      type: 'online',
                      label: 'Aula Online',
                      icon: MonitorPlay,
                      desc: 'Aluno assiste ao vídeo e conclui ao atingir 50%.',
                    },
                    {
                      type: 'in_person',
                      label: 'Aula Presencial',
                      icon: MapPin,
                      desc: 'Conclusão registrada apenas pelo administrador (presença).',
                    },
                  ] as const
                ).map((opt) => {
                  const selected = lessonForm.lesson_type === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => setLessonForm({ ...lessonForm, lesson_type: opt.type })}
                      className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
                        selected
                          ? opt.type === 'in_person'
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-semibold">
                        <opt.icon className={`h-4 w-4 ${opt.type === 'in_person' ? 'text-amber-300' : 'text-sky-300'}`} />
                        {opt.label}
                      </span>
                      <span className="mt-0.5 text-xs text-slate-400">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
              {lessonForm.lesson_type === 'in_person' && (
                <div className="mt-3 grid gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3.5 sm:grid-cols-2">
                  <div>
                    <label className="label flex items-center gap-1.5" htmlFor="lesson-session-at">
                      <CalendarClock className="h-4 w-4 text-amber-300" /> Data e horário
                    </label>
                    <input
                      id="lesson-session-at"
                      type="datetime-local"
                      className="input"
                      value={lessonForm.session_at_local}
                      onChange={(e) => setLessonForm({ ...lessonForm, session_at_local: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="label flex items-center gap-1.5" htmlFor="lesson-session-location">
                      <MapPin className="h-4 w-4 text-amber-300" /> Local da aula
                    </label>
                    <input
                      id="lesson-session-location"
                      className="input"
                      placeholder="Ex.: Templo Central — Sala de Informática"
                      value={lessonForm.session_location}
                      onChange={(e) => setLessonForm({ ...lessonForm, session_location: e.target.value })}
                    />
                  </div>
                  <p className="text-xs text-slate-300 sm:col-span-2">
                    Essas informações aparecem para o aluno na lista e nos detalhes da aula presencial/prática.
                  </p>
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="label" htmlFor="lesson-video-url">
                {lessonForm.lesson_type === 'in_person'
                  ? 'Link de vídeo de apoio (opcional)'
                  : 'Link de incorporação do vídeo'}
              </label>
              <input
                id="lesson-video-url"
                className="input"
                value={lessonForm.video_embed_url}
                onChange={(e) => setLessonForm({ ...lessonForm, video_embed_url: e.target.value })}
                placeholder="https://www.youtube.com/watch?v=... ou link embed / Vimeo / .mp4"
              />
              <p className="mt-1 text-xs text-slate-400">
                Aceita link do YouTube (Não Listado ou público), código &lt;iframe&gt;, Vimeo ou link direto .mp4.
              </p>
              <div className="mt-3">
                {lessonForm.video_embed_url.trim() ? (
                  <VideoPlayer
                    url={lessonForm.video_embed_url}
                    title={lessonForm.title}
                    startSeconds={previewStart}
                    endSeconds={previewEnd}
                    onDuration={(d) => {
                      setLessonForm((prev) =>
                        !prev.duration_seconds || prev.duration_seconds === '0'
                          ? { ...prev, duration_seconds: String(d) }
                          : prev,
                      );
                    }}
                  />
                ) : (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-navy-950/60 px-4 py-4 text-xs text-slate-400">
                    <PlaySquare className="h-4 w-4 text-sky-400" />
                    Cole o link do vídeo acima para testar o preview antes de salvar.
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="label" htmlFor="lesson-duration">
                Duração total (em segundos){' '}
                <span className="text-xs text-sky-300">({formatSeconds(previewDur)})</span>
              </label>
              <input
                id="lesson-duration"
                type="number"
                min={0}
                className="input"
                value={lessonForm.duration_seconds}
                onChange={(e) => setLessonForm({ ...lessonForm, duration_seconds: e.target.value })}
              />
            </div>

            <div>
              <label className="label" htmlFor="lesson-material">
                Material complementar (URL opcional)
              </label>
              <input
                id="lesson-material"
                className="input"
                value={lessonForm.material_url}
                onChange={(e) => setLessonForm({ ...lessonForm, material_url: e.target.value })}
                placeholder="https://drive.google.com/..."
              />
            </div>

            <div>
              <label className="label" htmlFor="lesson-start">
                Início do trecho (opcional, em segundos){' '}
                {previewStart != null && <span className="text-xs text-sky-300">({formatSeconds(previewStart)})</span>}
              </label>
              <input
                id="lesson-start"
                type="number"
                min={0}
                className="input"
                placeholder="Ex.: 30"
                value={lessonForm.start_seconds}
                onChange={(e) => setLessonForm({ ...lessonForm, start_seconds: e.target.value })}
              />
            </div>

            <div>
              <label className="label" htmlFor="lesson-end">
                Fim do trecho (opcional, em segundos){' '}
                {previewEnd != null && <span className="text-xs text-sky-300">({formatSeconds(previewEnd)})</span>}
              </label>
              <input
                id="lesson-end"
                type="number"
                min={0}
                className="input"
                placeholder="Ex.: 630"
                value={lessonForm.end_seconds}
                onChange={(e) => setLessonForm({ ...lessonForm, end_seconds: e.target.value })}
              />
            </div>
          </div>

          {/* Vídeos adicionais da mesma aula */}
          <div className="rounded-xl border border-white/10 bg-navy-950/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="label mb-0">Vídeos adicionais desta aula (opcional)</span>
                <p className="mt-0.5 text-xs text-slate-400">
                  Adicione quantos vídeos extras quiser (ex.: Parte 2, Exercício Prático, Revisão).
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() =>
                  setLessonForm((prev) => ({
                    ...prev,
                    extra_videos: [
                      ...prev.extra_videos,
                      {
                        id: `vid-${Date.now()}-${prev.extra_videos.length + 2}`,
                        title: `Parte ${prev.extra_videos.length + 2}`,
                        url: '',
                        duration_seconds: '0',
                        start_seconds: '',
                        end_seconds: '',
                      },
                    ],
                  }))
                }
              >
                <Plus className="h-3.5 w-3.5" /> Adicionar vídeo
              </button>
            </div>

            {lessonForm.extra_videos.length > 0 && (
              <div className="mt-3 space-y-3">
                {lessonForm.extra_videos.map((ev, idx) => (
                  <div key={ev.id} className="rounded-xl border border-white/10 bg-navy-900/70 p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-sky-300">
                        Vídeo {idx + 2}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          disabled={idx === 0}
                          onClick={() =>
                            setLessonForm((prev) => {
                              const arr = [...prev.extra_videos];
                              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                              return { ...prev, extra_videos: arr };
                            })
                          }
                          title="Mover para cima"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-sm"
                          disabled={idx === lessonForm.extra_videos.length - 1}
                          onClick={() =>
                            setLessonForm((prev) => {
                              const arr = [...prev.extra_videos];
                              [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                              return { ...prev, extra_videos: arr };
                            })
                          }
                          title="Mover para baixo"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          className="btn-danger btn-sm"
                          onClick={() =>
                            setLessonForm((prev) => ({
                              ...prev,
                              extra_videos: prev.extra_videos.filter((_, i) => i !== idx),
                            }))
                          }
                          title="Remover vídeo"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label text-xs" htmlFor={`ev-title-${ev.id}`}>
                          Título do vídeo
                        </label>
                        <input
                          id={`ev-title-${ev.id}`}
                          className="input"
                          placeholder={`Ex.: Parte ${idx + 2} — Exercício prático`}
                          value={ev.title}
                          onChange={(e) =>
                            setLessonForm((prev) => ({
                              ...prev,
                              extra_videos: prev.extra_videos.map((item, i) =>
                                i === idx ? { ...item, title: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label text-xs" htmlFor={`ev-url-${ev.id}`}>
                          Link do vídeo *
                        </label>
                        <input
                          id={`ev-url-${ev.id}`}
                          className="input"
                          placeholder="https://www.youtube.com/watch?v=... ou link embed / Vimeo / .mp4"
                          value={ev.url}
                          onChange={(e) =>
                            setLessonForm((prev) => ({
                              ...prev,
                              extra_videos: prev.extra_videos.map((item, i) =>
                                i === idx ? { ...item, url: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                        <div className="mt-2.5">
                          {ev.url.trim() ? (
                            <VideoPlayer
                              url={ev.url}
                              title={ev.title.trim() || `${lessonForm.title} — Vídeo ${idx + 2}`}
                              startSeconds={parseOptionalInt(ev.start_seconds)}
                              endSeconds={parseOptionalInt(ev.end_seconds)}
                              onDuration={(d) => {
                                setLessonForm((prev) => ({
                                  ...prev,
                                  extra_videos: prev.extra_videos.map((item, i) =>
                                    i === idx && (!item.duration_seconds || item.duration_seconds === '0')
                                      ? { ...item, duration_seconds: String(d) }
                                      : item,
                                  ),
                                }));
                              }}
                            />
                          ) : (
                            <div className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 bg-navy-950/60 px-4 py-4 text-xs text-slate-400">
                              <PlaySquare className="h-4 w-4 text-sky-400" />
                              Cole o link do vídeo acima para testar o preview antes de salvar.
                            </div>
                          )}
                        </div>
                      </div>
                      <div>
                        <label className="label text-xs" htmlFor={`ev-dur-${ev.id}`}>
                          Duração (segundos){' '}
                          <span className="text-sky-300">
                            ({formatSeconds(parseOptionalInt(ev.duration_seconds) ?? 0)})
                          </span>
                        </label>
                        <input
                          id={`ev-dur-${ev.id}`}
                          type="number"
                          min={0}
                          className="input"
                          value={ev.duration_seconds}
                          onChange={(e) =>
                            setLessonForm((prev) => ({
                              ...prev,
                              extra_videos: prev.extra_videos.map((item, i) =>
                                i === idx ? { ...item, duration_seconds: e.target.value } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="label text-xs" htmlFor={`ev-start-${ev.id}`}>
                            Início (s)
                          </label>
                          <input
                            id={`ev-start-${ev.id}`}
                            type="number"
                            min={0}
                            className="input"
                            placeholder="Opcional"
                            value={ev.start_seconds}
                            onChange={(e) =>
                              setLessonForm((prev) => ({
                                ...prev,
                                extra_videos: prev.extra_videos.map((item, i) =>
                                  i === idx ? { ...item, start_seconds: e.target.value } : item,
                                ),
                              }))
                            }
                          />
                        </div>
                        <div>
                          <label className="label text-xs" htmlFor={`ev-end-${ev.id}`}>
                            Fim (s)
                          </label>
                          <input
                            id={`ev-end-${ev.id}`}
                            type="number"
                            min={0}
                            className="input"
                            placeholder="Opcional"
                            value={ev.end_seconds}
                            onChange={(e) =>
                              setLessonForm((prev) => ({
                                ...prev,
                                extra_videos: prev.extra_videos.map((item, i) =>
                                  i === idx ? { ...item, end_seconds: e.target.value } : item,
                                ),
                              }))
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Modo de liberação */}
          <div className="rounded-xl border border-white/10 bg-navy-950/50 p-4">
            <span className="label mb-2">Modo de liberação da aula</span>
            <div className="grid gap-2 sm:grid-cols-3">
              {(
                [
                  { mode: 'locked', label: 'Bloqueada (manual)', icon: Lock, desc: 'Não abre para o aluno' },
                  { mode: 'unlocked', label: 'Liberada (imediata)', icon: Unlock, desc: 'Já disponível para assistir' },
                  { mode: 'scheduled', label: 'Programada', icon: CalendarClock, desc: 'Libera automaticamente na data' },
                ] as const
              ).map((opt) => {
                const selected = lessonForm.release_mode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setLessonForm({ ...lessonForm, release_mode: opt.mode })}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300 ${
                      selected
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-sm font-semibold">
                      <opt.icon className="h-4 w-4 text-sky-300" /> {opt.label}
                    </span>
                    <span className="mt-0.5 text-xs text-slate-400">{opt.desc}</span>
                  </button>
                );
              })}
            </div>

            {lessonForm.release_mode === 'scheduled' && (
              <div className="mt-4">
                <label className="label" htmlFor="lesson-release-at">
                  Data e hora de liberação *
                </label>
                <input
                  id="lesson-release-at"
                  type="datetime-local"
                  className="input max-w-xs"
                  value={lessonForm.release_at_local}
                  onChange={(e) => setLessonForm({ ...lessonForm, release_at_local: e.target.value })}
                  required
                />
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* MODAL MATRICULAR ALUNO */}
      <Modal
        open={enrollModal}
        onClose={() => setEnrollModal(false)}
        title="Matricular aluno neste curso"
        size="lg"
        footer={
          <button type="button" className="btn-secondary" onClick={() => setEnrollModal(false)}>
            Concluir
          </button>
        }
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              className="input pl-10"
              aria-label="Buscar usuário para matricular"
              placeholder="Buscar usuário por nome, e-mail ou telefone…"
              value={enrollSearch}
              onChange={(e) => setEnrollSearch(e.target.value)}
            />
          </div>

          {availableToEnroll.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-400">
              Todos os usuários encontrados já estão matriculados neste curso.
            </p>
          ) : (
            <ul className="max-h-96 divide-y divide-white/10 overflow-y-auto">
              {availableToEnroll.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{p.full_name || 'Sem nome'}</p>
                    <p className="truncate text-xs text-slate-400">
                      {p.email} {p.phone ? `· ${p.phone}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-primary btn-sm shrink-0"
                    disabled={enrollingId === p.id}
                    onClick={() => void enrollUser(p.id)}
                  >
                    {enrollingId === p.id ? <Spinner className="h-3.5 w-3.5 text-current" /> : <UserPlus className="h-3.5 w-3.5" />}
                    Matricular
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Modal>

      {/* MODAL AJUSTAR PROGRESSO */}
      <StudentProgressModal
        open={Boolean(progressTarget)}
        onClose={() => setProgressTarget(null)}
        student={progressTarget}
        course={course}
        onChanged={() => void load()}
      />
    </div>
  );
}
