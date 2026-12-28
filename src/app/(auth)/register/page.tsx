// src/app/(auth)/register/page.tsx
'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch } from '@/lib/api'
import { Input } from '@/components/ui/Input'
import { OAuthButtons } from '@/components/auth/OAuthButtons'
import {
    AuthShell,
    BrandHero,
    BrandShowcase,
    FormPanel,
    FormDivider,
} from '@/components/brand/BrandCanvas'
import { AlertCircle, Check, Loader2, MailCheck, RefreshCw } from 'lucide-react'

const fieldCls =
    'min-h-[44px] rounded-xl border-slate-200 bg-[#F4F7F6] dark:bg-slate-900 dark:border-slate-700 px-4 py-2.5 text-[16px] shadow-none transition duration-150 placeholder:text-slate-400 focus-visible:border-brand-500 focus-visible:bg-white dark:focus-visible:bg-slate-950 focus-visible:ring-4 focus-visible:ring-brand-500/15 sm:min-h-[48px] sm:rounded-2xl sm:py-3 sm:text-sm'

const labelCls = 'mb-1.5 block text-xs font-semibold text-slate-700'

const submitCls =
    'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-6 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 hover:shadow-lg hover:shadow-brand-500/40 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm'

const HERO_PILLS = ['Cyber', 'Desain', 'Foto', 'Video', 'Audio']

const STEPS = [
    'Buka email verifikasi yang baru kami kirim, lalu klik tautannya.',
    'Akun Anda masuk antrean persetujuan admin. Anda sudah bisa login, tetapi belum masuk aplikasi.',
    'Setelah disetujui, NIS dibuat otomatis dan tampil di halaman profil.',
]

