// src/components/layout/CommandPalette.tsx
'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import {
    Search, User, ClipboardList, Building2, Package,
    Compass, Clock, X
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

function SuggestionLabel({ label, query }: { label: string; query: string }) {
    const trimmed = query.trim()
    if (!trimmed) return <span className="font-semibold text-slate-900 dark:text-slate-100">{label}</span>

    const lowerLabel = label.toLowerCase()
    const lowerQuery = trimmed.toLowerCase()

    if (lowerLabel.startsWith(lowerQuery)) {
        const prefix = label.slice(0, trimmed.length)
        const suffix = label.slice(trimmed.length)
        return (
            <span>
                <span className="text-slate-400 font-normal">{prefix}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">{suffix}</span>
            </span>
        )
    }

    const matchIdx = lowerLabel.indexOf(lowerQuery)
    if (matchIdx > 0) {
        return (
            <span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">{label.slice(0, matchIdx)}</span>
                <span className="text-slate-400 font-normal">{label.slice(matchIdx, matchIdx + trimmed.length)}</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">{label.slice(matchIdx + trimmed.length)}</span>
            </span>
        )
    }

    return <span className="font-semibold text-slate-900 dark:text-slate-100">{label}</span>
}

export function CommandPalette({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const router = useRouter()
    const { user } = useAuthStore()
    const [query, setQuery] = useState('')
    const [results, setResults] = useState<SearchResults | null>(null)
    const [isLoading, setIsLoading] = useState(false)
    const [activeIndex, setActiveIndex] = useState(-1)
    const [recent, setRecent] = useState<{ label: string; href: string }[]>([])
    const inputRef = useRef<HTMLInputElement>(null)

    const accessibleMenuItems = useMemo(() => {
        if (!user) return []
        return filterSidebarMenu(sidebarMenuConfig, {
            baseRole: user.baseRole,
            dynamicPermissions: user.dynamicPermissions,
        }).flatMap((group) => group.items)
    }, [user])

    const suggestions = useMemo<SearchItem[]>(() => {
        const trimmed = query.trim()
        if (!trimmed) return []

        const menuHits: SearchItem[] = accessibleMenuItems
            .map((m) => ({
                id: `menu-${m.id}`,
                label: m.label,
                hint: 'Menu',
                href: m.href,
                icon: m.icon || Compass,
                score: scoreMatch(m.label, trimmed),
            }))
            .filter((m) => m.score > 0)

        const taskHits: SearchItem[] = (results?.tasks ?? []).map((t) => ({
            id: `task-${t.id}`,
            label: t.judul,
            hint: 'Tugas',
            href: '/dashboard/tasks',
            icon: ClipboardList,
            score: scoreMatch(t.judul, trimmed) || 40,
        }))

        const equipmentHits: SearchItem[] = (results?.equipment ?? []).map((e) => ({
            id: `alat-${e.id}`,
            label: e.nama,
            hint: e.lokasi_penyimpanan ? `Alat · ${e.lokasi_penyimpanan}` : 'Alat',
            href: user?.baseRole === 'admin' ? '/dashboard/admin/inventaris' : '/dashboard/inventaris',
            icon: Package,
            score: scoreMatch(`${e.nama} ${e.kategori || ''} ${e.lokasi_penyimpanan || ''}`, trimmed) || 40,
        }))

        const userHits: SearchItem[] = (results?.users ?? []).map((u) => {
            const name = u.full_name || 'Tanpa Nama'
            return {
                id: `user-${u.id}`,
                label: name,
                hint: 'Santri',
                href: '/dashboard/admin/access',
                icon: User,
                score: scoreMatch(name, trimmed) || 40,
            }
        })

        const divisionHits: SearchItem[] = (results?.divisions ?? []).map((d) => ({
            id: `divisi-${d.id}`,
            label: d.nama,
            hint: 'Divisi',
            href: '/dashboard/admin/divisi',
            icon: Building2,
            score: scoreMatch(d.nama, trimmed) || 40,
        }))

        return [...menuHits, ...taskHits, ...equipmentHits, ...userHits, ...divisionHits]
            .sort((a, b) => b.score - a.score)
            .slice(0, 8)
    }, [query, accessibleMenuItems, results, user?.baseRole])

    const handleSelect = useCallback((label: string, href: string) => {
        saveRecentSearch({ label, href })
        router.push(href)
        onClose()
    }, [router, onClose])

    useEffect(() => {
        if (!isOpen) {
            setQuery('')
            setResults(null)
            setActiveIndex(-1)
        } else {
            setRecent(loadRecentSearches())
            const t = setTimeout(() => inputRef.current?.focus(), 60)
            return () => clearTimeout(t)
        }
    }, [isOpen])

    useEffect(() => {
        const trimmed = query.trim()
        if (trimmed.length < 2) {
            setResults(null)
            setIsLoading(false)
            return
        }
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
        }, 180)

        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [query])

    const visibleItems = query.trim().length > 0
        ? suggestions
        : recent.map((r, idx) => ({ id: `recent-${idx}`, label: r.label, hint: 'Terakhir', href: r.href, icon: Clock, score: 0 }))

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { onClose(); return }
            if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIndex((prev) => (visibleItems.length === 0 ? -1 : Math.min(prev + 1, visibleItems.length - 1)))
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIndex((prev) => Math.max(prev - 1, -1))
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

    const showDropdown = query.trim().length > 0 || recent.length > 0

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh] px-4">
            <div
                className="absolute inset-0 bg-slate-900/35 backdrop-blur-xs animate-in fade-in duration-200"
                onClick={onClose}
                aria-hidden="true"
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-label="Pencarian cepat"
                className="relative w-full max-w-xl animate-in fade-in slide-in-from-top-3 duration-200"
            >
                <div className="h-14 w-full rounded-full bg-white dark:bg-slate-900 shadow-[0_14px_40px_rgba(15,23,42,0.16)] border border-slate-200/80 dark:border-slate-700 px-5 flex items-center gap-3.5 focus-within:ring-2 focus-within:ring-brand-500/30">
                    <Search className="text-slate-400 shrink-0" size={20} aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        aria-label="Cari menu, tugas, santri, atau alat"
                        placeholder="Cari menu, tugas, santri, atau alat..."
                        className="w-full bg-transparent border-none outline-none text-[16px] sm:text-[15px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setActiveIndex(-1) }}
                    />
                    {query ? (
                        <button
                            type="button"
                            onClick={() => { setQuery(''); inputRef.current?.focus() }}
                            aria-label="Bersihkan kata kunci"
                            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            <X size={16} aria-hidden="true" />
                        </button>
                    ) : (
                        <kbd className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                            ESC
                        </kbd>
                    )}
                </div>

                {showDropdown && (
                    <div className="mt-3.5 w-full rounded-3xl bg-white dark:bg-slate-900 shadow-[0_20px_50px_rgba(15,23,42,0.16)] border border-slate-200/75 dark:border-slate-700 py-2.5 overflow-hidden">
                        {isLoading && suggestions.length === 0 ? (
                            <div className="px-5 py-4 text-sm text-slate-500 flex items-center gap-2.5">
                                <span className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                                Mencari...
                            </div>
                        ) : visibleItems.length === 0 ? (
                            <div className="px-5 py-4 text-sm text-slate-500">
                                Tidak ada hasil untuk &ldquo;{query.trim()}&rdquo;
                            </div>
                        ) : (
                            <div role="listbox" aria-label="Saran pencarian">
                                {visibleItems.map((item, idx) => {
                                    const Icon = item.icon
                                    const isActive = idx === activeIndex
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            role="option"
                                            aria-selected={isActive}
                                            onClick={() => handleSelect(item.label, item.href)}
                                            onMouseEnter={() => setActiveIndex(idx)}
                                            className={`w-full flex items-center justify-between gap-3 px-5 py-3 text-left text-[15px] transition-colors cursor-pointer ${
                                                isActive ? 'bg-slate-100/90 dark:bg-slate-800' : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <Icon size={17} className="text-slate-400 shrink-0" aria-hidden="true" />
                                                <span className="truncate">
                                                    {query.trim() ? (
                                                        <SuggestionLabel label={item.label} query={query} />
                                                    ) : (
                                                        <span className="font-medium text-slate-700">{item.label}</span>
                                                    )}
                                                </span>
                                            </div>
                                            <span className="text-xs font-medium text-slate-400 shrink-0">{item.hint}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>,
        document.body
    )
}
