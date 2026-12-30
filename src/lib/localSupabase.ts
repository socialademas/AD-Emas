import type { Session, User } from '@supabase/supabase-js';
import type {
  ActivityLog,
  ComputerKnowledgeLevel,
  Course,
  CourseEnrollmentStatus,
  CourseExam,
  CourseMessage,
  EducationLevel,
  Enrollment,
  ExamAttempt,
  ExamQuestion,
  Lesson,
  LessonNote,
  LessonOutline,
  LessonProgress,
  LessonVideoItem,
  Module,
  Profile,
  ReleaseMode,
  Role,
  StudyModality,
} from '../types/database';

const STORAGE_KEY = 'ad_emas_local_db_v1';
const SESSION_KEY = 'ad_emas_local_session_v1';

interface LocalAuthUser {
  id: string;
  email: string;
  password: string;
  banned: boolean;
  user_metadata: Record<string, unknown>;
  created_at: string;
}

interface LocalDatabase {
  users: LocalAuthUser[];
  profiles: Profile[];
  courses: Course[];
  modules: Module[];
  lessons: Lesson[];
  enrollments: Enrollment[];
  lesson_progress: LessonProgress[];
  lesson_notes: LessonNote[];
  course_messages: CourseMessage[];
  course_exams: CourseExam[];
  exam_questions: ExamQuestion[];
  exam_attempts: ExamAttempt[];
  activity_logs: ActivityLog[];
}

export const LOCAL_TEST_ACCOUNTS = [
  {
    label: 'Super Admin',
    email: 'admin@ademas.com',
    password: 'admin123',
    description: 'Acesso total irrestrito, incluindo Logs de atividade e privilégios',
  },
  {
    label: 'Admin',
    email: 'gerente@ademas.com',
    password: 'admin123',
    description: 'Acesso completo ao painel, exceto Logs de atividade',
  },
  {
    label: 'Editor',
    email: 'editor@ademas.com',
    password: 'editor123',
    description: 'Acesso apenas ao Dashboard e Conteúdo de Cursos (sem Alunos e Provas)',
  },
  {
    label: 'Aluno (Matriculado)',
    email: 'aluno@ademas.com',
    password: 'aluno123',
    description: 'Já matriculado no Curso de Informática',
  },
  {
    label: 'Aluna (Sem matrícula)',
    email: 'maria@ademas.com',
    password: 'aluno123',
    description: 'Conta nova aguardando liberação de matrícula pelo Admin',
  },
] as const;

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const STUDENT_ID = '00000000-0000-4000-8000-000000000002';
const UNENROLLED_ID = '00000000-0000-4000-8000-000000000003';
const MANAGER_ADMIN_ID = '00000000-0000-4000-8000-000000000004';
const EDITOR_ID = '00000000-0000-4000-8000-000000000005';
const COURSE_INFORMATICA_ID = '11111111-1111-4111-8111-111111111111';
const MOD_1_ID = '22222222-2222-4222-8222-222222222201';
const MOD_2_ID = '22222222-2222-4222-8222-222222222202';

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const isValidUuid = (v: unknown): boolean =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function createInitialSeed(): LocalDatabase {
  const now = new Date();
  const nowIso = now.toISOString();
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(19, 30, 0, 0);

  return {
    users: [
      {
        id: ADMIN_ID,
        email: 'admin@ademas.com',
        password: 'admin123',
        banned: false,
        user_metadata: { full_name: 'Super Admin AD Emas', phone: '(83) 99999-0001' },
        created_at: nowIso,
      },
      {
        id: MANAGER_ADMIN_ID,
        email: 'gerente@ademas.com',
        password: 'admin123',
        banned: false,
        user_metadata: { full_name: 'Administrador AD Emas', phone: '(83) 99999-0004' },
        created_at: nowIso,
      },
      {
        id: EDITOR_ID,
        email: 'editor@ademas.com',
        password: 'editor123',
        banned: false,
        user_metadata: { full_name: 'Editor de Conteúdo', phone: '(83) 99999-0005' },
        created_at: nowIso,
      },
      {
        id: STUDENT_ID,
        email: 'aluno@ademas.com',
        password: 'aluno123',
        banned: false,
        user_metadata: { full_name: 'João da Silva', phone: '(83) 99999-0002' },
        created_at: nowIso,
      },
      {
        id: UNENROLLED_ID,
        email: 'maria@ademas.com',
        password: 'aluno123',
        banned: false,
        user_metadata: { full_name: 'Maria Oliveira', phone: '(83) 99999-0003' },
        created_at: nowIso,
      },
    ],
    profiles: [
      {
        id: ADMIN_ID,
        full_name: 'Super Admin AD Emas',
        email: 'admin@ademas.com',
        phone: '(83) 99999-0001',
        birth_date: '1988-05-12',
        education_level: 'superior',
        computer_knowledge_level: 'avancado',
        is_church_member: true,
        role: 'super_admin',
        is_active: true,
        created_at: nowIso,
      },
      {
        id: MANAGER_ADMIN_ID,
        full_name: 'Administrador AD Emas',
        email: 'gerente@ademas.com',
        phone: '(83) 99999-0004',
        birth_date: '1990-02-14',
        education_level: 'superior',
        computer_knowledge_level: 'avancado',
        is_church_member: true,
        role: 'admin',
        is_active: true,
        created_at: nowIso,
      },
      {
        id: EDITOR_ID,
        full_name: 'Editor de Conteúdo',
        email: 'editor@ademas.com',
        phone: '(83) 99999-0005',
        birth_date: '1995-07-08',
        education_level: 'medio',
        computer_knowledge_level: 'intermediario',
        is_church_member: true,
        role: 'editor',
        is_active: true,
        created_at: nowIso,
      },
      {
        id: STUDENT_ID,
        full_name: 'João da Silva',
        email: 'aluno@ademas.com',
        phone: '(83) 99999-0002',
        birth_date: '1999-08-20',
        education_level: 'medio',
        computer_knowledge_level: 'basico',
        course_goal: 'Aprender a usar o computador para conseguir um emprego melhor.',
        is_church_member: true,
        role: 'student',
        is_active: true,
        created_at: nowIso,
      },
      {
        id: UNENROLLED_ID,
        full_name: 'Maria Oliveira',
        email: 'maria@ademas.com',
        phone: '(83) 99999-0003',
        birth_date: '2004-03-10',
        education_level: 'fundamental',
        computer_knowledge_level: 'nenhum',
        is_church_member: false,
        role: 'student',
        is_active: true,
        preferred_course_id: COURSE_INFORMATICA_ID,
        created_at: nowIso,
      },
    ],
    courses: [
      {
        id: COURSE_INFORMATICA_ID,
        title: 'Curso de Informática',
        description: 'Capacitação para a comunidade com aulas práticas.',
        instructor_name: 'Edinaldo Rodrigues',
        thumbnail_url: '/assets/banner-informatica-16x9.jpg',
        is_hidden: false,
        created_at: nowIso,
      },
    ],
    modules: [
      {
        id: MOD_1_ID,
        course_id: COURSE_INFORMATICA_ID,
        title: 'Módulo 01 — Boas-vindas e Introdução à Informática',
        description:
          'Apresentação do Curso de Informática com o instrutor Edinaldo Rodrigues, funcionamento da plataforma e primeiros passos práticos.',
        order_index: 0,
        is_hidden: false,
        created_at: nowIso,
      },
      {
        id: MOD_2_ID,
        course_id: COURSE_INFORMATICA_ID,
        title: 'Módulo 02 — Internet, Arquivos e Produtividade',
        description: 'Organização de pastas, navegação segura na internet e ferramentas essenciais do dia a dia.',
        order_index: 1,
        is_hidden: false,
        created_at: nowIso,
      },
    ],
    lessons: [
      {
        id: '33333333-3333-4333-8333-333333333301',
        module_id: MOD_1_ID,
        title: 'Aula 01 — Boas-vindas e Apresentação do Curso',
        description:
          'Aula liberada de demonstração (15 segundos). Assista pelo menos 50% (7s) para liberar o botão "Concluir aula". Você pode editar este link para qualquer vídeo do YouTube em /admin/cursos.',
        video_embed_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        material_url: 'https://www.gov.br/governodigital/pt-br',
        duration_seconds: 15,
        start_seconds: null,
        end_seconds: null,
        order_index: 0,
        release_mode: 'unlocked',
        release_at: null,
        created_at: nowIso,
      },
      {
        id: '33333333-3333-4333-8333-333333333302',
        module_id: MOD_1_ID,
        title: 'Aula 02 — Prática com Recorte e Trava de Intervalo (0:03 a 0:11)',
        description:
          'Demonstração da trava de intervalo: o vídeo inicia em 0:03 e pausa em 0:11 (tempo útil = 8s; mínimo de 4s reproduzidos para concluir). Tente arrastar fora desse trecho para testar o bloqueio.',
        video_embed_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
        material_url: null,
        duration_seconds: 15,
        start_seconds: 3,
        end_seconds: 11,
        order_index: 1,
        release_mode: 'unlocked',
        release_at: null,
        created_at: nowIso,
      },
      {
        id: '33333333-3333-4333-8333-333333333303',
        module_id: MOD_1_ID,
        title: 'Aula 03 — Conhecendo o Computador e Periféricos',
        description: 'Aula configurada como bloqueada manual (release_mode = locked). Apenas o Admin consegue abrir para revisão.',
        video_embed_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
        material_url: null,
        duration_seconds: 60,
        start_seconds: null,
        end_seconds: null,
        order_index: 2,
        release_mode: 'locked',
        release_at: null,
        created_at: nowIso,
      },
      {
        id: '33333333-3333-4333-8333-333333333304',
        module_id: MOD_1_ID,
        title: 'Aula 04 — Área de Trabalho, Janelas e Atalhos',
        description: 'Aula programada automaticamente para data futura (release_mode = scheduled).',
        video_embed_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4',
        material_url: null,
        duration_seconds: 60,
        start_seconds: null,
        end_seconds: null,
        order_index: 3,
        release_mode: 'scheduled',
        release_at: tomorrow.toISOString(),
        created_at: nowIso,
      },
      {
        id: '33333333-3333-4333-8333-333333333305',
        module_id: MOD_2_ID,
        title: 'Aula 01 — Criando Pastas e Organizando Documentos',
        description: 'Primeira aula do Módulo 02 (aguardando liberação pelo instrutor).',
        video_embed_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
        material_url: null,
        duration_seconds: 60,
        start_seconds: null,
        end_seconds: null,
        order_index: 0,
        release_mode: 'locked',
        release_at: null,
        created_at: nowIso,
      },
    ],
    enrollments: [
      {
        id: '44444444-4444-4444-8444-444444444401',
        user_id: STUDENT_ID,
        course_id: COURSE_INFORMATICA_ID,
        status: 'approved',
        requested_at: nowIso,
        reviewed_at: nowIso,
        reviewed_by: ADMIN_ID,
        rejection_reason: null,
        created_at: nowIso,
      },
      {
        id: '44444444-4444-4444-8444-444444444402',
        user_id: UNENROLLED_ID,
        course_id: COURSE_INFORMATICA_ID,
        status: 'pending',
        requested_at: nowIso,
        reviewed_at: null,
        reviewed_by: null,
        rejection_reason: null,
        created_at: nowIso,
      },
    ],
    lesson_progress: [],
    lesson_notes: [],
    course_messages: [],
    course_exams: [
      {
        id: '55555555-5555-4555-8555-555555555501',
        course_id: COURSE_INFORMATICA_ID,
        title: 'Prova Final — Curso de Informática',
        description: 'Avaliação prática sobre os conteúdos iniciais de informática. Nota mínima: 70%.',
        passing_score: 70,
        max_attempts: 3,
        require_all_lessons: false,
        is_published: true,
        created_at: nowIso,
        updated_at: nowIso,
      },
    ],
    exam_questions: [
      {
        id: '66666666-6666-4666-8666-666666666601',
        exam_id: '55555555-5555-4555-8555-555555555501',
        question_text: 'Qual atalho de teclado é usado no Windows para copiar um arquivo ou texto selecionado?',
        options: ['Ctrl + V', 'Ctrl + C', 'Ctrl + X', 'Ctrl + Z'],
        correct_option_index: 1,
        order_index: 0,
        created_at: nowIso,
      },
      {
        id: '66666666-6666-4666-8666-666666666602',
        exam_id: '55555555-5555-4555-8555-555555555501',
        question_text: 'Qual destes equipamentos é considerado um periférico de entrada de dados?',
        options: ['Monitor', 'Impressora', 'Teclado', 'Caixa de som'],
        correct_option_index: 2,
        order_index: 1,
        created_at: nowIso,
      },
    ],
    exam_attempts: [],
    activity_logs: [
      {
        id: '77777777-7777-4777-8777-777777777701',
        actor_id: ADMIN_ID,
        actor_name: 'Super Admin AD Emas',
        actor_email: 'admin@ademas.com',
        actor_role: 'super_admin',
        action: 'course.insert',
        entity_type: 'courses',
        entity_id: COURSE_INFORMATICA_ID,
        entity_label: 'Curso de Informática',
        details: { instructor_name: 'Edinaldo Rodrigues' },
        created_at: nowIso,
      },
    ],
  };
}

