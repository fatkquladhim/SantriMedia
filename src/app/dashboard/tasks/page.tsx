'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { GRADE_BANDS, clampTaskPoints, getGradeBadgeClass, scoreToGrade } from '@/lib/grading'
import { PageTipBanner } from '@/components/onboarding/QuickGuide'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { TabNav, useUrlTab, type TabItem } from '@/components/ui/TabNav'
import { DriveFilePickerModal } from '@/components/drive/DriveFilePickerModal'
import { DriveMediaPreview } from '@/components/drive/DriveMediaPreview'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table'
import {
    getGoogleDriveEmbedUrl,
    isDirectImageUrl,
    isGoogleDriveUrl,
} from '@/lib/googleDrive'
import {
    CheckCircle2, Clock, PlayCircle, AlertCircle, FolderOpen,
    ExternalLink, Search, Trash2, ClipboardList, Plus, Calendar, MessageSquare, Lock, Unlock
} from 'lucide-react'
import { format, differenceInHours, isPast, isFuture, addDays, addMonths } from 'date-fns'
import { id } from 'date-fns/locale'
import type { ApiListResponse, DivisionSummary, DriveFileApi, TaskApi } from '@/types/api'

const STATUS_STYLE: Record<string, string> = {
    todo: 'bg-slate-100 text-slate-600',
    in_progress: 'bg-brand-100 text-brand-700',
    review: 'bg-amber-100 text-amber-700',
    done: 'bg-emerald-100 text-emerald-700',
    cancelled: 'bg-rose-100 text-rose-600',
}

const STATUS_LABEL: Record<string, string> = {
    todo: 'Antrean',
    in_progress: 'Dikerjakan',
    review: 'Review',
    done: 'Selesai',
    cancelled: 'Dibatalkan',
}

type MonitorTab = 'active' | 'mine' | 'review' | 'upcoming' | 'done' | 'all'
const VALID_MONITOR_TABS: readonly MonitorTab[] = ['active', 'mine', 'review', 'upcoming', 'done', 'all']

type KanbanTab = 'all' | 'mine'
const VALID_KANBAN_TABS: readonly KanbanTab[] = ['all', 'mine']

type EvidenceType = 'foto' | 'video' | 'desain' | 'dokumen' | 'lainnya'

interface TeamMember {
    id: string
    full_name: string | null
    base_role?: 'admin' | 'user' | null
    divisi_id: string | null
}

interface CreateTaskForm {
    judul: string
    deskripsi: string
    divisi_id: string
    assigned_to: string
    poin: number
    scheduled_at: string
    deadline: string
}

function toDateInputValue(date: Date): string {
    return format(date, 'yyyy-MM-dd')
}

function Pager({ pagination, onPage }: { pagination?: ApiListResponse<unknown>['pagination']; onPage: (page: number) => void }) {
    const { page = 1, limit = 0, total = 0, totalPages = 1 } = pagination || {}
    if (totalPages <= 1) return null
    return (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-slate-500">
            <span>Menampilkan {(page - 1) * limit + 1}-{Math.min(page * limit, total)} dari {total} tugas</span>
            <div className="flex items-center gap-2">
                <Button variant="outline" className="h-11 px-3" disabled={page <= 1} onClick={() => onPage(page - 1)}>Sebelumnya</Button>
                <span className="font-bold text-slate-700">{page} / {totalPages}</span>
                <Button variant="outline" className="h-11 px-3" disabled={page >= totalPages} onClick={() => onPage(page + 1)}>Berikutnya</Button>
            </div>
        </div>
    )
}

