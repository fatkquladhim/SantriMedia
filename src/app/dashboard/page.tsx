'use client'

import { useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { clampTaskPoints, getGradeBadgeClass, scoreToGrade } from '@/lib/grading'
import { getHijriDate, getPasaranJawa } from '@/lib/islamicJavaCalendar'
import {
    ClipboardList, Moon, Package, Award, ArrowRight, Users,
    Calendar, ShieldCheck, Activity, Plus, AlertCircle, CheckCircle2, Clock,
    UserCheck, Shield, Bot, Search, ChevronLeft, ChevronRight, UserPlus, Crown, Trophy, MapPin, BellRing, Check
} from 'lucide-react'
import { Skeleton } from '@/components/ui/Skeleton'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PresenceBadge } from '@/components/presence/PresenceBadge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table'
import { format, isPast, isSameDay, isToday, isTomorrow } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import type { LucideIcon } from 'lucide-react'
import type { AgendaApi, ApiDataResponse, ApiListResponse, DivisionSummary, InventoryApi, IzinApi, LeaderboardResponseApi, TableRow as DbRow, TaskApi, UserApi } from '@/types/api'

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

interface TaskForm {
    judul: string
    deskripsi: string
    poin: number
    assigned_to: string
    deadline: string
    divisi_id: string
}

interface TeamMember {
    id: string
    full_name: string | null
    base_role?: 'admin' | 'user' | null
    nomor_induk?: string | null
    divisi_id: string | null
    divisi?: { id: string; nama: string } | null
    avatar_url?: string | null
    last_seen_at?: string | null
}

interface Division {
    id: string
    nama: string
}

interface DashboardTask {
    id: string
    judul: string
    assigned_to: string | null
    divisi_id?: string | null
    status: string
    priority: string
    deadline: string | null
}

interface DashboardStat {
    title: string
    value: string | number
    href: string
    icon: LucideIcon
    color: string
    bg: string
}

type WorkloadFilter = 'all' | 'active' | 'overdue' | 'idle'

const MEMBERS_PER_PAGE = 10
const UNASSIGNED_PER_PAGE = 6

interface AddTaskModalProps {
    isAdmin: boolean
    userDivisionId: string
    divisions: Division[]
    onClose: () => void
    onCreated: () => void
    onError: (message: string) => void
}

function AddTaskModal({
    isAdmin,
    userDivisionId,
    divisions,
    onClose,
    onCreated,
    onError,
}: AddTaskModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [form, setForm] = useState<TaskForm>(() => {
        const defaults: TaskForm = {
            judul: '',
            deskripsi: '',
            poin: 75,
            assigned_to: '',
            deadline: '',
            divisi_id: isAdmin ? '' : userDivisionId,
        }
        if (typeof window === 'undefined') return defaults
        try {
            const saved = sessionStorage.getItem('draft_task_form')
            if (!saved) return defaults
            const savedForm = JSON.parse(saved) as Partial<TaskForm>
            return {
                ...defaults,
                ...savedForm,
                divisi_id: isAdmin ? savedForm.divisi_id || '' : userDivisionId,
            }
        } catch {
            return defaults
        }
    })

    const { user } = useAuthStore()
    const assignableUrl = form.divisi_id
        ? `/users?role=user&divisi_id=${encodeURIComponent(form.divisi_id)}&limit=100`
        : ''
    const { data: assignableRes } = useApi<ApiListResponse<TeamMember>>(assignableUrl, { immediate: Boolean(assignableUrl) })
    const assignableMembers = useMemo(
        () => (assignableRes?.data || []).filter((m) => m.base_role !== 'admin' && (isAdmin || m.id !== user?.id)),
        [assignableRes?.data, isAdmin, user?.id]
    )

    useEffect(() => {
        const timer = window.setTimeout(() => {
            try {
                sessionStorage.setItem('draft_task_form', JSON.stringify(form))
            } catch {}
        }, 250)
        return () => window.clearTimeout(timer)
    }, [form])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!form.divisi_id) {
            onError('Pilih divisi untuk tugas ini.')
            return
        }
        setIsSubmitting(true)
        try {
            await apiFetch('/tasks', {
                method: 'POST',
                body: JSON.stringify({
                    ...form,
                    poin: Number(form.poin),
                    divisi_id: form.divisi_id,
                    assigned_to: form.assigned_to || null,
                    deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
                }),
            })
            sessionStorage.removeItem('draft_task_form')
            onCreated()
            onClose()
        } catch (err: unknown) {
            onError(err instanceof Error ? err.message : 'Gagal menyimpan tugas')
        } finally {
            setIsSubmitting(false)
        }
    }

    return (
        <Modal isOpen onClose={onClose} title="Tambah Tugas Baru" size="lg">
            <form onSubmit={handleSubmit} className="space-y-4">
                <Input label="Judul Tugas" placeholder="Judul singkat..." value={form.judul} onChange={e => setForm({ ...form, judul: e.target.value })} required />
                <Select
                    label="Divisi"
                    value={form.divisi_id}
                    onChange={e => setForm({ ...form, divisi_id: e.target.value, assigned_to: '' })}
                    options={divisions
                        .filter(division => isAdmin || division.id === userDivisionId)
                        .map(division => ({ value: division.id, label: division.nama }))}
                    disabled={!isAdmin}
                    required
                />
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                        <Input
                            label={`Poin 1-100 (Target Grade ${scoreToGrade(form.poin) || 'B'})`}
                            type="number"
                            min={1}
                            max={100}
                            value={form.poin}
                            onChange={e => setForm({ ...form, poin: clampTaskPoints(Number(e.target.value), 1) })}
                        />
                    </div>
                    <Input label="Deadline" type="datetime-local" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })} />
                </div>
                <Select label="Tugaskan ke Anggota (opsional)" value={form.assigned_to} onChange={e => setForm({ ...form, assigned_to: e.target.value })}
                    options={[{ value: '', label: 'Biarkan kosong (antrean divisi)' }, ...assignableMembers.map(m => ({ value: m.id, label: m.full_name || '' }))]} />
                <div>
                    <label htmlFor="dashboard-task-desc" className="text-sm font-medium text-slate-700 block">Deskripsi</label>
                    <textarea id="dashboard-task-desc" className="mt-1.5 w-full min-h-[80px] p-3 rounded-lg border border-slate-200 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 resize-none"
                        placeholder="Instruksi detail..." value={form.deskripsi} onChange={e => setForm({ ...form, deskripsi: e.target.value })} />
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                    <Button type="button" variant="outline" onClick={onClose} className="w-full sm:w-auto min-h-[44px] rounded-xl">Batal</Button>
                    <Button type="submit" isLoading={isSubmitting} className="w-full sm:w-auto min-h-[44px] rounded-xl">Simpan Tugas</Button>
                </div>
            </form>
        </Modal>
    )
}

