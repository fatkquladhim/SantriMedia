'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import {
    BookOpen, CalendarDays, CheckCircle2, ChevronRight, ClipboardList,
    MessageSquare, Moon, Share2, Smartphone, Sparkles, X
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { useAuthStore, type UserProfile } from '@/stores/authStore'
import { APP_VERSION } from '@/config/appVersion'
import { cn } from '@/lib/utils'

const ONBOARDING_EVENT = 'sm-onboarding-visibility-change'

function getStorageKey(userId: string) {
    return `sm_onboarding_dismissed_${userId}`
}

function subscribeOnboarding(callback: () => void) {
    if (typeof window === 'undefined') return () => {}
    window.addEventListener(ONBOARDING_EVENT, callback)
    window.addEventListener('storage', callback)
    return () => {
        window.removeEventListener(ONBOARDING_EVENT, callback)
        window.removeEventListener('storage', callback)
    }
}

function setOnboardingDismissed(userId: string, dismissed: boolean) {
    if (typeof window === 'undefined') return
    try {
        if (dismissed) {
            localStorage.setItem(getStorageKey(userId), '1')
        } else {
            localStorage.removeItem(getStorageKey(userId))
        }
        window.dispatchEvent(new Event(ONBOARDING_EVENT))
    } catch {}
}

function useOnboardingDismissed(userId: string | undefined): boolean {
    return useSyncExternalStore(
        subscribeOnboarding,
        () => {
            if (!userId || typeof window === 'undefined') return true
            try {
                return localStorage.getItem(getStorageKey(userId)) === '1'
            } catch {
                return false
            }
        },
        () => true
    )
}

interface GuideStep {
    title: string
    description: string
    href: string
    done?: boolean
}

