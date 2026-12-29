'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { GRADE_BANDS, getGradeBadgeClass, scoreToGrade } from '@/lib/grading'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PresenceBadge } from '@/components/presence/PresenceBadge'
import type {
    ApiDataResponse,
    ApiListResponse,
    DivisionSummary,
    SdmSummaryResponseApi,
    SdmSummaryRowApi,
    TableRow as DbTableRow,
    UserApi,
} from '@/types/api'
import { getApiListData } from '@/types/api'
import {
    Award, TrendingUp, UserCheck, AlertTriangle, CheckCircle2, History,
    AlertCircle, ShieldAlert, Search, Bot, ChevronLeft, ChevronRight, Send
} from 'lucide-react'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'

type GradeRecord = DbTableRow<'grade_history'>

function currentPeriode() {
    return new Date().toISOString().slice(0, 7)
}

export default function KepegawaianPage() {
    const { user, hasPermission } = useAuthStore()
    const canManageSdm = Boolean(user && (user.baseRole === 'admin' || hasPermission('sdm')))

    const [periode, setPeriode] = useState(currentPeriode)
    const [divisiFilter, setDivisiFilter] = useState('')
    const [statusFilter, setStatusFilter] = useState('')
    const [gradeFilter, setGradeFilter] = useState('')
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)
    const debouncedSearch = useDebouncedValue(search, 250)

    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary> | DivisionSummary[]>('/divisi', { immediate: canManageSdm })
    const divisions = getApiListData(divisiRes)

    const summaryUrl = useMemo(() => {
        const params = new URLSearchParams({
            periode,
            page: String(page),
            limit: '20',
        })
        if (divisiFilter) params.set('divisi_id', divisiFilter)
        if (statusFilter) params.set('status', statusFilter)
        if (gradeFilter) params.set('grade', gradeFilter)
        if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
        return `/grading/summary?${params.toString()}`
    }, [periode, divisiFilter, statusFilter, gradeFilter, debouncedSearch, page])

    const { data: summaryRes, isLoading, error: loadError, fetchData: fetchSummary } = useApi<ApiDataResponse<SdmSummaryResponseApi>>(
        summaryUrl,
        { immediate: canManageSdm }
    )

    const summary = summaryRes?.data
    const rows = summary?.items || []
    const stats = summary?.stats
    const pagination = summary?.pagination

    const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [selectedRow, setSelectedRow] = useState<SdmSummaryRowApi | null>(null)
    const [submitting, setSubmitting] = useState(false)
    const [isAiLoading, setIsAiLoading] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)
    const [publishingId, setPublishingId] = useState<string | null>(null)
    const [publishingAll, setPublishingAll] = useState(false)

    const [form, setForm] = useState({
        user_id: '',
        periode: currentPeriode(),
        skor_teknis: '85',
        catatan: '',
    })

    const [historyUser, setHistoryUser] = useState<UserApi | null>(null)
    const { data: userHistoryRes, isLoading: isHistoryLoading } = useApi<ApiDataResponse<GradeRecord[]>>(
        historyUser ? `/grading/user/${historyUser.id}` : '',
        { immediate: Boolean(historyUser) }
    )
    const userHistory = userHistoryRes?.data || []

    const computedGrade = scoreToGrade(Number(form.skor_teknis)) || 'A'

    const showNotice = (message: string, type: 'success' | 'error' = 'success') => {
        setNotice({ message, type })
        setTimeout(() => setNotice(null), 3500)
    }

    const openInputModal = (row?: SdmSummaryRowApi) => {
        const target = row || rows[0] || null
        setSelectedRow(target)
        const existingScore = target?.grade_record?.skor_teknis
        const suggestedScore = target?.metrics?.avg_task_score
        const initialScore = existingScore != null
            ? String(Math.round(Number(existingScore)))
            : (suggestedScore != null ? String(suggestedScore) : '80')

        setForm({
            user_id: target?.user.id || '',
            periode,
            skor_teknis: initialScore,
            catatan: target?.grade_record?.catatan || '',
        })
        setFormError(null)
        setIsModalOpen(true)
    }

    const handleAskAiRecommendation = async () => {
        if (!form.user_id) return
        setIsAiLoading(true)
        setFormError(null)
        try {
            const res = await apiFetch<ApiDataResponse<{ skor_teknis?: number; catatan_ai?: string }>>(
                `/ai/grade-recommend/${form.user_id}?periode=${encodeURIComponent(form.periode)}`
            )
            const rec = res.data
            if (rec) {
                setForm((prev) => ({
                    ...prev,
                    skor_teknis: rec.skor_teknis !== undefined ? String(Math.min(100, Math.max(0, Math.round(Number(rec.skor_teknis))))) : prev.skor_teknis,
                    catatan: rec.catatan_ai || prev.catatan,
                }))
            }
        } catch (err) {
            setFormError(getApiErrorMessage(err, 'Rekomendasi AI belum tersedia. Pastikan kunci AI aktif atau isi nilai secara manual.'))
        } finally {
            setIsAiLoading(false)
        }
    }

    const handleSaveGrade = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!form.user_id) {
            setFormError('Pilih anggota terlebih dahulu.')
            return
        }
        const scoreNum = Math.min(100, Math.max(0, Number(form.skor_teknis)))
        if (Number.isNaN(scoreNum)) {
            setFormError('Skor harus berupa angka antara 0 sampai 100.')
            return
        }
        setSubmitting(true)
        setFormError(null)
        try {
            await apiFetch('/grading', {
                method: 'POST',
                body: JSON.stringify({
                    user_id: form.user_id,
                    periode: form.periode,
                    skor_teknis: scoreNum,
                    skor_final: scoreNum,
                    grade: scoreToGrade(scoreNum),
                    catatan: form.catatan.trim() || null,
                }),
            })
            setIsModalOpen(false)
            showNotice(`Nilai tersimpan (Skor ${scoreNum}, Grade ${scoreToGrade(scoreNum)}).`)
            fetchSummary()
        } catch (err) {
            setFormError(getApiErrorMessage(err, 'Gagal menyimpan penilaian.'))
        } finally {
            setSubmitting(false)
        }
    }

    const handlePublish = async (gradeId: string) => {
        setPublishingId(gradeId)
        try {
            await apiFetch<ApiDataResponse<GradeRecord>>(`/grading/${gradeId}/publish`, { method: 'PATCH' })
            showNotice('Nilai berhasil dipublikasikan ke anggota.')
            fetchSummary()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal mempublikasikan nilai.'), 'error')
        } finally {
            setPublishingId(null)
        }
    }

    const handlePublishAll = async () => {
        setPublishingAll(true)
        try {
            const res = await apiFetch<ApiDataResponse<{ published_count: number }>>('/grading/publish-all', {
                method: 'POST',
                body: JSON.stringify({ periode }),
            })
            showNotice(`${res.data?.published_count ?? 0} draft penilaian periode ${periode} berhasil dipublish.`)
            fetchSummary()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal mempublikasikan semua draft.'), 'error')
        } finally {
            setPublishingAll(false)
        }
    }

    if (!user) {
        return <div className="h-48 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" aria-busy="true" />
    }

    if (!canManageSdm) {
        return (
            <div className="flex flex-col items-center justify-center h-[65vh] text-center space-y-4">
                <div className="w-16 h-16 bg-rose-50 dark:bg-rose-950/40 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100 dark:border-rose-900">
                    <ShieldAlert size={32} aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100">Akses Ditolak</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm">
                    Halaman Kepegawaian &amp; Penilaian hanya dapat diakses oleh Admin atau tim SDM.
                </p>
                <Link href="/dashboard">
                    <Button className="rounded-xl px-6 bg-slate-800 text-white">Kembali ke Beranda</Button>
                </Link>
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-300 pb-24 lg:pb-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 dark:text-slate-100">
                        Kepegawaian &amp; Penilaian SDM
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Evaluasi berkala anggota berbasis kinerja nyata (skor 0-100 otomatis memetakan Grade A-E).
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {(stats?.unpublished_count || 0) > 0 && (
                        <Button
                            type="button"
                            variant="outline"
                            isLoading={publishingAll}
                            onClick={handlePublishAll}
                            className="rounded-xl gap-1.5 border-emerald-300 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40 min-h-[42px]"
                        >
                            <Send size={15} aria-hidden="true" />
                            Publish Semua Draft ({stats?.unpublished_count})
                        </Button>
                    )}
                    <Button className="flex items-center gap-2 rounded-xl min-h-[42px]" onClick={() => openInputModal()}>
                        <Award size={18} aria-hidden="true" />
                        Input Nilai Baru
                    </Button>
                </div>
            </div>

            {notice && (
                <div className={`p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                    notice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                        : 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300'
                }`}>
                    {notice.type === 'success' ? <CheckCircle2 size={16} aria-hidden="true" /> : <AlertCircle size={16} aria-hidden="true" />}
                    <span>{notice.message}</span>
                </div>
            )}

            {/* KPI Cards */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Rata-rata Skor ({periode})</CardDescription>
                        <CardTitle className="text-2xl font-bold tabular-nums">
                            {stats?.avg_score !== null && stats?.avg_score !== undefined ? `${stats.avg_score} / 100` : 'Belum Ada'}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2 text-brand-600 dark:text-brand-400 text-xs font-semibold">
                            <TrendingUp size={15} aria-hidden="true" />
                            {stats?.avg_score !== null && stats?.avg_score !== undefined ? `Rata-rata Grade ${scoreToGrade(stats.avg_score)}` : 'Belum ada nilai periode ini'}
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Anggota Aktif</CardDescription>
                        <CardTitle className="text-2xl font-bold tabular-nums">{stats?.total_members ?? 0} Orang</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-xs">
                            <UserCheck size={15} aria-hidden="true" />
                            Non-admin (berhak dinilai)
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Progres Evaluasi</CardDescription>
                        <CardTitle className="text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                            {stats?.graded_count ?? 0} / {stats?.total_members ?? 0}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                            {stats?.ungraded_count ?? 0} anggota belum dinilai
                        </div>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Draft Belum Dipublish</CardDescription>
                        <CardTitle className="text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                            {stats?.unpublished_count ?? 0} Draft
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 text-xs">
                            <AlertTriangle size={15} aria-hidden="true" />
                            {(stats?.unpublished_count ?? 0) > 0 ? 'Siap dipublish ke anggota' : 'Semua nilai sudah publish'}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Filter Toolbar */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 shadow-xs">
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                    Periode Penilaian
                    <input
                        type="month"
                        value={periode}
                        onChange={(e) => { setPeriode(e.target.value); setPage(1) }}
                        className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
                    />
                </label>

                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                    Cari Anggota
                    <div className="relative">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                            placeholder="Nama / NIS..."
                            className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                        />
                    </div>
                </label>

                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                    Divisi
                    <select
                        value={divisiFilter}
                        onChange={(e) => { setDivisiFilter(e.target.value); setPage(1) }}
                        className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
                    >
                        <option value="">Semua Divisi</option>
                        {divisions.map((d) => <option key={d.id} value={d.id}>{d.nama}</option>)}
                    </select>
                </label>

                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                    Status Penilaian
                    <select
                        value={statusFilter}
                        onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
                        className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
                    >
                        <option value="">Semua Status</option>
                        <option value="ungraded">Belum Dinilai</option>
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                    </select>
                </label>

                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                    Filter Grade
                    <select
                        value={gradeFilter}
                        onChange={(e) => { setGradeFilter(e.target.value); setPage(1) }}
                        className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100"
                    >
                        <option value="">Semua Grade (A-E)</option>
                        {GRADE_BANDS.map((b) => (
                            <option key={b.grade} value={b.grade}>Grade {b.grade} ({b.label})</option>
                        ))}
                    </select>
                </label>
            </div>

            {loadError && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                    <span>Gagal memuat data SDM: {loadError}</span>
                    <Button size="sm" variant="outline" onClick={() => fetchSummary()}>Muat Ulang</Button>
                </div>
            )}

            {/* Mobile Card List */}
            <div className="md:hidden space-y-2.5">
                {isLoading ? (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                        Memuat data penilaian...
                    </div>
                ) : rows.length === 0 ? (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
                        Tidak ada anggota yang sesuai filter.
                    </div>
                ) : rows.map((row) => {
                    const u = row.user
                    const rec = row.grade_record
                    return (
                        <div key={u.id} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 shadow-xs space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <UserAvatar src={u.avatar_url} name={u.full_name || u.email} size="sm" />
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{u.full_name || u.email}</p>
                                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                                            <span>{u.divisi?.nama || 'Tanpa Divisi'}</span>
                                            <PresenceBadge userId={u.id} lastSeenAt={u.last_seen_at} compact />
                                        </div>
                                    </div>
                                </div>
                                {rec?.grade ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <span className={`px-2 py-0.5 rounded-lg text-xs font-extrabold border ${getGradeBadgeClass(rec.grade)}`}>
                                            Grade {rec.grade}
                                        </span>
                                        {!rec.is_published && <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">Draft</span>}
                                    </div>
                                ) : (
                                    <span className="text-xs text-slate-400 shrink-0">Belum dinilai</span>
                                )}
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 dark:bg-slate-800/60 rounded-xl p-2">
                                <div>
                                    <span className="text-slate-500 dark:text-slate-400 block">Tugas</span>
                                    <strong className="text-slate-900 dark:text-slate-100">{row.metrics.tasks_done}</strong>
                                </div>
                                <div>
                                    <span className="text-slate-500 dark:text-slate-400 block">Poin Bln Ini</span>
                                    <strong className="text-brand-700 dark:text-brand-400">{row.metrics.period_points}</strong>
                                </div>
                                <div>
                                    <span className="text-slate-500 dark:text-slate-400 block">Skor SDM</span>
                                    <strong className="text-slate-900 dark:text-slate-100">{rec?.skor_teknis != null ? `${rec.skor_teknis}/100` : '-'}</strong>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {rec && !rec.is_published && (
                                    <Button variant="outline" size="sm" className="flex-1 min-h-[40px]" isLoading={publishingId === rec.id} onClick={() => handlePublish(rec.id)}>
                                        <CheckCircle2 size={14} className="mr-1" aria-hidden="true" /> Publish
                                    </Button>
                                )}
                                <Button variant="outline" size="sm" className="flex-1 min-h-[40px]" onClick={() => openInputModal(row)}>
                                    Nilai
                                </Button>
                                <Button variant="outline" size="sm" className="flex-1 min-h-[40px]" onClick={() => setHistoryUser(u)}>
                                    <History size={14} className="mr-1" aria-hidden="true" /> Histori
                                </Button>
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Desktop Table */}
            <Card className="hidden md:block overflow-hidden">
                <CardHeader>
                    <CardTitle className="text-base">Daftar Kinerja &amp; Penilaian Periode {periode}</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <Table className="min-w-[780px]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nama Anggota</TableHead>
                                <TableHead>Divisi</TableHead>
                                <TableHead>Kinerja Periode ({periode})</TableHead>
                                <TableHead>Skor SDM</TableHead>
                                <TableHead>Grade (A-E)</TableHead>
                                <TableHead className="text-right">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow><TableCell colSpan={6} className="text-center py-8 text-slate-500">Memuat data penilaian...</TableCell></TableRow>
                            ) : rows.length === 0 ? (
                                <TableRow><TableCell colSpan={6} className="text-center py-8 text-slate-500">Tidak ada anggota yang sesuai filter.</TableCell></TableRow>
                            ) : rows.map((row) => {
                                const u = row.user
                                const rec = row.grade_record
                                return (
                                    <TableRow key={u.id}>
                                        <TableCell className="font-medium">
                                            <div className="flex items-center gap-2.5">
                                                <UserAvatar src={u.avatar_url} name={u.full_name || u.email} size="sm" />
                                                <div className="min-w-0">
                                                    <span className="block truncate font-semibold text-slate-900 dark:text-slate-100">{u.full_name || u.email}</span>
                                                    <PresenceBadge userId={u.id} lastSeenAt={u.last_seen_at} compact />
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-slate-600 dark:text-slate-300">{u.divisi?.nama || '-'}</TableCell>
                                        <TableCell>
                                            <div className="text-xs space-y-0.5">
                                                <p className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                                                    {row.metrics.tasks_done} tugas · {row.metrics.period_points} poin
                                                </p>
                                                <p className="text-slate-500 dark:text-slate-400">
                                                    {row.metrics.avg_task_score !== null
                                                        ? `Rata-rata ${row.metrics.avg_task_score}/100 · Tepat waktu ${row.metrics.on_time_rate ?? 0}%`
                                                        : 'Belum ada tugas selesai bulan ini'}
                                                </p>
                                            </div>
                                        </TableCell>
                                        <TableCell className="font-bold tabular-nums">
                                            {rec?.skor_teknis != null ? `${rec.skor_teknis} / 100` : '-'}
                                        </TableCell>
                                        <TableCell>
                                            {rec?.grade ? (
                                                <div className="flex items-center gap-2">
                                                    <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${getGradeBadgeClass(rec.grade)}`}>
                                                        Grade {rec.grade}
                                                    </span>
                                                    {!rec.is_published && (
                                                        <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">Draft</span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400">Belum dinilai</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                {rec && !rec.is_published && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        isLoading={publishingId === rec.id}
                                                        onClick={() => handlePublish(rec.id)}
                                                    >
                                                        <CheckCircle2 size={14} className="mr-1" aria-hidden="true" /> Publish
                                                    </Button>
                                                )}
                                                <Button variant="outline" size="sm" onClick={() => openInputModal(row)}>
                                                    Nilai
                                                </Button>
                                                <Button variant="outline" size="sm" onClick={() => setHistoryUser(u)}>
                                                    <History size={14} className="mr-1" aria-hidden="true" /> Histori
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )
                            })}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Pagination */}
            {pagination && pagination.totalPages > 1 && (
                <div className="flex items-center justify-between gap-3 px-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Halaman {pagination.page} dari {pagination.totalPages} ({pagination.total} anggota)</span>
                    <div className="flex items-center gap-2">
                        <Button size="sm" variant="outline" disabled={pagination.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="rounded-xl min-h-[40px]">
                            <ChevronLeft size={15} aria-hidden="true" /> Sebelumnya
                        </Button>
                        <Button size="sm" variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))} className="rounded-xl min-h-[40px]">
                            Berikutnya <ChevronRight size={15} aria-hidden="true" />
                        </Button>
                    </div>
                </div>
            )}

            {/* Modal Input Nilai dengan Auto-Grade A-E & Rekomendasi AI */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title="Input / Perbarui Penilaian SDM"
                description="Skor 0-100 otomatis menentukan Grade A sampai E sesuai standar Santri Media."
                size="lg"
            >
                <form onSubmit={handleSaveGrade} className="space-y-4">
                    {formError && (
                        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center gap-2 text-sm">
                            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                            <span>{formError}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <label className="text-sm font-medium text-slate-700 dark:text-slate-300 flex flex-col gap-1.5">
                            Anggota
                            <select
                                value={form.user_id}
                                onChange={(e) => {
                                    const uid = e.target.value
                                    const found = rows.find((r) => r.user.id === uid) || null
                                    setSelectedRow(found)
                                    setForm((prev) => ({
                                        ...prev,
                                        user_id: uid,
                                        skor_teknis: found?.grade_record?.skor_teknis != null
                                            ? String(Math.round(Number(found.grade_record.skor_teknis)))
                                            : (found?.metrics?.avg_task_score != null ? String(found.metrics.avg_task_score) : prev.skor_teknis),
                                        catatan: found?.grade_record?.catatan || '',
                                    }))
                                }}
                                className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100"
                            >
                                {rows.map((r) => (
                                    <option key={r.user.id} value={r.user.id}>
                                        {r.user.full_name || r.user.email} ({r.user.divisi?.nama || 'Tanpa Divisi'})
                                    </option>
                                ))}
                            </select>
                        </label>

                        <Input
                            type="month"
                            label="Periode (YYYY-MM)"
                            value={form.periode}
                            onChange={(e) => setForm((prev) => ({ ...prev, periode: e.target.value }))}
                            required
                        />
                    </div>

                    {/* Ringkasan Performa Nyata + Tombol Rekomendasi AI */}
                    {selectedRow && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="text-xs space-y-0.5 text-slate-600 dark:text-slate-300">
                                <p className="font-bold text-slate-800 dark:text-slate-100">Referensi Kinerja ({form.periode})</p>
                                <p>
                                    Tugas selesai: <strong>{selectedRow.metrics.tasks_done}</strong> · Poin periode: <strong>{selectedRow.metrics.period_points}</strong> · Tepat waktu: <strong>{selectedRow.metrics.on_time_rate ?? 0}%</strong>
                                </p>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                isLoading={isAiLoading}
                                onClick={handleAskAiRecommendation}
                                className="rounded-xl gap-1.5 shrink-0 min-h-[38px]"
                            >
                                <Bot size={15} aria-hidden="true" />
                                Rekomendasi AI
                            </Button>
                        </div>
                    )}

                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">Pilih Cepat Grade (A-E)</span>
                            <span className={`px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${getGradeBadgeClass(computedGrade)}`}>
                                Grade Otomatis: {computedGrade}
                            </span>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                            {GRADE_BANDS.map((b) => (
                                <button
                                    key={b.grade}
                                    type="button"
                                    onClick={() => setForm((prev) => ({ ...prev, skor_teknis: String(b.defaultScore) }))}
                                    className={`py-2 px-1 rounded-xl border text-center transition-all cursor-pointer ${
                                        computedGrade === b.grade
                                            ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-brand-400'
                                    }`}
                                >
                                    <span className="block text-sm font-extrabold">{b.grade}</span>
                                    <span className="block text-[10px] opacity-80">{b.min}-{b.max}</span>
                                </button>
                            ))}
                        </div>
                        <Input
                            type="number"
                            min={0}
                            max={100}
                            label="Skor Teknis (0-100)"
                            value={form.skor_teknis}
                            onChange={(e) => setForm((prev) => ({ ...prev, skor_teknis: e.target.value }))}
                            required
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="sdm-catatan-input" className="text-sm font-bold text-slate-700 dark:text-slate-300 block">Catatan Evaluasi</label>
                        <textarea
                            id="sdm-catatan-input"
                            rows={3}
                            value={form.catatan}
                            onChange={(e) => setForm((prev) => ({ ...prev, catatan: e.target.value }))}
                            placeholder="Catatan performa anggota pada periode ini..."
                            className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900 text-[16px] sm:text-sm text-slate-900 dark:text-slate-100 focus-visible:ring-2 focus-visible:ring-brand-500/30 outline-none"
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                        <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Batal</Button>
                        <Button type="submit" isLoading={submitting}>Simpan Nilai (Grade {computedGrade})</Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Histori Nilai */}
            <Modal
                isOpen={!!historyUser}
                onClose={() => setHistoryUser(null)}
                title={`Histori Nilai: ${historyUser?.full_name || ''}`}
                description="Riwayat evaluasi per periode."
                size="lg"
            >
                {isHistoryLoading ? (
                    <p className="py-8 text-center text-sm text-slate-500">Memuat histori nilai...</p>
                ) : userHistory.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">Belum ada riwayat nilai untuk anggota ini.</p>
                ) : (
                    <div className="space-y-3">
                        {userHistory.map((h) => (
                            <div key={h.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-800 dark:text-slate-100">Periode {h.periode}</span>
                                        <Badge variant={h.is_published ? 'success' : 'warning'}>
                                            {h.is_published ? 'Published' : 'Draft'}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">{h.catatan || 'Tanpa catatan tambahan.'}</p>
                                    <p className="text-[11px] text-slate-400">
                                        Dibuat {format(new Date(h.created_at), 'dd MMM yyyy', { locale: localeId })}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <span className={`inline-block px-3 py-1 rounded-xl text-sm font-black border ${getGradeBadgeClass(h.grade)}`}>
                                        Grade {h.grade || '-'}
                                    </span>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Skor: {h.skor_teknis ?? '-'} / 100</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Modal>
        </div>
    )
}
