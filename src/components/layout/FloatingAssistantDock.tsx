'use client'

import { useState } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Bot } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { KangAhmadMascot } from '@/components/onboarding/KangAhmadMascot'
import { cn } from '@/lib/utils'

const QuickGuideModal = dynamic(
    () => import('@/components/onboarding/QuickGuide').then((m) => m.QuickGuideModal),
    { ssr: false }
)
const MascotTour = dynamic(
    () => import('@/components/onboarding/QuickGuide').then((m) => m.MascotTour),
    { ssr: false }
)

/**
 * Balon mengambang (Floating Assistant Dock) tepat di atas tombol Search pada mobile
 * dan di pojok kanan bawah pada desktop: berisi akses cepat Asisten AI & Panduan Kang Ahmad.
 */
export function FloatingAssistantDock() {
    const pathname = usePathname()
    const { user } = useAuthStore()
    const [isGuideOpen, setIsGuideOpen] = useState(false)

    if (!user) return null
    // Sembunyikan di ruang chat tugas agar tidak menutupi kolom ketik chat.
    const isTaskChat = pathname.startsWith('/dashboard/tasks/') && pathname !== '/dashboard/tasks'
    if (isTaskChat) return null

    const isAiPage = pathname === '/dashboard/ai' || pathname.startsWith('/dashboard/admin/ai')

    return (
        <>
            <div
                aria-label="Akses cepat Asisten AI dan Panduan Kang Ahmad"
                className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] lg:right-6 lg:bottom-6 z-30 flex flex-col items-end gap-2.5 pointer-events-none"
            >
                {!isAiPage && (
                    <Link
                        href="/dashboard/ai"
                        aria-label="Buka Asisten AI Santri Media"
                        title="Asisten AI Santri Media"
                        className="group pointer-events-auto relative flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 hover:bg-brand-700 text-white shadow-[0_8px_24px_rgba(2,132,199,0.38)] border border-brand-400/50 transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                    >
                        <Bot size={21} aria-hidden="true" />
                        <span className="pointer-events-none hidden lg:block absolute right-14 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                            Asisten AI
                        </span>
                    </Link>
                )}

                <button
                    type="button"
                    data-tour="guide-trigger"
                    onClick={() => setIsGuideOpen(true)}
                    aria-label="Tanya Kang Ahmad (Panduan)"
                    title="Tanya Kang Ahmad (Panduan)"
                    className={cn(
                        'group pointer-events-auto relative flex h-12 w-12 items-center justify-center rounded-full bg-white dark:bg-slate-900 border-2 border-brand-400/80 dark:border-brand-500/70 shadow-[0_8px_24px_rgba(15,23,42,0.22)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.55)] transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 cursor-pointer'
                    )}
                >
                    <KangAhmadMascot size="xs" waving className="h-10 w-10 ring-0 shadow-none" />
                    <span className="pointer-events-none hidden lg:block absolute right-14 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                        Panduan Kang Ahmad
                    </span>
                </button>
            </div>

            {isGuideOpen && (
                <QuickGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
            )}

            <MascotTour />
        </>
    )
}
