'use client'

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, ClipboardList, Moon, ChevronsUpDown, Search, User, Settings, LogOut, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { sidebarMenuConfig } from '@/config/sidebarMenu'
import { filterSidebarMenu } from '@/lib/filterSidebarMenu'

const CommandPalette = dynamic(
    () => import('./CommandPalette').then((m) => m.CommandPalette),
    { ssr: false }
)

const CORE_ITEMS = [
    { id: 'dashboard', label: 'Beranda', href: '/dashboard', icon: Home, exact: true },
    { id: 'tasks', label: 'Papan Tugas', href: '/dashboard/tasks', icon: ClipboardList, exact: false },
    { id: 'izin', label: 'Izin Malam', href: '/dashboard/izin', icon: Moon, exact: false },
] as const

const CORE_IDS = new Set<string>(CORE_ITEMS.map((item) => item.id))

const ACCOUNT_ITEMS = [
    { id: 'profile', label: 'Profil', href: '/dashboard/profile', icon: User },
    { id: 'settings', label: 'Pengaturan', href: '/dashboard/settings', icon: Settings },
] as const

const tileClass = (active: boolean) => cn(
    'flex flex-col items-center justify-center gap-1.5 min-h-[78px] px-2 py-2.5 rounded-2xl border text-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
    active
        ? 'bg-brand-600 border-brand-600 text-white shadow-sm shadow-brand-600/25 dark:bg-brand-500 dark:border-brand-500'
        : 'bg-slate-50/90 border-slate-200/80 text-slate-700 hover:bg-brand-50/70 hover:border-brand-200 hover:text-brand-700 dark:bg-slate-800/70 dark:border-slate-700/70 dark:text-slate-200 dark:hover:bg-slate-800'
)

