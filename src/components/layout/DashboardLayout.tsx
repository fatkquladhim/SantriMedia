'use client'

import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { BottomNav } from './BottomNav'
import { PwaSupport } from '@/components/pwa/PwaSupport'
import { PresenceTracker } from '@/components/presence/PresenceTracker'
import { useAuthStore } from '@/stores/authStore'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'

export function DashboardLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter()
    const pathname = usePathname()
    const isTaskChatRoute = pathname.startsWith('/dashboard/tasks/') && pathname !== '/dashboard/tasks'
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
            <Sidebar />

            <div className="flex flex-col flex-1 min-w-0 bg-transparent">
                <Header />
                <main className={cn(
                    'flex-1 overflow-y-auto px-4 pt-4 lg:px-8 lg:py-6 custom-scrollbar',
                    isTaskChatRoute ? 'pb-3' : 'pb-24'
                )}>
                    <div className="mx-auto max-w-[1400px]">
                        <PresenceTracker />
                        <PwaSupport />
                        {children}
                    </div>
                </main>
            </div>

            <BottomNav />
        </div>
    )
}
