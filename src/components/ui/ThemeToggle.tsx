'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Monitor, Moon, Sun } from 'lucide-react'
import { useThemeStore, type ThemeMode } from '@/stores/themeStore'
import { cn } from '@/lib/utils'

const THEME_OPTIONS: {
    id: ThemeMode
    label: string
    hint: string
    icon: React.ComponentType<{ size?: number; className?: string }>
}[] = [
    { id: 'light', label: 'Terang', hint: 'Latar terang standar', icon: Sun },
    { id: 'dark', label: 'Gelap', hint: 'Nyaman di kondisi redup', icon: Moon },
    { id: 'system', label: 'Otomatis', hint: 'Ikuti sistem perangkat', icon: Monitor },
]

export function ThemeToggle({ variant = 'header' }: { variant?: 'header' | 'segmented' }) {
    const { theme, resolvedTheme, setTheme } = useThemeStore()
    const [open, setOpen] = useState(false)
    const wrapRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        if (!open) return
        const onDown = (e: MouseEvent) => {
            if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
        }
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false)
        }
        document.addEventListener('mousedown', onDown)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('mousedown', onDown)
            document.removeEventListener('keydown', onKey)
        }
    }, [open])

    if (variant === 'segmented') {
        return (
            <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-2 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                    {THEME_OPTIONS.map((opt) => {
                        const Icon = opt.icon
                        const active = theme === opt.id
                        return (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setTheme(opt.id)}
                                aria-pressed={active}
                                className={cn(
                                    'min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer',
                                    active
                                        ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-xs'
                                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                                )}
                            >
                                <Icon size={16} aria-hidden="true" />
                                <span>{opt.label}</span>
                            </button>
                        )
                    })}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                    {theme === 'system'
                        ? `Mengikuti tema perangkat (saat ini: ${resolvedTheme === 'dark' ? 'Gelap' : 'Terang'}).`
                        : `Mode ${theme === 'dark' ? 'Gelap' : 'Terang'} diterapkan secara manual.`}
                </p>
            </div>
        )
    }

    const ActiveIcon = theme === 'system' ? Monitor : resolvedTheme === 'dark' ? Moon : Sun
    const activeLabel = THEME_OPTIONS.find((o) => o.id === theme)?.label || 'Otomatis'

    return (
        <div className="relative" ref={wrapRef}>
            <button
                type="button"
                aria-label={`Ubah tema tampilan (saat ini: ${activeLabel})`}
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="flex h-11 w-11 items-center justify-center text-slate-500 hover:text-brand-600 hover:bg-slate-100/80 dark:text-slate-300 dark:hover:text-brand-400 dark:hover:bg-slate-800 rounded-xl transition-all cursor-pointer"
                title={`Tema: ${activeLabel}`}
            >
                <ActiveIcon size={19} aria-hidden="true" />
            </button>

            {open && (
                <div
                    role="menu"
                    aria-label="Pilih tema tampilan"
                    className="absolute top-full right-0 mt-2 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150"
                >
                    <p className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Tema Tampilan
                    </p>
                    {THEME_OPTIONS.map((opt) => {
                        const Icon = opt.icon
                        const active = theme === opt.id
                        return (
                            <button
                                key={opt.id}
                                type="button"
                                role="menuitemradio"
                                aria-checked={active}
                                onClick={() => { setTheme(opt.id); setOpen(false) }}
                                className={cn(
                                    'w-full min-h-[44px] flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer',
                                    active
                                        ? 'bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300'
                                        : 'text-slate-700 hover:bg-slate-100/70 dark:text-slate-200 dark:hover:bg-slate-800'
                                )}
                            >
                                <span className="flex items-center gap-2.5 min-w-0">
                                    <Icon size={16} aria-hidden="true" className="shrink-0" />
                                    <span className="min-w-0">
                                        <span className="block text-xs font-bold leading-tight">{opt.label}</span>
                                        <span className="block text-[11px] opacity-75 truncate">{opt.hint}</span>
                                    </span>
                                </span>
                                {active && <Check size={14} className="shrink-0" aria-hidden="true" />}
                            </button>
                        )
                    })}
                </div>
            )}
        </div>
    )
}
