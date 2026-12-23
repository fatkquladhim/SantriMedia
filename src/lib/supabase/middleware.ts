// src/lib/supabase/middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/** Rute yang boleh diakses tanpa login. */
const PUBLIC_ROUTES = ['/login', '/register', '/pending', '/forgot-password', '/reset-password']
/** Rute callback auth ( penukaran kode / magic link ) tidak boleh di-redirect. */
const AUTH_CALLBACK_ROUTES = ['/auth', '/reset-password']

export async function updateSession(request: NextRequest) {
    let supabaseResponse = NextResponse.next({ request })

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll()
                },
                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
                    supabaseResponse = NextResponse.next({ request })
                    cookiesToSet.forEach(({ name, value, options }) =>
                        supabaseResponse.cookies.set(name, value, options)
                    )
                },
            },
        }
    )

    // Verifikasi JWT dan refresh sesi lewat getClaims() untuk menghindari roundtrip ekstra per navigasi.
    const { data: claimsData } = await supabase.auth.getClaims()
    const claims = (claimsData?.claims ?? null) as Record<string, unknown> | null
    const isAuthenticated = Boolean(claims?.sub)

    const { pathname } = request.nextUrl
    if (pathname.startsWith('/portfolio')) {
        return supabaseResponse
    }
    const isAuthCallback = AUTH_CALLBACK_ROUTES.some((r) => pathname.startsWith(r))
    const isPendingPage = pathname === '/pending'
    const isPublicRoute = !isAuthCallback && (PUBLIC_ROUTES.some((r) => pathname.startsWith(r)) || isPendingPage)

    // RULE 1 - belum login, mau buka rute terproteksi -> /login
    if (!isAuthenticated && !isPublicRoute && !isAuthCallback) {
        const url = request.nextUrl.clone()
        url.pathname = '/login'
        return NextResponse.redirect(url)
    }

    // RULE 2 - sudah login tapi buka halaman auth -> lempar ke dashboard
    if (isAuthenticated && (pathname === '/login' || pathname === '/register')) {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        return NextResponse.redirect(url)
    }

    if (!isAuthenticated || !claims) return supabaseResponse

    // Kalau hook belum diaktifkan di Dashboard, klaim tidak ada.
    // Dalam kondisi itu jangan dikunci ke /pending: user yang SUDAH
    // aktif akan ikut terkunci. Biarkan halaman client yang
    // mengambil keputusan dari /auth/me (sumber kebenaran).
    const hasHookClaims = claims.account_status !== undefined

    const accountStatus = (claims.account_status as string) ?? null
    const baseRole = (claims.base_role as string) ?? null
    const isAdmin = baseRole === 'admin'
    const isProfileComplete = (claims.is_profile_complete as boolean) ?? null
    const isActive = accountStatus === 'active'

    // RULE 3 - akun belum disetujui -> layar tunggu
    if (hasHookClaims && !isActive && !isAuthCallback && pathname !== '/pending') {
        const url = request.nextUrl.clone()
        url.pathname = '/pending'
        return NextResponse.redirect(url)
    }

    // RULE 4 - sudah aktif, tapi profil belum lengkap -> lengkapi profil (admin dikecualikan)
    if (isActive && !isAdmin && isProfileComplete === false && !isAuthCallback && pathname !== '/dashboard/profile') {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard/profile'
        return NextResponse.redirect(url)
    }

    // RULE 5 - sudah aktif dan profil lengkap (atau admin), tapi buka /pending -> dashboard
    if (isActive && (isAdmin || isProfileComplete === true) && isPendingPage) {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        return NextResponse.redirect(url)
    }

    return supabaseResponse
}
