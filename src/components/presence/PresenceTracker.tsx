'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { usePresenceStore } from '@/stores/presenceStore'
import { createClient } from '@/lib/supabase/client'
import { apiFetch } from '@/lib/api'

const HEARTBEAT_INTERVAL_MS = 180_000
const VISIBILITY_COOLDOWN_MS = 60_000

/**
 * Presence hemat skala (1.000+ user):
 * 1) Heartbeat ringan ke POST /auth/heartbeat tiap 3 menit (dibatasi cooldown 60 dtk saat ganti tab)
 *    untuk status "Aktif X menit lalu" di seluruh halaman tanpa fan-out WebSocket global O(N^2).
 * 2) Supabase Realtime Presence hanya diaktifkan di ruang kolaborasi aktif (/dashboard/tasks/[id])
 *    dengan nama channel per-tugas agar pesan hanya beredar ke peserta tugas itu saja.
 */
export function PresenceTracker() {
    const userId = useAuthStore((s) => s.user?.id)
    const pathname = usePathname()
    const setOnlineUserIds = usePresenceStore((s) => s.setOnlineUserIds)
    const lastHeartbeatRef = useRef<number>(0)

    const taskMatch = pathname?.match(/^\/dashboard\/tasks\/([0-9a-f-]{36})$/i)
    const activeTaskRoomId = taskMatch ? taskMatch[1] : null

    useEffect(() => {
        if (!userId) {
            setOnlineUserIds([])
            return
        }

        const sendHeartbeat = (force = false) => {
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
            const now = Date.now()
            if (!force && now - lastHeartbeatRef.current < VISIBILITY_COOLDOWN_MS) return
            lastHeartbeatRef.current = now
            void apiFetch('/auth/heartbeat', { method: 'POST' }).catch(() => {})
        }

        sendHeartbeat(true)
        const timer = window.setInterval(() => sendHeartbeat(true), HEARTBEAT_INTERVAL_MS)
        const onVisibility = () => {
            if (document.visibilityState === 'visible') sendHeartbeat(false)
        }
        document.addEventListener('visibilitychange', onVisibility)

        return () => {
            window.clearInterval(timer)
            document.removeEventListener('visibilitychange', onVisibility)
        }
    }, [userId, setOnlineUserIds])

    useEffect(() => {
        if (!userId || !activeTaskRoomId) {
            setOnlineUserIds([])
            return
        }

        const supabase = createClient()
        const channel = supabase.channel(`presence-task-${activeTaskRoomId}`, {
            config: { presence: { key: userId } },
        })

        const syncOnline = () => {
            const state = channel.presenceState()
            setOnlineUserIds(Object.keys(state))
        }

        channel
            .on('presence', { event: 'sync' }, syncOnline)
            .on('presence', { event: 'join' }, syncOnline)
            .on('presence', { event: 'leave' }, syncOnline)
            .subscribe(async (status) => {
                if (status === 'SUBSCRIBED') {
                    await channel.track({ user_id: userId, online_at: new Date().toISOString() })
                }
            })

        return () => {
            setOnlineUserIds([])
            void supabase.removeChannel(channel)
        }
    }, [userId, activeTaskRoomId, setOnlineUserIds])

    return null
}