function readDb(): LocalDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalDatabase;
      parsed.course_exams = parsed.course_exams ?? [];
      parsed.exam_questions = parsed.exam_questions ?? [];
      parsed.exam_attempts = parsed.exam_attempts ?? [];
      parsed.activity_logs = parsed.activity_logs ?? [];
      parsed.lesson_notes = parsed.lesson_notes ?? [];
      parsed.course_messages = parsed.course_messages ?? [];
      return parsed;
    }
  } catch {
    /* recreate */
  }
  const seed = createInitialSeed();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  return seed;
}

function writeDb(db: LocalDatabase): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export function resetLocalDatabase(): void {
  const seed = createInitialSeed();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
  localStorage.removeItem(SESSION_KEY);
  notifyAuth('SIGNED_OUT', null);
}

/* -------------------------- AUTH ENGINE -------------------------- */

type AuthListener = (event: string, session: Session | null) => void;
const listeners = new Set<AuthListener>();

function buildSession(u: LocalAuthUser): Session {
  const user: User = {
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: u.created_at,
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: u.user_metadata,
    identities: [{ id: u.id, user_id: u.id, identity_id: u.id, identity_data: { email: u.email }, provider: 'email' }],
    created_at: u.created_at,
  };
  return {
    access_token: `local-token-${u.id}`,
    refresh_token: `local-refresh-${u.id}`,
    expires_in: 86400,
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    token_type: 'bearer',
    user,
  };
}

function currentUserId(): string | null {
  return localStorage.getItem(SESSION_KEY);
}

