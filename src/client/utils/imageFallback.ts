// Prevención de errores 403/404 en consola para URLs firmadas expiradas (Facebook/Instagram CDN)

const failedImageUrls = new Set<string>();

/**
 * Detecta si una URL pertenece a CDN de Meta (fbcdn.net / cdninstagram.com)
 * con parámetro hexadecimal `oe=` (timestamp Unix de expiración) ya vencido.
 */
export function isExpiredSignedMetaUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (!host.includes('fbcdn.net') && !host.includes('cdninstagram.com')) {
      return false;
    }
    const oeHex = parsed.searchParams.get('oe');
    if (!oeHex) return false;
    const expiresEpochSec = parseInt(oeHex, 16);
    if (!Number.isFinite(expiresEpochSec)) return false;
    const nowEpochSec = Math.floor(Date.now() / 1000);
    return expiresEpochSec <= nowEpochSec;
  } catch {
    return false;
  }
}

/**
 * Devuelve una URL segura para usar en `<img src>` o `null` si ya expiró
 * o falló previamente, evitando peticiones 403/404 repetidas en consola.
 */
export function getSafeImageUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (failedImageUrls.has(trimmed)) return null;
  if (isExpiredSignedMetaUrl(trimmed)) {
    failedImageUrls.add(trimmed);
    return null;
  }
  return trimmed;
}

export function markImageUrlFailed(url?: string | null): void {
  if (url && typeof url === 'string') {
    failedImageUrls.add(url.trim());
  }
}