function HistoriView() {
    const router = useRouter()
    const { user } = useAuthStore()
    const isAdmin = user?.baseRole === 'admin'

    const [activeTab, switchActiveTab] = useUrlTab<MonitorTab>(VALID_MONITOR_TABS, 'active')
    const [search, setSearch] = useState('')
    const debouncedSearch = useDebouncedValue(search, 300)
    const [filterDivisi, setFilterDivisi] = useState('')
    const [page, setPage] = useState(1)

    const tabQuery = useMemo(() => {
        if (activeTab === 'active') return '&status=todo,in_progress,review'
        if (activeTab === 'mine' && user?.id) return `&assigned_to=${user.id}`
        if (activeTab === 'review') return '&status=review'
        if (activeTab === 'upcoming') return '&scheduled=upcoming'
        if (activeTab === 'done') return '&status=done'
        return ''
    }, [activeTab, user?.id])

    const endpoint = `/tasks?page=${page}&limit=50`
        + tabQuery
        + (isAdmin && filterDivisi ? `&divisi_id=${filterDivisi}` : '')
        + (debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : '')

    const { data, isLoading, fetchData } = useApi<ApiListResponse<TaskApi>>(endpoint, { immediate: true })
    const { data: activeCountData, fetchData: fetchActiveCount } = useApi<ApiListResponse<TaskApi>>('/tasks?status=todo,in_progress,review&limit=1', { immediate: true })
    const { data: myCountData, fetchData: fetchMyCount } = useApi<ApiListResponse<TaskApi>>(
        !isAdmin && user?.id ? `/tasks?assigned_to=${user.id}&status=todo,in_progress&limit=1` : '',
        { immediate: Boolean(!isAdmin && user?.id) }
    )
    const { data: reviewCountData, fetchData: fetchReviewCount } = useApi<ApiListResponse<TaskApi>>('/tasks?status=review&limit=1', { immediate: true })
    const { data: upcomingCountData, fetchData: fetchUpcomingCount } = useApi<ApiListResponse<TaskApi>>('/tasks?scheduled=upcoming&limit=1', { immediate: true })

    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: true })
    const { data: teamRes } = useApi<ApiListResponse<TeamMember>>('/users?role=user&limit=100', { immediate: true })

    const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<TaskApi | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)

    const [isCreateOpen, setIsCreateOpen] = useState(false)
    const [isCreating, setIsCreating] = useState(false)
    const [createError, setCreateError] = useState<string | null>(null)
    const [createForm, setCreateForm] = useState<CreateTaskForm>({
        judul: '',
        deskripsi: '',
        divisi_id: isAdmin ? '' : (user?.divisiId || ''),
        assigned_to: '',
        poin: 75,
        scheduled_at: '',
        deadline: '',
    })

    const divisions = useMemo(() => divisiRes?.data || [], [divisiRes])
    const teamMembers = useMemo(() => teamRes?.data || [], [teamRes])

    const eligibleAssignees = useMemo(() => {
        const targetDivId = isAdmin ? createForm.divisi_id : (user?.divisiId || '')
        if (!targetDivId) return []
        return teamMembers.filter((m) =>
            m.base_role !== 'admin' &&
            m.divisi_id === targetDivId &&
            (isAdmin || m.id !== user?.id)
        )
    }, [teamMembers, isAdmin, createForm.divisi_id, user?.divisiId, user?.id])

    const showNotif = (message: string, type: 'success' | 'error' = 'success') => {
        setNotification({ message, type })
        setTimeout(() => setNotification(null), 3000)
    }

    const refreshAll = () => {
        fetchData()
        fetchActiveCount()
        if (user?.id) fetchMyCount()
        fetchReviewCount()
        fetchUpcomingCount()
    }

    const tasks = data?.data || []

    // Redirect kompatibilitas untuk notifikasi lama (?taskId=<uuid>) ke halaman chat penuh.
    useEffect(() => {
        if (typeof window === 'undefined') return
        const params = new URLSearchParams(window.location.search)
        const targetId = params.get('taskId')
        if (!targetId) return
        router.replace(`/dashboard/tasks/${encodeURIComponent(targetId)}`)
    }, [router])

    const handleUnlockSchedule = async (taskId: string) => {
        try {
            await apiFetch(`/tasks/${taskId}`, { method: 'PUT', body: JSON.stringify({ scheduled_at: null }) })
            showNotif('Jadwal dibuka sekarang')
            refreshAll()
        } catch (err: unknown) { showNotif(getApiErrorMessage(err, 'Gagal membuka jadwal'), 'error') }
    }

    const openCreateModal = () => {
        setCreateError(null)
        setCreateForm({
            judul: '',
            deskripsi: '',
            divisi_id: isAdmin ? (filterDivisi || divisions[0]?.id || '') : (user?.divisiId || ''),
            assigned_to: '',
            poin: 75,
            scheduled_at: '',
            deadline: '',
        })
        setIsCreateOpen(true)
    }

    const applySchedulePreset = (daysOrMonths: 'now' | '1w' | '2w' | '1m') => {
        const now = new Date()
        if (daysOrMonths === 'now') {
            setCreateForm((prev) => ({ ...prev, scheduled_at: '' }))
            return
        }
        const target = daysOrMonths === '1w'
            ? addDays(now, 7)
            : daysOrMonths === '2w'
                ? addDays(now, 14)
                : addMonths(now, 1)
        const scheduledStr = toDateInputValue(target)
        setCreateForm((prev) => ({
            ...prev,
            scheduled_at: scheduledStr,
            deadline: prev.deadline && prev.deadline < scheduledStr ? scheduledStr : prev.deadline,
        }))
    }

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setCreateError(null)
        const targetDivisi = isAdmin ? createForm.divisi_id : (user?.divisiId || '')
        if (!createForm.judul.trim()) {
            setCreateError('Judul tugas wajib diisi.')
            return
        }
        if (!targetDivisi) {
            setCreateError('Pilih divisi terlebih dahulu.')
            return
        }
        if (createForm.scheduled_at && createForm.deadline && createForm.deadline < createForm.scheduled_at) {
            setCreateError('Deadline tidak boleh lebih awal dari tanggal mulai jadwal.')
            return
        }

        setIsCreating(true)
        try {
            await apiFetch('/tasks', {
                method: 'POST',
                body: JSON.stringify({
                    judul: createForm.judul.trim(),
                    deskripsi: createForm.deskripsi.trim() || undefined,
                    divisi_id: targetDivisi,
                    assigned_to: createForm.assigned_to || null,
                    poin: Math.max(1, Number(createForm.poin) || 10),
                    scheduled_at: createForm.scheduled_at ? new Date(`${createForm.scheduled_at}T08:00:00`).toISOString() : null,
                    deadline: createForm.deadline ? new Date(`${createForm.deadline}T23:59:00`).toISOString() : null,
                }),
            })
            setIsCreateOpen(false)
            showNotif('Tugas baru berhasil dibuat')
            refreshAll()
        } catch (err: unknown) {
            setCreateError(getApiErrorMessage(err, 'Gagal membuat tugas'))
        } finally {
            setIsCreating(false)
        }
    }

    const handleApprove = async (taskId: string) => {
        try {
            await apiFetch(`/tasks/${taskId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'done' }) })
            showNotif('Tugas disetujui (ACC)')
            refreshAll()
        } catch (err: unknown) { showNotif(getApiErrorMessage(err, 'Gagal'), 'error') }
    }

    const handleStartTask = async (taskId: string) => {
        try {
            await apiFetch(`/tasks/${taskId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'in_progress' }) })
            showNotif('Tugas mulai dikerjakan')
            refreshAll()
        } catch (err: unknown) { showNotif(getApiErrorMessage(err, 'Gagal memulai tugas'), 'error') }
    }

    const handleDelete = async (taskId: string) => {
        setIsDeleting(true)
        try {
            await apiFetch(`/tasks/${taskId}`, { method: 'DELETE' })
            showNotif('Tugas dihapus')
            setDeleteTarget(null)
            refreshAll()
        } catch (err: unknown) { showNotif(getApiErrorMessage(err, 'Gagal'), 'error') }
        finally { setIsDeleting(false) }
    }

    const monitorTabs: TabItem<MonitorTab>[] = [
        { id: 'active', label: 'Belum Selesai', badge: activeCountData?.pagination?.total },
        ...(!isAdmin ? [{ id: 'mine' as const, label: 'Tugas Saya', badge: myCountData?.pagination?.total }] : []),
        { id: 'review', label: 'Menunggu ACC', badge: reviewCountData?.pagination?.total },
        { id: 'upcoming', label: 'Terjadwal', badge: upcomingCountData?.pagination?.total },
        { id: 'done', label: 'Selesai' },
        { id: 'all', label: 'Semua' },
    ]

    return (
        <div className="space-y-6">
            {notification && (
                <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] sm:w-auto max-w-md flex items-center gap-3 px-4 py-3 sm:px-5 rounded-xl shadow-xl border text-sm font-bold animate-in slide-in-from-top-4 duration-300 ${notification.type === 'success' ? 'bg-brand-50 border-brand-200 text-brand-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                    {notification.type === 'success' ? <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" /> : <AlertCircle size={18} className="shrink-0" aria-hidden="true" />}
                    <span className="break-words">{notification.message}</span>
                </div>
            )}

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 flex items-center gap-3">
                        <ClipboardList size={28} className="text-brand-600" aria-hidden="true" /> Pantauan Tugas Anggota
                    </h1>
                    <p className="text-slate-500 mt-1 text-sm">
                        {isAdmin
                            ? 'Pantau seluruh tugas lintas divisi, buat jadwal hingga sebulan ke depan, dan ACC hasil kerja.'
                            : 'Pantau seluruh tugas anggota divisi Anda, buat jadwal mendatang, dan ACC hasil kerja.'}
                    </p>
                </div>
                <Button onClick={openCreateModal} className="w-full md:w-auto gap-2 rounded-xl">
                    <Plus size={16} aria-hidden="true" /> Buat Tugas Baru
                </Button>
            </div>

            <PageTipBanner
                pageKey="tasks_leader"
                title="Pantau & ACC Tugas Lebih Cepat"
                message="Klik baris tugas atau tombol Chat untuk membuka ruang diskusi penuh, kirim screenshot revisi (Ctrl+V), dan ACC agar poin anggota otomatis cair. Tugas terjadwal bisa dibuka lebih awal lewat tombol Buka."
            />

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-sm">
                <TabNav
                    tabs={monitorTabs}
                    activeTab={activeTab}
                    variant="pills"
                    ariaLabel="Filter pantauan tugas"
                    onChange={(next) => { switchActiveTab(next); setPage(1) }}
                />

                <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 sm:flex-none">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
                        <input
                            type="text"
                            aria-label="Cari tugas anggota"
                            placeholder="Cari judul tugas..."
                            value={search}
                            onChange={e => { setSearch(e.target.value); setPage(1) }}
                            className="pl-9 h-11 sm:h-10 w-full sm:w-52 rounded-xl border border-slate-200 bg-slate-50 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        />
                    </div>
                    {isAdmin && divisions.length > 0 && (
                        <select
                            aria-label="Filter divisi"
                            value={filterDivisi}
                            onChange={e => { setFilterDivisi(e.target.value); setPage(1) }}
                            className="h-11 sm:h-10 px-3 py-0 leading-normal rounded-xl border border-slate-200 bg-slate-50 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        >
                            <option value="">Semua Divisi</option>
                            {divisions.map((d) => (
                                <option key={d.id} value={d.id}>{d.nama}</option>
                            ))}
                        </select>
                    )}
                </div>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-2.5">
                {isLoading ? (
                    <div className="rounded-2xl bg-white border border-slate-200 py-10 text-center text-sm text-slate-500">Memuat daftar tugas...</div>
                ) : tasks.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">Tidak ada tugas pada filter ini.</div>
                ) : tasks.map((t: TaskApi) => {
                    const isScheduledFuture = Boolean(t.scheduled_at && isFuture(new Date(t.scheduled_at)))
                    const isOverdue = Boolean(t.deadline && isPast(new Date(t.deadline)) && t.status !== 'done' && t.status !== 'cancelled')
                    const assigneeName = t.assigned_user?.full_name || t.assigned_name
                    const isMyTask = Boolean(!isAdmin && user?.id && t.assigned_to === user.id)
                    const isSelfAssigned = Boolean(user?.id && t.assigned_to === user.id)
                    const canClaimOpenRow = Boolean(!isAdmin && !t.assigned_to && t.status === 'todo' && !isScheduledFuture)
                    const canApproveRow = t.status === 'review' && !isSelfAssigned

                    return (
                        <div key={t.id} className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => router.push(`/dashboard/tasks/${t.id}`)}
                                    className="font-bold text-sm text-slate-900 text-left line-clamp-2 hover:text-brand-600"
                                >
                                    {t.judul}
                                </button>
                                {t.status === 'in_progress' && Number(t.evidence_version || 0) > 0 ? (
                                    <Badge className="text-xs bg-orange-100 text-orange-800 border border-orange-200 font-bold shrink-0">Perlu Revisi</Badge>
                                ) : (
                                    <Badge className={`text-xs shrink-0 ${STATUS_STYLE[t.status] || 'bg-slate-100 text-slate-600'}`}>
                                        {STATUS_LABEL[t.status] || t.status.replace('_', ' ')}
                                    </Badge>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                <Badge variant="outline" className="text-xs">{t.divisi?.nama || 'General'}</Badge>
                                <span className="font-bold text-brand-700">+{t.awarded_points ?? t.poin} Poin</span>
                                {isScheduledFuture && (
                                    <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs gap-1 inline-flex items-center">
                                        <Lock size={10} aria-hidden="true" /> Terjadwal
                                    </Badge>
                                )}
                                {isOverdue && <Badge className="bg-rose-100 text-rose-700 text-xs">Terlambat</Badge>}
                            </div>

                            <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                                {assigneeName ? (
                                    <div className="flex items-center gap-2 min-w-0">
                                        <UserAvatar src={t.assigned_user?.avatar_url} name={assigneeName} size="xs" />
                                        <span className="truncate font-medium text-slate-700">{assigneeName}</span>
                                    </div>
                                ) : (
                                    <span className="italic">Belum diambil</span>
                                )}
                                <span className="shrink-0">
                                    {t.deadline ? `Deadline ${format(new Date(t.deadline), 'dd MMM', { locale: id })}` : 'Tanpa deadline'}
                                </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                                <Button size="sm" variant="outline" onClick={() => router.push(`/dashboard/tasks/${t.id}`)} className="flex-1 h-10 rounded-xl text-xs gap-1.5">
                                    <MessageSquare size={14} aria-hidden="true" /> Ruang Chat &amp; Review
                                </Button>
                                {isScheduledFuture && (
                                    <Button size="sm" variant="outline" onClick={() => handleUnlockSchedule(t.id)} className="h-10 rounded-xl text-xs border-indigo-200 text-indigo-700 gap-1">
                                        <Unlock size={13} aria-hidden="true" /> Buka
                                    </Button>
                                )}
                                {!isScheduledFuture && (canClaimOpenRow || (isMyTask && t.status === 'todo')) && (
                                    <Button size="sm" onClick={() => handleStartTask(t.id)} className="h-10 rounded-xl text-xs gap-1">
                                        <PlayCircle size={13} aria-hidden="true" /> Mulai
                                    </Button>
                                )}
                                {canApproveRow && (
                                    <Button size="sm" onClick={() => handleApprove(t.id)} className="h-10 rounded-xl text-xs bg-emerald-600 hover:bg-emerald-700 text-white">
                                        ACC
                                    </Button>
                                )}
                                {t.status !== 'done' && (
                                    <button
                                        type="button"
                                        aria-label={`Hapus tugas ${t.judul}`}
                                        onClick={() => setDeleteTarget(t)}
                                        className="h-10 w-10 inline-flex items-center justify-center rounded-xl border border-slate-200 text-slate-400 hover:text-rose-500 hover:bg-rose-50"
                                    >
                                        <Trash2 size={15} aria-hidden="true" />
                                    </button>
                                )}
                            </div>
                        </div>
                    )
                })}
                <Pager pagination={data?.pagination} onPage={setPage} />
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
                <Table className="min-w-[760px]">
                    <TableHeader>
                        <TableRow>
                            <TableHead>Tugas</TableHead>
                            <TableHead>Anggota</TableHead>
                            <TableHead>Jadwal &amp; Deadline</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Bukti</TableHead>
                            <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            <TableRow><TableCell colSpan={6} className="text-center py-12 text-slate-500">Memuat daftar tugas...</TableCell></TableRow>
                        ) : tasks.length === 0 ? (
                            <TableRow><TableCell colSpan={6} className="text-center py-12 text-slate-500">Tidak ada tugas pada filter ini.</TableCell></TableRow>
                        ) : tasks.map((t: TaskApi) => {
                            const isScheduledFuture = Boolean(t.scheduled_at && isFuture(new Date(t.scheduled_at)))
                            const isOverdue = Boolean(t.deadline && isPast(new Date(t.deadline)) && t.status !== 'done' && t.status !== 'cancelled')
                            const assigneeName = t.assigned_user?.full_name || t.assigned_name
                            const isMyTask = Boolean(user?.id && t.assigned_to === user.id)
                            const canClaimOpenRow = Boolean(!isAdmin && !t.assigned_to && t.status === 'todo' && !isScheduledFuture)
                            const canApproveRow = t.status === 'review' && (isAdmin || !isMyTask)
                            return (
                                <TableRow key={t.id}>
                                    <TableCell>
                                        <button
                                            type="button"
                                            onClick={() => router.push(`/dashboard/tasks/${t.id}`)}
                                            className="font-semibold text-slate-800 hover:text-brand-600 max-w-[220px] truncate block text-left cursor-pointer"
                                        >
                                            {t.judul}
                                        </button>
                                        <div className="flex items-center gap-1.5 mt-1">
                                            <span className="text-xs text-slate-500">{t.divisi?.nama || 'General'}</span>
                                            {isScheduledFuture && (
                                                <Badge className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] gap-1 inline-flex items-center">
                                                    <Lock size={10} aria-hidden="true" /> Terjadwal
                                                </Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {assigneeName ? (
                                            <div className="flex items-center gap-2">
                                                <UserAvatar src={t.assigned_user?.avatar_url} name={assigneeName} size="xs" />
                                                <span className="text-sm text-slate-700">{assigneeName}</span>
                                            </div>
                                        ) : t.status === 'todo' ? (
                                            <span className="text-xs text-slate-500 italic">Belum diambil</span>
                                        ) : (
                                            <span className="text-xs text-slate-500">Pelaksana terdata</span>
                                        )}
                                    </TableCell>
                                    <TableCell className="text-xs text-slate-600 space-y-1">
                                        {t.scheduled_at && (
                                            <div className="flex items-center gap-1 text-indigo-700 font-medium">
                                                <Calendar size={12} aria-hidden="true" />
                                                <span>Mulai: {format(new Date(t.scheduled_at), 'dd MMM yyyy', { locale: id })}</span>
                                            </div>
                                        )}
                                        <div className="flex items-center gap-1.5">
                                            <span>Deadline: {t.deadline ? format(new Date(t.deadline), 'dd MMM yyyy', { locale: id }) : '-'}</span>
                                            {isOverdue && <Badge className="bg-rose-100 text-rose-700 text-[11px]">Terlambat</Badge>}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        {t.status === 'in_progress' && Number(t.evidence_version || 0) > 0 ? (
                                            <Badge className="text-xs bg-orange-100 text-orange-800 border border-orange-200 font-bold">
                                                Perlu Revisi
                                            </Badge>
                                        ) : (
                                            <Badge className={`text-xs ${STATUS_STYLE[t.status] || 'bg-slate-100 text-slate-600'}`}>
                                                {STATUS_LABEL[t.status] || t.status.replace('_', ' ')}
                                            </Badge>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        {t.evidence_url ? (
                                            <button
                                                type="button"
                                                onClick={() => router.push(`/dashboard/tasks/${t.id}`)}
                                                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline cursor-pointer"
                                            >
                                                <ExternalLink size={12} aria-hidden="true" /> Pratinjau
                                            </button>
                                        ) : <span className="text-xs text-slate-400">-</span>}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-1.5">
                                            {isScheduledFuture && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => handleUnlockSchedule(t.id)}
                                                    className="h-8 px-2.5 text-xs rounded-lg gap-1 border-indigo-200 text-indigo-700 hover:bg-indigo-50"
                                                    title="Buka jadwal sekarang agar bisa mulai dikerjakan"
                                                >
                                                    <Unlock size={12} aria-hidden="true" /> Buka
                                                </Button>
                                            )}
                                            {!isScheduledFuture && (canClaimOpenRow || (isMyTask && t.status === 'todo')) && (
                                                <Button
                                                    size="sm"
                                                    onClick={() => handleStartTask(t.id)}
                                                    className="h-8 px-2.5 text-xs rounded-lg gap-1"
                                                >
                                                    <PlayCircle size={12} aria-hidden="true" /> {canClaimOpenRow ? 'Ambil' : 'Kerjakan'}
                                                </Button>
                                            )}
                                            {!isScheduledFuture && isMyTask && t.status === 'in_progress' && (
                                                <Button
                                                    size="sm"
                                                    onClick={() => router.push(`/dashboard/tasks/${t.id}`)}
                                                    className="h-8 px-2.5 text-xs rounded-lg gap-1"
                                                >
                                                    Kirim Hasil
                                                </Button>
                                            )}
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => router.push(`/dashboard/tasks/${t.id}`)}
                                                className="h-8 px-2.5 text-xs rounded-lg gap-1"
                                            >
                                                <MessageSquare size={12} aria-hidden="true" /> Chat
                                            </Button>
                                            {canApproveRow && (
                                                <Button size="sm" className="h-8 px-3 text-xs bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                                                    onClick={() => handleApprove(t.id)}>ACC</Button>
                                            )}
                                            {t.status !== 'done' && (
                                                <button
                                                    type="button"
                                                    aria-label={`Hapus tugas ${t.judul}`}
                                                    onClick={() => setDeleteTarget(t)}
                                                    className="inline-flex items-center justify-center p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                                                >
                                                    <Trash2 size={14} aria-hidden="true" />
                                                </button>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            )
                        })}
                    </TableBody>
                </Table>
                <Pager pagination={data?.pagination} onPage={setPage} />
            </div>

            <Modal
                isOpen={isCreateOpen}
                onClose={() => setIsCreateOpen(false)}
                title="Buat Tugas Baru"
                description="Anda dapat menjadwalkan tugas untuk hari ini maupun hingga sebulan ke depan."
                size="lg"
            >
                <form onSubmit={handleCreateSubmit} className="space-y-4">
                    {createError && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                            {createError}
                        </div>
                    )}

                    <Input
                        label="Judul Tugas"
                        required
                        placeholder="Contoh: Liputan Acara Akhir Tahun"
                        value={createForm.judul}
                        onChange={(e) => setCreateForm((prev) => ({ ...prev, judul: e.target.value }))}
                    />

                    <div className="space-y-1.5">
                        <label htmlFor="create-task-deskripsi" className="text-sm font-medium text-slate-700 block">
                            Deskripsi / Brief Tugas
                        </label>
                        <textarea
                            id="create-task-deskripsi"
                            rows={3}
                            placeholder="Jelaskan detail pekerjaan, target hasil, atau catatan khusus..."
                            value={createForm.deskripsi}
                            onChange={(e) => setCreateForm((prev) => ({ ...prev, deskripsi: e.target.value }))}
                            className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {isAdmin && (
                            <Select
                                label="Divisi"
                                required
                                placeholder="Pilih divisi..."
                                value={createForm.divisi_id}
                                onChange={(e) => setCreateForm((prev) => ({ ...prev, divisi_id: e.target.value, assigned_to: '' }))}
                                options={divisions.map((d) => ({ value: d.id, label: d.nama }))}
                            />
                        )}
                        <div className={isAdmin ? '' : 'sm:col-span-2'}>
                            <label htmlFor="create-task-assignee" className="text-sm font-medium text-slate-700 block mb-1.5">
                                Tugaskan ke Anggota (Opsional)
                            </label>
                            <select
                                id="create-task-assignee"
                                value={createForm.assigned_to}
                                onChange={(e) => setCreateForm((prev) => ({ ...prev, assigned_to: e.target.value }))}
                                className="flex h-11 sm:h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                            >
                                <option value="">Biarkan kosong (Antrean terbuka divisi)</option>
                                {eligibleAssignees.map((m) => (
                                    <option key={m.id} value={m.id}>{m.full_name || 'Tanpa Nama'}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-700">Jadwal Mulai Cepat</span>
                            <div className="flex flex-wrap gap-1.5">
                                {([
                                    { key: 'now', label: 'Hari Ini' },
                                    { key: '1w', label: '+1 Minggu' },
                                    { key: '2w', label: '+2 Minggu' },
                                    { key: '1m', label: '+1 Bulan' },
                                ] as const).map((preset) => (
                                    <button
                                        key={preset.key}
                                        type="button"
                                        onClick={() => applySchedulePreset(preset.key)}
                                        className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:border-brand-400 hover:text-brand-700 transition-colors cursor-pointer"
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Tanggal Mulai Jadwal"
                                optional
                                type="date"
                                value={createForm.scheduled_at}
                                onChange={(e) => setCreateForm((prev) => ({ ...prev, scheduled_at: e.target.value }))}
                            />
                            <Input
                                label="Batas Waktu / Deadline"
                                optional
                                type="date"
                                min={createForm.scheduled_at || undefined}
                                value={createForm.deadline}
                                onChange={(e) => setCreateForm((prev) => ({ ...prev, deadline: e.target.value }))}
                            />
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Poin Tugas (1-100) &amp; Target Grade Otomatis</span>
                            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${getGradeBadgeClass(scoreToGrade(createForm.poin))}`}>
                                Grade {scoreToGrade(createForm.poin)}
                            </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                            {GRADE_BANDS.map((band) => {
                                const active = scoreToGrade(createForm.poin) === band.grade
                                return (
                                    <button
                                        key={band.grade}
                                        type="button"
                                        onClick={() => setCreateForm((prev) => ({ ...prev, poin: band.defaultScore }))}
                                        className={`py-1.5 px-1 rounded-xl text-center border transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-brand-600 text-white border-brand-600'
                                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-400'
                                        }`}
                                    >
                                        <span className="block text-xs font-extrabold">Grade {band.grade}</span>
                                        <span className="block text-[10px] opacity-80">{band.min}-{band.max}</span>
                                    </button>
                                )
                            })}
                        </div>
                        <Input
                            label="Jumlah Poin (1 sampai 100)"
                            type="number"
                            min={1}
                            max={100}
                            value={createForm.poin}
                            onChange={(e) => setCreateForm((prev) => ({ ...prev, poin: clampTaskPoints(parseInt(e.target.value, 10), 1) }))}
                        />
                        <p className="text-xs text-slate-500">
                            Poin dibatasi 1-100 dan otomatis menentukan Grade A-E. Saat ACC, penilai dapat menyesuaikan skor akhir (terlambat default 70%).
                        </p>
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setIsCreateOpen(false)}>Batal</Button>
                        <Button type="submit" isLoading={isCreating}>Simpan Tugas</Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleteTarget}
                title={`Hapus tugas "${deleteTarget?.judul ?? ''}"?`}
                description="Tugas beserta bukti pengerjaannya hilang permanen dari histori anggota."
                confirmLabel="Hapus Tugas"
                tone="danger"
                isLoading={isDeleting}
                onConfirm={() => { if (deleteTarget) handleDelete(deleteTarget.id) }}
                onClose={() => setDeleteTarget(null)}
            />
        </div>
    )
}

function KanbanView() {
    const router = useRouter()
    const { user } = useAuthStore()
    const [searchQuery, setSearchQuery] = useState('')
    const debouncedSearchQuery = useDebouncedValue(searchQuery, 300)
    const [viewMode, switchViewMode] = useUrlTab<KanbanTab>(VALID_KANBAN_TABS, 'all')
    const [page, setPage] = useState(1)
    const scope = (viewMode === 'mine' && user?.id ? `&assigned_to=${user.id}` : '')
        + (debouncedSearchQuery.trim() ? `&search=${encodeURIComponent(debouncedSearchQuery.trim())}` : '')
    const endpoint = `/tasks?page=${page}&limit=100${scope}`
    const { data, fetchData } = useApi<ApiListResponse<TaskApi>>(endpoint, { immediate: false })
    const { data: doneData } = useApi<ApiListResponse<TaskApi>>(`/tasks?status=done&limit=1${scope}`, { immediate: true })
    const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
    const [isEvidenceModalOpen, setIsEvidenceModalOpen] = useState(false)
    const [selectedTask, setSelectedTask] = useState<TaskApi | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [evidenceUrl, setEvidenceUrl] = useState('')
    const [evidenceFileId, setEvidenceFileId] = useState('')
    const [evidenceMimeType, setEvidenceMimeType] = useState('')
    const [evidenceFileName, setEvidenceFileName] = useState('')
    const [evidenceNote, setEvidenceNote] = useState('')
    const [evidenceType, setEvidenceType] = useState<EvidenceType>('desain')
    const [showInPortfolio, setShowInPortfolio] = useState(true)
    const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false)

    useEffect(() => { if (user) fetchData() }, [user, fetchData])

    useEffect(() => {
        if (typeof window === 'undefined') return
        const params = new URLSearchParams(window.location.search)
        const targetId = params.get('taskId')
        if (!targetId) return
        router.replace(`/dashboard/tasks/${encodeURIComponent(targetId)}`)
    }, [router])

    const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
        setNotification({ message, type })
        setTimeout(() => setNotification(null), 3000)
    }

    const filteredTasks = data?.data || []

    const handleStatusUpdate = async (taskId: string, newStatus: TaskApi['status']) => {
        try {
            await apiFetch(`/tasks/${taskId}/status`, { method: 'PATCH', body: JSON.stringify({ status: newStatus }) })
            showNotification('Status diperbarui')
            fetchData()
        } catch (err: unknown) { showNotification(getApiErrorMessage(err, 'Gagal'), 'error') }
    }

    const openEvidenceModal = (task: TaskApi) => {
        setSelectedTask(task)
        setEvidenceUrl('')
        setEvidenceFileId('')
        setEvidenceMimeType('')
        setEvidenceFileName('')
        setEvidenceNote('')
        setEvidenceType((task.evidence_type as EvidenceType) || 'desain')
        setShowInPortfolio(task.show_in_portfolio !== false)
        setIsEvidenceModalOpen(true)
    }

    const handlePickDriveFile = (file: DriveFileApi) => {
        setEvidenceUrl(file.webViewLink)
        setEvidenceFileId(file.id)
        setEvidenceMimeType(file.mimeType)
        setEvidenceFileName(file.name)
        if (file.mimeType.startsWith('image/')) setEvidenceType('foto')
        else if (file.mimeType.startsWith('video/')) setEvidenceType('video')
        else if (file.mimeType === 'application/pdf' || file.mimeType.includes('document')) setEvidenceType('dokumen')
    }

    const handleSubmitEvidence = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!selectedTask) return
        const finalUrl = evidenceUrl.trim()
        if (!finalUrl) {
            showNotification('Pilih file dari Google Drive atau tempel link Google Drive', 'error')
            return
        }
        setIsSubmitting(true)
        try {
            await apiFetch(`/tasks/${selectedTask.id}/evidence`, {
                method: 'PUT',
                body: JSON.stringify({
                    evidence_url: finalUrl,
                    evidence_file_id: evidenceFileId || undefined,
                    evidence_mime_type: evidenceMimeType || undefined,
                    evidence_name: evidenceFileName || undefined,
                    evidence_note: evidenceNote.trim() || undefined,
                    evidence_type: evidenceType,
                    show_in_portfolio: showInPortfolio,
                }),
            })
            showNotification('Hasil pekerjaan berhasil dikirim untuk review')
            setIsEvidenceModalOpen(false)
            setEvidenceUrl('')
            setEvidenceFileId('')
            setEvidenceMimeType('')
            setEvidenceFileName('')
            setEvidenceNote('')
            fetchData()
        } catch (err: unknown) { showNotification(getApiErrorMessage(err, 'Gagal'), 'error') }
        finally { setIsSubmitting(false) }
    }

    const previewEmbed = getGoogleDriveEmbedUrl(evidenceUrl)
    const previewIsDrive = isGoogleDriveUrl(evidenceUrl)
    const previewIsImg = isDirectImageUrl(evidenceUrl)

    const TaskCard = ({ task }: { task: TaskApi }) => {
        const isAssignedToMe = task.assigned_to === user?.id
        const hoursLeft = task.deadline ? differenceInHours(new Date(task.deadline), new Date()) : 999
        const isUrgent = hoursLeft >= 0 && hoursLeft < 24 && task.status !== 'done'
        const isOverdue = task.deadline && isPast(new Date(task.deadline)) && task.status !== 'done'
        const isScheduledFuture = Boolean(task.scheduled_at && isFuture(new Date(task.scheduled_at)))
        const needsRevision = task.status === 'in_progress' && Number(task.evidence_version || 0) > 0

        const openDetail = () => router.push(`/dashboard/tasks/${task.id}`)

        return (
            <div
                role="button"
                tabIndex={0}
                onClick={openDetail}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        openDetail()
                    }
                }}
                className={`group bg-white rounded-2xl p-4 pt-8 sm:p-4 sm:pt-4 border shadow-sm hover:shadow-md transition-all relative overflow-hidden flex flex-col min-h-[135px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 cursor-pointer ${needsRevision ? 'border-orange-300 bg-orange-50/30' : isUrgent ? 'border-rose-300 bg-rose-50/30' : isOverdue ? 'border-slate-300 bg-slate-100 opacity-85' : 'border-slate-200 hover:border-brand-300'}`}
            >
                {needsRevision && <div className="absolute top-0 right-0 px-2 py-0.5 bg-orange-600 text-xs sm:text-[9px] font-bold text-white rounded-bl-lg uppercase">Perlu Revisi</div>}
                {!needsRevision && isUrgent && <div className="absolute top-0 right-0 px-2 py-0.5 bg-rose-600 text-xs sm:text-[8px] font-bold text-white rounded-bl-lg uppercase">Segera</div>}
                {!needsRevision && isOverdue && <div className="absolute top-0 right-0 px-2 py-0.5 bg-slate-800 text-xs sm:text-[8px] font-bold text-white rounded-bl-lg uppercase">Terlambat</div>}
                <div className="flex justify-between items-start mb-2.5 gap-2">
                    <Badge variant="outline" className="text-xs sm:text-[10px] bg-slate-50 text-slate-600 border-slate-200">
                        {task.divisi?.nama || 'General'}
                    </Badge>
                    <span className="text-[11px] font-bold text-brand-700">+{task.awarded_points ?? task.poin} Poin</span>
                </div>
                <h4 className="font-bold text-slate-800 leading-tight mb-2 line-clamp-2">{task.judul}</h4>
                {isScheduledFuture && task.scheduled_at && (
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-lg px-2 py-0.5 mb-2 w-fit">
                        <Calendar size={11} aria-hidden="true" />
                        Mulai {format(new Date(task.scheduled_at), 'dd MMM yyyy', { locale: id })}
                    </div>
                )}
                <div className="flex items-center justify-between mt-auto pt-3 border-t border-slate-100">
                    <div className="flex items-center text-xs sm:text-[10px] text-slate-500 gap-1">
                        <Clock size={12} aria-hidden="true" />
                        {task.deadline ? format(new Date(task.deadline), 'dd MMM', { locale: id }) : '-'}
                    </div>
                    {task.status === 'todo' && isScheduledFuture && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-1 rounded-lg">
                            <Lock size={11} aria-hidden="true" /> Terjadwal
                        </span>
                    )}
                    {task.status === 'todo' && !isScheduledFuture && (
                        <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); handleStatusUpdate(task.id, 'in_progress') }}
                            className="h-10 px-3 sm:h-7 sm:px-2 text-xs gap-1 rounded-lg text-brand-600 border-brand-200 hover:bg-brand-50">
                            <PlayCircle size={12} aria-hidden="true" /> Ambil
                        </Button>
                    )}
                    {task.status === 'in_progress' && isAssignedToMe && !isScheduledFuture && (
                        <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); openEvidenceModal(task) }}
                            className="h-10 px-3 sm:h-7 sm:px-2 text-xs gap-1 rounded-lg text-brand-600 border-brand-200 hover:bg-brand-50">
                            <CheckCircle2 size={12} aria-hidden="true" /> Serahkan
                        </Button>
                    )}
                    {task.status === 'review' && (
                        <div className="flex items-center gap-1 text-xs font-bold text-amber-600 uppercase">
                            <MessageSquare size={11} aria-hidden="true" /> Diskusi / Review
                        </div>
                    )}
                </div>
            </div>
        )
    }

    const cols = [
        { key: 'todo', label: 'Antrean', color: 'text-slate-500', dot: 'bg-slate-400', bg: 'bg-slate-50/50 border-slate-200/70' },
        { key: 'in_progress', label: 'Dikerjakan', color: 'text-brand-600', dot: 'bg-brand-500', bg: 'bg-brand-50/20 border-brand-100' },
        { key: 'review', label: 'Review', color: 'text-amber-600', dot: 'bg-amber-500', bg: 'bg-amber-50/20 border-amber-100' },
        { key: 'done', label: 'Selesai', color: 'text-emerald-600', dot: 'bg-emerald-500', bg: 'bg-emerald-50/20 border-emerald-100' },
    ]

    const kanbanTabs: TabItem<KanbanTab>[] = [
        { id: 'all', label: 'Semua Tugas' },
        { id: 'mine', label: 'Tugas Saya' },
    ]

    return (
        <div className="space-y-6">
            {notification && (
                <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] w-[calc(100vw-2rem)] sm:w-auto max-w-md flex items-center gap-3 px-4 py-3 sm:px-5 sm:py-3.5 rounded-xl shadow-2xl border animate-in slide-in-from-top-4 duration-300 ${notification.type === 'success' ? 'bg-brand-50/95 border-brand-200 text-brand-800' : 'bg-rose-50/95 border-rose-200 text-rose-800'}`}>
                    {notification.type === 'success' ? <CheckCircle2 size={20} className="text-brand-500 shrink-0" aria-hidden="true" /> : <AlertCircle size={20} className="text-rose-500 shrink-0" aria-hidden="true" />}
                    <p className="text-sm font-bold break-words">{notification.message}</p>
                </div>
            )}

            <div className="relative overflow-hidden rounded-2xl bg-slate-900 p-6 sm:p-8 text-white shadow-lg">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="space-y-1.5">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight">Papan Tugas</h1>
                        <p className="text-slate-400">Ambil tugas divisi dan serahkan karya via Google Drive agar tampil di portofolio Anda.</p>
                    </div>
                    <div className="flex items-center gap-3 bg-white/5 border border-white/10 p-2 rounded-xl w-fit">
                        <div className="px-4 py-2 text-center">
                            <p className="text-xs sm:text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total</p>
                            <p className="text-xl font-bold text-white">{data?.pagination?.total ?? filteredTasks.length}</p>
                        </div>
                        <div className="w-px h-8 bg-white/10" />
                        <div className="px-4 py-2 text-center">
                            <p className="text-xs sm:text-[10px] font-bold text-brand-400 uppercase tracking-widest">Selesai</p>
                            <p className="text-xl font-bold text-white">{doneData?.pagination?.total ?? 0}</p>
                        </div>
                    </div>
                </div>
            </div>

            <PageTipBanner
                pageKey="tasks_member"
                title="Cara Ambil & Setor Karya"
                message="Klik kartu tugas untuk membuka ruang chat penuh bersama Ketua Divisi. Tugas bertanda Terjadwal baru bisa dimulai saat tanggal mulai tiba. Saat setor karya, gunakan Google Drive agar poin 100% langsung masuk saat ACC tepat waktu."
            />

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-4 rounded-2xl shadow-sm border border-slate-200/80">
                <TabNav
                    tabs={kanbanTabs}
                    activeTab={viewMode}
                    variant="pills"
                    ariaLabel="Filter papan tugas"
                    onChange={(next) => { switchViewMode(next); setPage(1) }}
                />
                <div className="relative flex-1 max-w-md w-full">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
                    <input
                        type="text"
                        aria-label="Cari tugas di papan"
                        placeholder="Cari tugas..."
                        value={searchQuery}
                        onChange={e => { setSearchQuery(e.target.value); setPage(1) }}
                        className="pl-10 h-11 sm:h-10 w-full rounded-xl border border-slate-200 bg-slate-50 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 pb-20">
                {cols.map((col) => {
                    const colTasks = filteredTasks.filter((t) => t.status === col.key)
                    const emptyHint = col.key === 'todo'
                        ? 'Belum ada tugas di antrean. Tugas dari Ketua Divisi atau Admin akan muncul di sini.'
                        : col.key === 'in_progress'
                            ? 'Belum ada tugas yang sedang kamu kerjakan.'
                            : col.key === 'review'
                                ? 'Belum ada karya yang menunggu ACC.'
                                : 'Belum ada tugas yang selesai.'
                    return (
                        <div key={col.key} className="flex flex-col gap-3">
                            <div className="flex items-center justify-between px-2">
                                <div className={`flex items-center gap-2 font-extrabold text-xs uppercase tracking-widest ${col.color}`}>
                                    <span className={`w-2 h-2 rounded-full ${col.dot}`} aria-hidden="true" /> {col.label}
                                </div>
                                <Badge className="rounded-full text-xs">{colTasks.length}</Badge>
                            </div>
                            <div className={`space-y-3 min-h-[140px] lg:min-h-[360px] p-2.5 rounded-2xl border border-dashed ${col.bg}`}>
                                {colTasks.length === 0 ? (
                                    <div className="h-full min-h-[116px] flex items-center justify-center text-center px-3">
                                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{emptyHint}</p>
                                    </div>
                                ) : colTasks.map((task) => (
                                    <TaskCard key={task.id} task={task} />
                                ))}
                            </div>
                        </div>
                    )
                })}
            </div>

            <Pager pagination={data?.pagination} onPage={setPage} />

            <Modal isOpen={isEvidenceModalOpen} onClose={() => setIsEvidenceModalOpen(false)} title="Serahkan Hasil Tugas" size="lg">
                <form onSubmit={handleSubmitEvidence} className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-brand-50 border border-brand-100 text-brand-800 text-xs sm:text-sm space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-bold flex items-center gap-2">
                                <AlertCircle size={16} aria-hidden="true" /> Simpan karya di Google Drive Anda (0 byte di server)
                            </p>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setIsDrivePickerOpen(true)}
                                className="bg-white rounded-xl gap-1.5 text-xs"
                            >
                                <FolderOpen size={14} aria-hidden="true" /> Pilih dari Google Drive
                            </Button>
                        </div>
                        <p className="text-xs">
                            Pilih langsung dari Google Drive Anda atau tempel link file Drive. Hanya file yang dipilih untuk tugas ini yang otomatis dibuka izin bacanya.
                        </p>
                    </div>

                    <div className="space-y-3">
                        <Input
                            label="Link File Google Drive / Karya"
                            placeholder="https://drive.google.com/file/d/..."
                            value={evidenceUrl}
                            onChange={e => setEvidenceUrl(e.target.value)}
                        />
                        {evidenceFileName && (
                            <p className="text-xs font-semibold text-emerald-700">File terpilih: {evidenceFileName}</p>
                        )}
                        {previewEmbed ? (
                            <DriveMediaPreview
                                key={evidenceUrl}
                                url={evidenceUrl}
                                embedUrl={previewEmbed}
                                title="Pratinjau Google Drive"
                                mediaType={evidenceType}
                                ctaLabel="Pratinjau File Drive"
                            />
                        ) : previewIsImg ? (
                            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-56 flex items-center justify-center">
                                <img src={evidenceUrl} alt="Pratinjau karya" className="max-h-56 w-auto object-contain" />
                            </div>
                        ) : evidenceUrl.trim() && !previewIsDrive ? (
                            <p className="text-xs text-slate-500">Tautan eksternal akan disertakan saat review.</p>
                        ) : null}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Select
                            label="Tipe Karya"
                            value={evidenceType}
                            onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                            options={[
                                { value: 'desain', label: 'Desain Grafis / Poster' },
                                { value: 'foto', label: 'Foto / Dokumentasi' },
                                { value: 'video', label: 'Video / Reels / YouTube' },
                                { value: 'dokumen', label: 'Dokumen / Artikel' },
                                { value: 'lainnya', label: 'Lainnya' },
                            ]}
                        />
                        <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 cursor-pointer self-end min-h-[44px]">
                            <input
                                type="checkbox"
                                checked={showInPortfolio}
                                onChange={(e) => setShowInPortfolio(e.target.checked)}
                                className="h-4 w-4 accent-brand-600"
                            />
                            <span className="text-xs font-semibold text-slate-700">Tampilkan di Portofolio Publik</span>
                        </label>
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="evidence-note-input" className="text-sm font-medium text-slate-700 block">
                            Catatan Penyerahan (Opsional)
                        </label>
                        <textarea
                            id="evidence-note-input"
                            rows={2}
                            placeholder="Contoh: Poster final versi A4 sudah siap direview."
                            value={evidenceNote}
                            onChange={(e) => setEvidenceNote(e.target.value)}
                            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-2">
                        <Button variant="outline" type="button" onClick={() => setIsEvidenceModalOpen(false)} disabled={isSubmitting}>Batal</Button>
                        <Button type="submit" isLoading={isSubmitting} disabled={isSubmitting}>Kirim untuk Review</Button>
                    </div>
                </form>
            </Modal>

            <DriveFilePickerModal
                isOpen={isDrivePickerOpen}
                onClose={() => setIsDrivePickerOpen(false)}
                onSelect={handlePickDriveFile}
            />
        </div>
    )
}

export default function TasksPage() {
    const { user, hasAnyPermission } = useAuthStore()
    const isKetua = hasAnyPermission('ketua_divisi') || user?.baseRole === 'admin'

    if (!user) return null
    return isKetua ? <HistoriView /> : <KanbanView />
}
