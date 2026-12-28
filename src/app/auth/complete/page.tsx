'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { clearSessionCache } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'

function AuthCompleteHandler() {
    const router = useRouter()
    const searchParams = useSearchParams()
    const { fetchUser } = useAuthStore()

    useEffect(() => {
        let cancelled = false

        const run = async () => {
            const rawHash = typeof window !== 'undefined' ? window.location.hash : ''
            const hashParams = new URLSearchParams(rawHash.startsWith('#') ? rawHash.slice(1) : rawHash)

            const hashError = hashParams.get('error_description') || hashParams.get('error')
            if (hashError) {
                router.replace(`/login?error=${encodeURIComponent(hashError)}`)
                return
            }

            const accessToken = hashParams.get('access_token')
            const refreshToken = hashParams.get('refresh_token')
            const authType = hashParams.get('type')
            const nextParam = searchParams.get('next')
            const safeNext = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
                ? nextParam
                : '/dashboard'

            const supabase = createClient()

            if (accessToken && refreshToken) {
                const { error } = await supabase.auth.setSession({
                    access_token: accessToken,
                    refresh_token: refreshToken,
                })
                if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', '/auth/complete')
                }
                if (error) {
                    if (!cancelled) router.replace(`/login?error=${encodeURIComponent(error.message)}`)
                    return
                }
            } else {
                // Cek apakah sesi sudah terbentuk sebelumnya.
                const { data } = await supabase.auth.getSession()
                if (!data.session) {
                    if (!cancelled) router.replace('/login?error=auth_callback_failed')
                    return
                }
            }

            if (cancelled) return

            if (authType === 'recovery') {
                router.replace('/reset-password')
                router.refresh()
                return
            }

            clearSessionCache()
            await fetchUser()
            if (cancelled) return

            const u = useAuthStore.getState().user
            if (!u) {
                router.replace('/login?verified=1')
            } else if (u.status !== 'active') {
                router.replace('/pending')
            } else if (u.baseRole !== 'admin' && !u.isProfileComplete) {
                router.replace('/dashboard/profile')
            } else {
                router.replace(safeNext)
            }
            router.refresh()
        }

        void run()
        return () => { cancelled = true }
    }, [router, searchParams, fetchUser])

    return (
        <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 bg-slate-50 px-4 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-brand-600" aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-700">Memverifikasi akun Anda...</p>
            <p className="text-xs text-slate-500">Mohon tunggu sebentar, Anda akan diarahkan otomatis.</p>
        </div>
    )
}

export default function AuthCompletePage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-[100dvh] flex items-center justify-center bg-slate-50">
                    <Loader2 className="h-8 w-8 animate-spin text-brand-600" aria-hidden="true" />
                </div>
            }
        >
            <AuthCompleteHandler />
        </Suspense>
    )
}
