// src/lib/supabase/middleware.ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/** Rute yang boleh diakses tanpa login. */
const PUBLIC_ROUTES = ['/login', '/register', '/pending']
/** Rute callback auth ( penukaran kode / magic link ) tidak boleh di-redirect. */
const AUTH_CALLBACK_ROUTES = ['/auth']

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

    const {
        data: { user },
    } = await supabase.auth.getUser()

    const { pathname } = request.nextUrl
    const isAuthCallback = AUTH_CALLBACK_ROUTES.some((r) => pathname.startsWith(r))
    const isPendingPage = pathname === '/pending'
    const isPublicRoute = !isAuthCallback && (PUBLIC_ROUTES.some((r) => pathname.startsWith(r)) || isPendingPage)

    // RULE 1 - belum login, mau buka rute terproteksi -> /login
    if (!user && !isPublicRoute && !isAuthCallback) {
        const url = request.nextUrl.clone()
        url.pathname = '/login'
        return NextResponse.redirect(url)
    }

    // RULE 2 - sudah login tapi buka halaman auth -> lempar ke dashboard
    if (user && (pathname === '/login' || pathname === '/register')) {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        return NextResponse.redirect(url)
    }

    if (!user) return supabaseResponse

    // Klaim kustom datang dari public.custom_access_token_hook() yang
    // disuntikkan ke JWT. WAJIB dibaca lewat getClaims() - bukan
    // user_metadata - karena hook menulis ke payload JWT, dan
    // getClaims() sekaligus memverifikasi tanda tangan JWT.
    const { data: claimsData } = await supabase.auth.getClaims()
    const claims = (claimsData?.claims ?? {}) as Record<string, unknown>

    // Kalau hook belum diaktifkan di Dashboard, klaim tidak ada.
    // Dalam kondisi itu jangan dikunci ke /pending: user yang SUDAH
    // aktif akan ikut terkunci. Biarkan halaman client yang
    // mengambil keputusan dari /auth/me (sumber kebenaran).
    const hasHookClaims = claims.account_status !== undefined

    const accountStatus = (claims.account_status as string) ?? null
    const isProfileComplete = (claims.is_profile_complete as boolean) ?? null
    const isActive = accountStatus === 'active'

    // RULE 3 - akun belum disetujui -> layar tunggu
    if (hasHookClaims && !isActive && !isAuthCallback && pathname !== '/pending') {
        const url = request.nextUrl.clone()
        url.pathname = '/pending'
        return NextResponse.redirect(url)
    }

    // RULE 4 - sudah aktif, tapi profil belum lengkap -> lengkapi profil
    if (isActive && isProfileComplete === false && !isAuthCallback && pathname !== '/dashboard/profile') {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard/profile'
        return NextResponse.redirect(url)
    }

    // RULE 5 - sudah aktif dan profil lengkap, tapi buka /pending -> dashboard
    if (isActive && isProfileComplete === true && isPendingPage) {
        const url = request.nextUrl.clone()
        url.pathname = '/dashboard'
        return NextResponse.redirect(url)
    }

    return supabaseResponse
}
