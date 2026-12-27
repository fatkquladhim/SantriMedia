// src/components/layout/CommandPalette.tsx
'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
    Search, User, ClipboardList, Building2, Package, CalendarDays, Images, Moon,
    Compass, Clock, X, ArrowRight, CornerDownLeft
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
import { sidebarMenuConfig } from '@/config/sidebarMenu'
import { filterSidebarMenu } from '@/lib/filterSidebarMenu'
import { createPortal } from 'react-dom'
import type { ApiDataResponse, DivisionSummary } from '@/types/api'

interface SearchUserItem {
    id: string
    full_name?: string | null
    email?: string | null
    nomor_induk?: string | null
    divisi?: { nama?: string | null } | null
}

interface SearchTaskItem {
    id: string
    judul: string
    status?: string
    deadline?: string | null
    divisi?: { nama?: string | null } | null
    assigned_user?: { full_name?: string | null } | null
}

interface SearchKaryaItem {
    id: string
    judul: string
    evidence_type?: string | null
    completed_at?: string | null
    divisi?: { nama?: string | null } | null
    assigned_user?: { full_name?: string | null } | null
}

interface SearchAgendaItem {
    id: string
    judul: string
    kategori?: string | null
    mulai_at?: string | null
    lokasi?: string | null
    divisi?: { nama?: string | null } | null
}

interface SearchIzinItem {
    id: string
    tujuan?: string | null
    alasan?: string | null
    status?: string | null
    jam_keluar?: string | null
    user?: { full_name?: string | null } | null
}

interface SearchEquipmentItem {
    id: string
    nama: string
    kategori?: string | null
    lokasi_penyimpanan?: string | null
    kondisi?: string | null
    jumlah?: number | null
    jumlah_tersedia?: number | null
}

interface SearchResults {
    users: SearchUserItem[]
    tasks: SearchTaskItem[]
    karya: SearchKaryaItem[]
    agendas: SearchAgendaItem[]
    izin: SearchIzinItem[]
    divisions: DivisionSummary[]
    equipment: SearchEquipmentItem[]
}

type CategoryKey = 'all' | 'Menu' | 'Tugas' | 'Karya' | 'Agenda' | 'Inventaris' | 'Anggota' | 'Izin' | 'Divisi'

interface SearchItem {
    id: string
    group: Exclude<CategoryKey, 'all'> | 'Akses Cepat' | 'Terakhir Dicari'
    label: string
    subtitle?: string
    badge?: string
    href: string
    icon: React.ComponentType<{ size?: number; className?: string }>
    score: number
}

const RECENT_KEY = 'sm_recent_searches_v1'

const STATUS_ID: Record<string, string> = {
    todo: 'Antrean',
    in_progress: 'Dikerjakan',
    review: 'Review',
    done: 'Selesai',
    pending: 'Menunggu',
    approved: 'Disetujui',
    rejected: 'Ditolak',
}

function loadRecentSearches(): { label: string; href: string }[] {
    if (typeof window === 'undefined') return []
    try {
        const raw = localStorage.getItem(RECENT_KEY)
        const parsed = raw ? JSON.parse(raw) : []
        return Array.isArray(parsed) ? parsed.slice(0, 4) : []
    } catch {
        return []
    }
}

function saveRecentSearch(entry: { label: string; href: string }) {
    if (typeof window === 'undefined') return
    try {
        const current = loadRecentSearches().filter((r) => r.href !== entry.href || r.label !== entry.label)
        localStorage.setItem(RECENT_KEY, JSON.stringify([entry, ...current].slice(0, 4)))
    } catch {}
}

function scoreMatch(text: string, query: string): number {
    const q = query.trim().toLowerCase()
    if (!q) return 0
    const lower = text.toLowerCase()
    if (lower === q) return 100
    if (lower.startsWith(q)) return 85
    if (lower.includes(` ${q}`)) return 65
    if (lower.includes(q)) return 45
    return 0
}

function shortDate(iso?: string | null): string {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
}

