// src/components/brand/Logo.tsx
// Aset identitas Santri Media. Logo memakai berkas resmi /public/logo.png.

import Image from 'next/image'

export function BrandMark({
    size = 40,
    className = '',
    priority = false,
}: {
    size?: number
    className?: string
    priority?: boolean
}) {
    return (
        <Image
            src="/logo.png"
            alt="Logo Santri Media"
            width={385}
            height={474}
            priority={priority}
            className={className}
            style={{ width: size, height: size, objectFit: 'contain' }}
        />
    )
}

export function BrandWordmark({
    tone = 'light',
    className = '',
}: {
    tone?: 'light' | 'dark'
    className?: string
}) {
    return (
        <span
            className={`font-display font-extrabold tracking-tight leading-tight ${tone === 'light' ? 'text-white' : 'text-slate-900'
                } ${className}`}
        >
            Santri Media
        </span>
    )
}

export function BrandLockup({
    size = 40,
    tone = 'light',
    className = '',
    wordmarkClassName = 'text-2xl',
}: {
    size?: number
    tone?: 'light' | 'dark'
    className?: string
    wordmarkClassName?: string
}) {
    return (
        <div className={`flex items-center gap-3 ${className}`}>
            <BrandMark size={size} />
            <BrandWordmark tone={tone} className={wordmarkClassName} />
        </div>
    )
}
