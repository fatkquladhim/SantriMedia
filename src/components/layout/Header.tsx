'use client'

import { useState, useRef, useEffect } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { 
    Bell, CheckCircle2, ChevronDown,
    User as UserIcon, Settings, LogOut, Trash2
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { BrandMark } from '@/components/brand/Logo'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { KangAhmadMascot } from '@/components/onboarding/KangAhmadMascot'
import { useApi } from '@/hooks/useApi'
import { apiFetch } from '@/lib/api'
import { safeExternalUrl, safeInternalPath } from '@/lib/safeUrl'
import { cn } from '@/lib/utils'
import { sidebarMenuConfig } from '@/config/sidebarMenu'
import { createClient } from '@/lib/supabase/client'
import type { ApiListResponse, TableRow } from '@/types/api'

const CommandPalette = dynamic(
    () => import('./CommandPalette').then((m) => m.CommandPalette),
    { ssr: false }
)
const QuickGuideModal = dynamic(
    () => import('@/components/onboarding/QuickGuide').then((m) => m.QuickGuideModal),
    { ssr: false }
)
const MascotTour = dynamic(
    () => import('@/components/onboarding/QuickGuide').then((m) => m.MascotTour),
    { ssr: false }
)

const MENU_ITEMS = sidebarMenuConfig.flatMap((group) => group.items)

function getMobileTitle(pathname: string): string {
    if (pathname === '/dashboard') return 'Beranda'
    if (pathname.startsWith('/dashboard/profile')) return 'Profil'
    if (pathname.startsWith('/dashboard/settings')) return 'Pengaturan'
    if (pathname.startsWith('/dashboard/tasks/')) return 'Diskusi Tugas'
    const matched = MENU_ITEMS.find((item) => item.href !== '/dashboard' && pathname.startsWith(item.href))
    return matched?.label || 'Beranda'
}

function getUserRoleLabel(user: { baseRole: string; dynamicPermissions?: string[] } | null): string {
    if (!user) return 'Pengguna'
    if (user.baseRole === 'admin') return 'Admin'
    const perms = user.dynamicPermissions || []
    if (perms.includes('ketua_divisi')) return 'Ketua Divisi'
    if (perms.includes('staf_sosmed')) return 'Staf Sosmed'
    if (perms.includes('staf_kantor')) return 'Staf Kantor'
    if (perms.includes('staf_alat')) return 'Staf Alat'
    if (perms.includes('sdm')) return 'SDM'
    return 'Anggota'
}

export function Header() {
    const { user, logout } = useAuthStore()
    const router = useRouter()
    const pathname = usePathname()
    const mobileTitle = getMobileTitle(pathname)
    const [isNotifOpen, setIsNotifOpen] = useState(false)
    const [isProfileOpen, setIsProfileOpen] = useState(false)
    const [isSearchOpen, setIsSearchOpen] = useState(false)
    const [isGuideOpen, setIsGuideOpen] = useState(false)
    const notifRef = useRef<HTMLDivElement>(null)
    const profileRef = useRef<HTMLDivElement>(null)

    const { data: notifData, fetchData: fetchNotifs } = useApi<ApiListResponse<TableRow<'notifications'>>>('/notifications?is_read=false', { immediate: !!user })
    const [isPinging, setIsPinging] = useState(false)
    
    const notifications = notifData?.data || []
    const unreadCount = notifications.length

    const pingTimerRef = useRef<number | null>(null)
    const userId = user?.id

    useEffect(() => {
        if (!userId) return;

        const supabase = createClient();

        const channel = supabase
            .channel(`notif-${userId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'notifications',
                    filter: `user_id=eq.${userId}`
                },
                () => {
                    fetchNotifs()
                    setIsPinging(true)
                    if (pingTimerRef.current) window.clearTimeout(pingTimerRef.current)
                    pingTimerRef.current = window.setTimeout(() => setIsPinging(false), 2000)
                }
            )
            .subscribe();

        return () => {
            if (pingTimerRef.current) {
                window.clearTimeout(pingTimerRef.current)
                pingTimerRef.current = null
            }
            supabase.removeChannel(channel);
        };
    }, [userId, fetchNotifs]);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
                setIsNotifOpen(false);
            }
            if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
                setIsProfileOpen(false);
            }
        };
        const handleEsc = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setIsNotifOpen(false);
                setIsProfileOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleEsc);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleEsc);
        };
    }, []);

    const handleMarkAllRead = async () => {
        if (unreadCount === 0) return;
        try {
            await apiFetch('/notifications/read-all', { method: 'PATCH' })
            fetchNotifs()
        } catch (err) {
            console.error(err)
        }
    }

    const handleMarkRead = async (id: string, link?: string | null) => {
        try {
            await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' })
            fetchNotifs()
            if (link) {
                const internal = safeInternalPath(link)
                if (internal) {
                    router.push(internal)
                } else {
                    const external = safeExternalUrl(link)
                    if (external) window.location.assign(external)
                }
            }
        } catch (err) {
            console.error(err)
        }
    }

    const handleDeleteNotif = async (id: string) => {
        try {
            await apiFetch(`/notifications/${id}`, { method: 'DELETE' })
            fetchNotifs()
        } catch (err) {
            console.error(err)
        }
    }

    const handleDeleteAllNotifs = async () => {
        if (unreadCount === 0) return
        try {
            await apiFetch('/notifications', { method: 'DELETE' })
            fetchNotifs()
        } catch (err) {
            console.error(err)
        }
    }

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault()
                setIsSearchOpen(true)
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [])

    return (
        <header className={cn(
            "sticky top-0 lg:top-4 z-40 h-16 lg:h-[68px] flex items-center justify-between gap-3 px-4 lg:px-6 lg:mx-6 lg:mt-4 shrink-0 transition-all duration-200",
            "bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b lg:border border-slate-200/80 dark:border-slate-800/80 lg:rounded-2xl lg:shadow-xs"
        )}>
            <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0 lg:hidden">
                <BrandMark size={26} className="shrink-0" />
                <span className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
                    {mobileTitle}
                </span>
            </Link>

            <div className="hidden lg:flex items-center gap-3">
                <h2 className="text-xl font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <span className="font-normal text-slate-500">Selamat datang kembali,</span>
                    <span className="text-brand-700 dark:text-brand-400 capitalize">{user?.fullName?.split(' ')[0] || 'Pengguna'}</span>
                </h2>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
                <button
                    type="button"
                    aria-label="Cari di aplikasi"
                    onClick={() => setIsSearchOpen(true)}
                    className="hidden lg:flex h-10 items-center justify-center gap-2.5 px-3.5 text-slate-500 dark:text-slate-300 hover:text-brand-600 dark:hover:text-brand-400 bg-slate-50/90 dark:bg-slate-800/70 hover:bg-white dark:hover:bg-slate-800 rounded-xl border border-slate-200/80 dark:border-slate-700/80 hover:border-brand-300 dark:hover:border-brand-700/60 transition-all group cursor-pointer"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="group-hover:scale-105 transition-transform"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                    <span className="text-xs font-semibold">Cari cepat...</span>
                    <kbd className="inline-flex h-5 items-center gap-0.5 rounded-md border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 px-1.5 font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-300">
                        <span className="text-[11px]">⌘</span>K
                    </kbd>
                </button>

                <button
                    type="button"
                    data-tour="guide-trigger"
                    aria-label="Tanya Kang Ahmad (Panduan)"
                    title="Tanya Kang Ahmad (Panduan)"
                    onClick={() => setIsGuideOpen(true)}
                    className="inline-flex h-10 items-center gap-2 px-2 sm:px-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/60 hover:bg-brand-50 dark:hover:bg-brand-950/40 hover:border-brand-300 dark:hover:border-brand-700 text-slate-700 dark:text-slate-200 transition-all cursor-pointer shrink-0"
                >
                    <KangAhmadMascot size="xs" waving={false} className="h-6 w-6 ring-1 ring-brand-200 dark:ring-brand-700 shadow-none" />
                    <span className="hidden sm:inline text-xs font-semibold">Panduan</span>
                </button>

                <ThemeToggle variant="header" />

                <div className="relative" ref={notifRef}>
                    <button
                        type="button"
                        aria-label={unreadCount > 0 ? `Notifikasi (${unreadCount} belum dibaca)` : 'Notifikasi'}
                        aria-expanded={isNotifOpen}
                        onClick={() => setIsNotifOpen(!isNotifOpen)}
                        className={cn(
                            "flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center text-slate-500 hover:text-brand-600 hover:bg-slate-100/80 dark:hover:bg-slate-800 rounded-xl transition-all relative",
                            isPinging && "animate-bounce text-brand-600 bg-brand-50"
                        )}
                    >
                        <Bell size={20} aria-hidden="true" className={cn(isPinging && "animate-pulse")} />
                        {unreadCount > 0 && (
                            <span className="absolute top-2.5 right-2.5 w-2.5 h-2.5 bg-rose-500 rounded-full border-2 border-white dark:border-slate-900 animate-in zoom-in duration-300" aria-hidden="true"></span>
                        )}
                    </button>

                    {isNotifOpen && (
                        <div className="absolute top-full right-0 mt-2 w-80 max-sm:fixed max-sm:top-[68px] max-sm:left-4 max-sm:right-4 max-sm:w-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/50 rounded-2xl shadow-xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-4 duration-200">
                            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
                                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-200">Notifikasi</h3>
                                {unreadCount > 0 && (
                                    <div className="flex items-center gap-3">
                                        <button type="button" onClick={handleMarkAllRead} className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex min-h-[44px] sm:min-h-0 items-center gap-1">
                                            <CheckCircle2 size={12} aria-hidden="true" /> Dibaca
                                        </button>
                                        <button type="button" onClick={handleDeleteAllNotifs} className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex min-h-[44px] sm:min-h-0 items-center gap-1">
                                            <Trash2 size={12} aria-hidden="true" /> Hapus
                                        </button>
                                    </div>
                                )}
                            </div>
                            <div className="max-h-80 overflow-y-auto custom-scrollbar">
                                {unreadCount === 0 ? (
                                    <div className="px-4 py-8 text-center text-sm text-slate-500">
                                        Tidak ada notifikasi baru.
                                    </div>
                                ) : (
                                    notifications.map((notif) => (
                                        <div
                                            key={notif.id}
                                            className="flex items-start gap-1 border-b border-slate-50 dark:border-slate-800/50 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => handleMarkRead(notif.id, notif.link)}
                                                className="flex-1 min-w-0 text-left px-4 py-3 group"
                                            >
                                                <div className="flex justify-between gap-2">
                                                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200 line-clamp-1 group-hover:text-brand-600 transition-colors">{notif.title}</p>
                                                    {!notif.is_read && <div className="w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0 mt-1.5" aria-hidden="true"></div>}
                                                </div>
                                                <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{notif.message}</p>
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Hapus notifikasi ${notif.title}`}
                                                onClick={() => handleDeleteNotif(notif.id)}
                                                className="flex h-11 w-10 shrink-0 items-center justify-center text-slate-400 hover:text-rose-600 transition-colors"
                                            >
                                                <Trash2 size={14} aria-hidden="true" />
                                            </button>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}
                </div>

                <span className="hidden sm:block h-6 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 shrink-0" aria-hidden="true" />

                <div className="relative" ref={profileRef}>
                    <button
                        type="button"
                        aria-label="Menu akun pengguna"
                        aria-expanded={isProfileOpen}
                        onClick={() => setIsProfileOpen(!isProfileOpen)}
                        className="flex min-h-[44px] items-center gap-2 sm:gap-2.5 px-1.5 py-1 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-xl group cursor-pointer"
                    >
                        <div className="h-9 w-9 sm:h-10 sm:w-10 aspect-square rounded-full bg-brand-100 dark:bg-brand-900/50 border border-brand-200 dark:border-brand-800/50 flex items-center justify-center text-brand-700 dark:text-brand-400 font-bold overflow-hidden shrink-0 shadow-sm group-hover:ring-2 ring-brand-500/20 transition-all">
                            {user?.avatarUrl ? (
                                <img src={user.avatarUrl} alt="Foto profil" width={40} height={40} className="w-full h-full object-cover" />
                            ) : (
                                (user?.fullName?.charAt(0) || 'U').toUpperCase()
                            )}
                        </div>
                        <div className="text-left hidden md:block">
                            <p className="text-sm font-bold text-slate-800 dark:text-slate-200 truncate max-w-[120px]">{user?.fullName || 'Pengguna'}</p>
                            <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-none mt-0.5">{getUserRoleLabel(user)}</p>
                        </div>
                        <ChevronDown size={14} aria-hidden="true" className={cn("text-slate-400 transition-transform duration-300", isProfileOpen && "rotate-180")} />
                    </button>

                    {isProfileOpen && (
                        <div className="absolute top-full right-0 mt-3 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/50 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20">
                                <p className="text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">Masuk sebagai</p>
                                <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{user?.email}</p>
                            </div>
                            
                            <div className="p-2">
                                <Link 
                                    href="/dashboard/profile"
                                    prefetch={true}
                                    onClick={() => setIsProfileOpen(false)}
                                    className="flex min-h-[44px] sm:min-h-0 items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-brand-50 dark:hover:bg-brand-500/10 hover:text-brand-700 dark:hover:text-brand-400 rounded-xl transition-all"
                                >
                                    <UserIcon size={18} aria-hidden="true" /> Profil Saya
                                </Link>
                                <Link 
                                    href="/dashboard/settings"
                                    prefetch={true}
                                    onClick={() => setIsProfileOpen(false)}
                                    className="flex min-h-[44px] sm:min-h-0 items-center gap-3 px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-brand-50 dark:hover:bg-brand-500/10 hover:text-brand-700 dark:hover:text-brand-400 rounded-xl transition-all"
                                >
                                    <Settings size={18} aria-hidden="true" /> Pengaturan
                                </Link>
                                
                                <div className="h-px bg-slate-100 dark:bg-slate-800 my-2 mx-2"></div>
                                
                                <button
                                    type="button"
                                    onClick={() => { logout(); setIsProfileOpen(false); }}
                                    className="w-full flex min-h-[44px] sm:min-h-0 items-center gap-3 px-4 py-2.5 text-sm font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-xl transition-all"
                                >
                                    <LogOut size={18} aria-hidden="true" /> Keluar
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {isSearchOpen && (
                <CommandPalette isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
            )}

            {isGuideOpen && (
                <QuickGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
            )}
            <MascotTour />
        </header>
    )
}