function HighlightedLabel({ label, query }: { label: string; query: string }) {
    const trimmed = query.trim()
    if (!trimmed) return <span className="font-semibold text-slate-800 dark:text-slate-100">{label}</span>

    const lowerLabel = label.toLowerCase()
    const lowerQuery = trimmed.toLowerCase()
    const matchIdx = lowerLabel.indexOf(lowerQuery)

    if (matchIdx < 0) {
        return <span className="font-semibold text-slate-800 dark:text-slate-100">{label}</span>
    }

    const before = label.slice(0, matchIdx)
    const match = label.slice(matchIdx, matchIdx + trimmed.length)
    const after = label.slice(matchIdx + trimmed.length)

    return (
        <span className="font-medium text-slate-700 dark:text-slate-300">
            {before}
            <mark className="bg-brand-100 dark:bg-brand-900/60 text-brand-800 dark:text-brand-200 font-bold rounded px-0.5">
                {match}
            </mark>
            {after}
        </span>
    )
}

export function CommandPalette({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const router = useRouter()
    const { user } = useAuthStore()
    const [query, setQuery] = useState('')
    const [activeCategory, setActiveCategory] = useState<CategoryKey>('all')
    const [results, setResults] = useState<SearchResults | null>(null)
    const [isLoading, setIsLoading] = useState(false)
    const [activeIndex, setActiveIndex] = useState(0)
    const [recent] = useState<{ label: string; href: string }[]>(() => loadRecentSearches())
    const inputRef = useRef<HTMLInputElement>(null)
    const effectiveResults = query.trim().length >= 2 ? results : null

    const accessibleMenuItems = useMemo(() => {
        if (!user) return []
        return filterSidebarMenu(sidebarMenuConfig, {
            baseRole: user.baseRole,
            dynamicPermissions: user.dynamicPermissions,
        }).flatMap((group) => group.items)
    }, [user])

    const quickAccessItems = useMemo<SearchItem[]>(() => {
        return accessibleMenuItems.slice(0, 6).map((m) => ({
            id: `quick-${m.id}`,
            group: 'Akses Cepat',
            label: m.label,
            subtitle: 'Halaman cepat',
            href: m.href,
            icon: m.icon || Compass,
            score: 10,
        }))
    }, [accessibleMenuItems])

    const allSuggestions = useMemo<SearchItem[]>(() => {
        const trimmed = query.trim()
        if (!trimmed) return []

        const menuHits: SearchItem[] = accessibleMenuItems
            .map((m) => ({
                id: `menu-${m.id}`,
                group: 'Menu' as const,
                label: m.label,
                subtitle: 'Halaman navigasi',
                href: m.href,
                icon: m.icon || Compass,
                score: scoreMatch(m.label, trimmed),
            }))
            .filter((m) => m.score > 0)
            .slice(0, 4)

        const taskHits: SearchItem[] = (effectiveResults?.tasks ?? []).slice(0, 6).map((t) => {
            const parts = [
                t.divisi?.nama,
                t.assigned_user?.full_name,
                t.deadline ? `DL ${shortDate(t.deadline)}` : null,
            ].filter(Boolean)
            return {
                id: `task-${t.id}`,
                group: 'Tugas' as const,
                label: t.judul,
                subtitle: parts.join(' · ') || 'Ruang chat tugas',
                badge: t.status ? (STATUS_ID[t.status] || t.status) : undefined,
                href: `/dashboard/tasks/${t.id}`,
                icon: ClipboardList,
                score: scoreMatch(t.judul, trimmed) || 40,
            }
        })

        const karyaHits: SearchItem[] = (effectiveResults?.karya ?? []).slice(0, 5).map((k) => {
            const parts = [
                k.evidence_type,
                k.divisi?.nama,
                k.assigned_user?.full_name,
                shortDate(k.completed_at),
            ].filter(Boolean)
            return {
                id: `karya-${k.id}`,
                group: 'Karya' as const,
                label: k.judul,
                subtitle: parts.join(' · ') || 'Galeri karya ACC',
                badge: 'Karya',
                href: '/dashboard/karya',
                icon: Images,
                score: scoreMatch(k.judul, trimmed) || 40,
            }
        })

        const agendaHits: SearchItem[] = (effectiveResults?.agendas ?? []).slice(0, 5).map((a) => {
            const parts = [
                shortDate(a.mulai_at),
                a.lokasi,
                a.divisi?.nama || 'Global',
            ].filter(Boolean)
            return {
                id: `agenda-${a.id}`,
                group: 'Agenda' as const,
                label: a.judul,
                subtitle: parts.join(' · ') || 'Kalender agenda',
                badge: a.kategori || 'Agenda',
                href: '/dashboard/kalender',
                icon: CalendarDays,
                score: scoreMatch(`${a.judul} ${a.lokasi || ''}`, trimmed) || 40,
            }
        })

        const equipmentHits: SearchItem[] = (effectiveResults?.equipment ?? []).slice(0, 5).map((e) => {
            const stok = typeof e.jumlah_tersedia === 'number' ? `Siap ${e.jumlah_tersedia}/${e.jumlah ?? 1}` : null
            const parts = [e.kategori, stok, e.lokasi_penyimpanan].filter(Boolean)
            return {
                id: `alat-${e.id}`,
                group: 'Inventaris' as const,
                label: e.nama,
                subtitle: parts.join(' · ') || 'Inventaris alat',
                badge: e.kondisi && e.kondisi !== 'baik' ? e.kondisi.replace('_', ' ') : undefined,
                href: user?.baseRole === 'admin' ? '/dashboard/admin/inventaris' : '/dashboard/inventaris',
                icon: Package,
                score: scoreMatch(`${e.nama} ${e.kategori || ''} ${e.lokasi_penyimpanan || ''}`, trimmed) || 40,
            }
        })

        const userHits: SearchItem[] = (effectiveResults?.users ?? []).slice(0, 5).map((u) => {
            const name = u.full_name || 'Tanpa Nama'
            const parts = [u.nomor_induk ? `NIS ${u.nomor_induk}` : null, u.divisi?.nama, u.email].filter(Boolean)
            return {
                id: `user-${u.id}`,
                label: name,
                group: 'Anggota' as const,
                subtitle: parts.join(' · ') || 'Anggota aktif',
                href: user?.baseRole === 'admin' ? '/dashboard/admin/access' : `/portfolio/${u.nomor_induk || u.id}`,
                icon: User,
                score: scoreMatch(`${name} ${u.nomor_induk || ''}`, trimmed) || 40,
            }
        })

        const izinHits: SearchItem[] = (effectiveResults?.izin ?? []).slice(0, 5).map((i) => {
            const parts = [i.user?.full_name, i.alasan, shortDate(i.jam_keluar)].filter(Boolean)
            return {
                id: `izin-${i.id}`,
                label: i.tujuan || 'Izin Malam',
                group: 'Izin' as const,
                subtitle: parts.join(' · ') || 'Pengajuan izin malam',
                badge: i.status ? (STATUS_ID[i.status] || i.status) : undefined,
                href: user?.baseRole === 'admin' ? '/dashboard/admin/izin' : '/dashboard/izin',
                icon: Moon,
                score: scoreMatch(`${i.tujuan || ''} ${i.alasan || ''}`, trimmed) || 40,
            }
        })

        const divisionHits: SearchItem[] = (effectiveResults?.divisions ?? []).slice(0, 3).map((d) => ({
            id: `divisi-${d.id}`,
            group: 'Divisi' as const,
            label: d.nama,
            subtitle: 'Struktur divisi multimedia',
            href: '/dashboard/admin/divisi',
            icon: Building2,
            score: scoreMatch(d.nama, trimmed) || 40,
        }))

        return [...menuHits, ...taskHits, ...karyaHits, ...agendaHits, ...equipmentHits, ...userHits, ...izinHits, ...divisionHits]
    }, [query, accessibleMenuItems, effectiveResults, user?.baseRole])

    const categoryCounts = useMemo(() => {
        const counts = new Map<CategoryKey, number>()
        counts.set('all', allSuggestions.length)
        for (const item of allSuggestions) {
            if (item.group !== 'Akses Cepat' && item.group !== 'Terakhir Dicari') {
                counts.set(item.group, (counts.get(item.group) || 0) + 1)
            }
        }
        return counts
    }, [allSuggestions])

    const visibleItems = useMemo<SearchItem[]>(() => {
        if (query.trim().length > 0) {
            if (activeCategory === 'all') return allSuggestions
            return allSuggestions.filter((item) => item.group === activeCategory)
        }
        const recentItems: SearchItem[] = recent.map((r, idx) => ({
            id: `recent-${idx}`,
            group: 'Terakhir Dicari',
            label: r.label,
            subtitle: 'Pencarian terakhir',
            href: r.href,
            icon: Clock,
            score: 0,
        }))
        return [...recentItems, ...quickAccessItems]
    }, [query, activeCategory, allSuggestions, recent, quickAccessItems])

    const groupedItems = useMemo(() => {
        const groups: { name: string; items: (SearchItem & { flatIndex: number })[] }[] = []
        const byName = new Map<string, (SearchItem & { flatIndex: number })[]>()
        visibleItems.forEach((item, flatIndex) => {
            let bucket = byName.get(item.group)
            if (!bucket) {
                bucket = []
                byName.set(item.group, bucket)
                groups.push({ name: item.group, items: bucket })
            }
            bucket.push({ ...item, flatIndex })
        })
        return groups
    }, [visibleItems])

    const handleSelect = useCallback((label: string, href: string) => {
        saveRecentSearch({ label, href })
        router.push(href)
        onClose()
    }, [router, onClose])

    useEffect(() => {
        if (!isOpen) return
        const t = setTimeout(() => inputRef.current?.focus(), 40)
        return () => clearTimeout(t)
    }, [isOpen])

    useEffect(() => {
        const trimmed = query.trim()
        if (trimmed.length < 2) return
        const controller = new AbortController()
        const timer = setTimeout(async () => {
            setIsLoading(true)
            try {
                const res = await apiFetch<ApiDataResponse<SearchResults>>(
                    `/search/global?q=${encodeURIComponent(trimmed)}`,
                    { signal: controller.signal }
                )
                setResults(res.data)
                setActiveIndex(0)
            } catch (err: unknown) {
                if (!(err instanceof Error) || err.name !== 'AbortError') setResults(null)
            } finally {
                setIsLoading(false)
            }
        }, 200)

        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [query])

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { onClose(); return }
            if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIndex((prev) => (visibleItems.length === 0 ? -1 : (prev + 1) % visibleItems.length))
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIndex((prev) => (visibleItems.length === 0 ? -1 : (prev - 1 + visibleItems.length) % visibleItems.length))
            }
            if (e.key === 'Enter' && activeIndex >= 0 && visibleItems[activeIndex]) {
                e.preventDefault()
                handleSelect(visibleItems[activeIndex].label, visibleItems[activeIndex].href)
            }
        }
        if (isOpen) window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isOpen, onClose, activeIndex, visibleItems, handleSelect])

    if (!isOpen) return null

    const availableTabs: CategoryKey[] = (['all', 'Tugas', 'Karya', 'Agenda', 'Inventaris', 'Anggota', 'Izin', 'Menu', 'Divisi'] as CategoryKey[])
        .filter((k) => k === 'all' || (categoryCounts.get(k) || 0) > 0)

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[6vh] sm:pt-[11vh] px-3 sm:px-4">
            <div
                className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150"
                onClick={onClose}
                aria-hidden="true"
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-label="Pencarian cepat"
                className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-[0_24px_64px_rgba(2,6,23,0.35)] overflow-hidden animate-in fade-in duration-150"
            >
                <div className="flex items-center gap-2.5 px-4 sm:px-5 h-14 border-b border-slate-100 dark:border-slate-800">
                    <Search className="text-brand-600 dark:text-brand-400 shrink-0" size={19} aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        aria-label="Cari tugas, karya, agenda, alat, NIS, atau izin"
                        placeholder="Cari tugas, karya, agenda, alat, NIS..."
                        className="w-full bg-transparent border-none outline-none text-[16px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setActiveCategory('all'); setActiveIndex(0) }}
                    />
                    {query ? (
                        <button
                            type="button"
                            onClick={() => { setQuery(''); setActiveCategory('all'); inputRef.current?.focus() }}
                            aria-label="Bersihkan kata kunci"
                            className="h-10 w-10 sm:h-8 sm:w-8 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                        >
                            <X size={17} aria-hidden="true" />
                        </button>
                    ) : (
                        <>
                            {/* Mobile: tombol ikon tutup (tanpa tulisan ESC) */}
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Tutup pencarian"
                                className="sm:hidden h-10 w-10 flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                            >
                                <X size={18} aria-hidden="true" />
                            </button>
                            {/* Desktop: petunjuk keyboard ESC */}
                            <button
                                type="button"
                                onClick={onClose}
                                aria-label="Tutup pencarian"
                                className="hidden sm:inline-flex px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                            >
                                ESC
                            </button>
                        </>
                    )}
                </div>

                {/* Filter Kategori Detail saat mengetik */}
                {query.trim().length > 0 && availableTabs.length > 1 && (
                    <div className="flex items-center gap-1.5 px-3.5 py-2 border-b border-slate-100 dark:border-slate-800 overflow-x-auto no-scrollbar">
                        {availableTabs.map((cat) => {
                            const active = activeCategory === cat
                            const count = categoryCounts.get(cat) || 0
                            return (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => { setActiveCategory(cat); setActiveIndex(0) }}
                                    className={`inline-flex items-center gap-1 shrink-0 min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                        active
                                            ? 'bg-brand-600 text-white'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700'
                                    }`}
                                >
                                    <span>{cat === 'all' ? 'Semua' : cat}</span>
                                    <span className={`text-[10px] tabular-nums ${active ? 'text-white/80' : 'text-slate-400'}`}>
                                        {count}
                                    </span>
                                </button>
                            )
                        })}
                    </div>
                )}

                <div className="max-h-[60vh] overflow-y-auto p-2 custom-scrollbar">
                    {isLoading && allSuggestions.length === 0 ? (
                        <div className="px-4 py-8 text-sm text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2.5">
                            <span className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                            Mencari tugas, karya, agenda, alat &amp; anggota...
                        </div>
                    ) : visibleItems.length === 0 ? (
                        <div className="px-4 py-8 text-center space-y-1">
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Coba cari judul tugas, karya, agenda, nama alat, NIS, atau tujuan izin malam.
                            </p>
                        </div>
                    ) : (
                        <div role="listbox" aria-label="Daftar hasil pencarian" className="space-y-3 py-1">
                            {groupedItems.map((group) => (
                                <div key={group.name} className="space-y-0.5">
                                    <p className="px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                        {group.name}
                                    </p>
                                    {group.items.map((item) => {
                                        const Icon = item.icon
                                        const isActive = item.flatIndex === activeIndex
                                        return (
                                            <button
                                                key={item.id}
                                                type="button"
                                                role="option"
                                                aria-selected={isActive}
                                                onClick={() => handleSelect(item.label, item.href)}
                                                onMouseEnter={() => setActiveIndex(item.flatIndex)}
                                                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                                                    isActive
                                                        ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-100'
                                                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                                }`}
                                            >
                                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                                                        isActive
                                                            ? 'bg-white dark:bg-brand-900/60 border-brand-200 dark:border-brand-700 text-brand-600 dark:text-brand-300'
                                                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200/70 dark:border-slate-700 text-slate-400 dark:text-slate-400'
                                                    }`}>
                                                        <Icon size={16} aria-hidden="true" />
                                                    </span>
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span className="truncate text-sm">
                                                                {query.trim() ? (
                                                                    <HighlightedLabel label={item.label} query={query} />
                                                                ) : (
                                                                    <span className="font-semibold text-slate-800 dark:text-slate-100">{item.label}</span>
                                                                )}
                                                            </span>
                                                            {item.badge && (
                                                                <span className="shrink-0 rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                                                                    {item.badge}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {item.subtitle && (
                                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                                                {item.subtitle}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                                <ArrowRight size={14} className={`shrink-0 transition-opacity ${isActive ? 'text-brand-600 dark:text-brand-400 opacity-100' : 'text-slate-300 opacity-60'}`} aria-hidden="true" />
                                            </button>
                                        )
                                    })}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="hidden sm:flex items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px]">↑↓</kbd>
                            Pilih
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[10px] inline-flex items-center">
                                <CornerDownLeft size={10} aria-hidden="true" />
                            </kbd>
                            Buka
                        </span>
                    </div>
                    <span>Esc untuk menutup</span>
                </div>
            </div>
        </div>,
        document.body
    )
}
