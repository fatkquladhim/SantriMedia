// src/stores/authStore.ts
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createClient } from '@/lib/supabase/client'
import { invalidateCache } from '@/hooks/useApi'
import type { ApiDataResponse, UserApi } from '@/types/api'
import { getUserPermissionNames } from '@/types/api'

export type BaseRole = 'admin' | 'user'

export type AccountStatus = 'pending' | 'active' | 'rejected' | 'inactive' | 'banned'

export type DynamicPermission =
    | 'ketua_divisi'     // DP-1
    | 'staf_kantor'      // DP-3
    | 'staf_alat'        // DP-4
    | 'sdm'              // DP-5
    | 'staf_sosmed'      // DP-6

export interface UserProfile {
    id: string
    fullName: string
    email: string
    nomorInduk: string | null
    alamat: string | null
    noHp: string | null
    avatarUrl: string | null
    baseRole: BaseRole
    status: AccountStatus
    emailVerified: boolean
    rejectionReason: string | null
    statusReason: string | null
    dynamicPermissions: DynamicPermission[]
    divisiId: string | null
    divisiNama: string | null
    isProfileComplete: boolean
    hasSeenTour: boolean
    bio: string | null
    totalPoin: number
}

interface AuthState {
    user: UserProfile | null
    isLoading: boolean
    isAuthenticated: boolean

    // Actions
    fetchUser: () => Promise<void>
    setUser: (user: UserProfile | null) => void
    logout: () => Promise<void>
    hasPermission: (permission: DynamicPermission) => boolean
    hasRole: (role: BaseRole) => boolean
    hasAnyPermission: (...permissions: DynamicPermission[]) => boolean
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            user: null,
            // Start false. Zustand persist berubah secara sinkron dari
            // sessionStorage sebelum render pertama, jadi tidak perlu spinner.
            isLoading: false,
            isAuthenticated: false,

            fetchUser: async () => {
                try {
                    set({ isLoading: true })
                    const { apiFetch } = await import('@/lib/api')
                    const supabase = createClient()

                    const { data: { session } } = await supabase.auth.getSession()
                    if (!session) {
                        set({ user: null, isAuthenticated: false, isLoading: false })
                        return
                    }

                    // /auth/me sengaja TIDAK memakai accountActive, sehingga
                    // akun pending/rejected tetap bisa membaca statusnya sendiri.
                    const res = await apiFetch<ApiDataResponse<UserApi> | UserApi>('/auth/me')
                    const profile = 'data' in res ? res.data : res

                    if (profile) {
                        const userProfile: UserProfile = {
                            id: profile.id,
                            fullName: profile.full_name || '',
                            email: profile.email,
                            nomorInduk: profile.nomor_induk || null,
                            alamat: profile.alamat || null,
                            noHp: profile.no_hp || null,
                            avatarUrl: profile.avatar_url || null,
                            baseRole: (profile.base_role || 'user') as BaseRole,
                            status: (profile.status || 'pending') as AccountStatus,
                            emailVerified: !!profile.email_verified,
                            rejectionReason: profile.rejection_reason || null,
                            statusReason: profile.status_reason || null,
                            dynamicPermissions: getUserPermissionNames(profile).map(
                                (p: string) => p as DynamicPermission
                            ),
                            divisiId: profile.divisi_id || null,
                            divisiNama: profile.divisi?.nama || null,
                            isProfileComplete: !!profile.is_profile_complete,
                            hasSeenTour: !!profile.has_seen_tour,
                            bio: profile.bio || null,
                            totalPoin: profile.total_poin || 0,
                        }
                        set({ user: userProfile, isAuthenticated: true, isLoading: false })
                    }
                } catch (error) {
                    console.error('Gagal memuat profil:', error)
                    set({ user: null, isAuthenticated: false, isLoading: false })
                }
            },

            setUser: (user) => set({ user, isAuthenticated: !!user, isLoading: false }),

            logout: async () => {
                const supabase = createClient()
                await supabase.auth.signOut().catch(() => {})
                // Beri jeda singkat agar permintaan logout ke Supabase selesai sebelum redirect membatalkannya.
                await new Promise((resolve) => setTimeout(resolve, 100))
                const { clearSessionCache } = await import('@/lib/api')
                clearSessionCache()
                invalidateCache()
                set({ user: null, isAuthenticated: false, isLoading: false })
            },

            hasPermission: (permission) => {
                const { user } = get()
                if (!user) return false
                if (user.baseRole === 'admin') return true
                return user.dynamicPermissions.includes(permission)
            },

            hasRole: (role) => {
                const { user } = get()
                if (!user) return false
                if (user.baseRole === 'admin') return true
                return user.baseRole === role
            },

            hasAnyPermission: (...permissions) => {
                const { user } = get()
                if (!user) return false
                if (user.baseRole === 'admin') return true
                return permissions.some((p) => user.dynamicPermissions.includes(p))
            },
        }),
        {
            name: 'auth-storage',
            // sessionStorage: bertahan saat refresh, hilang saat tab ditutup.
            storage: {
                getItem: (name) => {
                    if (typeof window === 'undefined') return null
                    const str = sessionStorage.getItem(name)
                    return str ? JSON.parse(str) : null
                },
                setItem: (name, value) => {
                    if (typeof window === 'undefined') return
                    sessionStorage.setItem(name, JSON.stringify(value))
                },
                removeItem: (name) => {
                    if (typeof window === 'undefined') return
                    sessionStorage.removeItem(name)
                },
            },
            partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }) as AuthState,
        }
    )
)
