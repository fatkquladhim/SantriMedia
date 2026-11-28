// src/components/layout/CommandPalette.tsx
'use client'

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Search, User, ClipboardList, Building2, ArrowRight, Package } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
import { createPortal } from 'react-dom'
import type { ApiDataResponse, DivisionSummary, InventoryApi, TaskApi, UserApi } from '@/types/api'

interface SearchResults {
    users: Pick<UserApi, 'id' | 'full_name'>[]
    tasks: Pick<TaskApi, 'id' | 'judul'>[]
    divisions: DivisionSummary[]
    equipment: Pick<InventoryApi, 'id' | 'nama'>[]
}

export function CommandPalette({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
    const router = useRouter()
    const { user } = useAuthStore()
    const [query, setQuery] = useState('')
    const [results, setResults] = useState<SearchResults | null>(null)
    const [isLoading, setIsLoading] = useState(false)
    const [activeIndex, setActiveIndex] = useState(0)
    const inputRef = useRef<HTMLInputElement>(null)

    const allResults = useMemo(() => [
        ...(results?.tasks.map(t => ({ ...t, type: 'task', label: t.judul, icon: ClipboardList, href: '/dashboard/tasks' })) ?? []),
        ...(results?.users.map(u => ({ ...u, type: 'user', label: u.full_name, icon: User, href: '/dashboard/admin/access?tab=users' })) ?? []),
        ...(results?.divisions.map(d => ({ ...d, type: 'divisi', label: d.nama, icon: Building2, href: '/dashboard/admin/divisi' })) ?? []),
        ...(results?.equipment.map(e => ({
            ...e,
            type: 'alat_media',
            label: e.nama,
            icon: Package,
            href: user?.baseRole === 'admin' ? '/dashboard/admin/inventaris' : '/dashboard/inventaris',
        })) ?? []),
    ], [results, user?.baseRole])

    const handleSelect = useCallback((href: string) => {
        router.push(href, { scroll: false })
        onClose()
    }, [router, onClose])

    useEffect(() => {
        if (isOpen) inputRef.current?.focus({ preventScroll: true })
    }, [isOpen])

    useEffect(() => {
        if (!isOpen || query.length < 2) return
        const controller = new AbortController()
        const timer = setTimeout(async () => {
            setIsLoading(true)
            try {
                const res = await apiFetch<ApiDataResponse<SearchResults>>(`/search/global?q=${encodeURIComponent(query)}`, { signal: controller.signal })
                if (controller.signal.aborted) return
                setResults(res.data)
                setActiveIndex(0)
            } catch {
                if (!controller.signal.aborted) setResults(null)
            } finally {
                if (!controller.signal.aborted) setIsLoading(false)
            }
        }, 300)

        return () => {
            clearTimeout(timer)
            controller.abort()
        }
    }, [isOpen, query])

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { onClose(); return }
            if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIndex(prev => Math.min(prev + 1, Math.max(0, allResults.length - 1)))
            }
            if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIndex(prev => Math.max(prev - 1, 0))
            }
            if (e.key === 'Enter' && allResults[activeIndex]) {
                handleSelect(allResults[activeIndex].href)
            }
        }
        if (isOpen) window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isOpen, onClose, activeIndex, allResults, handleSelect])

    if (!isOpen) return null

    return createPortal(
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh] p-4">
            <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-300" onClick={onClose} aria-hidden="true" />

            <div
                role="dialog"
                aria-modal="true"
                aria-label="Pencarian global"
                className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden animate-in zoom-in-95 slide-in-from-top-4 duration-300"
            >
                <div className="p-6 flex items-center gap-4 border-b border-slate-100 dark:border-slate-800">
                    <Search className="text-slate-400 shrink-0" size={24} aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        aria-label="Cari tugas, santri, atau alat media"
                        placeholder="Cari tugas, santri, atau alat media... (minimal 2 karakter)"
                        className="w-full bg-transparent border-none outline-none text-xl font-bold text-slate-800 dark:text-white placeholder:text-slate-400 placeholder:font-medium"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value)
                            setResults(null)
                            setActiveIndex(0)
                            setIsLoading(e.target.value.length >= 2)
                        }}
                    />
                    <div className="hidden sm:flex shrink-0 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-black text-slate-500 uppercase tracking-widest border border-slate-200 dark:border-slate-700 shadow-inner">
                        ESC
                    </div>
                </div>

                <div className="max-h-[60vh] overflow-y-auto">
                    {query.length < 2 ? (
                        <div className="p-12 text-center">
                            <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center justify-center mx-auto mb-4 text-slate-300">
                                <Search size={32} aria-hidden="true" />
                            </div>
                            <p className="text-slate-500 font-bold">Ketik minimal 2 huruf untuk memulai pencarian...</p>
                        </div>
                    ) : isLoading ? (
                        <div className="p-12 flex flex-col items-center justify-center gap-4">
                            <div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin" role="status" aria-label="Memuat hasil pencarian" />
                            <p className="text-slate-500 font-bold animate-pulse">Mencari data...</p>
                        </div>
                    ) : allResults.length === 0 ? (
                        <div className="p-12 text-center">
                            <p className="text-slate-500 font-bold">Tidak menemukan hasil untuk &ldquo;{query}&rdquo;.</p>
                            <p className="text-xs text-slate-400 mt-2">Coba kata kunci lain atau periksa ejaan.</p>
                        </div>
                    ) : (
                        <div className="p-2 space-y-1" role="listbox" aria-label="Hasil pencarian">
                            {allResults.map((item, idx) => (
                                <button
                                    key={`${item.type}-${item.id}`}
                                    type="button"
                                    role="option"
                                    aria-selected={idx === activeIndex}
                                    onClick={() => handleSelect(item.href)}
                                    className={`
                                        w-full flex items-center justify-between p-4 rounded-xl transition-all group
                                        hover:bg-brand-50 dark:hover:bg-brand-500/10
                                        ${idx === activeIndex ? 'bg-brand-50 dark:bg-brand-500/10 ring-1 ring-brand-200' : ''}
                                    `}
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 group-hover:text-brand-600 transition-colors">
                                            <item.icon size={20} aria-hidden="true" />
                                        </div>
                                        <div className="text-left">
                                            <p className="font-bold text-slate-900 dark:text-slate-200 leading-none">{item.label}</p>
                                            <p className="text-xs sm:text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mt-1.5">{item.type.replace('_', ' ')}</p>
                                        </div>
                                    </div>
                                    <ArrowRight aria-hidden="true" className="text-slate-300 group-hover:text-brand-500 group-hover:translate-x-1 transition-all opacity-0 group-hover:opacity-100" size={18} />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800/20 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-1.5 text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <kbd className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm text-slate-600 font-sans">Enter</kbd> Pilih
                        </div>
                        <div className="flex items-center gap-1.5 text-xs sm:text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            <kbd className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-sm text-slate-600 font-sans">↑↓</kbd> Navigasi
                        </div>
                    </div>
                    <div className="text-xs sm:text-[10px] font-bold text-slate-400">
                        Santri Media ERP
                    </div>
                </div>
            </div>
        </div>,
        document.body
    )
}