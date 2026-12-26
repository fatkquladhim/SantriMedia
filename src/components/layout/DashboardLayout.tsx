'use client'

import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { BottomNav } from './BottomNav'
import { FloatingAssistantDock } from './FloatingAssistantDock'
import { PwaSupport } from '@/components/pwa/PwaSupport'
import { PresenceTracker } from '@/components/presence/PresenceTracker'
import { useAuthStore } from '@/stores/authStore'
import { Suspense, useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

export function DashboardLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter()
    const pathname = usePathname()
    const isTaskChatRoute = pathname.startsWith('/dashboard/tasks/') && pathname !== '/dashboard/tasks'
    const isAiChatRoute = pathname === '/dashboard/ai' || pathname.startsWith('/dashboard/ai/')
    const isFullScreenChatRoute = isTaskChatRoute || isAiChatRoute
    const [hydrated, setHydrated] = useState(() => useAuthStore.persist.hasHydrated())

    useEffect(() => {
        if (hydrated) return
        return useAuthStore.persist.onFinishHydration(() => setHydrated(true))
    }, [hydrated])

    // Keputusan diambil dari getState() + subscription agar tidak terpental ke /login saat microtask persist belum flush.
    useEffect(() => {
        if (!hydrated) return
        const guard = () => {
            const { isLoading, isAuthenticated } = useAuthStore.getState()
            if (!isLoading && !isAuthenticated) router.replace('/login')
        }
        guard()
        return useAuthStore.subscribe(guard)
    }, [hydrated, router])

    return (
        <div className="flex h-[100dvh] overflow-hidden bg-transparent">
            <Suspense fallback={<div className="w-64 h-[calc(100dvh-2rem)] m-4 rounded-2xl bg-white/60 dark:bg-slate-900/60 hidden lg:block border border-slate-200/70 dark:border-slate-800/50 shrink-0" />}>
                <Sidebar />
            </Suspense>

            <div className="flex flex-col flex-1 min-w-0 bg-transparent">
                <Header />
                <main className={cn(
                    'flex-1 overflow-x-hidden custom-scrollbar',
                    isAiChatRoute
                        ? 'overflow-hidden px-3 sm:px-4 pt-2 pb-2 lg:px-8 lg:py-3 flex flex-col'
                        : cn(
                            'overflow-y-auto px-3.5 sm:px-4 pt-4 lg:px-8 lg:py-6',
                            isFullScreenChatRoute ? 'pb-3' : 'pb-32 lg:pb-10'
                        )
                )}>
                    <div className={cn('mx-auto max-w-[1400px] min-w-0', isAiChatRoute && 'w-full flex-1 flex flex-col min-h-0')}>
                        <PresenceTracker />
                        <PwaSupport />
                        {children}
                    </div>
                </main>
            </div>

            <FloatingAssistantDock />
            <BottomNav />
        </div>
    )
}
