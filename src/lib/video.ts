export type VideoSource =
  | { kind: 'youtube'; id: string }
  | { kind: 'vimeo'; id: string; hash?: string }
  | { kind: 'native'; src: string }
  | { kind: 'iframe'; src: string }
  | { kind: 'invalid' };

const NATIVE_EXT = /\.(mp4|webm|ogg|ogv|mov|m4v)(\?.*)?$/i;

/** Aceita também o código <iframe ...> colado inteiro. */
function extractSrc(input: string): string {
  const trimmed = input.trim();
  const m = trimmed.match(/src=["']([^"']+)["']/i);
  return m ? m[1] : trimmed;
}

export function parseVideoUrl(raw: string | null | undefined): VideoSource {
  if (!raw || !raw.trim()) return { kind: 'invalid' };
  const value = extractSrc(raw);

  let url: URL;
  try {
    url = new URL(value.startsWith('//') ? `https:${value}` : value, window.location.origin);
  } catch {
    return { kind: 'invalid' };
  }

  const host = url.hostname.replace(/^www\.|^m\./, '');

  // YouTube
  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0];
    if (id) return { kind: 'youtube', id };
  }
  if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
    const v = url.searchParams.get('v');
    if (v) return { kind: 'youtube', id: v };
    const m = url.pathname.match(/\/(embed|shorts|live|v)\/([A-Za-z0-9_-]{6,})/);
    if (m) return { kind: 'youtube', id: m[2] };
  }

  // Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = url.pathname.match(/\/(?:video\/)?(\d+)(?:\/([a-z0-9]+))?/i);
    if (m) return { kind: 'vimeo', id: m[1], hash: url.searchParams.get('h') ?? m[2] ?? undefined };
  }

  // Arquivo de vídeo direto
  if (NATIVE_EXT.test(url.pathname)) return { kind: 'native', src: url.toString() };

  // Google Drive: normaliza para /preview
  if (host === 'drive.google.com') {
    const m = url.pathname.match(/\/file\/d\/([^/]+)/);
    if (m) return { kind: 'iframe', src: `https://drive.google.com/file/d/${m[1]}/preview` };
  }

  if (url.protocol === 'https:' || url.protocol === 'http:') return { kind: 'iframe', src: url.toString() };
  return { kind: 'invalid' };
}

export function youtubeThumb(id: string): string {
  return `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
}