function getCurrentSession(): Session | null {
  const uid = currentUserId();
  if (!uid) return null;
  const db = readDb();
  const u = db.users.find((x) => x.id === uid);
  if (!u || u.banned) {
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
  return buildSession(u);
}

function notifyAuth(event: string, session: Session | null) {
  for (const cb of listeners) {
    try {
      cb(event, session);
    } catch (e) {
      console.error(e);
    }
  }
}

/* ----------------------- RLS / HELPERS ----------------------- */

function isLessonReleased(mode: ReleaseMode, releaseAt: string | null): boolean {
  if (mode === 'unlocked') return true;
  if (mode === 'scheduled' && releaseAt) return new Date(releaseAt).getTime() <= Date.now();
  return false;
}

function getActor(db: LocalDatabase): {
  uid: string | null;
  role: Role | null;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isStaff: boolean;
} {
  const uid = currentUserId();
  if (!uid) return { uid: null, role: null, isSuperAdmin: false, isAdmin: false, isStaff: false };
  const prof = db.profiles.find((p) => p.id === uid);
  if (!prof || !prof.is_active) return { uid, role: null, isSuperAdmin: false, isAdmin: false, isStaff: false };
  const role = prof.role;
  const isSuperAdmin = role === 'super_admin';
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isStaff = role === 'editor' || isAdmin;
  return { uid, role, isSuperAdmin, isAdmin, isStaff };
}

function recordLocalLog(
  db: LocalDatabase,
  uid: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  entityLabel: string | null,
  details: Record<string, unknown> = {},
): void {
  const actor = uid ? db.profiles.find((p) => p.id === uid) : null;
  db.activity_logs.unshift({
    id: uuid(),
    actor_id: uid,
    actor_name: actor?.full_name ?? 'Sistema',
    actor_email: actor?.email ?? null,
    actor_role: actor?.role ?? 'system',
    action,
    entity_type: entityType,
    entity_id: entityId,
    entity_label: entityLabel,
    details,
    created_at: new Date().toISOString(),
  });
}

function isEnrolledIn(db: LocalDatabase, uid: string | null, courseId: string): boolean {
  if (!uid) return false;
  return db.enrollments.some((e) => e.user_id === uid && e.course_id === courseId && (e.status ?? 'approved') === 'approved');
}

function canViewModule(db: LocalDatabase, uid: string | null, moduleId: string): boolean {
  const mod = db.modules.find((m) => m.id === moduleId);
  if (!mod || mod.is_hidden) return false;
  const course = db.courses.find((c) => c.id === mod.course_id);
  if (!course || course.is_hidden) return false;
  return isEnrolledIn(db, uid, course.id);
}

type TableName = keyof Omit<LocalDatabase, 'users'>;

function visibleRows(db: LocalDatabase, table: TableName): Record<string, unknown>[] {
  const { uid, isSuperAdmin, isAdmin, isStaff } = getActor(db);
  if (table === 'activity_logs') {
    return isSuperAdmin ? db.activity_logs.map((l) => ({ ...l })) : [];
  }
  if (table === 'lesson_notes') {
    return uid ? db.lesson_notes.filter((n) => n.user_id === uid).map((n) => ({ ...n })) : [];
  }
  if (table === 'course_messages') {
    if (!uid) return [];
    if (isAdmin) return db.course_messages.map((m) => ({ ...m }));
    return db.course_messages.filter((m) => m.student_id === uid).map((m) => ({ ...m }));
  }
  if (isAdmin) return [...(db[table] as unknown as Record<string, unknown>[])];
  if (isStaff && (table === 'courses' || table === 'modules' || table === 'lessons')) {
    return [...(db[table] as unknown as Record<string, unknown>[])];
  }

  switch (table) {
    case 'profiles':
      return uid
        ? db.profiles
            .filter((p) => p.id === uid)
            .map(({ is_church_member: _internalOnly, ...publicFields }) => ({ ...publicFields }))
        : [];
    case 'courses':
      return db.courses.filter((c) => !c.is_hidden).map((c) => ({ ...c }));
    case 'modules':
      return db.modules
        .filter((m) => {
          if (m.is_hidden) return false;
          const c = db.courses.find((x) => x.id === m.course_id);
          return Boolean(c && !c.is_hidden);
        })
        .map((m) => ({ ...m }));
    case 'enrollments':
      return uid ? db.enrollments.filter((e) => e.user_id === uid).map((e) => ({ ...e })) : [];
    case 'lessons':
      return uid
        ? db.lessons
            .filter((l) => canViewModule(db, uid, l.module_id) && isLessonReleased(l.release_mode, l.release_at))
            .map((l) => ({ ...l }))
        : [];
    case 'lesson_progress':
      return uid ? db.lesson_progress.filter((p) => p.user_id === uid).map((p) => ({ ...p })) : [];
    case 'course_exams':
      return uid
        ? db.course_exams
            .filter((e) => {
              if (!e.is_published) return false;
              const c = db.courses.find((x) => x.id === e.course_id);
              return Boolean(c && !c.is_hidden && isEnrolledIn(db, uid, c.id));
            })
            .map((e) => ({ ...e }))
        : [];
    case 'exam_questions':
      // Anti-cola: aluno nunca lê exam_questions diretamente (usa RPC get_course_exam_questions sem gabarito)
      return [];
    case 'exam_attempts':
      return uid ? db.exam_attempts.filter((a) => a.user_id === uid).map((a) => ({ ...a })) : [];
  }
}

/* ----------------------- QUERY BUILDER ----------------------- */

interface PgError {
  message: string;
  code?: string;
}

interface QueryResult<T = unknown> {
  data: T;
  error: PgError | null;
  count?: number | null;
}

type Operation = 'select' | 'insert' | 'update' | 'upsert' | 'delete';

class LocalQueryBuilder implements PromiseLike<QueryResult> {
  private table: TableName;
  private op: Operation = 'select';
  private selectCols = '*';
  private countExact = false;
  private headOnly = false;
  private payload: unknown = null;
  private onConflictCols: string[] = [];
  private filters: { type: 'eq' | 'in' | 'lt'; col: string; val: unknown }[] = [];
  private orders: { col: string; ascending: boolean }[] = [];
  private limitNum: number | null = null;
  private singleMode: 'none' | 'single' | 'maybeSingle' = 'none';
  private returnAfterWrite = false;

  constructor(table: TableName) {
    this.table = table;
  }

  select(columns = '*', opts?: { count?: 'exact'; head?: boolean }) {
    if (this.op !== 'select') {
      this.returnAfterWrite = true;
    } else {
      this.op = 'select';
    }
    this.selectCols = columns;
    if (opts?.count === 'exact') this.countExact = true;
    if (opts?.head) this.headOnly = true;
    return this;
  }

  insert(values: unknown) {
    this.op = 'insert';
    this.payload = values;
    return this;
  }

  update(values: unknown) {
    this.op = 'update';
    this.payload = values;
    return this;
  }

  upsert(values: unknown, opts?: { onConflict?: string }) {
    this.op = 'upsert';
    this.payload = values;
    this.onConflictCols = opts?.onConflict ? opts.onConflict.split(',').map((s) => s.trim()) : ['id'];
    return this;
  }

  delete() {
    this.op = 'delete';
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ type: 'eq', col, val });
    return this;
  }

  in(col: string, vals: unknown[]) {
    this.filters.push({ type: 'in', col, val: vals });
    return this;
  }

  lt(col: string, val: unknown) {
    this.filters.push({ type: 'lt', col, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending ?? true });
    return this;
  }

  limit(n: number) {
    this.limitNum = n;
    return this;
  }

  maybeSingle() {
    this.singleMode = 'maybeSingle';
    return this;
  }

  single() {
    this.singleMode = 'single';
    return this;
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve().then(() => this.execute()).then(onfulfilled, onrejected);
  }

  private matchesFilters(row: Record<string, unknown>): boolean {
    return this.filters.every((f) => {
      if (f.type === 'eq') return row[f.col] === f.val;
      if (f.type === 'in') return Array.isArray(f.val) && f.val.includes(row[f.col]);
      if (f.type === 'lt') return row[f.col] != null && String(row[f.col]) < String(f.val);
      return true;
    });
  }

  private checkUuidFilters(): PgError | null {
    for (const f of this.filters) {
      if ((f.col === 'id' || f.col.endsWith('_id')) && f.type === 'eq' && !isValidUuid(f.val)) {
        return { message: `invalid input syntax for type uuid: "${String(f.val)}"`, code: '22P02' };
      }
    }
    return null;
  }

  private project(rows: Record<string, unknown>[]): Record<string, unknown>[] {
    const cols = this.selectCols.trim();
    if (!cols || cols === '*') return rows;
    const fields = cols.split(',').map((c) => c.trim());
    return rows.map((r) => {
      const out: Record<string, unknown> = {};
      for (const f of fields) out[f] = r[f];
      return out;
    });
  }

  private finalize(rows: Record<string, unknown>[]): QueryResult {
    let list = [...rows];
    if (this.orders.length > 0) {
      list.sort((a, b) => {
        for (const o of this.orders) {
          const av = a[o.col];
          const bv = b[o.col];
          if (av === bv) continue;
          if (av == null) return 1;
          if (bv == null) return -1;
          const cmp = av < bv ? -1 : 1;
          return o.ascending ? cmp : -cmp;
        }
        return 0;
      });
    }
    const totalCount = list.length;
    if (this.limitNum != null) list = list.slice(0, this.limitNum);
    list = this.project(list);

    if (this.headOnly) {
      return { data: null, error: null, count: this.countExact ? totalCount : null };
    }
    if (this.singleMode === 'maybeSingle') {
      return { data: list[0] ?? null, error: null, count: this.countExact ? totalCount : null };
    }
    if (this.singleMode === 'single') {
      if (!list[0]) return { data: null, error: { message: 'Registro não encontrado.', code: 'PGRST116' } };
      return { data: list[0], error: null };
    }
    return { data: list, error: null, count: this.countExact ? totalCount : null };
  }

  private execute(): QueryResult {
    const uuidErr = this.checkUuidFilters();
    if (uuidErr) return { data: null, error: uuidErr };

    const db = readDb();
    const { uid, isSuperAdmin, isAdmin, isStaff } = getActor(db);

    if (this.op === 'select') {
      const rows = visibleRows(db, this.table).filter((r) => this.matchesFilters(r));
      return this.finalize(rows);
    }

    // Escrita: valida RLS e triggers
    if (this.op === 'insert') {
      return this.execInsert(db, uid, isAdmin, isStaff);
    }
    if (this.op === 'update') {
      return this.execUpdate(db, uid, isSuperAdmin, isAdmin, isStaff);
    }
    if (this.op === 'upsert') {
      return this.execUpsert(db, uid, isAdmin, isStaff);
    }
    if (this.op === 'delete') {
      return this.execDelete(db, uid, isSuperAdmin, isAdmin, isStaff);
    }
    return { data: null, error: { message: 'Operação inválida.' } };
  }

  private validateProgressWrite(
    db: LocalDatabase,
    uid: string | null,
    isAdmin: boolean,
    next: LessonProgress,
    old?: LessonProgress,
  ): PgError | null {
    if (!isAdmin) {
      if (!uid || next.user_id !== uid) return { message: 'Acesso negado ao progresso.' };
      const lesson = db.lessons.find((l) => l.id === next.lesson_id);
      if (!lesson || !canViewModule(db, uid, lesson.module_id) || !isLessonReleased(lesson.release_mode, lesson.release_at)) {
        return { message: 'Esta aula está bloqueada.' };
      }
      if (lesson.lesson_type === 'in_person') {
        if ((!old && next.completed) || (old && next.completed !== old.completed)) {
          return { message: 'Aulas presenciais só podem ter a presença alterada por um administrador.' };
        }
      }
      if (old) {
        next.watched_seconds = Math.max(next.watched_seconds, old.watched_seconds);
      }
      if (lesson.lesson_type !== 'in_person' && next.completed && !old?.completed) {
        const useful =
          lesson.start_seconds != null && lesson.end_seconds != null && lesson.end_seconds > lesson.start_seconds
            ? lesson.end_seconds - lesson.start_seconds
            : (lesson.duration_seconds || 0);
        if (next.watched_seconds < Math.floor(useful * 0.5)) {
          return { message: 'É necessário assistir pelo menos 50% da aula para concluí-la.' };
        }
      }
    }
    next.updated_at = new Date().toISOString();
    if (next.completed) {
      if (!old?.completed) next.completed_at = next.completed_at ?? new Date().toISOString();
    } else {
      next.completed_at = null;
    }
    return null;
  }

  private execInsert(db: LocalDatabase, uid: string | null, isAdmin: boolean, isStaff: boolean): QueryResult {
    const items = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Record<string, unknown>[];
    const created: Record<string, unknown>[] = [];
    const nowIso = new Date().toISOString();
    const isContentTable = this.table === 'courses' || this.table === 'modules' || this.table === 'lessons';

    if (isContentTable) {
      if (!isStaff) return { data: null, error: { message: 'Apenas editores ou administradores podem gerenciar conteúdo.' } };
    } else if (
      this.table !== 'lesson_progress' &&
      this.table !== 'lesson_notes' &&
      this.table !== 'course_messages' &&
      this.table !== 'enrollments' &&
      !isAdmin
    ) {
      return { data: null, error: { message: 'Apenas administradores podem realizar esta operação.' } };
    }

    for (const raw of items) {
      if (this.table === 'courses') {
        const row: Course = {
          id: (raw.id as string) ?? uuid(),
          title: String(raw.title ?? ''),
          description: (raw.description as string | null) ?? null,
          instructor_name: (raw.instructor_name as string | null) ?? null,
          thumbnail_url: (raw.thumbnail_url as string | null) ?? null,
          enrollment_status:
            raw.enrollment_status === 'soon' || raw.enrollment_status === 'closed'
              ? (raw.enrollment_status as CourseEnrollmentStatus)
              : 'open',
          is_hidden: Boolean(raw.is_hidden ?? false),
          created_at: nowIso,
        };
        db.courses.push(row);
        created.push({ ...row });
        recordLocalLog(db, uid, 'course.insert', 'courses', row.id, row.title, { instructor_name: row.instructor_name });
      } else if (this.table === 'modules') {
        const row: Module = {
          id: (raw.id as string) ?? uuid(),
          course_id: String(raw.course_id),
          title: String(raw.title ?? ''),
          description: (raw.description as string | null) ?? null,
          order_index: Number(raw.order_index ?? 0),
          is_hidden: Boolean(raw.is_hidden ?? false),
          created_at: nowIso,
        };
        db.modules.push(row);
        created.push({ ...row });
      } else if (this.table === 'lessons') {
        const row: Lesson = {
          id: (raw.id as string) ?? uuid(),
          module_id: String(raw.module_id),
          title: String(raw.title ?? ''),
          description: (raw.description as string | null) ?? null,
          lesson_type: raw.lesson_type === 'in_person' ? 'in_person' : 'online',
          session_at: (raw.session_at as string | null) ?? null,
          session_location: (raw.session_location as string | null) ?? null,
          video_embed_url: (raw.video_embed_url as string | null) ?? null,
          extra_videos: Array.isArray(raw.extra_videos) ? (raw.extra_videos as LessonVideoItem[]) : [],
          material_url: (raw.material_url as string | null) ?? null,
          duration_seconds: Number(raw.duration_seconds ?? 0),
          start_seconds: raw.start_seconds != null ? Number(raw.start_seconds) : null,
          end_seconds: raw.end_seconds != null ? Number(raw.end_seconds) : null,
          order_index: Number(raw.order_index ?? 0),
          release_mode: (raw.release_mode as ReleaseMode) ?? 'locked',
          release_at: (raw.release_at as string | null) ?? null,
          launched_at:
            raw.release_mode === 'scheduled'
              ? ((raw.release_at as string | null) ?? null)
              : raw.release_mode === 'unlocked'
                ? ((raw.launched_at as string | null) ?? nowIso)
                : null,
          created_at: nowIso,
        };
        db.lessons.push(row);
        created.push({ ...row });
      } else if (this.table === 'enrollments') {
        const targetUserId = String(raw.user_id);
        const targetCourseId = String(raw.course_id);
        const targetStatus = (raw.status as Enrollment['status'] | undefined) ?? (isAdmin ? 'approved' : 'pending');

        if (!isAdmin) {
          if (!uid || targetUserId !== uid) {
            return { data: null, error: { message: 'Você só pode solicitar inscrição para a sua própria conta.' } };
          }
          if (
            targetStatus !== 'pending' ||
            raw.reviewed_at != null ||
            raw.reviewed_by != null ||
            raw.rejection_reason != null
          ) {
            return {
              data: null,
              error: { message: 'Alunos só podem criar solicitações com status pendente.' },
            };
          }
          const targetCourse = db.courses.find((c) => c.id === targetCourseId);
          if (!targetCourse || targetCourse.is_hidden) {
            return { data: null, error: { message: 'Curso indisponível para solicitação.' } };
          }
          if (targetCourse.enrollment_status === 'closed') {
            return { data: null, error: { message: 'As inscrições para este curso estão encerradas.' } };
          }
          if (targetCourse.enrollment_status === 'soon') {
            return { data: null, error: { message: 'As inscrições para este curso abrirão em breve.' } };
          }
        }

        const exists = db.enrollments.some((e) => e.user_id === targetUserId && e.course_id === targetCourseId);
        if (exists) {
          return { data: null, error: { message: 'Já existe uma solicitação ou matrícula para este curso.', code: '23505' } };
        }
        const rawModality = raw.study_modality as StudyModality | null | undefined;
        const cleanModality: StudyModality | null =
          rawModality === 'presencial' || rawModality === 'online' || rawModality === 'hibrido' ? rawModality : null;
        const row: Enrollment = {
          id: uuid(),
          user_id: targetUserId,
          course_id: targetCourseId,
          status: targetStatus,
          study_modality: cleanModality,
          requested_at: (raw.requested_at as string | undefined) ?? nowIso,
          reviewed_at: (raw.reviewed_at as string | null | undefined) ?? (isAdmin && targetStatus === 'approved' ? nowIso : null),
          reviewed_by: (raw.reviewed_by as string | null | undefined) ?? (isAdmin && targetStatus === 'approved' ? uid : null),
          rejection_reason: (raw.rejection_reason as string | null | undefined) ?? null,
          created_at: nowIso,
        };
        db.enrollments.push(row);
        created.push({ ...row });
      } else if (this.table === 'lesson_progress') {
        const row: LessonProgress = {
          id: uuid(),
          user_id: String(raw.user_id),
          lesson_id: String(raw.lesson_id),
          watched_seconds: Number(raw.watched_seconds ?? 0),
          completed: Boolean(raw.completed ?? false),
          completed_at: (raw.completed_at as string | null) ?? null,
          updated_at: nowIso,
        };
        const err = this.validateProgressWrite(db, uid, isAdmin, row);
        if (err) return { data: null, error: err };
        db.lesson_progress.push(row);
        created.push({ ...row });
      } else if (this.table === 'lesson_notes') {
        const targetUid = String(raw.user_id);
        if (!uid || targetUid !== uid) {
          return { data: null, error: { message: 'Você só pode salvar anotações na sua própria conta.' } };
        }
        const row: LessonNote = {
          id: uuid(),
          user_id: targetUid,
          lesson_id: String(raw.lesson_id),
          content: String(raw.content ?? '').slice(0, 10000),
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.lesson_notes.push(row);
        created.push({ ...row });
      } else if (this.table === 'course_messages') {
        const senderRole = raw.sender_role === 'instructor' ? 'instructor' : 'student';
        const targetStudentId = String(raw.student_id);
        const targetCourseId = String(raw.course_id);
        const msgText = String(raw.message ?? '').trim();
        if (!uid) return { data: null, error: { message: 'Autenticação necessária.' } };
        if (!msgText || msgText.length > 2000) {
          return { data: null, error: { message: 'A mensagem deve ter entre 1 e 2000 caracteres.' } };
        }
        if (senderRole === 'instructor') {
          if (!isAdmin) return { data: null, error: { message: 'Apenas administradores podem responder como instrutor.' } };
        } else {
          if (targetStudentId !== uid || String(raw.sender_id) !== uid) {
            return { data: null, error: { message: 'Você só pode enviar mensagens na sua própria conversa.' } };
          }
          if (!isAdmin && !isEnrolledIn(db, uid, targetCourseId)) {
            return { data: null, error: { message: 'Você precisa estar matriculado neste curso para enviar dúvidas.' } };
          }
        }
        const row: CourseMessage = {
          id: uuid(),
          student_id: targetStudentId,
          course_id: targetCourseId,
          lesson_id: (raw.lesson_id as string | null) ?? null,
          sender_id: uid,
          sender_role: senderRole,
          message: msgText,
          read_by_student_at: senderRole === 'student' ? nowIso : null,
          read_by_admin_at: senderRole === 'instructor' ? nowIso : null,
          created_at: nowIso,
        };
        db.course_messages.push(row);
        created.push({ ...row });
      } else if (this.table === 'course_exams') {
        const exists = db.course_exams.some((e) => e.course_id === raw.course_id);
        if (exists) return { data: null, error: { message: 'Este curso já possui uma prova cadastrada.', code: '23505' } };
        const row: CourseExam = {
          id: (raw.id as string) ?? uuid(),
          course_id: String(raw.course_id),
          title: String(raw.title ?? 'Prova Final'),
          description: (raw.description as string | null) ?? null,
          passing_score: Number(raw.passing_score ?? 70),
          max_attempts: raw.max_attempts != null ? Number(raw.max_attempts) : null,
          require_all_lessons: Boolean(raw.require_all_lessons ?? false),
          is_published: Boolean(raw.is_published ?? false),
          created_at: nowIso,
          updated_at: nowIso,
        };
        db.course_exams.push(row);
        created.push({ ...row });
      } else if (this.table === 'exam_questions') {
        const row: ExamQuestion = {
          id: (raw.id as string) ?? uuid(),
          exam_id: String(raw.exam_id),
          question_text: String(raw.question_text ?? ''),
          options: Array.isArray(raw.options) ? (raw.options as string[]) : [],
          correct_option_index: Number(raw.correct_option_index ?? 0),
          order_index: Number(raw.order_index ?? 0),
          created_at: nowIso,
        };
        db.exam_questions.push(row);
        created.push({ ...row });
      }
    }

    writeDb(db);
    return this.returnAfterWrite ? this.finalize(created) : { data: created, error: null };
  }

  private execUpdate(
    db: LocalDatabase,
    uid: string | null,
    isSuperAdmin: boolean,
    isAdmin: boolean,
    isStaff: boolean,
  ): QueryResult {
    const patch = this.payload as Record<string, unknown>;
    const list = db[this.table] as unknown as Record<string, unknown>[];
    const updated: Record<string, unknown>[] = [];
    const isContentTable = this.table === 'courses' || this.table === 'modules' || this.table === 'lessons';

    for (let i = 0; i < list.length; i++) {
      const current = list[i];
      if (!this.matchesFilters(current)) continue;

      if (this.table === 'profiles') {
        if (typeof patch.course_goal === 'string' && patch.course_goal.length > 300) {
          return {
            data: null,
            error: { message: 'O objetivo com o curso deve ter no máximo 300 caracteres.', code: '23514' },
          };
        }
        if (!isAdmin) {
          if (!uid || current.id !== uid) return { data: null, error: { message: 'Acesso negado.' } };
          if (patch.role !== undefined && patch.role !== current.role) {
            return { data: null, error: { message: 'Você não tem permissão para alterar o papel (role).' } };
          }
          if (patch.is_active !== undefined && patch.is_active !== current.is_active) {
            return { data: null, error: { message: 'Você não tem permissão para alterar o status da conta.' } };
          }
          if (patch.is_church_member !== undefined && patch.is_church_member !== current.is_church_member) {
            return { data: null, error: { message: 'Você não tem permissão para alterar o campo Membro da igreja.' } };
          }
        } else if (!isSuperAdmin) {
          if (current.role === 'super_admin' && (patch.role !== undefined && patch.role !== current.role)) {
            return { data: null, error: { message: 'Apenas um Super Admin pode alterar a conta de outro Super Admin.' } };
          }
          if (patch.role === 'super_admin' && current.role !== 'super_admin') {
            return { data: null, error: { message: 'Apenas um Super Admin pode promover usuários para Super Admin.' } };
          }
        }
        const next: Record<string, unknown> = {
          ...current,
          ...patch,
          email: isAdmin ? (patch.email ?? current.email) : current.email,
        };
        list[i] = next;
        if (patch.role !== undefined && patch.role !== current.role) {
          recordLocalLog(db, uid, 'user.role_change', 'profiles', String(current.id), String(next.full_name || next.email || ''), {
            from_role: current.role,
            to_role: patch.role,
          });
        }
        if (isAdmin) {
          updated.push({ ...next });
        } else {
          const publicCopy = { ...next };
          delete publicCopy.is_church_member;
          updated.push(publicCopy);
        }
      } else if (this.table === 'lesson_progress') {
        const oldProg = current as unknown as LessonProgress;
        const nextProg: LessonProgress = { ...(oldProg as LessonProgress), ...(patch as Partial<LessonProgress>) };
        const err = this.validateProgressWrite(db, uid, isAdmin, nextProg, oldProg);
        if (err) return { data: null, error: err };
        list[i] = nextProg as unknown as Record<string, unknown>;
        updated.push({ ...(nextProg as unknown as Record<string, unknown>) });
      } else {
        if (isContentTable ? !isStaff : !isAdmin) return { data: null, error: { message: 'Acesso negado.' } };
        const next = { ...current, ...patch };
        list[i] = next;
        updated.push({ ...next });
      }
    }

    writeDb(db);
    return this.returnAfterWrite ? this.finalize(updated) : { data: updated, error: null };
  }

  private execUpsert(db: LocalDatabase, uid: string | null, isAdmin: boolean, isStaff: boolean): QueryResult {
    const items = (Array.isArray(this.payload) ? this.payload : [this.payload]) as Record<string, unknown>[];
    const list = db[this.table] as unknown as Record<string, unknown>[];
    const results: Record<string, unknown>[] = [];

    for (const raw of items) {
      const existingIdx = list.findIndex((row) => this.onConflictCols.every((c) => row[c] === raw[c]));
      if (existingIdx >= 0) {
        if (this.table === 'lesson_progress') {
          const oldProg = list[existingIdx] as unknown as LessonProgress;
          const nextProg: LessonProgress = {
            ...oldProg,
            watched_seconds: raw.watched_seconds != null ? Number(raw.watched_seconds) : oldProg.watched_seconds,
            completed: raw.completed != null ? Boolean(raw.completed) : oldProg.completed,
          };
          const err = this.validateProgressWrite(db, uid, isAdmin, nextProg, oldProg);
          if (err) return { data: null, error: err };
          list[existingIdx] = nextProg as unknown as Record<string, unknown>;
          results.push({ ...(list[existingIdx] as Record<string, unknown>) });
        } else if (this.table === 'lesson_notes') {
          const oldNote = list[existingIdx] as unknown as LessonNote;
          if (!uid || oldNote.user_id !== uid) {
            return { data: null, error: { message: 'Acesso negado às anotações de outro usuário.' } };
          }
          const nextNote: LessonNote = {
            ...oldNote,
            content: String(raw.content ?? '').slice(0, 10000),
            updated_at: new Date().toISOString(),
          };
          list[existingIdx] = nextNote as unknown as Record<string, unknown>;
          results.push({ ...(list[existingIdx] as Record<string, unknown>) });
        } else {
          if (!isAdmin) return { data: null, error: { message: 'Acesso negado.' } };
          list[existingIdx] = { ...list[existingIdx], ...raw };
          results.push({ ...list[existingIdx] });
        }
      } else {
        const sub = new LocalQueryBuilder(this.table);
        sub.insert(raw);
        sub.select();
        const res = sub.execInsert(db, uid, isAdmin, isStaff);
        if (res.error) return res;
        const arr = (res.data as Record<string, unknown>[]) ?? [];
        results.push(...arr);
        return this.returnAfterWrite ? this.finalize(results) : { data: results, error: null };
      }
    }

    writeDb(db);
    return this.returnAfterWrite ? this.finalize(results) : { data: results, error: null };
  }

  private execDelete(
    db: LocalDatabase,
    uid: string | null,
    isSuperAdmin: boolean,
    isAdmin: boolean,
    isStaff: boolean,
  ): QueryResult {
    const isContentTable = this.table === 'courses' || this.table === 'modules' || this.table === 'lessons';
    if (this.table === 'activity_logs') {
      if (!isSuperAdmin) return { data: null, error: { message: 'Apenas Super Admins podem gerenciar logs.' } };
      db.activity_logs = db.activity_logs.filter((l) => !this.matchesFilters(l as unknown as Record<string, unknown>));
      writeDb(db);
      return { data: null, error: null };
    }
    if (this.table === 'lesson_notes') {
      if (!uid) return { data: null, error: { message: 'Autenticação necessária.' } };
      db.lesson_notes = db.lesson_notes.filter(
        (n) => !(n.user_id === uid && this.matchesFilters(n as unknown as Record<string, unknown>)),
      );
      writeDb(db);
      return { data: null, error: null };
    }
    if (isContentTable ? !isStaff : !isAdmin) {
      return { data: null, error: { message: 'Acesso negado para exclusão.' } };
    }
    void uid;

    if (this.table === 'courses') {
      const toDelete = new Set(db.courses.filter((c) => this.matchesFilters(c as unknown as Record<string, unknown>)).map((c) => c.id));
      const modIds = new Set(db.modules.filter((m) => toDelete.has(m.course_id)).map((m) => m.id));
      const lesIds = new Set(db.lessons.filter((l) => modIds.has(l.module_id)).map((l) => l.id));
      db.courses = db.courses.filter((c) => !toDelete.has(c.id));
      db.modules = db.modules.filter((m) => !modIds.has(m.id));
      db.lessons = db.lessons.filter((l) => !lesIds.has(l.id));
      db.enrollments = db.enrollments.filter((e) => !toDelete.has(e.course_id));
      db.lesson_progress = db.lesson_progress.filter((p) => !lesIds.has(p.lesson_id));
      db.lesson_notes = db.lesson_notes.filter((n) => !lesIds.has(n.lesson_id));
      db.course_messages = db.course_messages.filter((m) => !toDelete.has(m.course_id));
    } else if (this.table === 'modules') {
      const modIds = new Set(db.modules.filter((m) => this.matchesFilters(m as unknown as Record<string, unknown>)).map((m) => m.id));
      const lesIds = new Set(db.lessons.filter((l) => modIds.has(l.module_id)).map((l) => l.id));
      db.modules = db.modules.filter((m) => !modIds.has(m.id));
      db.lessons = db.lessons.filter((l) => !lesIds.has(l.id));
      db.lesson_progress = db.lesson_progress.filter((p) => !lesIds.has(p.lesson_id));
    } else if (this.table === 'lessons') {
      const lesIds = new Set(db.lessons.filter((l) => this.matchesFilters(l as unknown as Record<string, unknown>)).map((l) => l.id));
      db.lessons = db.lessons.filter((l) => !lesIds.has(l.id));
      db.lesson_progress = db.lesson_progress.filter((p) => !lesIds.has(p.lesson_id));
      db.lesson_notes = db.lesson_notes.filter((n) => !lesIds.has(n.lesson_id));
    } else if (this.table === 'enrollments') {
      db.enrollments = db.enrollments.filter((e) => !this.matchesFilters(e as unknown as Record<string, unknown>));
    } else if (this.table === 'lesson_progress') {
      db.lesson_progress = db.lesson_progress.filter((p) => !this.matchesFilters(p as unknown as Record<string, unknown>));
    } else if (this.table === 'course_exams') {
      const delIds = new Set(db.course_exams.filter((e) => this.matchesFilters(e as unknown as Record<string, unknown>)).map((e) => e.id));
      db.course_exams = db.course_exams.filter((e) => !delIds.has(e.id));
      db.exam_questions = db.exam_questions.filter((q) => !delIds.has(q.exam_id));
      db.exam_attempts = db.exam_attempts.filter((a) => !delIds.has(a.exam_id));
    } else if (this.table === 'exam_questions') {
      db.exam_questions = db.exam_questions.filter((q) => !this.matchesFilters(q as unknown as Record<string, unknown>));
    } else if (this.table === 'exam_attempts') {
      db.exam_attempts = db.exam_attempts.filter((a) => !this.matchesFilters(a as unknown as Record<string, unknown>));
    }

    writeDb(db);
    return { data: null, error: null };
  }
}

