'use client'

import { cn } from '@/lib/utils'

interface KangAhmadMascotProps {
    size?: 'xs' | 'sm' | 'md' | 'lg'
    waving?: boolean
    className?: string
}

const SIZE_MAP = {
    xs: 'w-9 h-9',
    sm: 'w-14 h-14',
    md: 'w-20 h-20 sm:w-24 sm:h-24',
    lg: 'w-24 h-24 sm:w-28 sm:h-28',
}

/**
 * Maskot resmi Santri Media: Kang Ahmad (dari ilustrasi santri berpeci putih & baju koko annur 2).
 * Saat waving=true, layer tangan kanan terpisah berayun halus dari kiri ke kanan di engsel pergelangan.
 */
export function KangAhmadMascot({
    size = 'md',
    waving = true,
    className,
}: KangAhmadMascotProps) {
    if (!waving || size === 'xs') {
        return (
            <div
                className={cn(
                    'relative shrink-0 rounded-full overflow-hidden ring-2 ring-white dark:ring-slate-900 shadow-sm select-none bg-sky-100',
                    SIZE_MAP[size],
                    className
                )}
                aria-hidden="true"
            >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src="/mascot/kang-ahmad-avatar.webp"
                    alt=""
                    className="w-full h-full object-cover"
                />
            </div>
        )
    }

    return (
        <div
            className={cn(
                'relative shrink-0 rounded-full overflow-hidden ring-4 ring-white dark:ring-slate-900 shadow-lg select-none bg-sky-100',
                SIZE_MAP[size],
                className
            )}
            aria-hidden="true"
        >
            {/* Layer 1: Badan & kepala Kang Ahmad stabil */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src="/mascot/kang-ahmad-base.webp"
                alt=""
                className="w-full h-full object-cover"
            />
            {/* Layer 2: Tangan kanan Kang Ahmad melambai halus dari kiri ke kanan */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
                src="/mascot/kang-ahmad-hand.webp"
                alt=""
                className="pointer-events-none absolute inset-0 w-full h-full object-cover animate-kang-ahmad-wave motion-reduce:animate-none"
                style={{ transformOrigin: '21% 39%' }}
            />
        </div>
    )
}
