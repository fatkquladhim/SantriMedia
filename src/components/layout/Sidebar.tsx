'use client'

import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { useSidebarStore } from '@/stores/sidebarStore'
import { sidebarMenuConfig } from '@/config/sidebarMenu'
import { filterSidebarMenu } from '@/lib/filterSidebarMenu'
import { BrandMark } from '@/components/brand/Logo'
import { APP_VERSION } from '@/config/appVersion'
import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react'

// Desktop only: di HP navigasi ditangani BottomNav + sheet Menu.
export function Sidebar() {
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const currentTab = searchParams.get('tab')
    const { user, logout } = useAuthStore()
    const { isOpen, toggle } = useSidebarStore()

    if (!user) return (
        <div className="w-64 h-[calc(100dvh-2rem)] m-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 hidden lg:block border border-slate-200/70 dark:border-slate-800/50 animate-pulse shrink-0" />
    )

    const filteredMenu = filterSidebarMenu(sidebarMenuConfig, {
        baseRole: user.baseRole,
        dynamicPermissions: user.dynamicPermissions,
    })
    const allowPrefetch = user.baseRole === 'admin' || user.isProfileComplete

    const toggleButton = (
        <button
            type="button"
            aria-label={isOpen ? 'Ciutkan sidebar' : 'Bentangkan sidebar'}
            aria-expanded={isOpen}
            onClick={toggle}
            title={isOpen ? 'Ciutkan sidebar' : 'Bentangkan sidebar'}
            className={cn(
                "flex items-center justify-center w-7 h-7 shrink-0 before:absolute before:-inset-1.5 before:content-[''] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 dark:hover:text-brand-400 shadow-sm rounded-full transition-all duration-200 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 cursor-pointer",
                isOpen ? 'relative' : 'absolute'
            )}
        >
            {isOpen ? <ChevronLeft size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
        </button>
    )

    return (
        <aside
            aria-label="Navigasi utama"
            className={cn(
                'hidden lg:flex sticky top-4 z-30 h-[calc(100dvh-2rem)] m-4 rounded-2xl shadow-sm shrink-0 transition-all duration-300 ease-in-out overflow-hidden flex-col',
                isOpen ? 'w-64' : 'w-20',
                'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/60'
            )}
        >
            <div className={cn(
                'h-20 flex items-center shrink-0 transition-all duration-300',
                isOpen ? 'justify-between gap-2 px-4 border-b border-slate-100 dark:border-slate-800/70' : 'justify-center px-2'
            )}>
                <Link href="/dashboard" prefetch={allowPrefetch} className={cn('flex min-h-[44px] items-center gap-3 min-w-0', isOpen ? 'flex-1' : 'justify-center')}>
                    <BrandMark size={38} className="shrink-0" />
                    <span className={cn('font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 truncate transition-opacity duration-300', !isOpen && 'hidden')}>
                        Santri Media
                    </span>
                </Link>
                {isOpen && toggleButton}
            </div>

            {!isOpen && (
                <div className="relative z-10 flex items-center justify-center shrink-0 h-5 px-3">
                    <div className="h-px w-full bg-slate-100 dark:bg-slate-800/70" aria-hidden="true" />
                    {toggleButton}
                </div>
            )}

            <nav aria-label="Menu aplikasi" className="flex-1 overflow-y-auto overflow-x-hidden py-4 custom-scrollbar">
                <div className="flex flex-col px-3 gap-6">
                    {filteredMenu.map((group) => (
                        <div key={group.id} className="flex flex-col gap-1.5">
                            <p className={cn('px-3 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1', !isOpen && 'hidden')}>
                                {group.label}
                            </p>

                            {group.items.map((item) => {
                                const [baseHref, qs] = item.href.split('?')
                                const targetTab = qs ? new URLSearchParams(qs).get('tab') : null
                                const isActive = targetTab
                                    ? pathname === baseHref && (
                                        (targetTab === 'dashboard' && (!currentTab || currentTab === 'dashboard' || currentTab === 'profil'))
                                        || (targetTab === 'alat' && (currentTab === 'alat' || currentTab === 'tarif'))
                                        || currentTab === targetTab
                                    )
                                    : item.href === '/dashboard'
                                        ? pathname === '/dashboard'
                                        : pathname === item.href || pathname.startsWith(`${item.href}/`)
                                const Icon = item.icon

                                return (
                                    <Link
                                        key={item.id}
                                        href={item.href}
                                        prefetch={allowPrefetch}
                                        data-tour={item.id === 'tasks' ? 'nav-tasks' : item.id === 'kalender-agenda' ? 'nav-kalender' : undefined}
                                        aria-label={!isOpen ? item.label : undefined}
                                        aria-current={isActive ? 'page' : undefined}
                                        className={cn(
                                            'flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group relative',
                                            isActive
                                                ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20 font-semibold'
                                                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-slate-800/60 hover:text-brand-700 dark:hover:text-brand-400',
                                            !isOpen && 'justify-center px-0'
                                        )}
                                        title={!isOpen ? item.label : undefined}
                                    >
                                        <Icon size={20} aria-hidden="true" className={cn('shrink-0 transition-transform duration-200', isActive ? 'text-white' : 'group-hover:scale-105')} />
                                        <span className={cn('font-medium truncate', !isOpen && 'hidden')}>{item.label}</span>
                                    </Link>
                                )
                            })}
                        </div>
                    ))}
                </div>
            </nav>

            <div className="p-3 mt-auto border-t border-slate-100 dark:border-slate-800/60 space-y-2">
                <button
                    type="button"
                    aria-label={!isOpen ? 'Keluar' : undefined}
                    onClick={() => logout()}
                    className={cn(
                        'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all group cursor-pointer',
                        !isOpen && 'justify-center px-0'
                    )}
                    title={!isOpen ? 'Keluar' : undefined}
                >
                    <LogOut size={20} aria-hidden="true" className="shrink-0 group-hover:scale-105 transition-transform" />
                    <span className={cn('font-medium', !isOpen && 'hidden')}>Keluar</span>
                </button>
                <p className={cn(
                    'text-[11px] font-medium text-slate-400 dark:text-slate-500 text-center tabular-nums',
                    isOpen && 'px-3 text-left'
                )}>
                    {isOpen ? `Santri Media v${APP_VERSION}` : `v${APP_VERSION}`}
                </p>
            </div>
        </aside>
    )
}
