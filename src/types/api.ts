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
    last_seen_at?: string | null
    has_seen_tour?: boolean | null
    // GET /users/embed -> [{permission}]; GET /auth/me -> string[].
    dynamic_permissions?: (Database['public']['Enums']['dynamic_permission'] | { permission: Database['public']['Enums']['dynamic_permission'] })[]
    divisi?: DivisionSummary | null
}

export function getUserPermissionNames(user: Pick<UserApi, 'dynamic_permissions'>): string[] {
    return (user.dynamic_permissions || []).map((p) => (typeof p === 'string' ? p : p.permission))
}

export type TaskApi = TableRow<'tasks'> & {
    grade?: 'A' | 'B' | 'C' | 'D' | 'E' | null
    divisi?: DivisionSummary | null
    assigned_user?: (Pick<TableRow<'profiles'>, 'id' | 'full_name' | 'avatar_url'> & { last_seen_at?: string | null }) | null
    creator?: (Pick<TableRow<'profiles'>, 'id' | 'full_name' | 'avatar_url'> & { last_seen_at?: string | null }) | null
}

export type TaskCommentApi = TableRow<'task_comments'> & {
    author?: Pick<TableRow<'profiles'>, 'avatar_url'> | null
}

export interface KaryaItemApi {
    id: string
    judul: string
    deskripsi: string | null
    poin: number
    awarded_points: number | null
    grade?: 'A' | 'B' | 'C' | 'D' | 'E' | null
    point_note: string | null
    evidence_url: string | null
    evidence_file_id: string | null
    evidence_mime_type: string | null
    evidence_note: string | null
    evidence_type: string | null
    show_in_portfolio: boolean
    completed_at: string | null
    updated_at: string
    social_media_status: 'belum_tayang' | 'terjadwal' | 'sudah_tayang'
    social_media_url: string | null
    social_media_platform: string | null
    social_media_scheduled_at: string | null
    social_media_published_at: string | null
    assigned_to: string | null
    assigned_name: string | null
    assigned_user?: Pick<TableRow<'profiles'>, 'id' | 'full_name' | 'avatar_url' | 'nomor_induk'> | null
    divisi?: DivisionSummary | null
    publisher?: Pick<TableRow<'profiles'>, 'id' | 'full_name'> | null
}

export type IzinApi = TableRow<'izin_malam'> & {
    user?: Pick<TableRow<'profiles'>, 'id' | 'full_name' | 'nomor_induk' | 'avatar_url'> & { nama?: string | null } | null
}

export type InventoryApi = TableRow<'inventaris_alat'>

/** Tarif sewa per alat, dibaca member lewat GET /inventaris/tarif. */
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
    user?: Pick<TableRow<'profiles'>, 'id' | 'full_name' | 'avatar_url'> | null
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

export interface DriveFileApi {
    id: string
    name: string
    mimeType: string
    size: number | null
    modifiedTime: string | null
    webViewLink: string
    thumbnailLink: string | null
    iconLink: string | null
}

export interface LeaderboardEntryApi {
    id: string
    rank: number
    full_name: string
    nomor_induk: string | null
    avatar_url: string | null
    divisi_id: string | null
    divisi_nama: string
    points: number
    all_time_points: number
    tasks_completed: number
    avg_score: number | null
    grade: 'A' | 'B' | 'C' | 'D' | 'E' | null
    points_to_next?: number
}

export interface LeaderboardResponseApi {
    items: LeaderboardEntryApi[]
    top3: LeaderboardEntryApi[]
    my_rank: LeaderboardEntryApi | null
    timeframe: string
    range: { from: string | null; to: string | null }
    pagination: {
        page: number
        limit: number
        total: number
        totalPages: number
    }
}

export interface SdmSummaryRowApi {
    user: UserApi
    grade_record: (TableRow<'grade_history'> & { grade: string | null }) | null
    metrics: {
        tasks_done: number
        period_points: number
        avg_task_score: number | null
        on_time_rate: number | null
        suggested_grade: 'A' | 'B' | 'C' | 'D' | 'E' | null
    }
    eval_status: 'ungraded' | 'draft' | 'published'
}

export interface SdmSummaryResponseApi {
    stats: {
        periode: string
        total_members: number
        graded_count: number
        ungraded_count: number
        unpublished_count: number
        avg_score: number | null
    }
    items: SdmSummaryRowApi[]
    pagination: {
        page: number
        limit: number
        total: number
        totalPages: number
    }
}

export interface DriveStatusApi {
    configured: boolean
    has_server_config?: boolean
    has_custom_config?: boolean
    custom_client_id_masked?: string | null
    redirect_uri?: string | null
    connected: boolean
    google_email: string | null
    connected_at: string | null
}

export interface PublicPortfolioItemApi {
    id: string
    judul: string
    deskripsi: string | null
    poin: number
    awarded_points?: number | null
    grade?: 'A' | 'B' | 'C' | 'D' | 'E' | null
    evidence_url: string | null
    evidence_file_id: string | null
    evidence_mime_type: string | null
    evidence_note: string | null
    evidence_type: string | null
    completed_at: string | null
    updated_at: string
    divisi: DivisionSummary | null
}

export interface PublicPortfolioApi {
    profile: {
        id: string
        full_name: string
        nomor_induk: string | null
        avatar_url: string | null
        bio: string | null
        total_poin: number
        divisi: DivisionSummary | null
    }
    stats: {
        total_poin: number
        total_karya: number
    }
    items: PublicPortfolioItemApi[]
}

export type AgendaCategory = 'rapat' | 'liputan' | 'kegiatan' | 'workshop' | 'lainnya'

export interface AgendaApi {
    id: string
    judul: string
    kategori: AgendaCategory
    deskripsi: string | null
    lokasi: string | null
    mulai_at: string
    selesai_at: string | null
    divisi_id: string | null
    created_by: string | null
    created_at: string
    updated_at: string
    divisi?: DivisionSummary | null
    creator?: { id: string; full_name: string | null; avatar_url?: string | null } | null
}
