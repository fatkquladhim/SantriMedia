'use client'

// src/components/ui/ConfirmDialog.tsx
// Pengganti window.confirm()/prompt() — tidak bisa di-styling dan terblokir di beberapa browser mobile.
import { useState } from 'react'
import { Modal } from './Modal'
import { Button } from './Button'

interface ConfirmDialogProps {
    isOpen: boolean
    title: string
    description?: string
    confirmLabel?: string
    cancelLabel?: string
    tone?: 'brand' | 'danger'
    /** Minta alasan lewat input, bukan window.prompt(). */
    requireReason?: boolean
    /** Tetap minta alasan, tapi boleh dikosongkan. */
    optionalReason?: boolean
    reasonLabel?: string
    isLoading?: boolean
    onConfirm: (reason?: string) => void | Promise<void>
    onClose: () => void
}

export function ConfirmDialog({ isOpen, ...props }: ConfirmDialogProps) {
    // Tubuh dialog di-mount ulang setiap kali dibuka, jadi alasan tidak perlu
    // di-reset lewat effect (dan ikut bersih saat target konfirmasi berganti).
    if (!isOpen) return null
    return (
        <Modal isOpen onClose={props.onClose} title={props.title} description={props.description} size="sm">
            <ConfirmBody key={`${props.title}:${props.requireReason}:${props.optionalReason}`} {...props} />
        </Modal>
    )
}

function ConfirmBody({
    confirmLabel = 'Ya, Lanjutkan',
    cancelLabel = 'Batal',
    tone = 'brand',
    requireReason = false,
    optionalReason = false,
    reasonLabel = 'Alasan',
    isLoading = false,
    onConfirm,
    onClose,
}: Omit<ConfirmDialogProps, 'isOpen'>) {
    const [reason, setReason] = useState('')

    const showReason = requireReason || optionalReason
    const blocked = requireReason && !optionalReason && reason.trim().length === 0

    return (
        <div className="space-y-4">
            {showReason && (
                <div className="space-y-1.5">
                    <label htmlFor="confirm-reason" className="block text-sm font-semibold text-slate-700">
                        {reasonLabel}{optionalReason && !requireReason ? ' (opsional)' : ''}
                    </label>
                    <textarea
                        id="confirm-reason"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        rows={3}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[16px] sm:text-sm focus:border-brand-500 focus:outline-none"
                        placeholder="Tulis alasan singkat..."
                    />
                </div>
            )}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button variant="outline" onClick={onClose} className="min-h-[44px] w-full sm:w-auto">
                    {cancelLabel}
                </Button>
                <Button
                    onClick={() => onConfirm(showReason ? reason.trim() : undefined)}
                    disabled={blocked}
                    isLoading={isLoading}
                    variant={tone === 'danger' ? 'destructive' : 'default'}
                    className="w-full sm:w-auto"
                >
                    {confirmLabel}
                </Button>
            </div>
        </div>
    )
}