interface AssignMemberModalProps {
    task: DashboardTask | null
    isAdmin: boolean
    divisions: Division[]
    onClose: () => void
    onAssign: (taskId: string, userId: string) => Promise<void>
}

function AssignMemberModal({ task, isAdmin, divisions, onClose, onAssign }: AssignMemberModalProps) {
    const [search, setSearch] = useState('')
    const [divFilter, setDivFilter] = useState(task?.divisi_id || '')
    const [assigningId, setAssigningId] = useState<string | null>(null)
    const debouncedSearch = useDebouncedValue(search, 220)

    const { user } = useAuthStore()
    const queryUrl = useMemo(() => {
        if (!task) return ''
        const params = new URLSearchParams({ role: 'user', limit: '20' })
        if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
        if (isAdmin && divFilter) params.set('divisi_id', divFilter)
        return `/users?${params.toString()}`
    }, [task, debouncedSearch, isAdmin, divFilter])

    const { data: candidatesRes, isLoading } = useApi<ApiListResponse<TeamMember>>(queryUrl, { immediate: Boolean(queryUrl) })
    const candidates = useMemo(
        () => (candidatesRes?.data || []).filter((m) => m.base_role !== 'admin' && (isAdmin || m.id !== user?.id)),
        [candidatesRes?.data, isAdmin, user?.id]
    )

    if (!task) return null

    const handlePick = async (memberId: string) => {
        setAssigningId(memberId)
        try {
            await onAssign(task.id, memberId)
            onClose()
        } finally {
            setAssigningId(null)
        }
    }

    return (
        <Modal
            isOpen
            onClose={onClose}
            title="Tugaskan ke Anggota"
            description={`Pilih penerima untuk tugas: ${task.judul}`}
            size="md"
        >
            <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="relative">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Cari nama atau NIS..."
                            className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        />
                    </div>
                    {isAdmin && (
                        <Select
                            value={divFilter}
                            onChange={(e) => setDivFilter(e.target.value)}
                            options={[
                                { value: '', label: 'Semua Divisi' },
                                ...divisions.map((d) => ({ value: d.id, label: d.nama })),
                            ]}
                        />
                    )}
                </div>

                <div className="max-h-72 overflow-y-auto custom-scrollbar divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                    {isLoading ? (
                        <p className="py-8 text-center text-xs text-slate-500">Mencari anggota...</p>
                    ) : candidates.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-500">Tidak ada anggota yang cocok.</p>
                    ) : candidates.map((m) => (
                        <div key={m.id} className="flex items-center justify-between gap-3 p-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar src={m.avatar_url} name={m.full_name} size="sm" />
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{m.full_name}</p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                        {m.divisi?.nama || 'Anggota'}{m.nomor_induk ? ` · ${m.nomor_induk}` : ''}
                                    </p>
                                </div>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                isLoading={assigningId === m.id}
                                onClick={() => handlePick(m.id)}
                                className="rounded-xl min-h-[40px] shrink-0"
                            >
                                Pilih
                            </Button>
                        </div>
                    ))}
                </div>

                <div className="flex justify-end pt-1">
                    <Button type="button" variant="outline" onClick={onClose} className="w-full sm:w-auto min-h-[44px] rounded-xl">
                        Tutup
                    </Button>
                </div>
            </div>
        </Modal>
    )
}

const LEADERBOARD_CROWN_COLORS: Record<1 | 2 | 3, string> = {
    1: 'text-amber-500 fill-amber-400/80',
    2: 'text-slate-400 fill-slate-300/80',
    3: 'text-amber-700 fill-orange-400/70',
}

