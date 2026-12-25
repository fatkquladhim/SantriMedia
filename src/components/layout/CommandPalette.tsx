// src/components/layout/CommandPalette.tsx
'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
    Search, User, ClipboardList, Building2, Package,
    Compass, Clock, X, ArrowRight, CornerDownLeft
} from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
import { sidebarMenuConfig } from '@/config/sidebarMenu'
import { filterSidebarMenu } from '@/lib/filterSidebarMenu'
import { createPortal } from 'react-dom'
import type { ApiDataResponse, DivisionSummary, InventoryApi, TaskApi, UserApi } from '@/types/api'

interface SearchResults {
    users: Pick<UserApi, 'id' | 'full_name'>[]
    tasks: Pick<TaskApi, 'id' | 'judul'>[]
    divisions: DivisionSummary[]
    equipment: (Pick<InventoryApi, 'id' | 'nama'> & { kategori?: string; lokasi_penyimpanan?: string | null })[]
}

interface SearchItem {
    id: string
    group: string
    label: string
    hint: string
    href: string
    icon: React.ComponentType<{ size?: number; className?: string }>
    score: number
}

const RECENT_KEY = 'sm_recent_searches_v1'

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
    } catch {
        // Abaikan kuota storage penuh.
    }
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

function HighlightedLabel({ label, query }: { label: string; query: string }) {
    const trimmed = query.trim()
    if (!trimmed) return <span className="font-medium text-slate-800 dark:text-slate-100">{label}</span>

    const lowerLabel = label.toLowerCase()
    const lowerQuery = trimmed.toLowerCase()
    const matchIdx = lowerLabel.indexOf(lowerQuery)

    if (matchIdx < 0) {
        return <span className="font-medium text-slate-800 dark:text-slate-100">{label}</span>
    }

    const before = label.slice(0, matchIdx)
    const match = label.slice(matchIdx, matchIdx + trimmed.length)
    const after = label.slice(matchIdx + trimmed.length)

    return (
        <span className="text-slate-700 dark:text-slate-300">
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
            hint: 'Menu',
            href: m.href,
            icon: m.icon || Compass,
            score: 10,
        }))
    }, [accessibleMenuItems])

    const suggestions = useMemo<SearchItem[]>(() => {
        const trimmed = query.trim()
        if (!trimmed) return []

        const menuHits: SearchItem[] = accessibleMenuItems
            .map((m) => ({
                id: `menu-${m.id}`,
                group: 'Menu',
                label: m.label,
                hint: 'Halaman',
                href: m.href,
                icon: m.icon || Compass,
                score: scoreMatch(m.label, trimmed),
            }))
            .filter((m) => m.score > 0)
            .slice(0, 4)

        const taskHits: SearchItem[] = (effectiveResults?.tasks ?? []).slice(0, 4).map((t) => ({
            id: `task-${t.id}`,
            group: 'Tugas',
            label: t.judul,
            hint: 'Buka chat tugas',
            href: `/dashboard/tasks/${t.id}`,
            icon: ClipboardList,
            score: scoreMatch(t.judul, trimmed) || 40,
        }))

        const equipmentHits: SearchItem[] = (effectiveResults?.equipment ?? []).slice(0, 4).map((e) => ({
            id: `alat-${e.id}`,
            group: 'Inventaris',
            label: e.nama,
            hint: e.lokasi_penyimpanan ? e.lokasi_penyimpanan : 'Alat',
            href: user?.baseRole === 'admin' ? '/dashboard/admin/inventaris' : '/dashboard/inventaris',
            icon: Package,
            score: scoreMatch(`${e.nama} ${e.kategori || ''} ${e.lokasi_penyimpanan || ''}`, trimmed) || 40,
        }))

        const userHits: SearchItem[] = (effectiveResults?.users ?? []).slice(0, 4).map((u) => {
            const name = u.full_name || 'Tanpa Nama'
            return {
                id: `user-${u.id}`,
                label: name,
                group: 'Anggota',
                hint: 'Santri',
                href: '/dashboard/admin/access',
                icon: User,
                score: scoreMatch(name, trimmed) || 40,
            }
        })

        const divisionHits: SearchItem[] = (effectiveResults?.divisions ?? []).slice(0, 3).map((d) => ({
            id: `divisi-${d.id}`,
            group: 'Divisi',
            label: d.nama,
            hint: 'Divisi',
            href: '/dashboard/admin/divisi',
            icon: Building2,
            score: scoreMatch(d.nama, trimmed) || 40,
        }))

        return [...menuHits, ...taskHits, ...equipmentHits, ...userHits, ...divisionHits]
    }, [query, accessibleMenuItems, effectiveResults, user?.baseRole])

    const visibleItems = useMemo<SearchItem[]>(() => {
        if (query.trim().length > 0) return suggestions
        const recentItems: SearchItem[] = recent.map((r, idx) => ({
            id: `recent-${idx}`,
            group: 'Terakhir Dicari',
            label: r.label,
            hint: 'Riwayat',
            href: r.href,
            icon: Clock,
            score: 0,
        }))
        return [...recentItems, ...quickAccessItems]
    }, [query, suggestions, recent, quickAccessItems])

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

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[10vh] sm:pt-[12vh] px-3 sm:px-4">
            <div
                className="absolute inset-0 bg-slate-950/55 backdrop-blur-xs animate-in fade-in duration-150"
                onClick={onClose}
                aria-hidden="true"
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-label="Pencarian cepat"
                className="relative w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-[0_24px_64px_rgba(2,6,23,0.35)] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            >
                <div className="flex items-center gap-3 px-4 sm:px-5 h-14 border-b border-slate-100 dark:border-slate-800">
                    <Search className="text-brand-600 dark:text-brand-400 shrink-0" size={19} aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        aria-label="Cari menu, tugas, santri, atau alat"
                        placeholder="Cari menu, tugas, santri, atau alat..."
                        className="w-full bg-transparent border-none outline-none text-[16px] sm:text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setActiveIndex(0) }}
                    />
                    {query ? (
                        <button
                            type="button"
                            onClick={() => { setQuery(''); inputRef.current?.focus() }}
                            aria-label="Bersihkan kata kunci"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            <X size={16} aria-hidden="true" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="Tutup pencarian"
                            className="min-h-[36px] sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        >
                            ESC
                        </button>
                    )}
                </div>

                <div className="max-h-[58vh] overflow-y-auto p-2 custom-scrollbar">
                    {isLoading && suggestions.length === 0 ? (
                        <div className="px-4 py-8 text-sm text-slate-500 dark:text-slate-400 flex items-center justify-center gap-2.5">
                            <span className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                            Mencari data...
                        </div>
                    ) : visibleItems.length === 0 ? (
                        <div className="px-4 py-8 text-center space-y-1">
                            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                                Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Coba kata kunci lain seperti nama menu, judul tugas, atau nama alat.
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
                                                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                                                    isActive
                                                        ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-900 dark:text-brand-100'
                                                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                                }`}
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                                        isActive
                                                            ? 'bg-white dark:bg-brand-900/60 border-brand-200 dark:border-brand-700 text-brand-600 dark:text-brand-300'
                                                            : 'bg-slate-50 dark:bg-slate-800 border-slate-200/70 dark:border-slate-700 text-slate-400 dark:text-slate-400'
                                                    }`}>
                                                        <Icon size={15} aria-hidden="true" />
                                                    </span>
                                                    <span className="truncate">
                                                        {query.trim() ? (
                                                            <HighlightedLabel label={item.label} query={query} />
                                                        ) : (
                                                            <span className="font-medium text-slate-800 dark:text-slate-100">{item.label}</span>
                                                        )}
                                                    </span>
                                                </div>
                                                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 dark:text-slate-400 shrink-0">
                                                    <span className="hidden sm:inline">{item.hint}</span>
                                                    {isActive && <ArrowRight size={13} className="text-brand-600 dark:text-brand-400" aria-hidden="true" />}
                                                </span>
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
