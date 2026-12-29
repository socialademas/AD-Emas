/** Máscara de telefone BR: (83) 99999-9999 ou (83) 3333-4444 */
export function maskPhone(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidPhone(value: string): boolean {
  const len = value.replace(/\D/g, '').length;
  return len === 10 || len === 11;
}

export function whatsappLink(phone: string | null): string | null {
  if (!phone) return null;
  const d = phone.replace(/\D/g, '');
  if (d.length < 10) return null;
  return `https://wa.me/55${d}`;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** DD/MM às HH:MM */
export function formatReleaseDate(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return `${formatDate(iso)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** "Sáb, 03/01/2026 às 14:00" — ideal para exibir data e horário de aulas presenciais/práticas */
export function formatSessionDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const wd = WEEKDAYS_PT[d.getDay()] ?? '';
  return `${wd}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** ISO → valor para <input type="datetime-local"> (horário local) */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** valor do <input type="datetime-local"> → ISO (UTC) */
export function localInputToIso(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** 125 → "2:05"  |  3725 → "1:02:05" */
export function formatSeconds(total: number | null | undefined): string {
  const s = Math.max(0, Math.floor(total ?? 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** "1:02:05" | "2:05" | "125" → segundos. Retorna null se vazio/ inválido. */
export function parseTimeInput(value: string): number | null {
  const v = value.trim();
  if (!v) return null;
  if (/^\d+$/.test(v)) return parseInt(v, 10);
  const parts = v.split(':').map((p) => p.trim());
  if (parts.some((p) => !/^\d+$/.test(p)) || parts.length > 3) return null;
  return parts.reduce((acc, p) => acc * 60 + parseInt(p, 10), 0);
}

export function initials(name: string | null | undefined): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string | null | undefined): value is string {
  return Boolean(value && UUID_PATTERN.test(value.trim()));
}

/** Resolve caminhos locais '/assets/...' respeitando BASE_URL (ex.: '/AD-Emas/' no GitHub Pages). */
export function assetUrl(path: string | null | undefined, baseOverride?: string): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const base = baseOverride ?? import.meta.env?.BASE_URL ?? '/';
  if (path.startsWith('/') && base !== '/' && !path.startsWith(base)) {
    return `${base.replace(/\/$/, '')}${path}`;
  }
  return path;
}

/** Monta URL absoluta da rota respeitando o subdiretório do GitHub Pages. */
export function appUrl(route: string): string {
  const base = (import.meta.env?.BASE_URL || '/').replace(/\/$/, '');
  const clean = route.startsWith('/') ? route : `/${route}`;
  return `${window.location.origin}${base}${clean}`;
}

/* ------------------ Data de Nascimento e Rótulos de Perfil ------------------ */

/** Máscara de data BR: DD/MM/AAAA */
export function maskBirthDate(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** Converte "YYYY-MM-DD" para "DD/MM/AAAA" sem deslocamento de fuso horário. */
export function isoDateToBr(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/**
 * Valida data de nascimento em "DD/MM/AAAA" (ou "YYYY-MM-DD"):
 * - data real do calendário (inclui anos bissextos)
 * - ano >= 1920
 * - não pode estar no futuro
 */
export function validateBirthDate(input: string): { iso: string | null; error: string | null } {
  const v = input.trim();
  if (!v) return { iso: null, error: 'Informe sua data de nascimento.' };

  let day: number;
  let month: number;
  let year: number;

  const brMatch = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const isoMatch = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (brMatch) {
    day = Number.parseInt(brMatch[1], 10);
    month = Number.parseInt(brMatch[2], 10);
    year = Number.parseInt(brMatch[3], 10);
  } else if (isoMatch) {
    year = Number.parseInt(isoMatch[1], 10);
    month = Number.parseInt(isoMatch[2], 10);
    day = Number.parseInt(isoMatch[3], 10);
  } else {
    return { iso: null, error: 'Informe a data de nascimento completa (DD/MM/AAAA).' };
  }

  if (year < 1920) {
    return { iso: null, error: 'Informe um ano de nascimento válido (a partir de 1920).' };
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return { iso: null, error: 'Data de nascimento inválida.' };
  }

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return { iso: null, error: 'Data de nascimento inválida.' };
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (candidate.getTime() > today.getTime()) {
    return { iso: null, error: 'A data de nascimento não pode ser no futuro.' };
  }

  return { iso: `${year}-${pad(month)}-${pad(day)}`, error: null };
}

const EDU_LABELS: Record<string, string> = {
  nenhum: 'Nenhum',
  fundamental: 'Fundamental',
  medio: 'Médio',
  superior: 'Superior',
};

const COMP_LABELS: Record<string, string> = {
  nenhum: 'Nenhum',
  basico: 'Básico',
  intermediario: 'Intermediário',
  avancado: 'Avançado',
};

export function educationLevelLabel(value: string | null | undefined): string {
  return (value && EDU_LABELS[value]) || '—';
}

export function computerKnowledgeLabel(value: string | null | undefined): string {
  return (value && COMP_LABELS[value]) || '—';
}

const MODALITY_LABELS: Record<string, string> = {
  presencial: 'Presencial',
  online: 'Online',
  hibrido: 'Híbrido',
  mista: 'Mista',
};

export function studyModalityLabel(value: string | null | undefined): string {
  return (value && MODALITY_LABELS[value]) || 'Sem modalidade';
}

/** Normaliza o "Objetivo com o curso": apara espaços, limita a 300 caracteres e converte vazio em null. */
export function normalizeCourseGoal(value: string | null | undefined, max = 300): string | null {
  const trimmed = (value ?? '').trim().slice(0, max).trim();
  return trimmed.length > 0 ? trimmed : null;
}
