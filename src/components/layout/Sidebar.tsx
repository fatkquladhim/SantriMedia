'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { useSidebarStore } from '@/stores/sidebarStore'
import { sidebarMenuConfig } from '@/config/sidebarMenu'
import { filterSidebarMenu } from '@/lib/filterSidebarMenu'
import { BrandMark } from '@/components/brand/Logo'
import { LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react'

// Desktop only: di HP navigasi ditangani BottomNav + sheet Menu.
export function Sidebar() {
    const pathname = usePathname()
    const { user, logout } = useAuthStore()
    const { isOpen, toggle } = useSidebarStore()

    if (!user) return (
        <div className="w-64 h-[calc(100dvh-2rem)] m-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 hidden lg:block border border-slate-200/70 dark:border-slate-800/50 animate-pulse shrink-0" />
    )

    const filteredMenu = filterSidebarMenu(sidebarMenuConfig, {
        baseRole: user.baseRole,
        dynamicPermissions: user.dynamicPermissions,
    })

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
                'shrink-0 border-b border-slate-100 dark:border-slate-800/70 transition-all duration-300',
                isOpen
                    ? 'h-20 flex items-center justify-between gap-2 px-4'
                    : 'flex flex-col items-center gap-2 py-3.5 px-2'
            )}>
                <Link href="/dashboard" className={cn('flex min-h-[44px] items-center gap-3 min-w-0', isOpen ? 'flex-1' : 'justify-center')}>
                    <BrandMark size={36} className="shrink-0" />
                    <span className={cn('font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-slate-100 truncate transition-opacity duration-300', !isOpen && 'hidden')}>
                        Santri Media
                    </span>
                </Link>
                <button
                    type="button"
                    aria-label={isOpen ? 'Ciutkan sidebar' : 'Bentangkan sidebar'}
                    aria-expanded={isOpen}
                    onClick={toggle}
                    title={isOpen ? 'Ciutkan sidebar' : 'Bentangkan sidebar'}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700/60 bg-slate-50/70 dark:bg-slate-800/50 text-slate-500 hover:text-brand-600 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                    {isOpen ? <PanelLeftClose size={18} aria-hidden="true" /> : <PanelLeftOpen size={18} aria-hidden="true" />}
                </button>
            </div>

            <nav aria-label="Menu aplikasi" className="flex-1 overflow-y-auto overflow-x-hidden py-4 custom-scrollbar">
                <div className="flex flex-col px-3 gap-6">
                    {filteredMenu.map((group) => (
                        <div key={group.id} className="flex flex-col gap-1.5">
                            <p className={cn('px-3 text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1', !isOpen && 'hidden')}>
                                {group.label}
                            </p>

                            {group.items.map((item) => {
                                const isActive = item.href === '/dashboard'
                                    ? pathname === '/dashboard'
                                    : pathname === item.href || pathname.startsWith(`${item.href}/`)
                                const Icon = item.icon

                                return (
                                    <Link
                                        key={item.id}
                                        href={item.href}
                                        prefetch={true}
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

            <div className="p-3 mt-auto border-t border-slate-100 dark:border-slate-800/60">
                <button
                    type="button"
                    aria-label={!isOpen ? 'Keluar' : undefined}
                    onClick={() => logout()}
                    className={cn(
                        'w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all group',
                        !isOpen && 'justify-center px-0'
                    )}
                    title={!isOpen ? 'Keluar' : undefined}
                >
                    <LogOut size={20} aria-hidden="true" className="shrink-0 group-hover:scale-105 transition-transform" />
                    <span className={cn('font-medium', !isOpen && 'hidden')}>Keluar</span>
                </button>
            </div>
        </aside>
    )
}
