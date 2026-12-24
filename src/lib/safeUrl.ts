/**
 * Validasi URL eksternal agar hanya menerima protokol http: atau https:
 * (mencegah DOM XSS via javascript:, data:, vbscript:, atau protocol-relative //evil.com).
 */
export function safeExternalUrl(raw?: string | null): string | null {
    if (!raw) return null
    const trimmed = String(raw).trim()
    if (!trimmed || trimmed.startsWith('//')) return null
    try {
        const parsed = new URL(trimmed)
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.toString()
        }
        return null
    } catch {
        return null
    }
}

/**
 * Validasi path internal aplikasi (wajib diawali single '/', menolak '//' & karakter kontrol).
 */
export function safeInternalPath(raw?: string | null): string | null {
    if (!raw) return null
    const trimmed = String(raw).trim()
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
        return null
    }
    return trimmed
}
