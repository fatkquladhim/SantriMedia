import { create } from 'zustand'

interface PresenceState {
    onlineUserIds: string[]
    setOnlineUserIds: (ids: string[]) => void
}

export const usePresenceStore = create<PresenceState>((set) => ({
    onlineUserIds: [],
    setOnlineUserIds: (ids) => set({ onlineUserIds: ids }),
}))

export interface PresenceInfo {
    isOnline: boolean
    label: string
}

const ONLINE_WINDOW_MS = 3 * 60 * 1000

export function formatUserPresence(
    userId: string | null | undefined,
    lastSeenAt: string | null | undefined,
    onlineUserIds: string[],
    nowMs: number
): PresenceInfo {
    if (userId && onlineUserIds.includes(userId)) {
        return { isOnline: true, label: 'Online' }
    }

    if (!lastSeenAt) {
        return { isOnline: false, label: 'Belum tercatat aktif' }
    }

    const seenMs = Date.parse(lastSeenAt)
    if (Number.isNaN(seenMs)) {
        return { isOnline: false, label: 'Offline' }
    }

    const diffMs = Math.max(0, nowMs - seenMs)
    if (diffMs < ONLINE_WINDOW_MS) {
        return { isOnline: true, label: 'Online' }
    }

    const mins = Math.floor(diffMs / 60_000)
    if (mins < 60) {
        return { isOnline: false, label: `Aktif ${mins} menit yang lalu` }
    }

    const hours = Math.floor(mins / 60)
    if (hours < 24) {
        return { isOnline: false, label: `Aktif ${hours} jam yang lalu` }
    }

    const days = Math.floor(hours / 24)
    if (days < 7) {
        return { isOnline: false, label: `Aktif ${days} hari yang lalu` }
    }

    const formatted = new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
    }).format(new Date(seenMs))
    return { isOnline: false, label: `Aktif ${formatted}` }
}
