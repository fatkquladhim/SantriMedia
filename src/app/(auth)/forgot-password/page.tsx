'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowLeft, Loader2, MailCheck } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Input } from '@/components/ui/Input'
import { AuthShell, BrandHero, BrandShowcase, FormPanel } from '@/components/brand/BrandCanvas'

const fieldCls =
    'min-h-[44px] rounded-xl border-slate-200 bg-[#F4F7F6] dark:bg-slate-900 dark:border-slate-700 px-4 py-2.5 text-[16px] shadow-none transition duration-150 placeholder:text-slate-400 focus-visible:border-brand-500 focus-visible:bg-white dark:focus-visible:bg-slate-950 focus-visible:ring-4 focus-visible:ring-brand-500/15 sm:min-h-[48px] sm:rounded-2xl sm:py-3 sm:text-sm'

const submitCls =
    'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-6 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm'

export default function ForgotPasswordPage() {
    const [email, setEmail] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [sent, setSent] = useState(false)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)
        const trimmed = email.trim()
        if (!trimmed) {
            setError('Masukkan alamat email yang terdaftar.')
            return
        }

        setIsLoading(true)
        try {
            const supabase = createClient()
            const { error: resetError } = await supabase.auth.resetPasswordForEmail(trimmed, {
                redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
            })
            if (resetError) {
                setError(resetError.message)
            } else {
                setSent(true)
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Gagal mengirim tautan reset kata sandi.')
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <AuthShell>
            <BrandHero eyebrow="PEMULIHAN AKUN">
                <BrandShowcase
                    title="Santri Media"
                    tagline="Atur ulang kata sandi akun Anda dengan cepat melalui tautan email terdaftar."
                />
            </BrandHero>

            <FormPanel>
                {sent ? (
                    <div className="space-y-4 text-center">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100">
                            <MailCheck size={28} aria-hidden="true" />
                        </div>
                        <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Tautan Reset Terkirim</h2>
                        <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                            Jika email <strong className="text-slate-900">{email}</strong> terdaftar, tautan untuk membuat kata sandi baru sudah dikirim ke kotak masuk Anda (cek juga folder Spam).
                        </p>
                        <p className="text-xs text-slate-500">
                            Tidak bisa mengakses email? Hubungi Admin untuk meminta tautan reset manual.
                        </p>
                        <Link href="/login" className={submitCls}>
                            Kembali ke Halaman Masuk
                        </Link>
                    </div>
                ) : (
                    <>
                        <div className="mb-4 text-center sm:mb-6 lg:text-left">
                            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Lupa Kata Sandi?</h2>
                            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                                Masukkan email terdaftar untuk menerima tautan reset kata sandi.
                            </p>
                        </div>

                        {error && (
                            <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-600 sm:text-sm">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                <p>{error}</p>
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-700" htmlFor="reset-email">
                                    Alamat Email
                                </label>
                                <Input
                                    id="reset-email"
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
                            <button type="submit" disabled={isLoading} className={submitCls}>
                                {isLoading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                        Mengirim Tautan...
                                    </>
                                ) : (
                                    'Kirim Tautan Reset'
                                )}
                            </button>
                        </form>

                        <div className="mt-5 text-center">
                            <Link
                                href="/login"
                                className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline"
                            >
                                <ArrowLeft size={14} aria-hidden="true" /> Kembali ke halaman masuk
                            </Link>
                        </div>
                    </>
                )}
            </FormPanel>
        </AuthShell>
    )
}
