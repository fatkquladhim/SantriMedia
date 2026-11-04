// src/providers/AuthProvider.tsx
'use client'

import { useEffect } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { clearSessionCache } from '@/lib/api'
import { createClient } from '@/lib/supabase/client'

export function AuthProvider({ children }: { children: React.ReactNode }) {
    useEffect(() => {
        // Keputusan "perlu fetch?" dibaca dari store, bukan dari snapshot render:
        // persist mengisi store di microtask yang bisa jatuh setelah render,
        // jadi tanpa ini setiap hard load memanggil /auth/me dua kali.
        const boot = () => {
            if (!useAuthStore.getState().user) useAuthStore.getState().fetchUser()
        }

        const supabase = createClient()
        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event, session) => {
            // INITIAL_SESSION selalu mengirim session: null pada load pertama
            // karena cookie Supabase belum selesai dipulihkan. Kalau dibiarkan
            // masuk ke cabang "!session", store dibersihkan dan user login
            // terlempar ke /login.
            if (event === 'INITIAL_SESSION') return
            if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
                // Always re-fetch on explicit sign-in or profile change
                clearSessionCache()
                useAuthStore.getState().fetchUser()
            } else if (event === 'TOKEN_REFRESHED') {
                // Token rotated — clear session cache so next apiFetch uses new token
                clearSessionCache()
            } else if (!session) {
                clearSessionCache()
                useAuthStore.getState().setUser(null)
                // Clear cached API data on sign-out so a different account
                // does not see the previous user's cached responses.
                import('@/hooks/useApi').then(({ invalidateCache }) => invalidateCache())
            }
        })

        let unsubFinish: (() => void) | undefined
        if (useAuthStore.persist.hasHydrated()) boot()
        else unsubFinish = useAuthStore.persist.onFinishHydration(boot)

        return () => {
            subscription.unsubscribe()
            unsubFinish?.()
        }
    }, [])

    return <>{children}</>
}
