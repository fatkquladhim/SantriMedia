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
    const forwardedHost = request.headers.get('x-forwarded-host')
    const isLocalEnv = process.env.NODE_ENV === 'development'

    if (isLocalEnv) return `${origin}${next}`
    if (forwardedHost) return `https://${forwardedHost}${next}`
    return `${origin}${next}`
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

    return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`)
}