export function BottomNav() {
    const pathname = usePathname()
    const { user, logout } = useAuthStore()
    const [openedPath, setOpenedPath] = useState<string | null>(null)
    const [isSearchOpen, setIsSearchOpen] = useState(false)
    const isMenuOpen = openedPath === pathname

    useEffect(() => {
        if (!isMenuOpen) return
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpenedPath(null)
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [isMenuOpen])

    if (!user) return null
    // Sembunyikan kapsul navigasi bawah saat berada di ruang chat tugas atau Asisten AI agar kolom ketik tidak tertindih.
    if ((pathname.startsWith('/dashboard/tasks/') && pathname !== '/dashboard/tasks') || pathname === '/dashboard/ai' || pathname.startsWith('/dashboard/ai/')) return null

    const closeMenu = () => setOpenedPath(null)
    const allowPrefetch = user.baseRole === 'admin' || user.isProfileComplete

    const isActive = (href: string, exact = false) => {
        const base = href.split('?')[0]
        return exact ? pathname === base : pathname === base || pathname.startsWith(`${base}/`)
    }

    const coreItems = CORE_ITEMS.map((item) =>
        item.id === 'izin' && user.baseRole === 'admin'
            ? { ...item, href: '/dashboard/admin/izin' }
            : item
    )

    // Menu kapsul sudah menampung Beranda, Papan Tugas, dan Izin Malam; sisa menu masuk ke grid mengambang.
    const extraItems = filterSidebarMenu(sidebarMenuConfig, {
        baseRole: user.baseRole,
        dynamicPermissions: user.dynamicPermissions,
    })
        .flatMap((group) => group.items)
        .filter((item) => !CORE_IDS.has(item.id) && !(user.baseRole === 'admin' && item.id === 'monitor-izin'))

    const isMenuRouteActive = !coreItems.some((item) => isActive(item.href, item.exact))
    const isCompactMenu = extraItems.length <= 2
    const compactGridCols = extraItems.length === 1 ? 'grid-cols-2' : 'grid-cols-3'

    const renderNavTile = (item: { id: string; label: string; href: string; icon: typeof Home }) => {
        const Icon = item.icon
        const active = isActive(item.href)
        return (
            <Link
                key={item.id}
                href={item.href}
                prefetch={allowPrefetch}
                onClick={closeMenu}
                aria-current={active ? 'page' : undefined}
                className={tileClass(active)}
            >
                <Icon size={20} aria-hidden="true" className="shrink-0" />
                <span className="text-[11px] font-semibold leading-tight line-clamp-2">{item.label}</span>
            </Link>
        )
    }

    const logoutTile = (
        <button
            type="button"
            onClick={() => {
                closeMenu()
                logout()
            }}
            className="flex flex-col items-center justify-center gap-1.5 min-h-[78px] px-2 py-2.5 rounded-2xl border text-center transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 bg-rose-50/70 border-rose-200/70 text-rose-600 hover:bg-rose-100/70 dark:bg-rose-950/30 dark:border-rose-900/50 dark:text-rose-400"
        >
            <LogOut size={20} aria-hidden="true" className="shrink-0" />
            <span className="text-[11px] font-semibold leading-tight">Keluar</span>
        </button>
    )

    return (
        <>
            {isMenuOpen && (
                <>
                    <div
                        className="fixed inset-0 z-30 bg-slate-900/35 dark:bg-slate-950/60 lg:hidden"
                        onClick={closeMenu}
                        aria-hidden="true"
                    />
                    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-40 px-4 lg:hidden pointer-events-none">
                        <div
                            role="dialog"
                            aria-modal="true"
                            aria-label="Menu navigasi"
                            className="mx-auto w-full max-w-[360px] max-h-[68dvh] overflow-y-auto pointer-events-auto rounded-[28px] bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-[0_20px_50px_rgba(12,74,110,0.18)] dark:shadow-[0_20px_50px_rgba(0,0,0,0.6)] p-3.5 space-y-3 animate-in fade-in zoom-in-95 slide-in-from-bottom-3 duration-150 custom-scrollbar"
                        >
                            {isCompactMenu ? (
                                <div className={cn('grid gap-2', compactGridCols)}>
                                    {extraItems.map(renderNavTile)}
                                    {ACCOUNT_ITEMS.map(renderNavTile)}
                                    {logoutTile}
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-3 gap-2">
                                        {extraItems.map(renderNavTile)}
                                    </div>
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <div className="grid grid-cols-3 gap-2">
                                            {ACCOUNT_ITEMS.map(renderNavTile)}
                                            {logoutTile}
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </>
            )}

            <nav
                aria-label="Navigasi bawah"
                className="fixed inset-x-0 bottom-0 z-30 lg:hidden pointer-events-none px-4 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]"
            >
                <div className="mx-auto flex w-full max-w-[340px] items-center justify-center gap-2.5 pointer-events-auto">
                    <div className="flex-1 h-14 px-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(12,74,110,0.12)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.45)] flex items-center gap-1">
                        {coreItems.map(({ id, label, href, icon: Icon, exact }) => {
                            const active = isActive(href, exact) && !isMenuOpen
                            return (
                                <Link
                                    key={id}
                                    href={href}
                                    prefetch={allowPrefetch}
                                    onClick={closeMenu}
                                    data-tour={id === 'tasks' ? 'nav-tasks' : undefined}
                                    aria-label={label}
                                    title={label}
                                    aria-current={active ? 'page' : undefined}
                                    className={cn(
                                        'flex-1 h-11 rounded-full flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                                        active
                                            ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30 dark:bg-brand-500'
                                            : 'text-slate-500 dark:text-slate-400 hover:text-brand-700 dark:hover:text-white hover:bg-brand-50/70 dark:hover:bg-slate-800/80'
                                    )}
                                >
                                    <Icon size={20} aria-hidden="true" />
                                </Link>
                            )
                        })}

                        <button
                            type="button"
                            data-tour="nav-more"
                            onClick={() => setOpenedPath(isMenuOpen ? null : pathname)}
                            aria-label={isMenuOpen ? 'Tutup menu' : 'Menu lainnya'}
                            title={isMenuOpen ? 'Tutup menu' : 'Menu lainnya'}
                            aria-expanded={isMenuOpen}
                            aria-haspopup="dialog"
                            className={cn(
                                'flex-1 h-11 rounded-full flex items-center justify-center transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                                isMenuOpen || isMenuRouteActive
                                    ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/30 dark:bg-brand-500'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-brand-700 dark:hover:text-white hover:bg-brand-50/70 dark:hover:bg-slate-800/80'
                            )}
                        >
                            {isMenuOpen ? <X size={20} aria-hidden="true" /> : <ChevronsUpDown size={20} aria-hidden="true" />}
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            closeMenu()
                            setIsSearchOpen(true)
                        }}
                        aria-label="Cari di aplikasi"
                        title="Cari"
                        className={cn(
                            'h-14 w-14 shrink-0 rounded-full flex items-center justify-center bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700/80 shadow-[0_8px_30px_rgba(12,74,110,0.12)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.45)] text-slate-600 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 hover:border-brand-200 dark:hover:border-brand-700 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500',
                            isMenuOpen && 'opacity-60'
                        )}
                    >
                        <Search size={20} aria-hidden="true" />
                    </button>
                </div>
            </nav>

            {isSearchOpen && (
                <CommandPalette isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
            )}
        </>
    )
}
