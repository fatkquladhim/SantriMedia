'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { usePathname, useRouter } from 'next/navigation'
import {
    ArrowLeft, ArrowRight, CalendarDays, Check, ClipboardList,
    MessageSquare, Moon, Play, Smartphone, Sparkles, X
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { KangAhmadMascot } from '@/components/onboarding/KangAhmadMascot'
import { useAuthStore, type UserProfile } from '@/stores/authStore'
import { apiFetch } from '@/lib/api'
import { APP_VERSION } from '@/config/appVersion'
import { cn } from '@/lib/utils'

const START_TOUR_EVENT = 'sm-start-mascot-tour'
const REPLAY_PENDING_KEY = 'sm_mascot_tour_replay_pending'
const PAGE_TIP_EVENT = 'sm-page-tip-change'

function getTourSeenKey(userId: string) {
    return `sm_kang_ahmad_tour_v2_${userId}`
}

function hasSeenTour(userId: string): boolean {
    if (typeof window === 'undefined') return true
    try {
        return localStorage.getItem(getTourSeenKey(userId)) === '1'
    } catch {
        return false
    }
}

function markTourSeen(userId: string) {
    if (typeof window === 'undefined') return
    try {
        localStorage.setItem(getTourSeenKey(userId), '1')
    } catch {}
}

export function triggerMascotTour() {
    if (typeof window === 'undefined') return
    window.dispatchEvent(new Event(START_TOUR_EVENT))
}

interface TourStep {
    id: string
    badge: string
    title: string
    body: string
    mobileBody?: string
    targets?: string[]
}

function getRoleLabel(user: UserProfile): string {
    const perms = user.dynamicPermissions || []
    if (user.baseRole === 'admin') return 'Admin'
    if (perms.includes('ketua_divisi')) return 'Ketua Divisi'
    if (perms.includes('staf_sosmed')) return 'Staf Sosmed'
    if (perms.includes('staf_kantor')) return 'Staf Kantor'
    if (perms.includes('staf_alat')) return 'Staf Alat'
    if (perms.includes('sdm')) return 'SDM'
    return 'Anggota'
}

function buildTourSteps(user: UserProfile): TourStep[] {
    const firstName = user.fullName?.trim().split(' ')[0] || 'Sobat'
    const perms = user.dynamicPermissions || []
    const isAdmin = user.baseRole === 'admin'
    const isKetua = perms.includes('ketua_divisi')
    const roleLabel = getRoleLabel(user)

    const statsBody = isAdmin || isKetua
        ? 'Kartu ringkasan ini menampilkan kondisi tim hari ini secara cepat. Ketuk salah satu kartu untuk langsung masuk ke detailnya.'
        : 'Di sini tampil ringkasan Poin, Tugas Aktif, dan Status Akun kamu. Ketuk kartu mana saja untuk langsung menuju halamannya.'

    const navBody = isKetua
        ? 'Buka Papan Tugas untuk menjadwalkan & ACC karya di ruang chat ala WA, lalu pantau jadwal sebulan penuh di Kalender Agenda.'
        : isAdmin
            ? 'Kelola tugas & diskusi revisi dari Papan Tugas, serta buat agenda kegiatan bulanan untuk seluruh anggota di Kalender Agenda.'
            : 'Mulai berkarya lewat Papan Tugas (chat revisi ala WA & setor karya Drive), lalu pantau jadwal bulanan di Kalender Agenda.'

    return [
        {
            id: 'welcome',
            badge: `Peran: ${roleLabel}`,
            title: `Assalamu'alaikum, ${firstName}!`,
            body: 'Kenalkan, aku Kang Ahmad, pemandu Santri Media. Yuk kenalan singkat dalam 20 detik supaya langsung lancar pakai semua fiturnya!',
        },
        {
            id: 'stats',
            badge: 'Ringkasan Beranda',
            title: 'Pantau Aktivitas Hari Ini',
            body: statsBody,
            targets: ['stats-grid'],
        },
        {
            id: 'work-nav',
            badge: 'Tugas & Kalender',
            title: 'Papan Tugas & Agenda Bulanan',
            body: navBody,
            mobileBody: 'Gunakan menu bawah ini untuk masuk ke Papan Tugas, Izin Malam, dan ketuk Menu Lainnya untuk Kalender Agenda, Galeri Karya, serta Profil.',
            targets: ['nav-tasks'],
        },
        {
            id: 'guide-finish',
            badge: 'Siap Berkarya!',
            title: 'Panggil Kang Ahmad Kapan Saja',
            body: 'Sip, kamu sudah siap! Kalau sewaktu-waktu butuh panduan Google Drive, aturan poin, atau mau ulangi tur ini, ketuk foto Kang Ahmad di pojok atas ya.',
            targets: ['guide-trigger'],
        },
    ]
}

interface TargetMeasurement {
    targetId: string
    top: number
    left: number
    width: number
    height: number
    vw: number
    vh: number
}

function measureVisibleTarget(targets?: string[]): TargetMeasurement | null {
    if (typeof window === 'undefined' || !targets || targets.length === 0) return null
    for (const targetId of targets) {
        const nodes = document.querySelectorAll<HTMLElement>(`[data-tour="${targetId}"]`)
        for (const el of Array.from(nodes)) {
            const rect = el.getBoundingClientRect()
            if (rect.width > 0 && rect.height > 0) {
                return {
                    targetId,
                    top: rect.top,
                    left: rect.left,
                    width: rect.width,
                    height: rect.height,
                    vw: window.innerWidth,
                    vh: window.innerHeight,
                }
            }
        }
    }
    return null
}

function computeCardStyle(target: TargetMeasurement | null): React.CSSProperties {
    if (!target) {
        return {
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
        }
    }

    const { top, left, width, height, vw, vh } = target
    const isMobile = vw < 768

    if (isMobile) {
        const centerY = top + height / 2
        if (centerY > vh * 0.52) {
            const bottomOffset = Math.min(vh - 280, Math.max(92, vh - top + 20))
            return {
                left: 16,
                right: 16,
                bottom: bottomOffset,
            }
        }
        if (top < 96) {
            return {
                left: 16,
                right: 16,
                top: Math.min(vh - 260, top + height + 36),
            }
        }
        return {
            left: 16,
            right: 16,
            bottom: 24,
        }
    }

    const cardWidth = 390
    const approxCardHeight = 270
    const gap = 22
    const topClearance = 38

    if (left < 280 && width < 280 && left + width + gap + cardWidth <= vw - 16) {
        const clampedTop = Math.max(44, Math.min(top - 12, vh - approxCardHeight - 20))
        return {
            left: left + width + gap,
            top: clampedTop,
            width: cardWidth,
        }
    }

    if (top < 110 && left + width > vw * 0.55) {
        const rightOffset = Math.max(20, vw - (left + width))
        return {
            right: Math.min(rightOffset, vw - cardWidth - 20),
            top: top + height + topClearance,
            width: cardWidth,
        }
    }

    const centeredLeft = Math.max(20, Math.min(left + width / 2 - cardWidth / 2, vw - cardWidth - 20))
    const spaceBelow = vh - (top + height)
    if (spaceBelow >= approxCardHeight + topClearance) {
        return {
            left: centeredLeft,
            top: top + height + topClearance,
            width: cardWidth,
        }
    }

    return {
        left: centeredLeft,
        top: Math.max(44, top - approxCardHeight - gap),
        width: cardWidth,
    }
}

/**
 * Tur Spotlight Maskot "Kang Ahmad" ala myIM3 (Tahap 1: 4 langkah ringkas di Beranda).
 */
export function MascotTour() {
    const { user, setUser } = useAuthStore()
    const pathname = usePathname()
    const [isOpen, setIsOpen] = useState(false)
    const [stepIndex, setStepIndex] = useState(0)
    const [target, setTarget] = useState<TargetMeasurement | null>(null)

    const steps = useMemo(() => (user ? buildTourSteps(user) : []), [user])
    const activeStep = steps[stepIndex] || null
    const userId = user?.id
    const userHasSeenTour = Boolean(user?.hasSeenTour)

    const persistTourSeen = useCallback((targetUser: UserProfile) => {
        markTourSeen(targetUser.id)
        if (!targetUser.hasSeenTour) {
            setUser({ ...targetUser, hasSeenTour: true })
            void apiFetch('/users/me', {
                method: 'PATCH',
                body: JSON.stringify({ has_seen_tour: true }),
            }).catch(() => {})
        }
    }, [setUser])

    const closeTour = useCallback(() => {
        if (user) persistTourSeen(user)
        setIsOpen(false)
        setStepIndex(0)
        setTarget(null)
    }, [user, persistTourSeen])

    const startTour = useCallback(() => {
        if (!user) return
        setStepIndex(0)
        setIsOpen(true)
    }, [user])

    useEffect(() => {
        const handleManualStart = () => startTour()
        window.addEventListener(START_TOUR_EVENT, handleManualStart)
        return () => window.removeEventListener(START_TOUR_EVENT, handleManualStart)
    }, [startTour])

    useEffect(() => {
        if (!userId || pathname !== '/dashboard') return

        let pendingReplay = false
        try {
            pendingReplay = sessionStorage.getItem(REPLAY_PENDING_KEY) === '1'
            if (pendingReplay) sessionStorage.removeItem(REPLAY_PENDING_KEY)
        } catch {}

        if (!pendingReplay && (userHasSeenTour || hasSeenTour(userId))) return

        const timer = window.setTimeout(() => {
            const latestUser = useAuthStore.getState().user
            if (latestUser) persistTourSeen(latestUser)
            setStepIndex(0)
            setIsOpen(true)
        }, pendingReplay ? 320 : 700)

        return () => window.clearTimeout(timer)
    }, [userId, userHasSeenTour, pathname, persistTourSeen])

    useEffect(() => {
        if (!isOpen || !activeStep) return

        const updateMeasurement = () => {
            setTarget(measureVisibleTarget(activeStep.targets))
        }

        const rafId = window.requestAnimationFrame(() => {
            if (activeStep.targets && activeStep.targets.length > 0) {
                for (const targetId of activeStep.targets) {
                    const el = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${targetId}"]`)).find((node) => {
                        const r = node.getBoundingClientRect()
                        return r.width > 0 && r.height > 0
                    })
                    if (el) {
                        const r = el.getBoundingClientRect()
                        const isOutOfView = r.top < 72 || r.bottom > window.innerHeight - 88
                        if (isOutOfView && targetId === 'stats-grid') {
                            el.scrollIntoView({ behavior: 'smooth', block: 'center' })
                        }
                        break
                    }
                }
            }
            updateMeasurement()
        })

        const settleTimer = window.setTimeout(updateMeasurement, 320)
        window.addEventListener('resize', updateMeasurement)
        window.addEventListener('scroll', updateMeasurement, true)

        return () => {
            window.cancelAnimationFrame(rafId)
            window.clearTimeout(settleTimer)
            window.removeEventListener('resize', updateMeasurement)
            window.removeEventListener('scroll', updateMeasurement, true)
        }
    }, [isOpen, activeStep])

    useEffect(() => {
        if (!isOpen) return
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                closeTour()
            } else if (e.key === 'ArrowRight') {
                if (stepIndex < steps.length - 1) setStepIndex((i) => i + 1)
                else closeTour()
            } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
                setStepIndex((i) => i - 1)
            }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
    }, [isOpen, stepIndex, steps.length, closeTour])

    if (!isOpen || !activeStep || typeof document === 'undefined') return null

    const pad = 8
    const isFirst = stepIndex === 0
    const isLast = stepIndex === steps.length - 1
    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768
    const bodyText = isMobileViewport && activeStep.mobileBody ? activeStep.mobileBody : activeStep.body
    const cardStyle = computeCardStyle(target)

    return createPortal(
        <div
            className="fixed inset-0 z-[70]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="kang-ahmad-tour-title"
        >
            <svg className="fixed inset-0 h-full w-full" aria-hidden="true">
                <defs>
                    <mask id="sm-spotlight-mask">
                        <rect width="100%" height="100%" fill="white" />
                        {target && (
                            <rect
                                x={Math.max(0, target.left - pad)}
                                y={Math.max(0, target.top - pad)}
                                width={target.width + pad * 2}
                                height={target.height + pad * 2}
                                rx={16}
                                fill="black"
                            />
                        )}
                    </mask>
                </defs>
                <rect
                    width="100%"
                    height="100%"
                    fill="rgba(15, 23, 42, 0.64)"
                    mask="url(#sm-spotlight-mask)"
                    onClick={closeTour}
                    className="cursor-pointer"
                />
            </svg>

            {target && (
                <div
                    aria-hidden="true"
                    className="fixed pointer-events-none rounded-2xl border-2 border-sky-400 shadow-[0_0_0_5px_rgba(14,165,233,0.28)] transition-all duration-300 ease-out"
                    style={{
                        top: Math.max(0, target.top - pad),
                        left: Math.max(0, target.left - pad),
                        width: target.width + pad * 2,
                        height: target.height + pad * 2,
                    }}
                />
            )}

            <div
                key={activeStep.id}
                style={cardStyle}
                className="fixed z-[71] mx-auto w-[calc(100vw-2rem)] max-w-[390px] animate-in fade-in zoom-in-95 duration-200"
            >
                <div className="relative rounded-2xl border border-brand-200/90 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_24px_60px_rgba(15,23,42,0.32)] p-4 sm:p-5 pt-5">
                    <div className="flex items-start gap-3.5">
                        <KangAhmadMascot size="md" waving className="-mt-9 sm:-mt-10" />

                        <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                                <Badge variant="outline" className="text-[11px] font-bold border-brand-200 bg-brand-50/70 text-brand-700 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-300">
                                    {activeStep.badge}
                                </Badge>
                                <button
                                    type="button"
                                    onClick={closeTour}
                                    aria-label="Lewati tur panduan"
                                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer -mr-2 -mt-1.5"
                                >
                                    <X size={18} aria-hidden="true" />
                                </button>
                            </div>
                            <h3
                                id="kang-ahmad-tour-title"
                                className="mt-1.5 text-base font-bold text-slate-900 dark:text-slate-100 leading-snug"
                            >
                                {activeStep.title}
                            </h3>
                        </div>
                    </div>

                    <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                        {bodyText}
                    </p>

                    <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex items-center gap-1.5" aria-label={`Langkah ${stepIndex + 1} dari ${steps.length}`}>
                            {steps.map((s, idx) => (
                                <span
                                    key={s.id}
                                    className={cn(
                                        'h-2 rounded-full transition-all duration-200',
                                        idx === stepIndex
                                            ? 'w-5 bg-brand-600 dark:bg-brand-400'
                                            : idx < stepIndex
                                                ? 'w-2 bg-brand-300 dark:bg-brand-700'
                                                : 'w-2 bg-slate-200 dark:bg-slate-700'
                                    )}
                                />
                            ))}
                            <span className="ml-1 text-xs font-semibold text-slate-400 tabular-nums">
                                {stepIndex + 1}/{steps.length}
                            </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                            {isFirst ? (
                                <Button type="button" variant="ghost" size="sm" onClick={closeTour}>
                                    Nanti Saja
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                                    className="gap-1"
                                >
                                    <ArrowLeft size={14} aria-hidden="true" />
                                    Kembali
                                </Button>
                            )}

                            {isLast ? (
                                <Button type="button" size="sm" onClick={closeTour} className="gap-1.5">
                                    <Sparkles size={14} aria-hidden="true" />
                                    Mulai Berkarya
                                </Button>
                            ) : (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
                                    className="gap-1"
                                >
                                    {isFirst ? 'Mulai Tur' : 'Lanjut'}
                                    <ArrowRight size={14} aria-hidden="true" />
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>,
        document.body
    )
}

function subscribePageTip(cb: () => void) {
    if (typeof window === 'undefined') return () => {}
    window.addEventListener(PAGE_TIP_EVENT, cb)
    window.addEventListener('storage', cb)
    return () => {
        window.removeEventListener(PAGE_TIP_EVENT, cb)
        window.removeEventListener('storage', cb)
    }
}

/**
 * Tahap 2 Tour Kontekstual (Opsi 3A): Mini-tip 1 kali dari Kang Ahmad saat pertama membuka halaman kunci.
 */
export function PageTipBanner({
    pageKey,
    title,
    message,
}: {
    pageKey: string
    title: string
    message: string
}) {
    const userId = useAuthStore((s) => s.user?.id)
    const storageKey = userId ? `sm_tip_${pageKey}_${userId}` : ''

    const dismissed = useSyncExternalStore(
        subscribePageTip,
        () => {
            if (!storageKey || typeof window === 'undefined') return true
            try {
                return localStorage.getItem(storageKey) === '1'
            } catch {
                return true
            }
        },
        () => true
    )

    if (!userId || dismissed) return null

    const handleDismiss = () => {
        try {
            localStorage.setItem(storageKey, '1')
            window.dispatchEvent(new Event(PAGE_TIP_EVENT))
        } catch {}
    }

    return (
        <aside
            aria-label={`Tips Kang Ahmad untuk ${title}`}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brand-200/80 bg-gradient-to-r from-brand-50/80 via-sky-50/40 to-white dark:border-brand-900/50 dark:from-brand-950/35 dark:via-slate-900 dark:to-slate-900 px-4 py-3 shadow-xs animate-in fade-in duration-200"
        >
            <div className="flex items-center gap-3 min-w-0">
                <KangAhmadMascot size="sm" waving className="ring-2 shrink-0" />
                <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                        Tips Kang Ahmad: {title}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {message}
                    </p>
                </div>
            </div>
            <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDismiss}
                className="shrink-0 self-end sm:self-center rounded-xl gap-1 text-xs bg-white dark:bg-slate-800"
            >
                <Check size={14} aria-hidden="true" /> Paham
            </Button>
        </aside>
    )
}

