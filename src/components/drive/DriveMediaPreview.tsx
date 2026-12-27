'use client'

import { useState } from 'react'
import { ExternalLink, FileText, Film, Image as ImageIcon, Maximize2, Play } from 'lucide-react'
import { getGoogleDriveEmbedUrl, getGoogleDriveThumbnailUrl } from '@/lib/googleDrive'
import { safeExternalUrl } from '@/lib/safeUrl'

interface DriveMediaPreviewProps {
    url?: string | null
    embedUrl?: string | null
    title: string
    mediaType?: string | null
    ctaLabel?: string
    onExpand?: () => void
    showExternalLink?: boolean
}

/**
 * Pratinjau Google Drive 16:9 presisi (anti bug iframe mengecil ke pojok kiri-atas di mobile).
 * Menampilkan poster penuh terpusat terlebih dahulu, lalu memuat iframe hanya setelah diklik
 * saat layout modal sudah 100% stabil.
 */
export function DriveMediaPreview({
    url,
    embedUrl,
    title,
    mediaType,
    ctaLabel = 'Putar / Buka Pratinjau',
    onExpand,
    showExternalLink = false,
}: DriveMediaPreviewProps) {
    const [isPlaying, setIsPlaying] = useState(false)
    const [thumbFailed, setThumbFailed] = useState(false)

    const resolvedEmbed = embedUrl || getGoogleDriveEmbedUrl(url)
    const thumbUrl = url ? getGoogleDriveThumbnailUrl(url, 1280) : null
    const externalHref = safeExternalUrl(url)

    if (!resolvedEmbed) return null

    const isDoc = String(mediaType || '').toLowerCase() === 'dokumen'
    const isVideo = String(mediaType || '').toLowerCase() === 'video'

    return (
        <div className="space-y-2 w-full">
            <div className="relative isolate aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950">
                {isPlaying ? (
                    <iframe
                        src={resolvedEmbed}
                        title={title}
                        width={1280}
                        height={720}
                        className="absolute inset-0 w-full h-full border-0 bg-slate-950"
                        referrerPolicy="no-referrer"
                        allow="autoplay; fullscreen"
                        allowFullScreen
                    />
                ) : (
                    <button
                        type="button"
                        onClick={() => setIsPlaying(true)}
                        aria-label={`${ctaLabel}: ${title}`}
                        className="group absolute inset-0 w-full h-full flex flex-col items-center justify-center p-4 text-center bg-slate-900 dark:bg-slate-950 text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                        {!thumbFailed && thumbUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={thumbUrl}
                                alt={title}
                                width={1280}
                                height={720}
                                loading="lazy"
                                decoding="async"
                                onError={() => setThumbFailed(true)}
                                className="absolute inset-0 w-full h-full object-cover object-center opacity-80 group-hover:scale-105 transition-transform duration-300"
                            />
                        )}
                        <span className="absolute inset-0 bg-slate-950/40 group-hover:bg-slate-950/30 transition-colors" aria-hidden="true" />
                        <span className="relative z-10 h-14 w-14 rounded-full bg-brand-600/95 group-hover:bg-brand-500 text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
                            {isDoc ? (
                                <FileText size={22} aria-hidden="true" />
                            ) : isVideo || !thumbUrl ? (
                                <Play size={24} className="ml-0.5 fill-current" aria-hidden="true" />
                            ) : (
                                <ImageIcon size={22} aria-hidden="true" />
                            )}
                        </span>
                        <span className="relative z-10 mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-950/80 text-[11px] font-bold tracking-wide text-white max-w-[90%] truncate">
                            {isVideo && <Film size={12} aria-hidden="true" />}
                            <span className="truncate">{ctaLabel}</span>
                        </span>
                    </button>
                )}
            </div>

            {(onExpand || (showExternalLink && externalHref)) && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                    {onExpand ? (
                        <button
                            type="button"
                            onClick={onExpand}
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                        >
                            <Maximize2 size={13} aria-hidden="true" />
                            Perbesar
                        </button>
                    ) : <span />}
                    {showExternalLink && externalHref && (
                        <a
                            href={externalHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-brand-700 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40 transition-colors"
                        >
                            Buka di Drive <ExternalLink size={12} aria-hidden="true" />
                        </a>
                    )}
                </div>
            )}
        </div>
    )
}
