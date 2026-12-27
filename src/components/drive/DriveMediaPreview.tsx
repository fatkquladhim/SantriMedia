'use client'

import { useEffect, useRef, useState } from 'react'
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
    autoPlay?: boolean
}

const VIRTUAL_DESKTOP_WIDTH = 640
const VIRTUAL_DESKTOP_HEIGHT = 360
const MOBILE_SCALE_THRESHOLD = 560

/**
 * Pratinjau Google Drive 16:9 presisi di semua ukuran layar.
 * Pada layar sempit (< 560px), iframe Drive /preview punya bug internal mengecil ke pojok kiri-atas;
 * solusi: render iframe di kanvas virtual desktop 640x360 lalu skala proporsional ke lebar kontainer.
 */
export function DriveMediaPreview({
    url,
    embedUrl,
    title,
    mediaType,
    ctaLabel = 'Putar / Buka Pratinjau',
    onExpand,
    showExternalLink = false,
    autoPlay = false,
}: DriveMediaPreviewProps) {
    const [isPlaying, setIsPlaying] = useState(autoPlay)
    const [thumbFailed, setThumbFailed] = useState(false)
    const [containerWidth, setContainerWidth] = useState(0)
    const frameBoxRef = useRef<HTMLDivElement>(null)

    const resolvedEmbed = embedUrl || getGoogleDriveEmbedUrl(url)
    const thumbUrl = url ? getGoogleDriveThumbnailUrl(url, 1280) : null
    const externalHref = safeExternalUrl(url)

    useEffect(() => {
        const el = frameBoxRef.current
        if (!el) return

        const updateWidth = () => {
            const next = Math.round(el.getBoundingClientRect().width)
            if (next > 0) setContainerWidth(next)
        }
        updateWidth()

        if (typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver((entries) => {
            const w = Math.round(entries[0]?.contentRect?.width || 0)
            if (w > 0) setContainerWidth(w)
        })
        observer.observe(el)
        return () => observer.disconnect()
    }, [resolvedEmbed])

    if (!resolvedEmbed) return null

    const isDoc = String(mediaType || '').toLowerCase() === 'dokumen'
    const isVideo = String(mediaType || '').toLowerCase() === 'video'
    const useVirtualScale = containerWidth > 0 && containerWidth < MOBILE_SCALE_THRESHOLD
    const scale = useVirtualScale ? containerWidth / VIRTUAL_DESKTOP_WIDTH : 1

    return (
        <div className="space-y-2 w-full">
            <div
                ref={frameBoxRef}
                className="relative isolate aspect-video w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-950"
            >
                {isPlaying ? (
                    <iframe
                        src={resolvedEmbed}
                        title={title}
                        referrerPolicy="no-referrer"
                        allow="autoplay; fullscreen"
                        style={
                            useVirtualScale
                                ? {
                                      width: `${VIRTUAL_DESKTOP_WIDTH}px`,
                                      height: `${VIRTUAL_DESKTOP_HEIGHT}px`,
                                      transform: `scale(${scale})`,
                                      transformOrigin: 'top left',
                                  }
                                : undefined
                        }
                        className={
                            useVirtualScale
                                ? 'absolute top-0 left-0 border-0 bg-slate-950'
                                : 'absolute inset-0 w-full h-full border-0 bg-slate-950'
                        }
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
