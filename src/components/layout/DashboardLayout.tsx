'use client'

import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { BottomNav } from './BottomNav'
import { PwaSupport } from '@/components/pwa/PwaSupport'
import { useAuthStore } from '@/stores/authStore'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'

type ScrollPositions = { route: string; offsets: Map<string, number> }

function keepScrollRange(viewport: HTMLElement, offset: number) {
    viewport.style.setProperty('--dashboard-scroll-offset', `${Math.ceil(offset)}px`)
}

function RestoreDashboardScroll({ onRoute }: { onRoute: (route: string) => void }) {
    const pathname = usePathname()
    const tab = useSearchParams().get('tab') || ''
    const route = JSON.stringify([pathname, tab])

    useLayoutEffect(() => onRoute(route), [onRoute, route])
    return null
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter()
    const viewport = useRef<HTMLElement>(null)
    const positions = useRef<ScrollPositions>({ route: '', offsets: new Map() })
    const restoreScroll = useCallback((route: string) => {
        const state = positions.current
        if (state.route === route) return

        const offset = state.offsets.get(route) ?? state.offsets.get(state.route) ?? 0
        state.route = route
        state.offsets.set(route, offset)
        const main = viewport.current
        if (!main) return
        keepScrollRange(main, offset)
        main.scrollTo({ top: offset, behavior: 'instant' })
    }, [])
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
            if (!isLoading && !isAuthenticated) router.replace('/login', { scroll: false })
        }
        guard()
        return useAuthStore.subscribe(guard)
    }, [hydrated, router])

    return (
        <div className="flex h-[100dvh] overflow-hidden bg-transparent">
            <Sidebar />

            <div className="flex flex-col flex-1 min-w-0 bg-transparent">
                <Header />
                <main
                    ref={viewport}
                    className="flex-1 overflow-y-auto [overflow-anchor:none] p-4 pb-24 lg:p-8 lg:pb-8 custom-scrollbar"
                    onScroll={({ currentTarget }) => {
                        const offset = Math.max(0, currentTarget.scrollTop)
                        const state = positions.current
                        state.offsets.set(state.route, offset)
                        keepScrollRange(currentTarget, offset)
                    }}
                >
                    <Suspense fallback={null}>
                        <RestoreDashboardScroll onRoute={restoreScroll} />
                    </Suspense>
                    <div className="dashboard-route-content mx-auto min-h-[calc(100%+var(--dashboard-scroll-offset,0px))] max-w-[1400px]">
                        <PwaSupport />
                        {children}
                    </div>
                </main>
            </div>

            <BottomNav />
        </div>
    )
}
