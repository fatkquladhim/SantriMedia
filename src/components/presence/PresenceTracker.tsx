'use client'

import { useEffect } from 'react'
import { useAuthStore } from '@/stores/authStore'
import { usePresenceStore } from '@/stores/presenceStore'
import { createClient } from '@/lib/supabase/client'
import { apiFetch } from '@/lib/api'

const HEARTBEAT_INTERVAL_MS = 180_000

/**
 * Menjalankan Presence hybrid:
 * 1) Supabase Realtime Presence channel untuk status titik hijau "Online" instan.
 * 2) Heartbeat ringan ke POST /auth/heartbeat tiap 3 menit (saat tab aktif) untuk teks "Aktif X menit lalu".
 */
export function PresenceTracker() {
    const userId = useAuthStore((s) => s.user?.id)
    const setOnlineUserIds = usePresenceStore((s) => s.setOnlineUserIds)

    useEffect(() => {
        if (!userId) {
            setOnlineUserIds([])
            return
        }

        const supabase = createClient()
        const channel = supabase.channel('santri-media-presence', {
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

        const sendHeartbeat = () => {
            if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
            void apiFetch('/auth/heartbeat', { method: 'POST' }).catch(() => {})
        }

        sendHeartbeat()
        const timer = window.setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS)
        const onVisibility = () => {
            if (document.visibilityState === 'visible') {
                sendHeartbeat()
                void channel.track({ user_id: userId, online_at: new Date().toISOString() }).catch(() => {})
            }
        }
        document.addEventListener('visibilitychange', onVisibility)

        return () => {
            window.clearInterval(timer)
            document.removeEventListener('visibilitychange', onVisibility)
            void supabase.removeChannel(channel)
        }
    }, [userId, setOnlineUserIds])

    return null
}