function buildRoleSteps(user: UserProfile): { roleLabel: string; steps: GuideStep[] } {
    const perms = user.dynamicPermissions || []
    const isAdmin = user.baseRole === 'admin'
    const isKetua = perms.includes('ketua_divisi')
    const isSosmed = perms.includes('staf_sosmed')
    const isKantor = perms.includes('staf_kantor')
    const isAlat = perms.includes('staf_alat')
    const isSdm = perms.includes('sdm')

    if (isAdmin) {
        return {
            roleLabel: 'Admin',
            steps: [
                {
                    title: 'Verifikasi & Akses Anggota',
                    description: 'Setujui pendaftar baru, tentukan divisi, dan kelola status aktif atau nonaktif anggota.',
                    href: '/dashboard/admin/access',
                },
                {
                    title: 'Pantau Tugas & Diskusi',
                    description: 'Klik tugas mana saja untuk membuka ruang chat penuh, review karya, atau buka jadwal lebih awal.',
                    href: '/dashboard/tasks',
                },
                {
                    title: 'Cek Kalender & Izin Global',
                    description: 'Lihat agenda 1 bulan sekaligus pantau pengajuan izin malam santri.',
                    href: '/dashboard/kalender',
                },
                {
                    title: 'Publikasi Sosmed & Alat',
                    description: 'Jadwalkan unggahan karya yang sudah ACC di menu Sosmed serta awasi stok alat.',
                    href: '/dashboard/sosmed',
                },
            ],
        }
    }

    if (isKetua) {
        return {
            roleLabel: 'Ketua Divisi',
            steps: [
                {
                    title: 'Buat & Jadwalkan Tugas',
                    description: 'Buat tugas baru untuk divisi dan atur tanggal mulai agar dikerjakan sesuai jadwal.',
                    href: '/dashboard/tasks',
                },
                {
                    title: 'Review, Chat & ACC Karya',
                    description: 'Buka halaman diskusi tugas, tempel screenshot revisi (Ctrl+V), lalu ACC jika sudah cocok.',
                    href: '/dashboard/tasks',
                },
                {
                    title: 'Pantau Kalender Bulanan',
                    description: 'Lihat seluruh jadwal mulai tugas, deadline, dan izin malam anggota dalam 1 kalender.',
                    href: '/dashboard/kalender',
                },
                {
                    title: 'Input Penilaian Anggota',
                    description: 'Berikan evaluasi berkala kepada anggota divisi melalui menu Penilaian.',
                    href: '/dashboard/grading',
                },
            ],
        }
    }

    const profileDone = Boolean(user.isProfileComplete && user.avatarUrl)

    if (isSosmed || isKantor || isAlat || isSdm) {
        const specialStep: GuideStep = isSosmed
            ? {
                title: 'Kelola Antrean Sosmed',
                description: 'Pilih platform, atur jadwal tayang ke kalender, dan salin template caption karya ACC.',
                href: '/dashboard/sosmed',
            }
            : isKantor
                ? {
                    title: 'Persetujuan Izin Malam',
                    description: 'Tinjau dan setujui pengajuan lembur malam sebelum waktu izin berakhir.',
                    href: '/dashboard/approval/izin',
                }
                : isAlat
                    ? {
                        title: 'Kelola Stok Inventaris',
                        description: 'Proses peminjaman dan pengembalian alat multimedia dengan stok tercatat otomatis.',
                        href: '/dashboard/admin/inventaris',
                    }
                    : {
                        title: 'Pantau Data SDM',
                        description: 'Lihat keaktifan anggota, sebaran divisi, dan perkembangan penilaian berkala.',
                        href: '/dashboard/sdm',
                    }

        return {
            roleLabel: 'Staf Operasional',
            steps: [
                {
                    title: 'Lengkapi Profil & Foto',
                    description: 'Pasang foto profil agar tampil rapi di tabel tim dan riwayat aktivitas.',
                    href: '/dashboard/profile',
                    done: profileDone,
                },
                specialStep,
                {
                    title: 'Cek Papan Tugas & Kalender',
                    description: 'Ikuti jadwal tugas divisi dan agenda 1 bulan ke depan dari satu tempat.',
                    href: '/dashboard/kalender',
                },
            ],
        }
    }

    return {
        roleLabel: 'Anggota',
        steps: [
            {
                title: 'Lengkapi Profil & Foto',
                description: 'Isi biodata dan unggah foto profil agar akunmu tampil rapi di tabel serta portofolio.',
                href: '/dashboard/profile',
                done: profileDone,
            },
            {
                title: 'Ambil & Kerjakan Tugas',
                description: 'Buka Papan Tugas, ambil tugas yang sudah terbuka jadwalnya, lalu setor tautan Google Drive.',
                href: '/dashboard/tasks',
            },
            {
                title: 'Chat Revisi & Kumpulkan Poin',
                description: 'Klik tugas untuk diskusi langsung ala WA. Karya ACC tepat waktu mendapat 100% poin.',
                href: '/dashboard/tasks',
            },
            {
                title: 'Cek Kalender & Izin Malam',
                description: 'Pantau agenda 1 bulan di Kalender dan ajukan izin malam bila perlu lembur di kantor.',
                href: '/dashboard/kalender',
            },
        ],
    }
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
                detail: 'Unggah file karya ke Google Drive lalu setor tautannya dari halaman detail tugas. Status otomatis berpindah ke Menunggu ACC.',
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
        summary: 'Komunikasi revisi satu halaman penuh layaknya WhatsApp.',
        items: [
            {
                heading: 'Buka Ruang Diskusi Penuh',
                detail: 'Klik judul tugas atau tombol Chat di Papan Tugas untuk membuka halaman diskusi penuh. Di HP tersedia 2 tab: Chat dan Karya & Review.',
            },
            {
                heading: 'Tempel Screenshot Langsung (Ctrl+V)',
                detail: 'Perevisi maupun anggota dapat menempel gambar screenshot langsung dari clipboard atau unggah file. Gambar dikompresi otomatis ke WebP agar hemat kuota.',
            },
            {
                heading: 'Balas Pesan & Pembersihan Otomatis',
                detail: 'Gunakan ikon balas pada pesan tertentu agar konteks revisi jelas. Screenshot revisi dibersihkan otomatis 14 hari setelah tugas ACC agar ruang penyimpanan tetap lega.',
            },
        ],
    },
    {
        id: 'kalender',
        label: 'Kalender & Sosmed',
        icon: CalendarDays,
        summary: 'Pantau seluruh agenda 1 bulan ke depan dan jadwal publikasi media sosial.',
        items: [
            {
                heading: 'Kalender 1 Bulan dengan 4 Lapisan Warna',
                detail: 'Menu Kalender Agenda merangkum tanggal Mulai Tugas, Deadline, Jadwal Tayang Sosmed, dan Izin Malam. Klik tombol filter warna untuk menyaring yang dibutuhkan.',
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
                detail: 'Buka Santri Media di Chrome, klik banner Pasang Aplikasi atau ketuk ikon titik tiga di kanan atas, lalu pilih "Install app" / "Tambahkan ke layar utama".',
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
    const { user } = useAuthStore()
    const [activeTopic, setActiveTopic] = useState<GuideTopicId>('tugas')
    const isDismissed = useOnboardingDismissed(user?.id)

    const currentTopic = GUIDE_TOPICS.find((t) => t.id === activeTopic) || GUIDE_TOPICS[0]
    const TopicIcon = currentTopic.icon

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Panduan Penggunaan Santri Media"
            description="Ringkasan alur kerja harian agar anggota dan pengurus baru langsung paham."
            size="lg"
            footer={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Santri Media v{APP_VERSION}
                    </span>
                    <div className="flex items-center gap-2">
                        {user && isDismissed && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setOnboardingDismissed(user.id, false)
                                    onClose()
                                }}
                            >
                                Tampilkan Checklist di Beranda
                            </Button>
                        )}
                        <Button type="button" size="sm" onClick={onClose}>
                            Mengerti
                        </Button>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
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

export function OnboardingChecklistCard() {
    const { user } = useAuthStore()
    const isDismissed = useOnboardingDismissed(user?.id)
    const [isGuideOpen, setIsGuideOpen] = useState(false)

    if (!user || isDismissed) return null

    const { roleLabel, steps } = buildRoleSteps(user)

    return (
        <>
            <section
                aria-label="Panduan mulai cepat"
                className="rounded-2xl border border-brand-200/80 bg-gradient-to-br from-brand-50/70 via-white to-white p-4 sm:p-5 shadow-xs dark:border-brand-900/50 dark:from-brand-950/30 dark:via-slate-900 dark:to-slate-900"
            >
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-white shrink-0">
                                <Sparkles size={15} aria-hidden="true" />
                            </span>
                            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                                Panduan Mulai Cepat
                            </h2>
                            <Badge variant="outline" className="text-[11px] border-brand-200 bg-white/80 text-brand-700 dark:border-brand-800 dark:bg-slate-800 dark:text-brand-300">
                                {roleLabel}
                            </Badge>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                            Langkah singkat untuk mulai memakai Santri Media. Panduan lengkap tetap bisa dibuka kapan saja lewat ikon <strong>?</strong> di pojok atas.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setIsGuideOpen(true)}
                            className="gap-1.5"
                        >
                            <BookOpen size={15} aria-hidden="true" />
                            Buka Panduan
                        </Button>
                        <button
                            type="button"
                            onClick={() => setOnboardingDismissed(user.id, true)}
                            aria-label="Sembunyikan panduan mulai cepat"
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                        >
                            <X size={15} aria-hidden="true" />
                            <span className="hidden sm:inline">Sembunyikan</span>
                        </button>
                    </div>
                </div>

                <div className={cn(
                    'mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2',
                    steps.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                )}>
                    {steps.map((step, index) => (
                        <Link
                            key={step.title}
                            href={step.href}
                            prefetch={true}
                            className="group flex items-start gap-3 rounded-xl border border-slate-200/80 bg-white/90 p-3.5 transition-all hover:border-brand-300 hover:shadow-xs dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-brand-700"
                        >
                            <div className={cn(
                                'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                                step.done
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                    : 'bg-brand-100 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
                            )}>
                                {step.done ? <CheckCircle2 size={14} aria-hidden="true" /> : index + 1}
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center justify-between gap-1">
                                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-brand-700 dark:group-hover:text-brand-400 transition-colors">
                                        {step.title}
                                    </p>
                                    <ChevronRight size={14} aria-hidden="true" className="shrink-0 text-slate-400 group-hover:translate-x-0.5 group-hover:text-brand-600 transition-transform" />
                                </div>
                                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                    {step.description}
                                </p>
                            </div>
                        </Link>
                    ))}
                </div>

                {user.dynamicPermissions.includes('staf_sosmed') && user.baseRole !== 'admin' && (
                    <div className="mt-3 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Share2 size={14} className="text-brand-600 shrink-0" aria-hidden="true" />
                        <span>Akses Staf Sosmed aktif: karya yang sudah ACC siap dijadwalkan di menu <strong>Publikasi Sosmed</strong>.</span>
                    </div>
                )}
            </section>

            <QuickGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
        </>
    )
}