type GuideTopicId = 'tugas' | 'chat' | 'kalender' | 'izin' | 'pwa'

interface GuideTopic {
    id: GuideTopicId
    label: string
    icon: typeof ClipboardList
    summary: string
    items: { heading: string; detail: string }[]
}

const GUIDE_TOPICS: GuideTopic[] = [
    {
        id: 'tugas',
        label: 'Tugas & Poin',
        icon: ClipboardList,
        summary: 'Alur pengerjaan tugas dari antrean hingga masuk portofolio resmi.',
        items: [
            {
                heading: '1. Ambil Tugas Sesuai Jadwal',
                detail: 'Tugas dengan tanggal mulai di masa depan otomatis terkunci sampai waktunya tiba. Admin atau Ketua Divisi bisa membuka jadwal lebih awal jika mendesak.',
            },
            {
                heading: '2. Kirim Hasil Lewat Google Drive',
                detail: 'Tautkan Google Drive pribadi Anda di halaman Profil (pakai kredensial Google Cloud Console sendiri) atau langsung tempel link Google Drive karya di halaman detail tugas.',
            },
            {
                heading: '3. Rumus Poin Transparan',
                detail: 'Tugas yang disetujui (ACC) sebelum atau tepat deadline mendapat 100% poin. Jika setor melewati deadline, tetap sah namun mendapat 70% poin.',
            },
            {
                heading: '4. Otomatis Masuk Galeri & Portofolio',
                detail: 'Setelah di-ACC, karya langsung tercatat di Profil Portofolio Anda dan bisa dilihat bersama di Galeri Karya.',
            },
        ],
    },
    {
        id: 'chat',
        label: 'Chat & Revisi',
        icon: MessageSquare,
        summary: 'Komunikasi revisi satu halaman penuh layaknya WhatsApp dengan status Online.',
        items: [
            {
                heading: 'Buka Ruang Diskusi Penuh',
                detail: 'Klik judul tugas atau tombol Chat di Papan Tugas untuk membuka halaman diskusi penuh. Di atas chat terlihat status lawan bicara (Online atau Aktif X menit yang lalu).',
            },
            {
                heading: 'Kirim Screenshot Revisi',
                detail: 'Perevisi maupun anggota dapat melampirkan screenshot (atau tekan Ctrl+V di laptop). Gambar dikompresi otomatis ke WebP agar hemat kuota.',
            },
            {
                heading: 'Balas Pesan & Pembersihan Otomatis',
                detail: 'Gunakan ikon balas pada pesan tertentu agar konteks revisi jelas. Screenshot revisi dibersihkan otomatis setelah tugas ACC agar ruang penyimpanan tetap lega.',
            },
        ],
    },
    {
        id: 'kalender',
        label: 'Kalender & Sosmed',
        icon: CalendarDays,
        summary: 'Pantau seluruh agenda bulanan, kegiatan pesantren, dan jadwal publikasi media sosial.',
        items: [
            {
                heading: 'Kalender 1 Bulan dengan 5 Lapisan Warna',
                detail: 'Menu Kalender Agenda merangkum Agenda Kegiatan, Mulai Tugas, Deadline, Jadwal Tayang Sosmed, dan Izin Malam. Admin & Ketua Divisi bisa menambah agenda langsung dari tombol Tambah Agenda atau klik + di tanggal.',
            },
            {
                heading: 'Ekspor ke Google Calendar (.ics)',
                detail: 'Tekan tombol Ekspor .ics di halaman Kalender untuk mengimpor jadwal bulan berjalan langsung ke Google Calendar atau Apple Calendar di HP.',
            },
            {
                heading: 'Alur Publikasi Sosmed',
                detail: 'Staf Sosmed dan Admin dapat memilih platform (Instagram, TikTok, YouTube, Web), mengatur jadwal tayang (otomatis muncul di Kalender), serta menyalin template caption.',
            },
        ],
    },
    {
        id: 'izin',
        label: 'Izin & Inventaris',
        icon: Moon,
        summary: 'Pengajuan lembur malam dan peminjaman peralatan multimedia.',
        items: [
            {
                heading: 'Izin Malam Lembur',
                detail: 'Ajukan izin sebelum jam lembur dimulai. Jika waktu izin sudah lewat tanpa persetujuan kantor, status otomatis menjadi Kedaluwarsa agar data tetap bersih.',
            },
            {
                heading: 'Peminjaman Alat Multimedia',
                detail: 'Ajukan peminjaman di menu Inventaris Alat. Stok hanya berkurang saat disetujui Staf Alat dan kembali otomatis ketika barang dicatat sudah dikembalikan.',
            },
            {
                heading: 'Kelola Notifikasi',
                detail: 'Notifikasi lama bisa dibersihkan satuan, hanya yang sudah dibaca, atau sekaligus lewat Pengaturan lalu tab Notifikasi.',
            },
        ],
    },
    {
        id: 'pwa',
        label: 'Pasang di HP',
        icon: Smartphone,
        summary: 'Gunakan Santri Media seperti aplikasi native tanpa mengunduh file APK.',
        items: [
            {
                heading: 'Android (Google Chrome)',
                detail: 'Buka Santri Media di Chrome, klik banner Pasang Aplikasi atau ketuk ikon titik tiga di kanan atas, lalu pilih "Install app" atau "Tambahkan ke layar utama".',
            },
            {
                heading: 'iPhone & iPad (Safari)',
                detail: 'Buka lewat Safari, ketuk tombol Bagikan (ikon kotak panah ke atas), lalu pilih "Tambah ke Layar Utama" (Add to Home Screen).',
            },
            {
                heading: 'Laptop (Chrome / Edge)',
                detail: 'Klik ikon layar kecil dengan panah di sisi kanan kolom alamat browser untuk memasang pintasan desktop.',
            },
        ],
    },
]