export default function RegisterPage() {
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [showPassword, setShowPassword] = useState(false)
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [done, setDone] = useState(false)
    const [emailSent, setEmailSent] = useState(true)
    const [isResending, setIsResending] = useState(false)
    const [resendMessage, setResendMessage] = useState<string | null>(null)

    const router = useRouter()

    const validate = (): string | null => {
        if (!email.trim()) return 'Email wajib diisi.'
        if (!/^\S+@\S+\.\S+$/.test(email.trim())) return 'Format email tidak valid.'
        if (password.length < 8) return 'Kata sandi minimal 8 karakter.'
        if (password !== confirmPassword) return 'Konfirmasi kata sandi tidak sama.'
        return null
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)

        const invalid = validate()
        if (invalid) {
            setError(invalid)
            return
        }

        setIsLoading(true)
        try {
            const res = await apiFetch<{ data?: { email_sent?: boolean } }>('/auth/register', {
                method: 'POST',
                body: JSON.stringify({ email: email.trim(), password }),
            })
            setEmailSent(res?.data?.email_sent !== false)
            setDone(true)
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Pendaftaran gagal. Coba lagi sebentar.')
        } finally {
            setIsLoading(false)
        }
    }

    const handleResendVerification = async () => {
        if (!email.trim() || isResending) return
        setIsResending(true)
        setResendMessage(null)
        try {
            const res = await apiFetch<{ message?: string }>('/auth/resend-verification', {
                method: 'POST',
                body: JSON.stringify({ email: email.trim() }),
            })
            setResendMessage(res?.message || 'Tautan verifikasi baru telah dikirim. Cek kotak masuk atau folder Spam.')
        } catch (err: unknown) {
            setResendMessage(err instanceof Error ? err.message : 'Gagal mengirim ulang email verifikasi.')
        } finally {
            setIsResending(false)
        }
    }

    const heroFooter = (
        <>
            <a href="#daftar" className="transition-colors duration-150 hover:text-brand-100">
                DAFTAR SEKARANG
            </a>
            <span className="font-normal opacity-60">|</span>
            <a href="#pelajari" className="transition-colors duration-150 hover:text-brand-100">
                PELAJARI LEBIH LANJUT
            </a>
        </>
    )

    if (done) {
        return (
            <AuthShell>
                <BrandHero eyebrow="WELCOME TO" footer={heroFooter}>
                    <BrandShowcase
                        id="pelajari"
                        title="Santri Media"
                        tagline="Portal ekosistem digital santri kreatif dan inovatif. Wadah kolaborasi teknologi & multimedia."
                        pills={HERO_PILLS}
                    />
                </BrandHero>

                <FormPanel>
                    <div className="flex flex-col items-center text-center">
                        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 sm:mb-5 sm:h-16 sm:w-16">
                            <MailCheck size={30} strokeWidth={2} />
                        </div>
                        <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-3xl">
                            Langkah berikutnya
                        </h2>
                        <p className="mt-1.5 text-xs font-normal text-slate-500 sm:mt-2 sm:text-sm">
                            Permintaan pendaftaran diterima. Jika email belum terdaftar, selesaikan langkah berikut. Jika akun sudah ada, Anda dapat langsung masuk.
                        </p>
                    </div>

                    <ol className="mt-4 space-y-2 sm:mt-8 sm:space-y-4">
                        {STEPS.map((step, i) => (
                            <li key={step} className="flex gap-3 rounded-xl border border-brand-100 bg-brand-50/60 p-3 sm:gap-4 sm:rounded-2xl sm:p-4">
                                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-extrabold text-white sm:h-7 sm:w-7">
                                    {i + 1}
                                </span>
                                <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                                    {i === 0 ? (
                                        emailSent ? (
                                            <>
                                                Buka email <strong className="font-semibold text-slate-900">{email}</strong> (cek juga folder Spam) dan klik tautan verifikasinya.
                                            </>
                                        ) : (
                                            <>
                                                Email verifikasi ke <strong className="font-semibold text-slate-900">{email}</strong> sedang dibatasi server email. Klik <strong>Kirim Ulang</strong> di bawah atau minta Admin memverifikasi &amp; menyetujui langsung.
                                            </>
                                        )
                                    ) : (
                                        step
                                    )}
                                </p>
                            </li>
                        ))}
                    </ol>

                    {resendMessage && (
                        <p className="mt-3 rounded-xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs text-brand-800">
                            {resendMessage}
                        </p>
                    )}

                    <div className="mt-4 space-y-2.5 sm:mt-6">
                        <button
                            type="button"
                            onClick={handleResendVerification}
                            disabled={isResending}
                            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer sm:min-h-[46px] sm:rounded-2xl sm:text-sm"
                        >
                            {isResending ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={15} aria-hidden="true" />}
                            {isResending ? 'Mengirim ulang...' : 'Kirim Ulang Email Verifikasi'}
                        </button>
                        <button
                            type="button"
                            onClick={() => router.push('/login')}
                            className={submitCls}
                        >
                            Kembali ke Login
                        </button>
                    </div>
                </FormPanel>
            </AuthShell>
        )
    }

    return (
        <AuthShell>
            <BrandHero eyebrow="WELCOME TO" footer={heroFooter}>
                <BrandShowcase
                    id="pelajari"
                    title="Santri Media"
                    tagline="Portal ekosistem digital santri kreatif dan inovatif. Wadah kolaborasi teknologi & multimedia."
                    pills={HERO_PILLS}
                />
            </BrandHero>

            <FormPanel>
                <div id="daftar" className="mb-4 text-center sm:mb-7 lg:text-left">
                    <h2 className="text-xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl sm:font-extrabold">
                        Buat Akun Santri
                    </h2>
                    <p className="mt-1 text-xs font-normal text-slate-500 sm:mt-2 sm:text-sm">
                        Butuh persetujuan admin sebelum akun aktif.
                    </p>
                </div>

                {error && (
                    <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-600 sm:mb-4 sm:p-3 sm:text-sm">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <p>{error}</p>
                    </div>
                )}

                <form id="register-form" onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
                    <div>
                        <label className={labelCls} htmlFor="email">Alamat Email</label>
                        <Input
                            id="email"
                            name="email"
                            type="email"
                            placeholder="nama@pesantren.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            autoComplete="email"
                            required
                            disabled={isLoading}
                            className={fieldCls}
                        />
                    </div>

                    <div>
                        <label className={labelCls} htmlFor="password">Password</label>
                        <div className="relative">
                            <Input
                                id="password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                placeholder="Minimal 8 karakter"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="new-password"
                                minLength={8}
                                required
                                disabled={isLoading}
                                className={fieldCls + ' pr-11'}
                            />
                            <button
                                type="button"
                                aria-label="Tampilkan atau sembunyikan kata sandi"
                                onClick={() => setShowPassword((v) => !v)}
                                className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-slate-400 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-lg"
                            >
                                <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                                    <path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                                </svg>
                            </button>
                        </div>
                    </div>

                    <div>
                        <label className={labelCls} htmlFor="confirm">Ulangi Password</label>
                        <div className="relative">
                            <Input
                                id="confirm"
                                name="confirm"
                                type={showPassword ? 'text' : 'password'}
                                placeholder="Ketik ulang kata sandi"
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                autoComplete="new-password"
                                minLength={8}
                                required
                                disabled={isLoading}
                                className={fieldCls + ' pr-11'}
                            />
                            {confirmPassword.length > 0 && confirmPassword === password && (
                                <Check className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-600" />
                            )}
                        </div>
                    </div>

                    <div className="pt-1 sm:pt-2">
                        <button
                            type="submit"
                            disabled={isLoading}
                            className={submitCls}
                        >
                            {isLoading ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Mendaftarkan...
                                </>
                            ) : (
                                'Daftar Sekarang'
                            )}
                        </button>
                    </div>
                </form>

                <FormDivider label="atau daftar dengan" />

                <OAuthButtons
                    mode="register"
                    disabled={isLoading}
                    onStart={() => setError(null)}
                    onError={setError}
                />

                <div className="mt-4 text-center sm:mt-6">
                    <p className="text-xs text-slate-500">
                        Sudah punya akun?{' '}
                        <button
                            type="button"
                            onClick={() => router.push('/login')}
                            className="relative font-bold text-brand-600 transition hover:text-brand-700 hover:underline before:absolute before:-inset-y-3.5 before:-inset-x-1 before:content-['']"
                        >
                            Masuk sekarang
                        </button>
                    </p>
                </div>
            </FormPanel>
        </AuthShell>
    )
}
