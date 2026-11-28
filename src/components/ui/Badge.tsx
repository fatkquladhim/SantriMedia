// src/components/ui/Badge.tsx
import React from 'react'

type BadgeVariant = 'default' | 'outline' | 'success' | 'warning' | 'error' | 'info'

interface BadgeProps {
    children: React.ReactNode
    variant?: BadgeVariant
    className?: string
}

const variants: Record<BadgeVariant, string> = {
    // Biarkan default mengikuti fallback globals.css agar className warna semantik (mis. emerald) tidak tertimpa dark:bg-slate-800
    default: 'bg-slate-100 text-slate-800 border-slate-200',
    outline: 'bg-transparent text-slate-600 border-slate-200 dark:text-slate-300 dark:border-slate-700',
    success: 'bg-brand-50 text-brand-700 border-brand-100 dark:bg-brand-900/35 dark:text-brand-300 dark:border-brand-700/40',
    warning: 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    error: 'bg-rose-50 text-rose-700 border-rose-100 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    info: 'bg-brand-50 text-brand-700 border-brand-100 dark:bg-brand-900/35 dark:text-brand-300 dark:border-brand-700/40',
}

export function Badge({ children, variant = 'default', className = '' }: BadgeProps) {
    return (
        <span className={`
      inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border
      ${variants[variant]}
      ${className}
    `}>
            {children}
        </span>
    )
}