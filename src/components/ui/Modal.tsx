// src/components/ui/Modal.tsx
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

// Modal bisa bertumpuk (form alat + kelola kategori), jadi scroll-lock dan Esc harus mengikuti
// urutan paling atas supaya menutup satu dialog tidak melepas lock atau menutup semua dialog.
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
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-300"
                onClick={onClose}
            />

            {/* Modal Content */}
            <div className={`
                relative w-full ${sizes[size]} bg-white rounded-xl shadow-2xl border border-slate-200 
                flex flex-col animate-in zoom-in-95 duration-300 overflow-hidden
            `}>
                {/* Header */}
                <div className="p-4 border-b border-slate-100 flex items-start justify-between sm:p-6">
                    <div className="space-y-1">
                        <h3 className="text-xl font-bold text-slate-900">{title}</h3>
                        {description && <p className="text-sm text-slate-500">{description}</p>}
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Tutup"
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-50 transition-colors -mr-2"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Body */}
                <div className="overflow-y-auto p-4 max-h-[70vh] sm:p-6">
                    {children}
                </div>

                {/* Footer */}
                {footer && (
                    <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-end gap-3 sm:p-6">
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body
    )
}