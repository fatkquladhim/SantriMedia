'use client'

import React from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

interface ModalProps {
    isOpen: boolean
    onClose: () => void
    title: string
    description?: string
    children: React.ReactNode
    footer?: React.ReactNode
    size?: 'sm' | 'md' | 'lg' | 'xl'
}

const sizes = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
}

/**
 * Dialog aksesibel berbasis Radix UI (focus trap otomatis, fokus awal, pemulihan fokus saat tutup,
 * serta manajemen Escape & scroll-lock untuk modal bertumpuk).
 */
export function Modal({
    isOpen,
    onClose,
    title,
    description,
    children,
    footer,
    size = 'md',
}: ModalProps) {
    return (
        <Dialog.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose() }}>
            <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-[3px] animate-in fade-in duration-200" />
                <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 pointer-events-none">
                    <Dialog.Content
                        aria-describedby={description ? undefined : undefined}
                        className={`
                            pointer-events-auto relative w-full ${sizes[size]} max-h-[90dvh]
                            bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl
                            shadow-[0_24px_70px_rgba(2,6,23,0.45)] border-t sm:border border-slate-200/90 dark:border-slate-700/80
                            flex flex-col animate-in fade-in duration-150 overflow-hidden focus:outline-none
                        `}
                    >
                        {/* Mobile bottom-sheet grab handle */}
                        <div className="sm:hidden flex justify-center pt-2.5 pb-1 shrink-0" aria-hidden="true">
                            <span className="h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
                        </div>

                        <div className="px-5 py-3.5 sm:px-6 sm:py-4 border-b border-slate-100 dark:border-slate-800/90 flex items-start justify-between gap-3 shrink-0">
                            <div className="space-y-0.5 min-w-0">
                                <Dialog.Title className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-snug">
                                    {title}
                                </Dialog.Title>
                                {description ? (
                                    <Dialog.Description className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                                        {description}
                                    </Dialog.Description>
                                ) : (
                                    <Dialog.Description className="sr-only">{title}</Dialog.Description>
                                )}
                            </div>
                            <Dialog.Close asChild>
                                <button
                                    type="button"
                                    aria-label="Tutup dialog"
                                    className="flex h-11 w-11 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors -mr-1.5 -mt-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 cursor-pointer"
                                >
                                    <X size={18} aria-hidden="true" />
                                </button>
                            </Dialog.Close>
                        </div>

                        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:pb-5 custom-scrollbar">
                            {children}
                        </div>

                        {footer && (
                            <div className="px-5 py-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] sm:px-6 sm:py-4 border-t border-slate-100 dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-900/90 flex flex-wrap items-center justify-end gap-2.5 shrink-0">
                                {footer}
                            </div>
                        )}
                    </Dialog.Content>
                </div>
            </Dialog.Portal>
        </Dialog.Root>
    )
}
