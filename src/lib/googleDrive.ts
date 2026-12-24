// Helper URL & pratinjau Google Drive untuk pengumpulan tugas dan portofolio santri.
import { safeExternalUrl } from './safeUrl'

export function extractGoogleDriveFileId(rawUrl?: string | null): string | null {
    const safe = safeExternalUrl(rawUrl)
    if (!safe) return null
    try {
        const parsed = new URL(safe)
        const host = parsed.hostname.toLowerCase()
        if (host !== 'drive.google.com' && host !== 'docs.google.com') return null
    } catch {
        return null
    }

    const fileMatch = safe.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i)
    if (fileMatch?.[1]) return fileMatch[1]

    const openMatch = safe.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i)
    if (openMatch?.[1]) return openMatch[1]

    const docsMatch = safe.match(/docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i)
    if (docsMatch?.[1]) return docsMatch[1]

    return null
}

export function isGoogleDriveUrl(rawUrl?: string | null): boolean {
    const safe = safeExternalUrl(rawUrl)
    if (!safe) return false
    try {
        const host = new URL(safe).hostname.toLowerCase()
        return host === 'drive.google.com' || host === 'docs.google.com'
    } catch {
        return false
    }
}

export function isDirectImageUrl(rawUrl?: string | null): boolean {
    const safe = safeExternalUrl(rawUrl)
    if (!safe) return false
    try {
        const pathname = new URL(safe).pathname
        return /\.(png|jpe?g|webp|gif)$/i.test(pathname)
    } catch {
        return false
    }
}

export function getGoogleDriveThumbnailUrl(rawUrl?: string | null, width = 800): string | null {
    const fileId = extractGoogleDriveFileId(rawUrl)
    if (!fileId) return null
    return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${width}`
}

export function getGoogleDriveEmbedUrl(rawUrl?: string | null): string | null {
    const fileId = extractGoogleDriveFileId(rawUrl)
    if (!fileId) return null
    return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`
}

export function getGoogleDriveDownloadUrl(rawUrl?: string | null): string | null {
    const safe = safeExternalUrl(rawUrl)
    if (!safe) return null
    const fileId = extractGoogleDriveFileId(safe)
    if (fileId) {
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
    }
    return safe
}
