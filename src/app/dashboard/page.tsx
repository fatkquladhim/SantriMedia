'use client'

import { useEffect, useState, useMemo } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    ClipboardList, Moon, Package, Award, ArrowRight, Users,
    Calendar, ShieldCheck, Activity, Plus, AlertCircle, CheckCircle2, Clock,
    UserCheck, Shield, Bot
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
import { format, isPast } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import type { LucideIcon } from 'lucide-react'
import type { ApiListResponse, DivisionSummary, InventoryApi, IzinApi, TaskApi, UserApi } from '@/types/api'

const STATUS_STYLE: Record<string, string> = {
    todo: 'bg-slate-100 text-slate-600',
    in_progress: 'bg-brand-100 text-brand-700',
    review: 'bg-amber-100 text-amber-700',
    done: 'bg-emerald-100 text-emerald-700',
    cancelled: 'bg-rose-100 text-rose-600',
}

/** Label Indonesia untuk enum status tugas; nilai enum tetap untuk API & filter. */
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
    divisi_id: string | null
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

interface AddTaskModalProps {
    isAdmin: boolean
    userDivisionId: string
    divisions: Division[]
    members: TeamMember[]
    onClose: () => void
    onCreated: () => void
    onError: (message: string) => void
}

function AddTaskModal({
    isAdmin,
    userDivisionId,
    divisions,
    members,
    onClose,
    onCreated,
    onError,
}: AddTaskModalProps) {
    const [isSubmitting, setIsSubmitting] = useState(false)
    // Draf form diisolasi di komponen modal agar ketikan tidak memicu re-render tabel dashboard.
    const [form, setForm] = useState<TaskForm>(() => {
        const defaults: TaskForm = {
            judul: '',
            deskripsi: '',
            poin: 10,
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

    useEffect(() => {
        const timer = window.setTimeout(() => {
            try {
                sessionStorage.setItem('draft_task_form', JSON.stringify(form))
            } catch {}
        }, 250)
        return () => window.clearTimeout(timer)
    }, [form])

    const assignableMembers = useMemo(
        () => members.filter((member) => member.divisi_id === form.divisi_id),
        [members, form.divisi_id]
    )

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
                    <Input label="Poin" type="number" min={1} value={form.poin} onChange={e => setForm({ ...form, poin: Number(e.target.value) })} />
                    <Input label="Deadline" type="datetime-local" value={form.deadline} onChange={e => setForm({ ...form, deadline: e.target.value })} />
                </div>
                <Select label="Tugaskan ke Anggota (opsional)" value={form.assigned_to} onChange={e => setForm({ ...form, assigned_to: e.target.value })}
                    options={[{ value: '', label: 'Biarkan kosong (antrean divisi)' }, ...assignableMembers.map(m => ({ value: m.id, label: m.full_name || '' }))]} />
                <div>
                    <label htmlFor="dashboard-task-desc" className="text-sm font-medium text-slate-700 block">Deskripsi</label>
                    <textarea id="dashboard-task-desc" className="mt-1.5 w-full min-h-[80px] p-3 rounded-lg border border-slate-200 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 resize-none"
                        placeholder="Instruksi detail..." value={form.deskripsi} onChange={e => setForm({ ...form, deskripsi: e.target.value })} />
                </div>
                <div className="flex justify-end gap-3 pt-2">
                    <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
                    <Button type="submit" isLoading={isSubmitting}>Simpan Tugas</Button>
                </div>
            </form>
        </Modal>
    )
}

export default function DashboardOverview() {
    const { user, hasAnyPermission } = useAuthStore()
    const isAdmin = user?.baseRole === 'admin'
    const isKetua = hasAnyPermission('ketua_divisi')
    const isSDM = hasAnyPermission('sdm')
    const isStafAlat = hasAnyPermission('staf_alat')
    const isStafKantor = hasAnyPermission('staf_kantor')

    const { data: tasksData, isLoading: isTasksLoading, fetchData: fetchTasks } = useApi<ApiListResponse<TaskApi>>('/tasks?status=todo,in_progress,review&limit=1', { immediate: false })
    const { data: profilesData, isLoading: isProfilesLoading, fetchData: fetchProfiles } = useApi<ApiListResponse<UserApi>>('/users?limit=1', { immediate: false })
    const { data: invData, isLoading: isInvLoading, fetchData: fetchInv } = useApi<ApiListResponse<InventoryApi>>('/inventaris?is_available=false&limit=1', { immediate: false })
    const { data: izinData, isLoading: isIzinLoading, fetchData: fetchIzin } = useApi<ApiListResponse<IzinApi>>(
        (isAdmin || isStafKantor) ? '/izin?status=approved' : '/izin?status=approved&limit=1',
        { immediate: false }
    )
    const { data: myTasks } = useApi<ApiListResponse<DashboardTask>>(
        user?.id ? `/tasks?assigned_to=${user.id}&status=todo,in_progress,review` : '',
        { immediate: !!user?.id && !isAdmin && !isKetua }
    )

    const { data: teamData, isLoading: isTeamLoading } = useApi<ApiListResponse<TeamMember>>('/users?limit=100', { immediate: !!isKetua })
    const { data: divisiData, fetchData: fetchDivisi } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: false })
    const { data: allTasksData, isLoading: isAllTasksLoading, fetchData: refreshTasks } = useApi<ApiListResponse<DashboardTask>>('/tasks?status=todo,in_progress,review&limit=100', { immediate: !!isKetua })

    const isLoading = isTasksLoading || isProfilesLoading || isInvLoading || isIzinLoading
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
    const [nowMs] = useState(() => Date.now())

    const activeIzinList = useMemo(
        () => (izinData?.data || []).filter((i) => !i.estimasi_kembali || new Date(i.estimasi_kembali).getTime() >= nowMs),
        [izinData?.data, nowMs]
    )

    const todayLabel = useMemo(
        () => new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
        []
    )

    useEffect(() => {
        if (!user) return
        // Ketua divisi sudah mengambil /tasks?limit=100; hindari panggilan ganda /tasks?limit=1.
        if (isAdmin && !isKetua) fetchTasks()
        if (isAdmin || isStafAlat) fetchInv()
        if (isAdmin || isSDM) fetchProfiles()
        if (isStafKantor || isAdmin) fetchIzin()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user?.id])

    const members: TeamMember[] = teamData?.data || []
    const divisions: Division[] = divisiData?.data || []
    const allTasks: DashboardTask[] = useMemo(() => allTasksData?.data || [], [allTasksData?.data])

    const memberTasksMap = useMemo(() => {
        const map: Record<string, DashboardTask[]> = {}
        allTasks.forEach(t => {
            if (t.assigned_to && t.status !== 'done') {
                if (!map[t.assigned_to]) map[t.assigned_to] = []
                map[t.assigned_to].push(t)
            }
        })
        return map
    }, [allTasks])

    const unassignedTasks = useMemo(
        () => allTasks.filter(t => !t.assigned_to && t.status === 'todo'),
        [allTasks]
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

    const getStats = (): DashboardStat[] => {
        const myActiveTasks = (myTasks?.data || []).length
        if (isAdmin) return [
            { title: 'Anggota Aktif', value: profilesData?.pagination?.total || 0, href: '/dashboard/admin/access', icon: Users, color: 'text-brand-600', bg: 'bg-brand-50' },
            { title: 'Tugas Aktif', value: tasksData?.pagination?.total || 0, href: '/dashboard/tasks', icon: ClipboardList, color: 'text-violet-600', bg: 'bg-violet-50' },
            { title: 'Alat Keluar', value: invData?.pagination?.total || 0, href: '/dashboard/admin/inventaris', icon: Package, color: 'text-amber-600', bg: 'bg-amber-50' },
            { title: 'Izin Aktif', value: activeIzinList.length, href: '/dashboard/admin/izin', icon: Moon, color: 'text-rose-600', bg: 'bg-rose-50' },
        ]
        const stats: DashboardStat[] = []
        if (isSDM) stats.push({ title: 'Anggota Aktif', value: profilesData?.pagination?.total || 0, href: '/dashboard/sdm', icon: Users, color: 'text-brand-600', bg: 'bg-brand-50' })
        if (isKetua) stats.push({ title: 'Tugas Divisi', value: tasksData?.pagination?.total || 0, href: '/dashboard/tasks', icon: ClipboardList, color: 'text-violet-600', bg: 'bg-violet-50' })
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
                    <p className="text-slate-500 font-medium text-xs sm:text-sm flex items-center gap-1.5">
                        <Calendar size={15} className="text-slate-400 shrink-0" aria-hidden="true" />
                        {todayLabel}
                    </p>
                </div>
                {isKetua && (
                    <Button className="flex items-center gap-2 w-fit" onClick={openTaskModal}>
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

            {isKetua && (
                <div className="space-y-6">
                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <Users size={18} className="text-brand-600 shrink-0" aria-hidden="true" /> Anggota &amp; Tugas Mereka
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="md:hidden divide-y divide-slate-100">
                                {isTeamLoading ? (
                                    <p className="py-8 text-center text-xs text-slate-500">Memuat daftar anggota...</p>
                                ) : members.length === 0 ? (
                                    <p className="py-8 text-center text-xs text-slate-500">Belum ada anggota di divisi ini.</p>
                                ) : members.map((m) => {
                                    const memberTasks = memberTasksMap[m.id] || []
                                    return (
                                        <div key={m.id} className="p-3.5 space-y-2">
                                            <div className="flex items-center gap-2.5">
                                                <UserAvatar src={m.avatar_url} name={m.full_name} size="sm" />
                                                <div className="min-w-0">
                                                    <span className="font-bold text-sm text-slate-900 truncate block">{m.full_name}</span>
                                                    <PresenceBadge userId={m.id} lastSeenAt={m.last_seen_at} compact />
                                                </div>
                                            </div>
                                            {memberTasks.length === 0 ? (
                                                <p className="text-xs text-slate-500 italic pl-10">Tidak ada tugas aktif</p>
                                            ) : (
                                                <div className="space-y-1.5 pl-10">
                                                    {memberTasks.slice(0, 2).map((t) => {
                                                        const isOverdue = t.deadline && isPast(new Date(t.deadline)) && t.status !== 'done'
                                                        return (
                                                            <Link key={t.id} href={`/dashboard/tasks/${t.id}`} className="block rounded-xl bg-slate-50 p-2.5 space-y-1 hover:bg-brand-50/40 transition-colors">
                                                                <p className="text-xs font-semibold text-slate-800 truncate">{t.judul}</p>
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
                            <Table className="min-w-[600px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Nama Anggota</TableHead>
                                        <TableHead>Tugas</TableHead>
                                        <TableHead>Deadline</TableHead>
                                        <TableHead>Status Deadline</TableHead>
                                        <TableHead>Status Tugas</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isTeamLoading ? (
                                        <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Memuat daftar anggota...</TableCell></TableRow>
                                    ) : members.length === 0 ? (
                                        <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Belum ada anggota di divisi ini.</TableCell></TableRow>
                                    ) : members.flatMap(m => {
                                        const memberTasks = memberTasksMap[m.id] || []
                                        if (memberTasks.length === 0) return [(
                                            <TableRow key={m.id} className="bg-slate-50/40">
                                                <TableCell className="font-semibold text-slate-800">
                                                    <div className="flex items-center gap-2">
                                                        <UserAvatar src={m.avatar_url} name={m.full_name} size="xs" />
                                                        <div className="min-w-0">
                                                            <div className="truncate">{m.full_name}</div>
                                                            <PresenceBadge userId={m.id} lastSeenAt={m.last_seen_at} compact />
                                                        </div>
                                                    </div>
                                                </TableCell>
                                                <TableCell colSpan={4} className="text-xs text-slate-500 italic">Tidak ada tugas aktif</TableCell>
                                            </TableRow>
                                        )]
                                        return memberTasks.map((t, idx) => {
                                            const isOverdue = t.deadline && isPast(new Date(t.deadline)) && t.status !== 'done'
                                            return (
                                                <TableRow key={t.id}>
                                                    {idx === 0 && (
                                                        <TableCell rowSpan={memberTasks.length} className="font-semibold text-slate-800 align-top pt-4">
                                                            <div className="flex items-center gap-2">
                                                                <UserAvatar src={m.avatar_url} name={m.full_name} size="xs" />
                                                                <div className="min-w-0">
                                                                    <div className="truncate">{m.full_name}</div>
                                                                    <PresenceBadge userId={m.id} lastSeenAt={m.last_seen_at} compact />
                                                                </div>
                                                            </div>
                                                        </TableCell>
                                                    )}
                                                    <TableCell className="text-sm text-slate-700 max-w-[200px] truncate">{t.judul}</TableCell>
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
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle className="flex items-center gap-2 text-base">
                                <ClipboardList size={18} className="text-amber-600 shrink-0" aria-hidden="true" />
                                Tugas Belum Ditugaskan
                                {unassignedTasks.length > 0 && <Badge className="bg-amber-100 text-amber-700 ml-1">{unassignedTasks.length}</Badge>}
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="md:hidden divide-y divide-slate-100">
                                {isAllTasksLoading ? (
                                    <p className="py-8 text-center text-xs text-slate-500">Memuat daftar tugas...</p>
                                ) : unassignedTasks.length === 0 ? (
                                    <p className="py-6 text-center text-xs text-slate-500">Semua tugas sudah memiliki penanggung jawab.</p>
                                ) : unassignedTasks.map((t) => (
                                    <div key={t.id} className="p-3.5 space-y-2.5">
                                        <div>
                                            <p className="font-semibold text-sm text-slate-800">{t.judul}</p>
                                            <p className="text-xs text-slate-500 mt-0.5">
                                                Deadline: {t.deadline ? format(new Date(t.deadline), 'dd MMM yyyy', { locale: localeId }) : '-'}
                                            </p>
                                        </div>
                                        <div className="flex flex-col gap-2">
                                            <select
                                                aria-label={`Tugaskan ${t.judul} ke anggota`}
                                                className="min-h-[44px] w-full text-[16px] border border-slate-200 rounded-xl px-3 py-2 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                                defaultValue=""
                                                onChange={(e) => { if (e.target.value) assignTask(t.id, e.target.value) }}
                                            >
                                                <option value="" disabled>Tugaskan ke anggota...</option>
                                                {members.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                                            </select>
                                            {!isAdmin && (
                                                <Button type="button" size="sm" variant="outline" onClick={() => claimTask(t.id)} className="w-full min-h-[44px] text-xs rounded-xl">
                                                    Ambil &amp; Kerjakan
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div className="hidden md:block">
                            <Table className="min-w-[520px]">
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Judul Tugas</TableHead>
                                        <TableHead>Deadline</TableHead>
                                        <TableHead className="text-right">Tugaskan ke</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {isAllTasksLoading ? (
                                        <TableRow><TableCell colSpan={3} className="text-center py-8 text-slate-500">Memuat daftar tugas...</TableCell></TableRow>
                                    ) : unassignedTasks.length === 0 ? (
                                        <TableRow><TableCell colSpan={3} className="text-center py-6 text-slate-500">Semua tugas sudah memiliki penanggung jawab.</TableCell></TableRow>
                                    ) : unassignedTasks.map(t => (
                                        <TableRow key={t.id}>
                                            <TableCell className="font-medium text-slate-800">{t.judul}</TableCell>
                                            <TableCell className="text-xs text-slate-500">
                                                {t.deadline ? format(new Date(t.deadline), 'dd MMM yyyy', { locale: localeId }) : '-'}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex flex-wrap items-center justify-end gap-2">
                                                    <select
                                                        aria-label={`Tugaskan ${t.judul} ke anggota`}
                                                        className="text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                                        defaultValue=""
                                                        onChange={(e) => { if (e.target.value) assignTask(t.id, e.target.value) }}
                                                    >
                                                        <option value="" disabled>Pilih anggota...</option>
                                                        {members.map(m => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                                                    </select>
                                                    {!isAdmin && (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => claimTask(t.id)}
                                                            className="h-8 text-xs rounded-lg"
                                                        >
                                                            Ambil &amp; Kerjakan
                                                        </Button>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            )}

            {!isKetua && (
                <div className={`grid gap-6 ${isAdmin ? 'lg:grid-cols-2' : 'lg:grid-cols-4'}`}>
                    {!isAdmin && (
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
                                            <Link key={task.id} href="/dashboard/tasks" className="p-3.5 rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:border-brand-300 transition-colors flex items-center gap-3">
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
                                                <Badge className={`text-xs shrink-0 ${
                                                    task.status === 'todo' ? 'bg-slate-100 text-slate-600' :
                                                    task.status === 'in_progress' ? 'bg-brand-100 text-brand-700' :
                                                    task.status === 'review' ? 'bg-amber-100 text-amber-700' :
                                                    'bg-emerald-100 text-emerald-700'
                                                }`}>{STATUS_LABEL[task.status] || task.status.replace('_', ' ')}</Badge>
                                            </Link>
                                        )
                                    })}
                                </div>
                            </div>
                        </div>
                    )}

                    {(isAdmin || isStafKantor) && (
                        <div className={isAdmin ? 'min-w-0' : 'lg:col-span-2 min-w-0'}>
                            <div className="rounded-2xl p-5 sm:p-6 flex flex-col gap-5 bg-slate-900 text-white shadow-md h-full">
                                <h3 className="text-base sm:text-lg font-bold flex items-center gap-2.5">
                                    <Activity className="text-brand-400 shrink-0" size={20} aria-hidden="true" /> Monitoring Izin Aktif
                                </h3>
                                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
                                    {activeIzinList.length === 0 ? (
                                        <p className="text-center py-6 text-sm text-slate-400">Tidak ada santri yang sedang izin malam.</p>
                                    ) : activeIzinList.map((izin) => (
                                        <div key={izin.id} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <UserAvatar src={izin.user?.avatar_url} name={izin.user?.full_name} size="sm" className="border-white/20 bg-brand-500/20 text-white" />
                                                <p className="font-bold text-sm truncate">{izin.user?.full_name}</p>
                                            </div>
                                            <Badge className="bg-brand-500/20 text-brand-300 border-none shrink-0">Aktif</Badge>
                                        </div>
                                    ))}
                                </div>
                                <Link href="/dashboard/approval/izin" prefetch={true}
                                    className="mt-auto w-full min-h-[44px] bg-white/10 hover:bg-white/20 text-white rounded-xl font-bold text-sm transition-all flex items-center justify-center gap-2">
                                    Kelola Persetujuan Izin <ArrowRight size={16} aria-hidden="true" />
                                </Link>
                            </div>
                        </div>
                    )}

                    {isAdmin && (
                        <div className="min-w-0 rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-xs flex flex-col gap-4">
                            <h3 className="text-base sm:text-lg font-bold text-slate-900">Pintasan Cepat Admin</h3>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <Link href="/dashboard/admin/registrations" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                                        <UserCheck size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 truncate">Persetujuan Daftar</p>
                                        <p className="text-xs text-slate-500 truncate">Verifikasi anggota baru</p>
                                    </div>
                                </Link>
                                <Link href="/dashboard/admin/access" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-brand-50 text-brand-600 flex items-center justify-center">
                                        <Shield size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 truncate">Manajemen Akses</p>
                                        <p className="text-xs text-slate-500 truncate">Role, izin &amp; reset akun</p>
                                    </div>
                                </Link>
                                <Link href="/dashboard/admin/izin" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
                                        <Moon size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 truncate">Monitor Izin Global</p>
                                        <p className="text-xs text-slate-500 truncate">Pantau seluruh izin malam</p>
                                    </div>
                                </Link>
                                <Link href="/dashboard/admin/ai" prefetch={true} className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200/80 hover:border-brand-300 hover:bg-brand-50/30 transition-all">
                                    <div className="h-9 w-9 shrink-0 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                                        <Bot size={18} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-800 truncate">Panel AI Agent</p>
                                        <p className="text-xs text-slate-500 truncate">Dispatcher, grading &amp; anomali</p>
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
                    members={members}
                    onClose={() => setIsModalOpen(false)}
                    onCreated={() => {
                        showNotif('Tugas berhasil ditambahkan')
                        refreshTasks()
                    }}
                    onError={(msg) => showNotif(msg, 'error')}
                />
            )}
        </div>
    )
}
