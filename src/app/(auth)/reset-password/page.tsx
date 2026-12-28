'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Input } from '@/components/ui/Input'
import { AuthShell, BrandHero, BrandShowcase, FormPanel } from '@/components/brand/BrandCanvas'

const fieldCls =
    'min-h-[44px] rounded-xl border-slate-200 bg-[#F4F7F6] dark:bg-slate-900 dark:border-slate-700 px-4 py-2.5 text-[16px] shadow-none transition duration-150 placeholder:text-slate-400 focus-visible:border-brand-500 focus-visible:bg-white dark:focus-visible:bg-slate-950 focus-visible:ring-4 focus-visible:ring-brand-500/15 sm:min-h-[48px] sm:rounded-2xl sm:py-3 sm:text-sm'

const submitCls =
    'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-brand-500 to-brand-400 px-6 py-3 text-xs font-bold tracking-wide text-white shadow-md shadow-brand-500/30 transition-all duration-200 hover:from-brand-700 hover:to-brand-600 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-[48px] sm:rounded-2xl sm:py-3.5 sm:text-sm'

export default function ResetPasswordPage() {
    const router = useRouter()
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [done, setDone] = useState(false)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setError(null)

        if (password.length < 8) {
            setError('Kata sandi baru minimal 8 karakter.')
            return
        }
        if (password !== confirmPassword) {
            setError('Konfirmasi kata sandi tidak sama.')
            return
        }

        setIsLoading(true)
        try {
            const supabase = createClient()
            const { error: updateError } = await supabase.auth.updateUser({ password })
            if (updateError) {
                setError(updateError.message)
                return
            }
            setDone(true)
            setTimeout(() => router.replace('/dashboard'), 1500)
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Gagal memperbarui kata sandi.')
        } finally {
            setIsLoading(false)
        }
    }

    return (
        <AuthShell>
            <BrandHero eyebrow="KATA SANDI BARU">
                <BrandShowcase
                    title="Santri Media"
                    tagline="Buat kata sandi baru yang kuat dan mudah Anda ingat."
                />
            </BrandHero>

            <FormPanel>
                {done ? (
                    <div className="space-y-4 text-center">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-100">
                            <CheckCircle2 size={28} aria-hidden="true" />
                        </div>
                        <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Kata Sandi Diperbarui</h2>
                        <p className="text-xs text-slate-600 sm:text-sm">
                            Kata sandi baru berhasil disimpan. Mengarahkan Anda ke aplikasi...
                        </p>
                        <Link href="/dashboard" className={submitCls}>
                            Buka Dashboard
                        </Link>
                    </div>
                ) : (
                    <>
                        <div className="mb-4 text-center sm:mb-6 lg:text-left">
                            <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">Atur Kata Sandi Baru</h2>
                            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                                Gunakan minimal 8 karakter untuk keamanan akun Anda.
                            </p>
                        </div>

                        {error && (
                            <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-600 sm:text-sm">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                <p>{error}</p>
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-700" htmlFor="new-password">
                                    Kata Sandi Baru
                                </label>
                                <Input
                                    id="new-password"
                                    type="password"
                                    placeholder="Minimal 8 karakter"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    disabled={isLoading}
                                    className={fieldCls}
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-xs font-semibold text-slate-700" htmlFor="confirm-new-password">
                                    Ulangi Kata Sandi Baru
                                </label>
                                <Input
                                    id="confirm-new-password"
                                    type="password"
                                    placeholder="Ketik ulang kata sandi baru"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    autoComplete="new-password"
                                    minLength={8}
                                    required
                                    disabled={isLoading}
                                    className={fieldCls}
                                />
                            </div>
                            <button type="submit" disabled={isLoading} className={submitCls}>
                                {isLoading ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                                        Menyimpan...
                                    </>
                                ) : (
                                    'Simpan Kata Sandi Baru'
                                )}
                            </button>
                        </form>
                    </>
                )}
            </FormPanel>
        </AuthShell>
    )
}