/* ------------------------ CLIENT ADAPTER ------------------------ */

export function quickLocalLogin(email: string): void {
  const db = readDb();
  const u = db.users.find((x) => x.email.toLowerCase() === email.toLowerCase());
  if (!u || u.banned) return;
  localStorage.setItem(SESSION_KEY, u.id);
  notifyAuth('SIGNED_IN', buildSession(u));
}

export const localSupabaseClient = {
  auth: {
    async getSession() {
      return { data: { session: getCurrentSession() }, error: null };
    },

    onAuthStateChange(callback: AuthListener) {
      listeners.add(callback);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              listeners.delete(callback);
            },
          },
        },
      };
    },

    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const db = readDb();
      const u = db.users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!u || u.password !== password) {
        return { data: { user: null, session: null }, error: { message: 'Invalid login credentials' } };
      }
      if (u.banned) {
        return { data: { user: null, session: null }, error: { message: 'User is banned' } };
      }
      localStorage.setItem(SESSION_KEY, u.id);
      const session = buildSession(u);
      notifyAuth('SIGNED_IN', session);
      return { data: { user: session.user, session }, error: null };
    },

    async signUp({
      email,
      password,
      options,
    }: {
      email: string;
      password: string;
      options?: { data?: Record<string, unknown> };
    }) {
      const db = readDb();
      const normalized = email.trim().toLowerCase();
      if (db.users.some((x) => x.email.toLowerCase() === normalized)) {
        return { data: { user: null, session: null }, error: { message: 'User already registered' } };
      }
      if (password.length < 6) {
        return { data: { user: null, session: null }, error: { message: 'Password should be at least 6 characters' } };
      }
      const id = uuid();
      const nowIso = new Date().toISOString();
      const meta = options?.data ?? {};
      const newUser: LocalAuthUser = {
        id,
        email: normalized,
        password,
        banned: false,
        user_metadata: meta,
        created_at: nowIso,
      };
      // Trigger handle_new_user() — captura birth_date, education_level, computer_knowledge_level e força is_church_member = false
      const prefRaw = meta.preferred_course_id ? String(meta.preferred_course_id) : null;
      const validPref = prefRaw && db.courses.some((c) => c.id === prefRaw) ? prefRaw : null;
      const bdateRaw = typeof meta.birth_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(meta.birth_date) ? meta.birth_date : null;
      const validEdu: EducationLevel[] = ['nenhum', 'fundamental', 'medio', 'superior'];
      const eduRaw = validEdu.includes(meta.education_level as EducationLevel) ? (meta.education_level as EducationLevel) : null;
      const validComp: ComputerKnowledgeLevel[] = ['nenhum', 'basico', 'intermediario', 'avancado'];
      const compRaw = validComp.includes(meta.computer_knowledge_level as ComputerKnowledgeLevel)
        ? (meta.computer_knowledge_level as ComputerKnowledgeLevel)
        : null;
      const goalRaw =
        typeof meta.course_goal === 'string' && meta.course_goal.trim()
          ? meta.course_goal.trim().slice(0, 300).trim()
          : null;

      const newProfile: Profile = {
        id,
        full_name: String(meta.full_name ?? ''),
        email: normalized,
        phone: meta.phone ? String(meta.phone) : null,
        birth_date: bdateRaw,
        education_level: eduRaw,
        computer_knowledge_level: compRaw,
        course_goal: goalRaw,
        is_church_member: false,
        role: 'student',
        is_active: true,
        preferred_course_id: validPref,
        created_at: nowIso,
      };
      db.users.push(newUser);
      db.profiles.push(newProfile);
      writeDb(db);

      localStorage.setItem(SESSION_KEY, id);
      const session = buildSession(newUser);
      notifyAuth('SIGNED_IN', session);
      return { data: { user: session.user, session }, error: null };
    },

    async signOut() {
      localStorage.removeItem(SESSION_KEY);
      notifyAuth('SIGNED_OUT', null);
      return { error: null };
    },

    async resetPasswordForEmail(_email: string, _opts?: unknown) {
      return { data: {}, error: null };
    },

    async updateUser(attrs: { password?: string; data?: Record<string, unknown> }) {
      const uid = currentUserId();
      if (!uid) return { data: { user: null }, error: { message: 'Não autenticado.' } };
      const db = readDb();
      const u = db.users.find((x) => x.id === uid);
      if (!u) return { data: { user: null }, error: { message: 'Usuário não encontrado.' } };
      if (attrs.password) {
        if (attrs.password.length < 6) {
          return { data: { user: null }, error: { message: 'Password should be at least 6 characters' } };
        }
        u.password = attrs.password;
      }
      if (attrs.data) {
        u.user_metadata = { ...u.user_metadata, ...attrs.data };
      }
      writeDb(db);
      const session = buildSession(u);
      notifyAuth('USER_UPDATED', session);
      return { data: { user: session.user }, error: null };
    },
  },

  from(table: TableName) {
    return new LocalQueryBuilder(table);
  },

  async rpc(fn: string, args: Record<string, unknown> = {}) {
    const db = readDb();
    const { uid, isAdmin } = getActor(db);

    if (fn === 'mark_course_messages_read') {
      const targetStudentId = String(args.p_student_id ?? '');
      const targetCourseId = String(args.p_course_id ?? '');
      const nowIso = new Date().toISOString();
      let updated = 0;
      for (const msg of db.course_messages) {
        if (msg.student_id !== targetStudentId || msg.course_id !== targetCourseId) continue;
        if (uid && uid === targetStudentId && msg.sender_role === 'instructor' && !msg.read_by_student_at) {
          msg.read_by_student_at = nowIso;
          updated++;
        }
        if (isAdmin && msg.sender_role === 'student' && !msg.read_by_admin_at) {
          msg.read_by_admin_at = nowIso;
          updated++;
        }
      }
      if (updated > 0) writeDb(db);
      return { data: updated, error: null };
    }

    if (fn === 'get_course_lessons') {
      const courseId = String(args.p_course_id ?? '');
      if (!isValidUuid(courseId)) return { data: [], error: null };
      const course = db.courses.find((c) => c.id === courseId);
      if (!course) return { data: [], error: null };
      if (!isAdmin && (course.is_hidden || !isEnrolledIn(db, uid, courseId))) {
        return { data: [], error: null };
      }
      const mods = db.modules
        .filter((m) => m.course_id === courseId && (isAdmin || !m.is_hidden))
        .sort((a, b) => a.order_index - b.order_index);
      const modOrder = new Map(mods.map((m, idx) => [m.id, idx]));
      const outlines: LessonOutline[] = db.lessons
        .filter((l) => modOrder.has(l.module_id))
        .sort((a, b) => {
          const ma = modOrder.get(a.module_id) ?? 0;
          const mb = modOrder.get(b.module_id) ?? 0;
          return ma !== mb ? ma - mb : a.order_index - b.order_index;
        })
        .map((l) => ({
          id: l.id,
          module_id: l.module_id,
          title: l.title,
          description: l.description,
          lesson_type: l.lesson_type ?? 'online',
          session_at: l.session_at ?? null,
          session_location: l.session_location ?? null,
          duration_seconds: l.duration_seconds,
          start_seconds: l.start_seconds,
          end_seconds: l.end_seconds,
          order_index: l.order_index,
          release_mode: l.release_mode,
          release_at: l.release_at,
          launched_at:
            l.launched_at ??
            (l.release_mode === 'scheduled' ? l.release_at : l.release_mode === 'unlocked' ? (l.created_at ?? null) : null),
          is_available: isLessonReleased(l.release_mode, l.release_at),
        }));
      return { data: outlines, error: null };
    }

    if (fn === 'get_public_module_lesson_counts') {
      const courseId = String(args.p_course_id ?? '');
      if (!isValidUuid(courseId)) return { data: [], error: null };
      const course = db.courses.find((c) => c.id === courseId);
      if (!course || (!isAdmin && course.is_hidden)) return { data: [], error: null };
      const mods = db.modules.filter((m) => m.course_id === courseId && (isAdmin || !m.is_hidden));
      const counts = mods.map((m) => ({
        module_id: m.id,
        lessons_count: db.lessons.filter((l) => l.module_id === m.id).length,
      }));
      return { data: counts, error: null };
    }

    if (fn === 'admin_set_user_active') {
      if (!isAdmin) return { data: null, error: { message: 'Acesso negado.' } };
      const targetId = String(args.p_user_id ?? '');
      const active = Boolean(args.p_active);
      if (targetId === uid) return { data: null, error: { message: 'Você não pode desativar a sua própria conta.' } };
      const p = db.profiles.find((x) => x.id === targetId);
      const u = db.users.find((x) => x.id === targetId);
      if (p) p.is_active = active;
      if (u) u.banned = !active;
      writeDb(db);
      return { data: null, error: null };
    }

    if (fn === 'admin_delete_user') {
      if (!isAdmin) return { data: null, error: { message: 'Acesso negado.' } };
      const targetId = String(args.p_user_id ?? '');
      if (targetId === uid) return { data: null, error: { message: 'Você não pode excluir a sua própria conta.' } };
      db.users = db.users.filter((x) => x.id !== targetId);
      db.profiles = db.profiles.filter((x) => x.id !== targetId);
      db.enrollments = db.enrollments.filter((x) => x.user_id !== targetId);
      db.lesson_progress = db.lesson_progress.filter((x) => x.user_id !== targetId);
      writeDb(db);
      return { data: null, error: null };
    }

    if (fn === 'get_course_exam_questions') {
      const examId = String(args.p_exam_id ?? '');
      const exam = db.course_exams.find((e) => e.id === examId);
      if (!exam) return { data: [], error: null };
      const course = db.courses.find((c) => c.id === exam.course_id);
      if (!isAdmin && (!exam.is_published || !course || course.is_hidden || !isEnrolledIn(db, uid, course.id))) {
        return { data: [], error: null };
      }
      const rows = db.exam_questions
        .filter((q) => q.exam_id === examId)
        .sort((a, b) => a.order_index - b.order_index)
        .map(({ correct_option_index: _hidden, ...publicQ }) => publicQ);
      return { data: rows, error: null };
    }

    if (fn === 'submit_exam_attempt') {
      if (!uid) return { data: null, error: { message: 'Não autenticado.' } };
      const examId = String(args.p_exam_id ?? '');
      const answers = (args.p_answers ?? {}) as Record<string, unknown>;
      const exam = db.course_exams.find((e) => e.id === examId);
      if (!exam) return { data: null, error: { message: 'Prova não encontrada.' } };

      if (!isAdmin) {
        if (!exam.is_published) return { data: null, error: { message: 'Esta prova ainda não está publicada.' } };
        if (!isEnrolledIn(db, uid, exam.course_id)) {
          return { data: null, error: { message: 'Você precisa estar matriculado e aprovado neste curso para fazer a prova.' } };
        }
        if (exam.max_attempts != null) {
          const used = db.exam_attempts.filter((a) => a.exam_id === examId && a.user_id === uid).length;
          if (used >= exam.max_attempts) {
            return { data: null, error: { message: 'Você atingiu o limite máximo de tentativas para esta prova.' } };
          }
        }
        if (exam.require_all_lessons) {
          const visibleModIds = new Set(db.modules.filter((m) => m.course_id === exam.course_id && !m.is_hidden).map((m) => m.id));
          const courseLessonIds = db.lessons.filter((l) => visibleModIds.has(l.module_id)).map((l) => l.id);
          const doneIds = new Set(
            db.lesson_progress.filter((p) => p.user_id === uid && p.completed).map((p) => p.lesson_id),
          );
          const allDone = courseLessonIds.every((id) => doneIds.has(id));
          if (courseLessonIds.length > 0 && !allDone) {
            return { data: null, error: { message: 'Conclua todas as aulas do curso antes de realizar a prova.' } };
          }
        }
      }

      const qs = db.exam_questions.filter((q) => q.exam_id === examId);
      if (qs.length === 0) return { data: null, error: { message: 'Esta prova ainda não possui questões cadastradas.' } };
      let correct = 0;
      const cleanAnswers: Record<string, number> = {};
      for (const q of qs) {
        const rawSel = answers[q.id];
        if (rawSel !== undefined && rawSel !== null && Number.isInteger(Number(rawSel))) {
          const idx = Number(rawSel);
          cleanAnswers[q.id] = idx;
          if (idx === q.correct_option_index) correct++;
        }
      }
      const score = Math.round((correct * 100) / qs.length);
      const attempt: ExamAttempt = {
        id: uuid(),
        exam_id: examId,
        user_id: uid,
        answers: cleanAnswers,
        score_percent: score,
        correct_count: correct,
        total_questions: qs.length,
        passed: score >= exam.passing_score,
        submitted_at: new Date().toISOString(),
      };
      db.exam_attempts.push(attempt);
      writeDb(db);
      return { data: { ...attempt }, error: null };
    }

    if (fn === 'resubmit_enrollment_request') {
      if (!uid) return { data: null, error: { message: 'Não autenticado.' } };
      const courseId = String(args.p_course_id ?? '');
      const course = db.courses.find((c) => c.id === courseId && !c.is_hidden);
      if (!course) {
        return { data: null, error: { message: 'Este curso não está disponível para solicitação de inscrição.' } };
      }
      const row = db.enrollments.find((e) => e.user_id === uid && e.course_id === courseId && e.status === 'rejected');
      if (!row) {
        return { data: null, error: { message: 'Nenhuma solicitação recusada encontrada para reenvio.' } };
      }
      row.status = 'pending';
      row.requested_at = new Date().toISOString();
      row.reviewed_at = null;
      row.reviewed_by = null;
      row.rejection_reason = null;
      writeDb(db);
      return { data: { ...row }, error: null };
    }

    if (fn === 'log_activity') {
      if (!uid) return { data: null, error: { message: 'Não autenticado.' } };
      recordLocalLog(
        db,
        uid,
        String(args.p_action ?? 'system.event'),
        String(args.p_entity_type ?? 'system'),
        args.p_entity_id != null ? String(args.p_entity_id) : null,
        args.p_entity_label != null ? String(args.p_entity_label) : null,
        (args.p_details as Record<string, unknown>) ?? {},
      );
      writeDb(db);
      return { data: null, error: null };
    }

    if (fn === 'delete_my_account') {
      if (!uid) return { data: null, error: { message: 'Não autenticado.' } };
      const myProfile = db.profiles.find((x) => x.id === uid);
      const activeSupers = db.profiles.filter((x) => x.role === 'super_admin' && x.is_active).length;
      if (myProfile?.role === 'super_admin' && activeSupers <= 1) {
        return {
          data: null,
          error: {
            message: 'Não é possível excluir o único Super Admin ativo da plataforma. Promova outro Super Admin antes.',
          },
        };
      }
      const activeAdmins = db.profiles.filter((x) => (x.role === 'admin' || x.role === 'super_admin') && x.is_active).length;
      if ((myProfile?.role === 'admin' || myProfile?.role === 'super_admin') && activeAdmins <= 1) {
        return {
          data: null,
          error: {
            message: 'Não é possível excluir o único administrador ativo da plataforma. Promova outro administrador antes.',
          },
        };
      }
      db.users = db.users.filter((x) => x.id !== uid);
      db.profiles = db.profiles.filter((x) => x.id !== uid);
      db.enrollments = db.enrollments.filter((x) => x.user_id !== uid);
      db.lesson_progress = db.lesson_progress.filter((x) => x.user_id !== uid);
      writeDb(db);
      localStorage.removeItem(SESSION_KEY);
      notifyAuth('SIGNED_OUT', null);
      return { data: null, error: null };
    }

    return { data: null, error: { message: `RPC desconhecida: ${fn}` } };
  },

  functions: {
    async invoke(fnName: string, opts?: { body?: Record<string, unknown> }) {
      const db = readDb();
      const { isAdmin } = getActor(db);
      if (fnName === 'send-enrollment-email' || fnName === 'smart-service') {
        if (!isAdmin) return { data: null, error: { message: 'Acesso restrito a administradores.' } };
        const enrollmentId = String(opts?.body?.enrollmentId ?? '');
        const enr = db.enrollments.find((e) => e.id === enrollmentId && e.status === 'approved');
        if (!enr) return { data: { sent: false, error: 'Solicitação aprovada não encontrada.' }, error: null };
        const student = db.profiles.find((p) => p.id === enr.user_id);
        return {
          data: {
            sent: true,
            emailId: `local-${uuid()}`,
            recipient: student?.email ?? 'aluno@local',
          },
          error: null,
        };
      }
      return { data: null, error: { message: `Função desconhecida: ${fnName}` } };
    },
  },
};
