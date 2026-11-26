import type { Database } from '@/lib/supabase/database.types'

export type TableName = keyof Database['public']['Tables']
export type TableRow<T extends TableName> = Database['public']['Tables'][T]['Row']

export interface ApiListResponse<T> {
    data: T[]
    pagination?: {
        page: number
        limit: number
        total: number
        totalPages: number
    }
}

export interface ApiDataResponse<T> {
    data: T
}

export function getApiListData<T>(
    response: T[] | ApiListResponse<T> | null | undefined
): T[] {
    if (Array.isArray(response)) return response as T[]
    return response?.data ?? []
}

export type DivisionSummary = Pick<TableRow<'divisi'>, 'id' | 'nama'>

export type UserApi = TableRow<'profiles'> & {
    // GET /users/embed -> [{permission}]; GET /auth/me -> string[].
    dynamic_permissions?: (Database['public']['Enums']['dynamic_permission'] | { permission: Database['public']['Enums']['dynamic_permission'] })[]
    divisi?: DivisionSummary | null
}

export function getUserPermissionNames(user: Pick<UserApi, 'dynamic_permissions'>): string[] {
    return (user.dynamic_permissions || []).map((p) => (typeof p === 'string' ? p : p.permission))
}

export type TaskApi = TableRow<'tasks'> & {
    divisi?: DivisionSummary | null
    assigned_user?: Pick<TableRow<'profiles'>, 'id' | 'full_name'> | null
}

export type IzinApi = TableRow<'izin_malam'> & {
    user?: Pick<TableRow<'profiles'>, 'id' | 'full_name' | 'nomor_induk'> & { nama?: string | null } | null
}

export type InventoryApi = TableRow<'inventaris_alat'>

/** Tarif sewa per alat — dibaca member lewat GET /inventaris/tarif. */
export type TarifSewaApi = TableRow<'harga_sewa_alat'>

/** Kamus kategori yang dikelola staff alat. */
export type KategoriAlatApi = {
    id: string
    nama: string
    is_enabled: boolean
    keterangan: string | null
}

export type BorrowApi = TableRow<'peminjaman_alat'> & {
    alat?: Pick<InventoryApi, 'id' | 'nama' | 'kategori'> | null
    user?: Pick<TableRow<'profiles'>, 'id' | 'full_name'> | null
}

export interface UploadApiResponse {
    url?: string
    data?: {
        url?: string
    }
}

export interface ApiErrorResponse {
    message: string
}
