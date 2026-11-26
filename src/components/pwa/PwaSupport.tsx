'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import { Download, Share, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const DISMISSED_KEY = 'pwa_install_dismissed_v1'
const emptySubscribe = () => () => {}

function getIsStandalone(): boolean {
    if (typeof window === 'undefined') return false
    return (
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    )
}

function getIosHintSnapshot(): boolean {
    if (typeof window === 'undefined') return false
    if (getIsStandalone() || localStorage.getItem(DISMISSED_KEY)) return false
    const ua = navigator.userAgent
    const isIos = /iPad|iPhone|iPod/.test(ua) && !(window as Window & { MSStream?: unknown }).MSStream
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
    return isIos && isSafari
}

export function PwaSupport() {
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
    const [dismissed, setDismissed] = useState(false)
    const showIosHint = useSyncExternalStore(emptySubscribe, getIosHintSnapshot, () => false)

    useEffect(() => {
        if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch(() => {})
        }

        if (getIsStandalone() || localStorage.getItem(DISMISSED_KEY)) return

        const handleBeforeInstallPrompt = (e: Event) => {
            e.preventDefault()
            setDeferredPrompt(e as BeforeInstallPromptEvent)
        }
        const handleAppInstalled = () => {
            setDeferredPrompt(null)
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
        setDeferredPrompt(null)
        try {
            localStorage.setItem(DISMISSED_KEY, '1')
        } catch {}
    }

    const handleInstall = async () => {
        if (!deferredPrompt) return
        await deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        if (choice.outcome === 'accepted') {
            setDeferredPrompt(null)
        } else {
            handleDismiss()
        }
    }

    if (dismissed || (!deferredPrompt && !showIosHint)) return null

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
                            : 'Ketuk tombol Bagikan di Safari lalu pilih Tambah ke Layar Utama.'}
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
