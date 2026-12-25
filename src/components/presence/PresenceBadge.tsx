'use client'

import { useSyncExternalStore } from 'react'
import { formatUserPresence, usePresenceStore } from '@/stores/presenceStore'
import { cn } from '@/lib/utils'

// Satu timer global per tab browser agar 100 baris tabel tidak membuat 100 setInterval.
let currentMinuteMs = Date.now()
let clockTimer: number | null = null
const listeners = new Set<() => void>()

function subscribeClock(listener: () => void) {
    listeners.add(listener)
    if (typeof window !== 'undefined' && clockTimer === null) {
        clockTimer = window.setInterval(() => {
            currentMinuteMs = Date.now()
            listeners.forEach((cb) => cb())
        }, 60_000)
    }
    return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && clockTimer !== null && typeof window !== 'undefined') {
            window.clearInterval(clockTimer)
            clockTimer = null
        }
    }
}

const getClockSnapshot = () => currentMinuteMs

interface PresenceBadgeProps {
    userId?: string | null
    lastSeenAt?: string | null
    className?: string
    compact?: boolean
}

export function PresenceBadge({ userId, lastSeenAt, className, compact = false }: PresenceBadgeProps) {
    const isOnline = usePresenceStore((s) => Boolean(userId && s.onlineUserIds.includes(userId)))
    const nowMs = useSyncExternalStore(subscribeClock, getClockSnapshot, getClockSnapshot)

    const info = formatUserPresence(userId, lastSeenAt, isOnline && userId ? [userId] : [], nowMs)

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
