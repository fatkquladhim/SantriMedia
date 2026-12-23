// Helper URL & pratinjau Google Drive untuk pengumpulan tugas dan portofolio santri.

export function extractGoogleDriveFileId(rawUrl?: string | null): string | null {
    if (!rawUrl) return null
    const url = rawUrl.trim()
    const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i)
    if (fileMatch?.[1]) return fileMatch[1]

    const openMatch = url.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i)
    if (openMatch?.[1]) return openMatch[1]

    const docsMatch = url.match(/docs\.google\.com\/(?:document|spreadsheets|presentation)\/d\/([a-zA-Z0-9_-]+)/i)
    if (docsMatch?.[1]) return docsMatch[1]

    return null
}

export function isGoogleDriveUrl(rawUrl?: string | null): boolean {
    if (!rawUrl) return false
    return /(?:drive|docs)\.google\.com/i.test(rawUrl)
}

export function isDirectImageUrl(rawUrl?: string | null): boolean {
    if (!rawUrl) return false
    return /\.(png|jpe?g|webp|gif)(?:\?.*)?$/i.test(rawUrl.trim())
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
    if (!rawUrl) return null
    const fileId = extractGoogleDriveFileId(rawUrl)
    if (fileId) {
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
    }
    return rawUrl.trim()
}
