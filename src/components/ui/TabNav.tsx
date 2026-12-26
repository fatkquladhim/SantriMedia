'use client'

import { useState, useRef, useCallback, useEffect } from 'react'
import { cn } from '@/lib/utils'

export interface TabItem<T extends string = string> {
    id: T
    label: string
    icon?: React.ComponentType<{ size?: number; className?: string }>
    badge?: number | string
}

interface TabNavProps<T extends string> {
    tabs: TabItem<T>[]
    activeTab: T
    onChange: (id: T) => void
    ariaLabel?: string
    variant?: 'underline' | 'pills'
    className?: string
}

export function useUrlTab<T extends string>(
    validTabs: readonly T[],
    defaultTab: T,
    paramName = 'tab'
): [T, (next: T) => void] {
    const [tab, setTab] = useState<T>(defaultTab)

    useEffect(() => {
        if (typeof window === 'undefined') return
        const param = new URLSearchParams(window.location.search).get(paramName)
        if (param && (validTabs as readonly string[]).includes(param) && param !== defaultTab) {
            const next = param as T
            const timer = window.setTimeout(() => setTab(next), 0)
            return () => window.clearTimeout(timer)
        }
    }, [paramName, validTabs, defaultTab])

    const switchTab = useCallback((next: T) => {
        setTab(next)
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href)
            url.searchParams.set(paramName, next)
            window.history.replaceState(null, '', url.toString())
        }
    }, [paramName])

    return [tab, switchTab]
}

export function TabNav<T extends string>({
    tabs,
    activeTab,
    onChange,
    ariaLabel = 'Navigasi tab',
    variant = 'underline',
    className,
}: TabNavProps<T>) {
    const btnRefs = useRef<(HTMLButtonElement | null)[]>([])

    const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
        let nextIdx = -1
        if (e.key === 'ArrowRight') nextIdx = (index + 1) % tabs.length
        else if (e.key === 'ArrowLeft') nextIdx = (index - 1 + tabs.length) % tabs.length
        else if (e.key === 'Home') nextIdx = 0
        else if (e.key === 'End') nextIdx = tabs.length - 1

        if (nextIdx >= 0) {
            e.preventDefault()
            onChange(tabs[nextIdx].id)
            btnRefs.current[nextIdx]?.focus()
        }
    }

    if (variant === 'pills') {
        return (
            <div className={cn('relative', className)}>
                <div
                    role="tablist"
                    aria-label={ariaLabel}
                    className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 pr-6"
                >
                {tabs.map((item, idx) => {
                    const Icon = item.icon
                    const isActive = activeTab === item.id
                    return (
                        <button
                            key={item.id}
                            ref={(el) => { btnRefs.current[idx] = el }}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            tabIndex={isActive ? 0 : -1}
                            onClick={() => onChange(item.id)}
                            onKeyDown={(e) => handleKeyDown(e, idx)}
                            className={cn(
                                'inline-flex min-h-[44px] sm:min-h-[40px] shrink-0 items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                                isActive
                                    ? 'bg-slate-900 dark:bg-brand-600 text-white shadow-sm'
                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                            )}
                        >
                            {Icon && <Icon size={15} aria-hidden="true" />}
                            <span>{item.label}</span>
                            {item.badge !== undefined && Number(item.badge) > 0 && (
                                <span className={cn(
                                    'px-1.5 py-0.5 rounded-full text-[10px] font-extrabold leading-none',
                                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                                )}>
                                    {item.badge}
                                </span>
                            )}
                        </button>
                    )
                })}
                </div>
            </div>
        )
    }

    return (
        <div className={cn('relative', className)}>
            <div
                role="tablist"
                aria-label={ariaLabel}
                className="flex items-center gap-1 border-b border-slate-200/80 dark:border-slate-800 overflow-x-auto no-scrollbar pr-6"
            >
            {tabs.map((item, idx) => {
                const Icon = item.icon
                const isActive = activeTab === item.id
                return (
                    <button
                        key={item.id}
                        ref={(el) => { btnRefs.current[idx] = el }}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => onChange(item.id)}
                        onKeyDown={(e) => handleKeyDown(e, idx)}
                        className={cn(
                            'relative inline-flex min-h-[44px] shrink-0 items-center gap-2 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-bold whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-t-lg',
                            isActive
                                ? 'text-brand-600 dark:text-brand-400'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/60 dark:hover:bg-slate-800/60'
                        )}
                    >
                        {Icon && <Icon size={16} aria-hidden="true" className={isActive ? 'text-brand-600' : 'text-slate-400'} />}
                        <span>{item.label}</span>
                        {item.badge !== undefined && Number(item.badge) > 0 && (
                            <span className={cn(
                                'px-2 py-0.5 rounded-full text-[11px] font-bold leading-none',
                                isActive ? 'bg-brand-50 text-brand-700' : 'bg-slate-100 text-slate-600'
                            )}>
                                {item.badge}
                            </span>
                        )}
                        {isActive && (
                            <span aria-hidden="true" className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-brand-600" />
                        )}
                    </button>
                )
            })}
            </div>
        </div>
    )
}
