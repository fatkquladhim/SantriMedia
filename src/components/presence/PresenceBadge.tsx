'use client'

import { useEffect, useState } from 'react'
import { formatUserPresence, usePresenceStore } from '@/stores/presenceStore'
import { cn } from '@/lib/utils'

interface PresenceBadgeProps {
    userId?: string | null
    lastSeenAt?: string | null
    className?: string
    compact?: boolean
}

export function PresenceBadge({ userId, lastSeenAt, className, compact = false }: PresenceBadgeProps) {
    const onlineUserIds = usePresenceStore((s) => s.onlineUserIds)
    const [nowMs, setNowMs] = useState(() => Date.now())

    useEffect(() => {
        const timer = window.setInterval(() => setNowMs(Date.now()), 60_000)
        return () => window.clearInterval(timer)
    }, [])

    const info = formatUserPresence(userId, lastSeenAt, onlineUserIds, nowMs)

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 text-xs font-medium',
                info.isOnline
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400',
                compact && 'text-[11px]',
                className
            )}
            title={info.label}
        >
            <span
                className={cn(
                    'h-2 w-2 rounded-full shrink-0',
                    info.isOnline ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                )}
                aria-hidden="true"
            />
            <span className="truncate">{info.label}</span>
        </span>
    )
}
