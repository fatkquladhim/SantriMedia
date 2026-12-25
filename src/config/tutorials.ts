import { getGoogleDriveEmbedUrl } from '@/lib/googleDrive'
import { safeExternalUrl } from '@/lib/safeUrl'

/**
 * Link video tutorial menautkan Google Drive pribadi (Opsi 8A: YouTube Unlisted atau Google Drive publik).
 * Bisa diisi lewat env NEXT_PUBLIC_DRIVE_TUTORIAL_VIDEO_URL atau langsung diganti di sini.
 */
export const GOOGLE_DRIVE_TUTORIAL_VIDEO_URL: string =
    process.env.NEXT_PUBLIC_DRIVE_TUTORIAL_VIDEO_URL
    || 'https://drive.google.com/file/d/1BgUTA_sSzIuMq_sN9tc2RLmA64-SjAvF/view?usp=sharing'

/**
 * Mengubah URL YouTube (watch / youtu.be / shorts) atau Google Drive menjadi URL embed iframe aman.
 */
export function getTutorialVideoEmbedUrl(rawUrl?: string | null): string | null {
    const safe = safeExternalUrl(rawUrl)
    if (!safe) return null

    try {
        const parsed = new URL(safe)
        const host = parsed.hostname.toLowerCase()

        if (host === 'youtu.be') {
            const id = parsed.pathname.replace(/^\/+/, '').split('/')[0]
            if (id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)) {
                return `https://www.youtube-nocookie.com/embed/${id}?rel=0`
            }
        }

        if (host === 'www.youtube.com' || host === 'youtube.com' || host === 'm.youtube.com') {
            const v = parsed.searchParams.get('v')
            if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
                return `https://www.youtube-nocookie.com/embed/${v}?rel=0`
            }
            const shortsMatch = parsed.pathname.match(/^\/(?:shorts|embed)\/([a-zA-Z0-9_-]{6,20})/)
            if (shortsMatch?.[1]) {
                return `https://www.youtube-nocookie.com/embed/${shortsMatch[1]}?rel=0`
            }
        }
    } catch {
        return null
    }

    return getGoogleDriveEmbedUrl(safe)
}