function AgendaReminderBanner() {
    const { user } = useAuthStore()
    const [markingId, setMarkingId] = useState<string | null>(null)
    const [nowMs] = useState(() => Date.now())

    const agendaEndpoint = useMemo(() => {
        if (!user) return ''
        const now = new Date()
        const from = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString()
        const to = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString()
        return `/agendas?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
    }, [user])

    const { data: agendasRes, isLoading: isAgendasLoading, fetchData: refreshAgendas } = useApi<ApiListResponse<AgendaApi>>(agendaEndpoint, { immediate: Boolean(agendaEndpoint) })
    const { data: notifRes, fetchData: refreshNotifs } = useApi<ApiListResponse<DbRow<'notifications'>>>('/notifications?is_read=false', { immediate: Boolean(user) })

    useEffect(() => {
        if (!user) return
        const onSync = () => {
            refreshNotifs()
            if (agendaEndpoint) refreshAgendas()
        }
        window.addEventListener('notifications:changed', onSync)
        return () => window.removeEventListener('notifications:changed', onSync)
    }, [user, agendaEndpoint, refreshNotifs, refreshAgendas])

    const unreadAgendaNotifs = useMemo(() => {
        return (notifRes?.data || [])
            .filter((n) => n.link === '/dashboard/kalender' || /agenda/i.test(n.title || ''))
            .slice(0, 3)
    }, [notifRes?.data])

    const upcoming = useMemo(() => {
        return (agendasRes?.data || [])
            .filter((ag) => {
                const endMs = ag.selesai_at ? Date.parse(ag.selesai_at) : Date.parse(ag.mulai_at)
                return !Number.isNaN(endMs) && endMs >= nowMs - 2 * 60 * 60 * 1000
            })
            .slice(0, 4)
    }, [agendasRes?.data, nowMs])

    const markNotifRead = async (id: string) => {
        setMarkingId(id)
        try {
            await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' })
            refreshNotifs()
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new Event('notifications:changed'))
            }
        } catch {
            // Biarkan user mencoba ulang jika jaringan gagal
        } finally {
            setMarkingId(null)
        }
    }

    const hasAlerts = unreadAgendaNotifs.length > 0 || upcoming.length > 0

    if (!isAgendasLoading && !hasAlerts) {
        return (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 min-w-0">
                    <Calendar size={16} className="text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-slate-800 dark:text-slate-100">Pengingat Agenda:</span>
                    <span className="truncate">Belum ada jadwal terdekat untuk divisi Anda.</span>
                </div>
                <Link
                    href="/dashboard/kalender"
                    className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 shrink-0"
                >
                    Buka kalender <ArrowRight size={13} aria-hidden="true" />
                </Link>
            </div>
        )
    }

    return (
        <Card className={`shadow-xs overflow-hidden ${unreadAgendaNotifs.length > 0 ? 'border-amber-300/90 dark:border-amber-700/70' : 'border-slate-200/80 dark:border-slate-800'}`}>
            <CardHeader className="flex flex-row items-center justify-between gap-2 py-3.5 px-4 sm:px-5 border-b border-slate-100 dark:border-slate-800 bg-amber-50/50 dark:bg-amber-950/20">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                        <BellRing size={18} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-sm sm:text-base truncate">Pengingat &amp; Notifikasi Agenda</CardTitle>
                            {unreadAgendaNotifs.length > 0 ? (
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-700 dark:bg-amber-400 text-white dark:text-slate-950 text-[11px] font-bold">
                                    {unreadAgendaNotifs.length} Baru
                                </span>
                            ) : upcoming.length > 0 && (
                                <Badge variant="outline" className="text-[11px] font-bold">
                                    {upcoming.length} Terdekat
                                </Badge>
                            )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                            Pengingat kegiatan umum &amp; agenda khusus divisi Anda
                        </p>
                    </div>
                </div>
                <Link
                    href="/dashboard/kalender"
                    className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 shrink-0"
                >
                    Kalender <ArrowRight size={13} aria-hidden="true" />
                </Link>
            </CardHeader>

            <CardContent className="p-0">
                {unreadAgendaNotifs.length > 0 && (
                    <div className="divide-y divide-amber-100 dark:divide-amber-900/40 bg-amber-50/40 dark:bg-amber-950/15 border-b border-amber-200/60 dark:border-amber-800/40">
                        {unreadAgendaNotifs.map((n) => (
                            <div key={n.id} className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                <Link href="/dashboard/kalender" className="min-w-0 flex-1 group">
                                    <div className="flex items-center gap-2">
                                        <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-brand-600 dark:group-hover:text-brand-400 truncate">
                                            {n.title}
                                        </p>
                                    </div>
                                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 pl-4 line-clamp-2">
                                        {n.message}
                                    </p>
                                </Link>
                                <button
                                    type="button"
                                    disabled={markingId === n.id}
                                    onClick={() => markNotifRead(n.id)}
                                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-white dark:bg-slate-900 text-xs font-bold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/30 inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors disabled:opacity-50"
                                >
                                    <Check size={14} aria-hidden="true" />
                                    {markingId === n.id ? 'Menyimpan...' : 'Tandai Dibaca'}
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {isAgendasLoading ? (
                    <div className="p-4 text-center text-xs text-slate-500">Memuat pengingat agenda...</div>
                ) : upcoming.length > 0 && (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {upcoming.map((ag) => {
                            const start = new Date(ag.mulai_at)
                            const end = ag.selesai_at ? new Date(ag.selesai_at) : null
                            const isOngoing = start.getTime() <= nowMs && Boolean(end && end.getTime() >= nowMs)
                            const isMultiDay = Boolean(end && !isSameDay(start, end))
                            const timeLabel = isMultiDay && end
                                ? `${format(start, 'dd MMM HH:mm', { locale: localeId })} - ${format(end, 'dd MMM HH:mm', { locale: localeId })} WIB`
                                : `${format(start, 'HH:mm', { locale: localeId })}${end ? ` - ${format(end, 'HH:mm', { locale: localeId })}` : ''} WIB`
                            const statusChip = isOngoing
                                ? { label: 'Berlangsung', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' }
                                : isToday(start)
                                    ? { label: 'Hari Ini', cls: 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' }
                                    : isTomorrow(start)
                                        ? { label: 'Besok', cls: 'bg-brand-100 text-brand-800 border-brand-200 dark:bg-brand-950/60 dark:text-brand-300 dark:border-brand-800' }
                                        : null

                            return (
                                <Link
                                    key={ag.id}
                                    href="/dashboard/kalender"
                                    className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 flex flex-col items-center justify-center shrink-0">
                                            <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300 leading-none">
                                                {format(start, 'MMM', { locale: localeId })}
                                            </span>
                                            <span className="text-base font-extrabold text-slate-900 dark:text-slate-100 leading-tight tabular-nums">
                                                {format(start, 'dd')}
                                            </span>
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{ag.judul}</p>
                                                {statusChip && (
                                                    <Badge variant="outline" className={`text-[10px] font-bold ${statusChip.cls}`}>
                                                        {statusChip.label}
                                                    </Badge>
                                                )}
                                                <Badge
                                                    variant="outline"
                                                    className={ag.divisi?.nama
                                                        ? 'text-[10px] bg-brand-50 text-brand-700 border-brand-200 dark:bg-brand-950/40 dark:text-brand-300 dark:border-brand-800'
                                                        : 'text-[10px] bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300'}
                                                >
                                                    {ag.divisi?.nama ? `Khusus ${ag.divisi.nama}` : 'Semua Anggota'}
                                                </Badge>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                                <span className="inline-flex items-center gap-1">
                                                    <Clock size={11} aria-hidden="true" /> {timeLabel} ({getPasaranJawa(start)})
                                                </span>
                                                {ag.lokasi && (
                                                    <span className="inline-flex items-center gap-1 truncate">
                                                        <MapPin size={11} aria-hidden="true" /> {ag.lokasi}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </Link>
                            )
                        })}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}

function TopLeaderboardWidget() {
    const { data: boardRes, isLoading } = useApi<ApiDataResponse<LeaderboardResponseApi>>('/users/leaderboard?timeframe=month&limit=5', { immediate: true })
    const items = boardRes?.data?.items || []

    return (
        <Card className="border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className="h-9 w-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Trophy size={18} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <CardTitle className="text-base truncate">Top 5 Leaderboard Bulan Ini</CardTitle>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">Peringkat anggota berdasarkan poin penugasan (tanpa Admin)</p>
                    </div>
                </div>
                <Link
                    href="/dashboard/leaderboard"
                    className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline inline-flex items-center gap-1 shrink-0"
                >
                    Lihat semua <ArrowRight size={13} aria-hidden="true" />
                </Link>
            </CardHeader>
            <CardContent className="p-0">
                {isLoading ? (
                    <div className="p-6 text-center text-xs text-slate-500">Memuat leaderboard...</div>
                ) : items.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">Belum ada data anggota pada periode ini.</div>
                ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {items.map((entry) => (
                            <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 flex items-center justify-center shrink-0">
                                        {entry.rank === 1 || entry.rank === 2 || entry.rank === 3 ? (
                                            <Crown size={18} className={LEADERBOARD_CROWN_COLORS[entry.rank]} aria-label={`Peringkat ${entry.rank}`} />
                                        ) : (
                                            <span className="text-xs font-bold text-slate-500 tabular-nums">#{entry.rank}</span>
                                        )}
                                    </div>
                                    <UserAvatar src={entry.avatar_url} name={entry.full_name} size="sm" />
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{entry.full_name}</p>
                                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{entry.divisi_nama} · {entry.tasks_completed} tugas</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {entry.grade && (
                                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold border ${getGradeBadgeClass(entry.grade)}`}>
                                            {entry.grade}
                                        </span>
                                    )}
                                    <span className="text-sm font-extrabold text-brand-700 dark:text-brand-400 tabular-nums">
                                        {entry.points} Poin
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </CardContent>
        </Card>
    )
}