interface QuickGuideModalProps {
    isOpen: boolean
    onClose: () => void
}

export function QuickGuideModal({ isOpen, onClose }: QuickGuideModalProps) {
    const pathname = usePathname()
    const router = useRouter()
    const [activeTopic, setActiveTopic] = useState<GuideTopicId>('tugas')

    const currentTopic = GUIDE_TOPICS.find((t) => t.id === activeTopic) || GUIDE_TOPICS[0]
    const TopicIcon = currentTopic.icon

    const handleReplayTour = () => {
        onClose()
        if (pathname === '/dashboard') {
            window.setTimeout(() => triggerMascotTour(), 160)
            return
        }
        try {
            sessionStorage.setItem(REPLAY_PENDING_KEY, '1')
        } catch {}
        router.push('/dashboard')
    }

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Panduan Kang Ahmad"
            description="Ringkasan alur kerja harian Santri Media, kapan pun dibutuhkan."
            size="lg"
            footer={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Santri Media v{APP_VERSION}
                    </span>
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleReplayTour}
                            className="gap-1.5"
                        >
                            <Play size={14} aria-hidden="true" />
                            Ulangi Tur Kang Ahmad
                        </Button>
                        <Button type="button" size="sm" onClick={onClose}>
                            Mengerti
                        </Button>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="flex items-center gap-3.5 rounded-2xl border border-brand-200/70 bg-gradient-to-r from-brand-50/80 via-sky-50/50 to-emerald-50/40 p-3.5 dark:border-brand-900/40 dark:from-brand-950/40 dark:via-slate-900 dark:to-slate-900">
                    <KangAhmadMascot size="sm" waving className="ring-2" />
                    <div className="min-w-0 flex-1">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
                            Assalamu&apos;alaikum! Aku Kang Ahmad, siap bantu kapan saja.
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            Pilih topik di bawah atau klik <strong>Ulangi Tur Kang Ahmad</strong> untuk dipandu langsung di layar.
                        </p>
                    </div>
                </div>

                <div
                    role="tablist"
                    aria-label="Topik panduan"
                    className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar"
                >
                    {GUIDE_TOPICS.map((topic) => {
                        const Icon = topic.icon
                        const selected = topic.id === activeTopic
                        return (
                            <button
                                key={topic.id}
                                type="button"
                                role="tab"
                                aria-selected={selected}
                                onClick={() => setActiveTopic(topic.id)}
                                className={cn(
                                    'flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors min-h-[40px] cursor-pointer',
                                    selected
                                        ? 'bg-brand-600 text-white shadow-xs'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                                )}
                            >
                                <Icon size={15} aria-hidden="true" />
                                {topic.label}
                            </button>
                        )
                    })}
                </div>

                <div className="rounded-xl border border-brand-100 bg-brand-50/50 px-3.5 py-2.5 dark:border-brand-900/40 dark:bg-brand-950/20 flex items-center gap-2.5">
                    <TopicIcon size={18} className="text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
                    <p className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200">
                        {currentTopic.summary}
                    </p>
                </div>

                <div className="space-y-2.5">
                    {currentTopic.items.map((item) => (
                        <div
                            key={item.heading}
                            className="rounded-xl border border-slate-200/80 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                        >
                            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                {item.heading}
                            </h4>
                            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                                {item.detail}
                            </p>
                        </div>
                    ))}
                </div>
            </div>
        </Modal>
    )
}
