'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISSED_KEY = 'pwa_install_dismissed_v1'
const emptySubscribe = () => () => {}

// Simpan prompt lintas halaman supaya tombol Pasang di Pengaturan tetap aktif meski user sudah berpindah rute.
let sharedPrompt: BeforeInstallPromptEvent | null = null
const promptListeners = new Set<() => void>()

function setSharedPrompt(next: BeforeInstallPromptEvent | null) {
    sharedPrompt = next
    promptListeners.forEach((fn) => fn())
}

function subscribePrompt(callback: () => void) {
    promptListeners.add(callback)
    return () => { promptListeners.delete(callback) }
}

function getSharedPrompt() {
    return sharedPrompt
}

function getIsStandalone(): boolean {
    if (typeof window === 'undefined') return false
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    )
}

function getPlatformHint(): 'ios-safari' | 'ios-other' | 'other' {
    if (typeof window === 'undefined') return 'other'
    const ua = navigator.userAgent
    const isIos = /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream
    if (!isIos) return 'other'
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
    return isSafari ? 'ios-safari' : 'ios-other'
}

function getDismissedSnapshot(): boolean {
    if (typeof window === 'undefined') return false
    try {
        return Boolean(localStorage.getItem(DISMISSED_KEY))
    } catch {
        return false
    }
}

function getBannerIosSnapshot(): 'ios-safari' | 'ios-other' | null {
    if (typeof window === 'undefined') return null
    if (getIsStandalone() || getDismissedSnapshot()) return null
    const hint = getPlatformHint()
    return hint === 'other' ? null : hint
}

export function PwaSupport() {
    const deferredPrompt = useSyncExternalStore(subscribePrompt, getSharedPrompt, () => null)
    const [dismissed, setDismissed] = useState(false)
    const iosHint = useSyncExternalStore(emptySubscribe, getBannerIosSnapshot, () => null)
    const isStandalone = useSyncExternalStore(emptySubscribe, getIsStandalone, () => false)
    const wasDismissedBefore = useSyncExternalStore(emptySubscribe, getDismissedSnapshot, () => false)

    useEffect(() => {
        if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch(() => {})
        }

        const handleBeforeInstallPrompt = (e: Event) => {
            e.preventDefault()
            setSharedPrompt(e as BeforeInstallPromptEvent)
        }
        const handleAppInstalled = () => {
            setSharedPrompt(null)
        }

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
        window.addEventListener('appinstalled', handleAppInstalled)
        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
            window.removeEventListener('appinstalled', handleAppInstalled)
        }
    }, [])

    const handleDismiss = () => {
        setDismissed(true)
        try {
            localStorage.setItem(DISMISSED_KEY, '1')
        } catch {}
    }

    const handleInstall = async () => {
        if (!deferredPrompt) return
        await deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        if (choice.outcome === 'accepted') {
            setSharedPrompt(null)
        } else {
            handleDismiss()
        }
    }

    if (isStandalone || dismissed || wasDismissedBefore || (!deferredPrompt && !iosHint)) return null

    return (
        <div className="mb-4 lg:hidden rounded-2xl bg-white dark:bg-slate-900 border border-brand-200 dark:border-brand-800/60 p-3.5 shadow-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 shrink-0 rounded-xl bg-brand-50 dark:bg-brand-900/40 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                    {deferredPrompt ? <Download size={20} aria-hidden="true" /> : <Share size={20} aria-hidden="true" />}
                </div>
                <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">Pasang Santri Media</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
                        {deferredPrompt
                            ? 'Akses lebih cepat langsung dari layar utama.'
                            : iosHint === 'ios-safari'
                              ? 'Ketuk tombol Bagikan di Safari lalu pilih Tambah ke Layar Utama.'
                              : 'Buka di Safari, ketuk Bagikan, lalu pilih Tambah ke Layar Utama.'}
                    </p>
                </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
                {deferredPrompt && (
                    <Button
                        type="button"
                        size="sm"
                        onClick={handleInstall}
                        className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl px-3.5"
                    >
                        Pasang
                    </Button>
                )}
                <button
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Tutup ajakan pasang aplikasi"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                    <X size={18} aria-hidden="true" />
                </button>
            </div>
        </div>
    )
}

/**
 * Kartu pemasangan aplikasi permanen (Android, iOS, dan Desktop Windows/macOS/Linux) untuk halaman Pengaturan.
 */
export function InstallAppCard() {
    const deferredPrompt = useSyncExternalStore(subscribePrompt, getSharedPrompt, () => null)
    const isStandalone = useSyncExternalStore(emptySubscribe, getIsStandalone, () => false)
    const platform = useSyncExternalStore(emptySubscribe, getPlatformHint, () => 'other' as const)
    const [installing, setInstalling] = useState(false)

    const handleInstall = async () => {
        if (!deferredPrompt) return
        setInstalling(true)
        try {
            await deferredPrompt.prompt()
            const choice = await deferredPrompt.userChoice
            if (choice.outcome === 'accepted') setSharedPrompt(null)
        } finally {
            setInstalling(false)
        }
    }

    return (
        <div className="space-y-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
                <Smartphone size={18} className="text-brand-600 shrink-0" aria-hidden="true" />
                <h3 className="text-base sm:text-lg font-bold text-slate-800">Pasang Aplikasi (PWA)</h3>
            </div>
            {isStandalone ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700">
                    <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
                    <span>Santri Media sudah berjalan sebagai aplikasi terpasang di perangkat ini.</span>
                </div>
            ) : deferredPrompt ? (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-brand-200/80 bg-brand-50/40 p-3.5">
                    <p className="text-xs sm:text-sm text-slate-600">
                        Pasang Santri Media di perangkat ini (Android, Windows, macOS, atau Linux) agar dapat dibuka langsung seperti aplikasi tanpa membuka browser terlebih dahulu.
                    </p>
                    <Button
                        type="button"
                        size="sm"
                        isLoading={installing}
                        onClick={handleInstall}
                        className="shrink-0 bg-brand-600 hover:bg-brand-700 text-white rounded-xl gap-1.5"
                    >
                        <Download size={15} aria-hidden="true" /> Pasang Sekarang
                    </Button>
                </div>
            ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs sm:text-sm text-slate-600 space-y-1">
                    {platform === 'ios-safari' ? (
                        <p>
                            Di iPhone/iPad (Safari): ketuk tombol <strong>Bagikan (Share)</strong> di bagian bawah browser, lalu pilih <strong>Tambah ke Layar Utama</strong>.
                        </p>
                    ) : platform === 'ios-other' ? (
                        <p>
                            Di iPhone/iPad: buka halaman ini menggunakan <strong>Safari</strong>, ketuk tombol <strong>Bagikan</strong>, lalu pilih <strong>Tambah ke Layar Utama</strong>.
                        </p>
                    ) : (
                        <p>
                            Berlaku untuk Android, iPhone/iPad, Windows, dan macOS. Gunakan ikon <strong>Install / Pasang</strong> di address bar Chrome/Edge, atau menu browser <strong>Tambahkan ke Layar Utama</strong>.
                        </p>
                    )}
                </div>
            )}
        </div>
    )
}