export default function DashboardOverview() {
    const { user, hasAnyPermission } = useAuthStore()
    const isAdmin = user?.baseRole === 'admin'
    const isKetua = hasAnyPermission('ketua_divisi')
    const isSDM = hasAnyPermission('sdm')
    const isStafAlat = hasAnyPermission('staf_alat')
    const isStafKantor = hasAnyPermission('staf_kantor')
    const showTeamMonitor = Boolean(isAdmin || isKetua)

    // Scalable member monitor state (supports hundreds/thousands of members cleanly)
    const [memberSearch, setMemberSearch] = useState('')
    const [memberDivisiId, setMemberDivisiId] = useState('')
    const [workloadFilter, setWorkloadFilter] = useState<WorkloadFilter>('all')
    const [memberPage, setMemberPage] = useState(1)
    const [unassignedPage, setUnassignedPage] = useState(1)
    const [assigningTask, setAssigningTask] = useState<DashboardTask | null>(null)
    const debouncedMemberSearch = useDebouncedValue(memberSearch, 250)

    const teamEndpoint = useMemo(() => {
        if (!showTeamMonitor) return ''
        const params = new URLSearchParams({
            role: 'user',
            page: String(memberPage),
            limit: String(MEMBERS_PER_PAGE),
        })
        if (debouncedMemberSearch.trim()) params.set('search', debouncedMemberSearch.trim())
        if (isAdmin && memberDivisiId) params.set('divisi_id', memberDivisiId)
        return `/users?${params.toString()}`
    }, [showTeamMonitor, memberPage, debouncedMemberSearch, isAdmin, memberDivisiId])

    const tasksMonitorEndpoint = useMemo(() => {
        if (!showTeamMonitor) return ''
        const params = new URLSearchParams({
            status: 'todo,in_progress,review',
            limit: '200',
        })
        if (isAdmin && memberDivisiId) params.set('divisi_id', memberDivisiId)
        return `/tasks?${params.toString()}`
    }, [showTeamMonitor, isAdmin, memberDivisiId])

    const { data: tasksCountData, isLoading: isTasksLoading, fetchData: fetchTasks } = useApi<ApiListResponse<TaskApi>>('/tasks?status=todo,in_progress,review&limit=1', { immediate: false })
    const { data: profilesData, isLoading: isProfilesLoading, fetchData: fetchProfiles } = useApi<ApiListResponse<UserApi>>('/users?limit=1', { immediate: false })
    const { data: invData, isLoading: isInvLoading, fetchData: fetchInv } = useApi<ApiListResponse<InventoryApi>>('/inventaris?is_available=false&limit=1', { immediate: false })
    const { data: izinData, isLoading: isIzinLoading, fetchData: fetchIzin } = useApi<ApiListResponse<IzinApi>>(
        (isAdmin || isStafKantor) ? '/izin?status=approved' : '/izin?status=approved&limit=1',
        { immediate: false }
    )
    const { data: myTasks } = useApi<ApiListResponse<DashboardTask>>(
        user?.id ? `/tasks?assigned_to=${user.id}&status=todo,in_progress,review` : '',
        { immediate: !!user?.id && !showTeamMonitor }
    )

    const { data: teamData, isLoading: isTeamLoading } = useApi<ApiListResponse<TeamMember>>(teamEndpoint, { immediate: Boolean(teamEndpoint) })
    const { data: divisiData, fetchData: fetchDivisi } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: Boolean(user && isAdmin) })
    const { data: allTasksData, isLoading: isAllTasksLoading, fetchData: refreshTasks } = useApi<ApiListResponse<DashboardTask>>(tasksMonitorEndpoint, { immediate: Boolean(tasksMonitorEndpoint) })

    const isLoading = isTasksLoading || isProfilesLoading || isInvLoading || isIzinLoading
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
    const [nowMs] = useState(() => Date.now())

    const activeIzinList = useMemo(
        () => (izinData?.data || []).filter((i) => !i.estimasi_kembali || new Date(i.estimasi_kembali).getTime() >= nowMs),
        [izinData?.data, nowMs]
    )

    const todayMeta = useMemo(() => {
        const d = new Date()
        const masehi = d.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
        const pasaran = getPasaranJawa(d)
        const hijri = getHijriDate(d)?.formatted || ''
        return { masehi, pasaran, hijri }
    }, [])

    useEffect(() => {
        if (!user) return
        if (isAdmin && !showTeamMonitor) fetchTasks()
        if (isAdmin || isStafAlat) fetchInv()
        if (isAdmin || isSDM) fetchProfiles()
        if (isStafKantor || isAdmin) fetchIzin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id])

    const members: TeamMember[] = useMemo(() => teamData?.data || [], [teamData?.data])
    const totalMembers = teamData?.pagination?.total ?? members.length
    const totalMemberPages = Math.max(1, Math.ceil(totalMembers / MEMBERS_PER_PAGE))
    const divisions: Division[] = divisiData?.data || []
    const allTasks: DashboardTask[] = useMemo(() => allTasksData?.data || [], [allTasksData?.data])

    const memberTasksMap = useMemo(() => {
        const map: Record<string, DashboardTask[]> = {}
        allTasks.forEach((t) => {
            if (t.assigned_to && t.status !== 'done') {
                if (!map[t.assigned_to]) map[t.assigned_to] = []
                map[t.assigned_to].push(t)
            }
        })
        return map
    }, [allTasks])

    const filteredMembers = useMemo(() => {
        return members.filter((m) => {
            const list = memberTasksMap[m.id] || []
            if (workloadFilter === 'active') return list.length > 0
            if (workloadFilter === 'idle') return list.length === 0
            if (workloadFilter === 'overdue') {
                return list.some((t) => t.deadline && isPast(new Date(t.deadline)) && t.status !== 'done')
            }
            return true
        })
    }, [members, memberTasksMap, workloadFilter])

    const unassignedTasks = useMemo(
        () => allTasks.filter((t) => !t.assigned_to && t.status === 'todo'),
        [allTasks]
    )
    const totalUnassignedPages = Math.max(1, Math.ceil(unassignedTasks.length / UNASSIGNED_PER_PAGE))
    const safeUnassignedPage = Math.min(unassignedPage, totalUnassignedPages)
    const pagedUnassignedTasks = useMemo(
        () => unassignedTasks.slice((safeUnassignedPage - 1) * UNASSIGNED_PER_PAGE, safeUnassignedPage * UNASSIGNED_PER_PAGE),
        [unassignedTasks, safeUnassignedPage]
    )

    if (!user) return null

    const showNotif = (message: string, type: 'success' | 'error' = 'success') => {
        setNotification({ message, type })
        setTimeout(() => setNotification(null), 3000)
    }

    const openTaskModal = () => {
        if (!divisiData) fetchDivisi()
        setIsModalOpen(true)
    }

    const assignTask = async (taskId: string, userId: string) => {
        try {
            await apiFetch(`/tasks/${taskId}`, { method: 'PUT', body: JSON.stringify({ assigned_to: userId }) })
            showNotif('Tugas berhasil ditugaskan')
            refreshTasks()
        } catch { showNotif('Gagal menugaskan tugas', 'error') }
    }

    const claimTask = async (taskId: string) => {
        try {
            await apiFetch(`/tasks/${taskId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'in_progress' }) })
            showNotif('Tugas berhasil diambil dan mulai dikerjakan')
            refreshTasks()
            fetchTasks()
        } catch (err: unknown) { showNotif(getApiErrorMessage(err, 'Gagal mengambil tugas'), 'error') }
    }

    const activeTasksTotal = allTasksData?.pagination?.total ?? tasksCountData?.pagination?.total ?? 0

    const getStats = (): DashboardStat[] => {
        const myActiveTasks = (myTasks?.data || []).length
        if (isAdmin) return [
            { title: 'Anggota Aktif', value: profilesData?.pagination?.total || totalMembers || 0, href: '/dashboard/admin/access', icon: Users, color: 'text-brand-600', bg: 'bg-brand-50' },
            { title: 'Tugas Aktif', value: activeTasksTotal, href: '/dashboard/tasks', icon: ClipboardList, color: 'text-violet-600', bg: 'bg-violet-50' },
            { title: 'Alat Keluar', value: invData?.pagination?.total || 0, href: '/dashboard/admin/inventaris', icon: Package, color: 'text-amber-600', bg: 'bg-amber-50' },
            { title: 'Izin Aktif', value: activeIzinList.length, href: '/dashboard/admin/izin', icon: Moon, color: 'text-rose-600', bg: 'bg-rose-50' },
        ]
        const stats: DashboardStat[] = []
        if (isSDM) stats.push({ title: 'Anggota Aktif', value: profilesData?.pagination?.total || 0, href: '/dashboard/sdm', icon: Users, color: 'text-brand-600', bg: 'bg-brand-50' })
        if (isKetua) stats.push({ title: 'Tugas Divisi', value: activeTasksTotal, href: '/dashboard/tasks', icon: ClipboardList, color: 'text-violet-600', bg: 'bg-violet-50' })
        if (isStafAlat) stats.push({ title: 'Alat Keluar', value: invData?.pagination?.total || 0, href: '/dashboard/admin/inventaris', icon: Package, color: 'text-amber-600', bg: 'bg-amber-50' })
        if (isStafKantor) stats.push({ title: 'Izin Aktif', value: activeIzinList.length, href: '/dashboard/approval/izin', icon: Moon, color: 'text-rose-600', bg: 'bg-rose-50' })
        if (stats.length === 0) return [
            { title: 'Poin Saya', value: user.totalPoin || 0, href: '/dashboard/profile', icon: Award, color: 'text-indigo-600', bg: 'bg-indigo-50' },
            { title: 'Tugas Aktif', value: myActiveTasks, href: '/dashboard/tasks', icon: ClipboardList, color: 'text-brand-600', bg: 'bg-brand-50' },
            { title: 'Status Akun', value: 'Aktif', href: '/dashboard/profile', icon: ShieldCheck, color: 'text-emerald-600', bg: 'bg-emerald-50' },
        ]
        return stats.slice(0, 4)
    }

    return (
        <div className="space-y-6 sm:space-y-8 pb-8">
            {notification && (
                <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] sm:w-auto max-w-md flex items-center gap-3 px-4 py-3 sm:px-5 rounded-xl shadow-xl border text-sm font-bold animate-in slide-in-from-top-4 duration-150 ${notification.type === 'success' ? 'bg-brand-50 border-brand-200 text-brand-800' : 'bg-rose-50 border-rose-200 text-rose-800'}`}>
                    {notification.type === 'success' ? <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" /> : <AlertCircle size={18} className="shrink-0" aria-hidden="true" />}
                    <span className="break-words">{notification.message}</span>
                </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                    <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-tight">
                        {isAdmin ? 'Komando Sistem' :
                            isSDM ? 'Dashboard SDM' :
                            isStafAlat ? 'Logistik' :
                            isStafKantor ? 'Administrasi' :
                            isKetua ? 'Dashboard Proyek' : 'Ahlan wa Sahlan'}
                    </h1>
                    <p className="text-slate-500 font-medium text-xs sm:text-sm flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="inline-flex items-center gap-1.5">
                            <Calendar size={15} className="text-slate-400 shrink-0" aria-hidden="true" />
                            {todayMeta.masehi} ({todayMeta.pasaran})
                        </span>
                        {todayMeta.hijri && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                                · {todayMeta.hijri}
                            </span>
                        )}
                    </p>
                </div>
                {showTeamMonitor && (
                    <Button className="flex items-center gap-2 w-fit min-h-[44px]" onClick={openTaskModal}>
                        <Plus size={18} aria-hidden="true" /> Tambah Tugas
                    </Button>
                )}
            </div>

            <div data-tour="stats-grid" className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
                {getStats().map((stat, i) => {
                    const Icon = stat.icon
                    return (
                        <Link
                            key={i}
                            href={stat.href}
                            prefetch={true}
                            className="bg-white dark:bg-slate-900 p-3.5 sm:p-5 rounded-2xl flex items-center gap-2.5 sm:gap-4 border border-slate-200/80 shadow-xs hover:border-brand-300 hover:shadow-sm transition-all group min-w-0"
                        >
                            <div className={`p-2 sm:p-3.5 rounded-xl ${stat.bg} ${stat.color} shrink-0`}>
                                <Icon size={20} strokeWidth={2.25} aria-hidden="true" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                                <p className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-normal sm:tracking-wider leading-tight">{stat.title}</p>
                                <div className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight group-hover:text-brand-600 transition-colors">
                                    {isLoading ? <Skeleton className="h-7 w-14" /> : stat.value}
                                </div>
                            </div>
                        </Link>
                    )
                })}
            </div>

            {/* PENGINGAT & NOTIFIKASI AGENDA (tampil langsung di bagian atas dashboard utama) */}
            <AgendaReminderBanner />

            {/* SCALABLE TEAM WORKLOAD MONITOR (siap ratusan - ribuan anggota dengan server pagination + filter) */}
            {showTeamMonitor && (
                <div className="space-y-6">
                    <Card>
                        <CardHeader className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <Users size={18} className="text-brand-600 shrink-0" aria-hidden="true" />
                                    Anggota &amp; Tugas Mereka
                                    <Badge variant="outline" className="text-xs font-bold">{totalMembers} anggota</Badge>
                                </CardTitle>
                                <Link href="/dashboard/tasks" className="text-xs font-bold text-brand-600 hover:underline inline-flex items-center gap-1">
                                    Papan Tugas <ArrowRight size={13} aria-hidden="true" />
                                </Link>
                            </div>

                            {/* Toolbar Pencarian & Filter */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <div className="relative">
                                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                                    <input
                                        type="text"
                                        aria-label="Cari nama atau NIS anggota"
                                        placeholder="Cari nama atau NIS..."
                                        value={memberSearch}
                                        onChange={(e) => { setMemberSearch(e.target.value); setMemberPage(1) }}
                                        className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-[16px] sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                    />
                                </div>
                                {isAdmin ? (
                                    <Select
                                        value={memberDivisiId}
                                        onChange={(e) => { setMemberDivisiId(e.target.value); setMemberPage(1) }}
                                        options={[
                                            { value: '', label: 'Semua Divisi' },
                                            ...divisions.map((d) => ({ value: d.id, label: d.nama })),
                                        ]}
                                    />
                                ) : (
                                    <div className="hidden sm:block" />
                                )}
                                <Select
                                    value={workloadFilter}
                                    onChange={(e) => setWorkloadFilter(e.target.value as WorkloadFilter)}
                                    options={[
                                        { value: 'all', label: 'Semua Beban Kerja' },
                                        { value: 'active', label: 'Ada Tugas Aktif' },
                                        { value: 'overdue', label: 'Ada Deadline Terlambat' },
                                        { value: 'idle', label: 'Luang (0 Tugas)' },
                                    ]}
                                />
                            </div>
                        </CardHeader>

                        <CardContent className="p-0">
                            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                                {isTeamLoading ? (
                                    <p className="py-8 text-center text-xs text-slate-500">Memuat daftar anggota...</p>
                                ) : filteredMembers.length === 0 ? (
                                    <p className="py-8 text-center text-xs text-slate-500">Tidak ada anggota yang cocok dengan filter ini.</p>
                                ) : filteredMembers.map((m) => {
                                    const memberTasks = memberTasksMap[m.id] || []
                                    return (
                                        <div key={m.id} className="p-3.5 space-y-2">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <UserAvatar src={m.avatar_url} name={m.full_name} size="sm" />
                                                    <div className="min-w-0">
                                                        <span className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate block">{m.full_name}</span>
                                                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                                            {m.divisi?.nama && <span className="truncate">{m.divisi.nama}</span>}
                                                            <PresenceBadge userId={m.id} lastSeenAt={m.last_seen_at} compact />
                                                        </div>
                                                    </div>
                                                </div>
                                                <Badge variant="outline" className="text-[11px] shrink-0">
                                                    {memberTasks.length} tugas
                                                </Badge>
                                            </div>
                                            {memberTasks.length === 0 ? (
                                                <p className="text-xs text-slate-500 italic pl-10">Luang (tidak ada tugas aktif)</p>
                                            ) : (
                                                <div className="space-y-1.5 pl-10">
                                                    {memberTasks.slice(0, 2).map((t) => {
                                                        const isOverdue = t.deadline && isPast(new Date(t.deadline)) && t.status !== 'done'
                                                        return (
                                                            <Link key={t.id} href={`/dashboard/tasks/${t.id}`} className="block rounded-xl bg-slate-50 dark:bg-slate-800/70 p-2.5 space-y-1 hover:bg-brand-50/40 transition-colors">
                                                                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">{t.judul}</p>
                                                                <div className="flex flex-wrap items-center gap-1.5">
                                                                    <Badge className={`text-[11px] ${STATUS_STYLE[t.status] || 'bg-slate-100 text-slate-600'}`}>
                                                                        {STATUS_LABEL[t.status] || t.status.replace('_', ' ')}
                                                                    </Badge>
                                                                    {t.deadline && (
                                                                        <span className={`text-[11px] font-medium ${isOverdue ? 'text-rose-600' : 'text-slate-500'}`}>
                                                                            {format(new Date(t.deadline), 'dd MMM', { locale: localeId })}{isOverdue ? ' · Terlambat' : ''}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </Link>
                                                        )
                                                    })}
                                                    {memberTasks.length > 2 && (
                                                        <Link href="/dashboard/tasks" className="inline-block text-xs font-semibold text-brand-600 hover:underline pt-0.5">
                                                            +{memberTasks.length - 2} tugas aktif lainnya
                                                        </Link>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )
                                })}
                            </div>

                            <div className="hidden md:block">
                                <Table className="min-w-[640px]">
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Nama Anggota</TableHead>
                                            <TableHead>Tugas Aktif</TableHead>
                                            <TableHead>Deadline</TableHead>
                                            <TableHead>Status Deadline</TableHead>
                                            <TableHead>Status Tugas</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {isTeamLoading ? (
                                            <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Memuat daftar anggota...</TableCell></TableRow>
                                        ) : filteredMembers.length === 0 ? (
                                            <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Tidak ada anggota yang cocok dengan filter ini.</TableCell></TableRow>
                                        ) : filteredMembers.flatMap((m) => {
                                            const memberTasks = memberTasksMap[m.id] || []
                                            if (memberTasks.length === 0) return [(
                                                <TableRow key={m.id} className="bg-slate-50/40 dark:bg-slate-900/40">
                                                    <TableCell className="font-semibold text-slate-800 dark:text-slate-100">
                                                        <div className="flex items-center gap-2">
                                                            <UserAvatar src={m.avatar_url} name={m.full_name} size="xs" />
                                                            <div className="min-w-0">
                                                                <div className="truncate">{m.full_name}</div>
                                                                <div className="flex items-center gap-1.5 text-[11px] font-normal text-slate-500">
                                                                    {m.divisi?.nama && <span>{m.divisi.nama}</span>}
                                                                    <PresenceBadge userId={m.id} lastSeenAt={m.last_seen_at} compact />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell colSpan={4} className="text-xs text-slate-500 italic">Luang (tidak ada tugas aktif)</TableCell>
                                                </TableRow>
                                            )]
                                            return memberTasks.slice(0, 3).map((t, idx) => {
                                                const isOverdue = t.deadline && isPast(new Date(t.deadline)) && t.status !== 'done'
                                                const span = Math.min(memberTasks.length, 3)
                                                return (
                                                    <TableRow key={t.id}>
                                                        {idx === 0 && (
                                                            <TableCell rowSpan={span} className="font-semibold text-slate-800 dark:text-slate-100 align-top pt-4">
                                                                <div className="flex items-center gap-2">
                                                                    <UserAvatar src={m.avatar_url} name={m.full_name} size="xs" />
                                                                    <div className="min-w-0">
                                                                        <div className="truncate">{m.full_name}</div>
                                                                        <div className="flex items-center gap-1.5 text-[11px] font-normal text-slate-500">
                                                                            {m.divisi?.nama && <span>{m.divisi.nama}</span>}
                                                                            <PresenceBadge userId={m.id} lastSeenAt={m.last_seen_at} compact />
                                                                        </div>
                                                                        {memberTasks.length > 3 && (
                                                                            <span className="text-[10px] font-semibold text-brand-600">
                                                                                +{memberTasks.length - 3} tugas lainnya
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </TableCell>
                                                        )}
                                                        <TableCell className="text-sm text-slate-700 dark:text-slate-200 max-w-[220px] truncate">
                                                            <Link href={`/dashboard/tasks/${t.id}`} className="hover:text-brand-600 hover:underline">
                                                                {t.judul}
                                                            </Link>
                                                        </TableCell>
                                                        <TableCell className="text-xs text-slate-500">
                                                            {t.deadline ? format(new Date(t.deadline), 'dd MMM yyyy', { locale: localeId }) : '-'}
                                                        </TableCell>
                                                        <TableCell>
                                                            {!t.deadline ? <span className="text-xs text-slate-400">-</span>
                                                                : isOverdue ? <Badge className="bg-rose-100 text-rose-700 text-xs">Terlambat</Badge>
                                                                : <Badge className="bg-emerald-100 text-emerald-700 text-xs">Tepat Waktu</Badge>}
                                                        </TableCell>
                                                        <TableCell>
                                                            <Badge className={`text-xs ${STATUS_STYLE[t.status] || 'bg-slate-100 text-slate-600'}`}>
                                                                {STATUS_LABEL[t.status] || t.status.replace('_', ' ')}
                                                            </Badge>
                                                        </TableCell>
                                                    </TableRow>
                                                )
                                            })
                                        })}
                                    </TableBody>
                                </Table>
                            </div>

                            {/* Server-side Pagination Controls */}
                            {totalMembers > MEMBERS_PER_PAGE && (
                                <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                    <span>
                                        Halaman <strong className="text-slate-800 dark:text-slate-200">{memberPage}</strong> dari {totalMemberPages} ({totalMembers} anggota)
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={memberPage <= 1 || isTeamLoading}
                                            onClick={() => setMemberPage((p) => Math.max(1, p - 1))}
                                            className="rounded-xl min-h-[40px] gap-1"
                                        >
                                            <ChevronLeft size={14} aria-hidden="true" /> Sebelumnya
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={memberPage >= totalMemberPages || isTeamLoading}
                                            onClick={() => setMemberPage((p) => Math.min(totalMemberPages, p + 1))}
                                            className="rounded-xl min-h-[40px] gap-1"
                                        >
                                            Berikutnya <ChevronRight size={14} aria-hidden="true" />
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>

                    {/* TUGAS BELUM DITUGASKAN (ringan: pagination 6/halaman + modal picker ber-pencarian) */}
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between gap-2">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <ClipboardList size={18} className="text-amber-600 shrink-0" aria-hidden="true" />
                                Tugas Belum Ditugaskan
                                {unassignedTasks.length > 0 && <Badge className="bg-amber-100 text-amber-700 ml-1">{unassignedTasks.length}</Badge>}
                            </CardTitle>
                            <Link href="/dashboard/tasks" className="text-xs font-bold text-brand-600 hover:underline shrink-0">
                                Semua Tugas
                            </Link>
                        </CardHeader>
                        <CardContent className="p-0">
                            {isAllTasksLoading ? (
                                <p className="py-8 text-center text-xs text-slate-500">Memuat daftar tugas...</p>
                            ) : pagedUnassignedTasks.length === 0 ? (
                                <p className="py-6 text-center text-xs text-slate-500">Semua tugas sudah memiliki penanggung jawab.</p>
                            ) : (
                                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {pagedUnassignedTasks.map((t) => (
                                        <div key={t.id} className="p-3.5 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                            <div className="min-w-0">
                                                <Link href={`/dashboard/tasks/${t.id}`} className="font-semibold text-sm text-slate-800 dark:text-slate-100 hover:text-brand-600 truncate block">
                                                    {t.judul}
                                                </Link>
                                                <p className="text-xs text-slate-500 mt-0.5">
                                                    Deadline: {t.deadline ? format(new Date(t.deadline), 'dd MMM yyyy', { locale: localeId }) : 'Tanpa deadline'}
                                                </p>
                                            </div>
                                            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => {
                                                        if (!divisiData && isAdmin) fetchDivisi()
                                                        setAssigningTask(t)
                                                    }}
                                                    className="min-h-[44px] sm:min-h-[38px] rounded-xl text-xs gap-1.5"
                                                >
                                                    <UserPlus size={14} aria-hidden="true" /> Tugaskan
                                                </Button>
                                                {!isAdmin && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => claimTask(t.id)}
                                                        className="min-h-[44px] sm:min-h-[38px] rounded-xl text-xs"
                                                    >
                                                        Ambil Sendiri
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            {unassignedTasks.length > UNASSIGNED_PER_PAGE && (
                                <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs text-slate-500">
                                    <span>Hal {safeUnassignedPage}/{totalUnassignedPages}</span>
                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={safeUnassignedPage <= 1}
                                            onClick={() => setUnassignedPage((p) => Math.max(1, p - 1))}
                                            className="rounded-xl min-h-[38px]"
                                        >
                                            <ChevronLeft size={14} aria-hidden="true" />
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={safeUnassignedPage >= totalUnassignedPages}
                                            onClick={() => setUnassignedPage((p) => Math.min(totalUnassignedPages, p + 1))}
                                            className="rounded-xl min-h-[38px]"
                                        >
                                            <ChevronRight size={14} aria-hidden="true" />
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </CardContent>
                    </Card>
                </div>
            )}

            {/* AGENDA ANGGOTA BIASA */}
            {!showTeamMonitor && (
                <div className={`grid gap-6 ${isStafKantor ? 'lg:grid-cols-4' : 'lg:grid-cols-2'}`}>
                    <div className="lg:col-span-2 space-y-5">
                        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                            <Link href="/dashboard/tasks" prefetch={true} className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-3 text-center hover:border-brand-300 transition-colors shadow-xs">
                                <ClipboardList size={18} className="text-brand-600" aria-hidden="true" />
                                <span className="text-xs font-semibold text-slate-700">Papan Tugas</span>
                            </Link>
                            <Link href="/dashboard/izin" prefetch={true} className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-3 text-center hover:border-brand-300 transition-colors shadow-xs">
                                <Moon size={18} className="text-violet-600" aria-hidden="true" />
                                <span className="text-xs font-semibold text-slate-700">Ajukan Izin</span>
                            </Link>
                            <Link href="/dashboard/inventaris" prefetch={true} className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-3 text-center hover:border-brand-300 transition-colors shadow-xs">
                                <Package size={18} className="text-amber-600" aria-hidden="true" />
                                <span className="text-xs font-semibold text-slate-700">Pinjam Alat</span>
                            </Link>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-between px-1">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-xl bg-brand-600 flex items-center justify-center text-white shadow-xs shrink-0">
                                        <ClipboardList size={18} aria-hidden="true" />
                                    </div>
                                    <h3 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">Agenda Saya</h3>
                                </div>
                                {(myTasks?.data || []).length > 0 && (
                                    <Link href="/dashboard/tasks" prefetch={true}
                                        className="text-xs font-bold text-brand-600 hover:underline flex items-center gap-1">
                                        Lihat semua <ArrowRight size={13} aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                            <div className="space-y-2.5">
                                {(myTasks?.data || []).length === 0 ? (
                                    <div className="py-8 px-4 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl text-center bg-white dark:bg-slate-900/80 space-y-3">
                                        <div className="space-y-1">
                                            <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Belum ada tugas aktif</p>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                                                Cek antrean tugas divisimu di Papan Tugas untuk mulai berkarya dan mengumpulkan poin.
                                            </p>
                                        </div>
                                        <Link href="/dashboard/tasks" prefetch={true} className="inline-block">
                                            <Button type="button" size="sm" className="rounded-xl gap-1.5">
                                                Buka Papan Tugas <ArrowRight size={14} aria-hidden="true" />
                                            </Button>
                                        </Link>
                                    </div>
                                ) : (myTasks?.data || []).map((task) => {
                                    const isOverdue = task.deadline && isPast(new Date(task.deadline))
                                    return (
                                        <Link key={task.id} href={`/dashboard/tasks/${task.id}`} className="p-3.5 rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:border-brand-300 transition-colors flex items-center gap-3">
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-slate-800 text-sm truncate">{task.judul}</p>
                                                <div className="flex items-center gap-3 mt-1">
                                                    <span className="text-xs font-medium text-slate-500 flex items-center gap-1">
                                                        <Clock size={11} aria-hidden="true" />
                                                        {task.deadline
                                                            ? format(new Date(task.deadline), 'dd MMM yyyy', { locale: localeId })
                                                            : 'Tanpa deadline'}
                                                    </span>
                                                    {isOverdue && task.status !== 'done' && (
                                                        <span className="text-xs font-bold text-rose-600 uppercase">Terlambat</span>
                                                    )}
                                                </div>
                                            </div>
                                            <Badge className={`text-xs shrink-0 ${STATUS_STYLE[task.status] || 'bg-slate-100 text-slate-600'}`}>
                                                {STATUS_LABEL[task.status] || task.status.replace('_', ' ')}
                                            </Badge>
                                        </Link>
                                    )
                                })}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TOP 5 LEADERBOARD */}
            <TopLeaderboardWidget />

            {/* KOLOM BAWAH: MONITORING IZIN AKTIF & PINTASAN ADMIN (selalu tampil rapi untuk Admin/Staf Kantor) */}
            {(isAdmin || isStafKantor) && (
                <div className={`grid gap-6 ${isAdmin ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
                    <div className="min-w-0">
                        <div className="rounded-2xl p-5 sm:p-6 flex flex-col gap-4 bg-slate-900 text-white shadow-md h-full">
                            <div className="flex items-center justify-between gap-2">
                                <h3 className="text-base sm:text-lg font-bold flex items-center gap-2.5">
                                    <Activity className="text-brand-400 shrink-0" size={20} aria-hidden="true" /> Monitoring Izin Aktif
                                </h3>
                                <Badge className="bg-white/10 text-brand-300 border-none">{activeIzinList.length}</Badge>
                            </div>
                            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1 custom-scrollbar">
                                {activeIzinList.length === 0 ? (
                                    <p className="text-center py-6 text-sm text-slate-400">Tidak ada santri yang sedang izin malam.</p>
                                ) : activeIzinList.slice(0, 12).map((izin) => (
                                    <div key={izin.id} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <UserAvatar src={izin.user?.avatar_url} name={izin.user?.full_name} size="sm" className="border-white/20 bg-brand-500/20 text-white" />
                                            <div className="min-w-0">
                                                <p className="font-bold text-sm truncate">{izin.user?.full_name}</p>
                                                {izin.tujuan && <p className="text-[11px] text-slate-400 truncate">{izin.tujuan}</p>}
                                            </div>
                                        </div>
                                        <Badge className="bg-brand-500/20 text-brand-300 border-none shrink-0">Aktif</Badge>
                                    </div>
                                ))}
                            </div>
                            <Link href={isAdmin ? '/dashboard/admin/izin' : '/dashboard/approval/izin'} prefetch={true}
                                className="mt-auto w-full min-h-[44px] bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2">
                                Kelola Persetujuan Izin <ArrowRight size={16} aria-hidden="true" />
                            </Link>
                        </div>
                    </div>

                    {isAdmin && (
                        <div className="min-w-0 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col gap-4">
                            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">Pintasan Cepat Admin</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <Link href="/dashboard/admin/registrations" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                        <UserCheck size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">Persetujuan Daftar</p>
                                        <p className="text-xs text-slate-500 truncate">Verifikasi anggota baru</p>
                                    </div>
                                </Link>
                                <Link href="/dashboard/admin/access" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                                        <Shield size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">Manajemen Akses</p>
                                        <p className="text-xs text-slate-500 truncate">Role, izin &amp; reset akun</p>
                                    </div>
                                </Link>
                                <Link href="/dashboard/kalender" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
                                        <Calendar size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">Kalender Agenda</p>
                                        <p className="text-xs text-slate-500 truncate">Masehi, Hijriyah &amp; Jawa</p>
                                    </div>
                                </Link>
                                <Link href="/dashboard/ai" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                                        <Bot size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">Kang Ahmad AI</p>
                                        <p className="text-xs text-slate-500 truncate">Multi-model &amp; aksi cepat</p>
                                    </div>
                                </Link>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {isModalOpen && (
                <AddTaskModal
                    isAdmin={isAdmin}
                    userDivisionId={user.divisiId || ''}
                    divisions={divisions}
                    onClose={() => setIsModalOpen(false)}
                    onCreated={() => {
                        showNotif('Tugas berhasil ditambahkan')
                        refreshTasks()
                    }}
                    onError={(msg) => showNotif(msg, 'error')}
                />
            )}

            {assigningTask && (
                <AssignMemberModal
                    task={assigningTask}
                    isAdmin={isAdmin}
                    divisions={divisions}
                    onClose={() => setAssigningTask(null)}
                    onAssign={assignTask}
                />
            )}
        </div>
    )
}
