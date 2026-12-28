// src/app/auth/callback/route.ts
// Handle OAuth callback — exchange auth code for session
// Reference: Supabase Context7 docs — PKCE OAuth callback
import { NextResponse } from 'next/server'
import type { EmailOtpType } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'

const VALID_OTP_TYPES: readonly EmailOtpType[] = [
    'signup',
    'invite',
    'magiclink',
    'recovery',
    'email_change',
    'email',
]

function buildRedirectUrl(request: Request, origin: string, next: string) {
    if (process.env.NODE_ENV === 'development') return `${origin}${next}`

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, '')
    const allowedHosts = new Set<string>()
    try {
        allowedHosts.add(new URL(origin).host.toLowerCase())
    } catch { /* ignore */ }
    if (siteUrl) {
        try {
            allowedHosts.add(new URL(siteUrl).host.toLowerCase())
        } catch { /* ignore */ }
    }

    const rawForwarded = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim().toLowerCase()
    if (rawForwarded && allowedHosts.has(rawForwarded)) {
        return `https://${rawForwarded}${next}`
    }
    return `${siteUrl || origin}${next}`
}

export async function GET(request: Request) {
    const { searchParams, origin } = new URL(request.url)
    const code = searchParams.get('code')
    const tokenHash = searchParams.get('token_hash')
    const otpType = searchParams.get('type') as EmailOtpType | null
    const errorParam = searchParams.get('error')
    const errorDescription = searchParams.get('error_description')

    let next = searchParams.get('next') ?? '/dashboard'
    if (!next.startsWith('/') || next.startsWith('//')) {
        next = '/dashboard'
    }

    if (errorParam) {
        const errorMsg = errorDescription || errorParam
        return NextResponse.redirect(
            `${origin}/login?error=${encodeURIComponent(errorMsg)}`
        )
    }

    if (code) {
        const supabase = await createClient()
        const { error } = await supabase.auth.exchangeCodeForSession(code)

        if (!error) {
            return NextResponse.redirect(buildRedirectUrl(request, origin, next))
        }

        console.error('Auth callback error:', error.message)
        return NextResponse.redirect(
            `${origin}/login?error=${encodeURIComponent(error.message)}`
        )
    }

    if (tokenHash && otpType && VALID_OTP_TYPES.includes(otpType)) {
        const supabase = await createClient()
        const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: otpType,
        })

        if (!error) {
            return NextResponse.redirect(buildRedirectUrl(request, origin, next))
        }

        console.error('Auth OTP verify error:', error.message)
        return NextResponse.redirect(
            `${origin}/login?error=${encodeURIComponent(error.message)}`
        )
    }

    // Fallback untuk implicit flow (email signup / resend / magic link) di mana token berada di URL #hash
    // yang tidak dikirim ke server: teruskan ke halaman client /auth/complete (browser mempertahankan #hash).
    const completePath = `/auth/complete?next=${encodeURIComponent(next)}`
    return NextResponse.redirect(buildRedirectUrl(request, origin, completePath))
}
