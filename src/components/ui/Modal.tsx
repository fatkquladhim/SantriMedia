import React, { useEffect } from 'react'
import { X } from 'lucide-react'
import { createPortal } from 'react-dom'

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

// Modal bisa bertumpuk (form alat + kelola kategori), jadi scroll-lock dan Esc mengikuti urutan paling atas.
const modalStack: symbol[] = []

export function Modal({
    isOpen,
    onClose,
    title,
    description,
    children,
    footer,
    size = 'md'
}: ModalProps) {
    const stackId = React.useMemo(() => Symbol('modal'), [])
    const titleId = React.useId()

    useEffect(() => {
        if (!isOpen) return
        modalStack.push(stackId)
        document.body.style.overflow = 'hidden'
        const handleEsc = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && modalStack[modalStack.length - 1] === stackId) onClose()
        }
        document.addEventListener('keydown', handleEsc)
        return () => {
            document.removeEventListener('keydown', handleEsc)
            const index = modalStack.lastIndexOf(stackId)
            if (index >= 0) modalStack.splice(index, 1)
            if (modalStack.length === 0) document.body.style.overflow = ''
        }
    }, [isOpen, onClose, stackId])
    
    if (!isOpen) return null

    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
                className="absolute inset-0 bg-slate-900/45 animate-in fade-in duration-150"
                onClick={onClose}
                aria-hidden="true"
            />

            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className={`
                relative w-full ${sizes[size]} max-h-[90dvh] bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 
                flex flex-col animate-in zoom-in-95 duration-150 overflow-hidden
            `}>
                <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2 shrink-0 sm:p-6">
                    <div className="space-y-1 min-w-0">
                        <h3 id={titleId} className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">{title}</h3>
                        {description && <p className="text-sm text-slate-500 dark:text-slate-400">{description}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup dialog"
                        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors -mr-2 cursor-pointer"
                    >
                        <X size={20} aria-hidden="true" />
                    </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
                    {children}
                </div>

                {footer && (
                    <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex flex-wrap items-center justify-end gap-2 sm:gap-3 shrink-0 sm:p-6">
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body
    )
}
