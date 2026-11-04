// src/components/layout/DashboardLayout.tsx
'use client'

import { Sidebar } from './Sidebar'
import { Header } from './Header'
import { useAuthStore } from '@/stores/authStore'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'

export function DashboardLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter()
    const [hydrated, setHydrated] = useState(() => useAuthStore.persist.hasHydrated())

    useEffect(() => {
        if (hydrated) return
        return useAuthStore.persist.onFinishHydration(() => setHydrated(true))
    }, [hydrated])

    // Nilai yang di-read lewat hook bisa lebih tua dari store: persist mengisi
    // ulang store di microtask yang kerap jatuh di antara render dan flush
    // effect. Karena itu keputusan diambil dari getState() (plus subscription),
    // bukan dari snapshot render — kalau tidak, setiap hard load rute dalam
    // terlempar ke /login lalu middleware mengembalikannya ke /dashboard.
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
            {/* The Sidebar has fixed positioning and custom margins */}
            <Sidebar />

            <div className="flex flex-col flex-1 min-w-0 bg-transparent">
                <Header />
                <main className="flex-1 overflow-y-auto p-4 lg:p-8 custom-scrollbar">
                    <div className="mx-auto max-w-[1400px]">
                        {children}
                    </div>
                </main>
            </div>
        </div>
    )
}
