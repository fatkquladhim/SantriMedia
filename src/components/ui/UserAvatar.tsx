'use client'

import { useState } from 'react'
import { cn } from '@/lib/utils'

const SIZE_MAP = {
    xs: { box: 'h-6 w-6 text-[11px]', px: 24 },
    sm: { box: 'h-8 w-8 text-xs', px: 32 },
    md: { box: 'h-10 w-10 text-sm', px: 40 },
    lg: { box: 'h-12 w-12 text-base', px: 48 },
    xl: { box: 'h-16 w-16 text-xl', px: 64 },
} as const

const ROUNDED_MAP = {
    full: 'rounded-full',
    xl: 'rounded-xl',
    '2xl': 'rounded-2xl',
} as const

interface UserAvatarProps {
    src?: string | null
    name?: string | null
    size?: keyof typeof SIZE_MAP
    rounded?: keyof typeof ROUNDED_MAP
    className?: string
}

export function UserAvatar({
    src,
    name,
    size = 'sm',
    rounded = 'full',
    className,
}: UserAvatarProps) {
    const [failedSrc, setFailedSrc] = useState<string | null>(null)
    const { box, px } = SIZE_MAP[size]
    const showImage = Boolean(src && failedSrc !== src)
    const initial = (name?.trim().charAt(0) || 'U').toUpperCase()

    return (
        <div
            className={cn(
                'shrink-0 aspect-square overflow-hidden flex items-center justify-center font-bold bg-brand-100 text-brand-700 border border-brand-200/70 dark:bg-brand-900/50 dark:text-brand-300 dark:border-brand-800/60',
                box,
                ROUNDED_MAP[rounded],
                className
            )}
        >
            {showImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                    src={src as string}
                    alt={name ? `Foto ${name}` : ''}
                    width={px}
                    height={px}
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedSrc(src || null)}
                    className="h-full w-full object-cover"
                />
            ) : (
                <span aria-hidden="true">{initial}</span>
            )}
        </div>
    )
}
