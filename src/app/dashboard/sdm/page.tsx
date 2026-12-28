'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PresenceBadge } from '@/components/presence/PresenceBadge'
import type { ApiDataResponse, ApiListResponse, TableRow as DbTableRow, UserApi } from '@/types/api'
import { Award, TrendingUp, UserCheck, AlertTriangle, CheckCircle2, History, AlertCircle, ShieldAlert } from 'lucide-react'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'

type GradeRecord = DbTableRow<'grade_history'> & {
    user?: { id: string; full_name: string | null; nomor_induk: string | null } | null
}

function currentPeriode() {
    return new Date().toISOString().slice(0, 7)
}

export default function KepegawaianPage() {
    const { user, hasPermission } = useAuthStore()
    const canManageSdm = Boolean(user && (user.baseRole === 'admin' || hasPermission('sdm')))
    const { data: allUsers, isLoading: isUsersLoading } = useApi<ApiListResponse<UserApi>>('/users?limit=100', { immediate: canManageSdm })
    const { data: gradesRes, isLoading: isGradesLoading, fetchData: fetchGrades } = useApi<ApiListResponse<GradeRecord>>('/grading?limit=100', { immediate: canManageSdm })

    const activeUsers = useMemo(
        () => (allUsers?.data || []).filter((u) => (u as { status?: string }).status !== 'pending' && (u as { status?: string }).status !== 'rejected'),
        [allUsers]
    )
    const grades = useMemo(() => gradesRes?.data || [], [gradesRes])

    const latestByUser = useMemo(() => {
        const map = new Map<string, GradeRecord>()
        for (const g of grades) {
            const prev = map.get(g.user_id)
            if (!prev || g.periode >= prev.periode) {
                map.set(g.user_id, g)
            }
        }
        return map
    }, [grades])

    const stats = useMemo(() => {
        const scored = grades.filter((g) => g.skor_teknis !== null && g.skor_teknis !== undefined)
        const avgScore = scored.length > 0
            ? Math.round(scored.reduce((sum, g) => sum + Number(g.skor_teknis || 0), 0) / scored.length)
            : null
        const unpublishedCount = grades.filter((g) => !g.is_published).length
        return { avgScore, unpublishedCount }
    }, [grades])

    const [isModalOpen, setIsModalOpen] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [formError, setFormError] = useState<string | null>(null)
    const [publishingId, setPublishingId] = useState<string | null>(null)
    const [form, setForm] = useState({
        user_id: '',
        periode: currentPeriode(),
        skor_teknis: '85',
        grade: 'A',
        catatan: '',
    })

    const [historyUser, setHistoryUser] = useState<UserApi | null>(null)
    const userHistory = useMemo(
        () => (historyUser ? grades.filter((g) => g.user_id === historyUser.id) : []),
        [grades, historyUser]
    )

    const openInputModal = (userId?: string) => {
        const targetId = userId || activeUsers[0]?.id || ''
        const existing = targetId ? latestByUser.get(targetId) : undefined
        setForm({
            user_id: targetId,
            periode: existing?.periode || currentPeriode(),
            skor_teknis: existing?.skor_teknis != null ? String(existing.skor_teknis) : '85',
            grade: existing?.grade || 'A',
            catatan: existing?.catatan || '',
        })
        setFormError(null)
        setIsModalOpen(true)
    }

    const handleSaveGrade = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!form.user_id) {
            setFormError('Pilih anggota terlebih dahulu.')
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
                    skor_teknis: Number(form.skor_teknis),
                    skor_final: Number(form.skor_teknis),
                    grade: form.grade,
                    catatan: form.catatan || null,
                }),
            })
            setIsModalOpen(false)
            fetchGrades()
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
            fetchGrades()
        } catch (err) {
            setFormError(getApiErrorMessage(err, 'Gagal mempublikasikan nilai.'))
        } finally {
            setPublishingId(null)
        }
    }

    const isLoading = isUsersLoading || isGradesLoading

    if (!user) {
        return <div className="h-48 rounded-2xl bg-slate-100 animate-pulse" aria-busy="true" />
    }

    if (!canManageSdm) {
        return (
            <div className="flex flex-col items-center justify-center h-[65vh] text-center space-y-4">
                <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100">
                    <ShieldAlert size={32} aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Akses Ditolak</h2>
                <p className="text-sm text-slate-500 max-w-sm">
                    Halaman Kepegawaian &amp; Penilaian hanya dapat diakses oleh Admin atau tim SDM.
                </p>
                <Link href="/dashboard">
                    <Button className="rounded-xl px-6 bg-slate-800 text-white">Kembali ke Beranda</Button>
                </Link>
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-500 pb-24 lg:pb-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900">Kepegawaian &amp; Penilaian</h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Monitoring performa dan penilaian berkala anggota &amp; staf.</p>
                </div>
                <Button className="flex items-center gap-2 w-fit" onClick={() => openInputModal()}>
                    <Award size={18} aria-hidden="true" />
                    Input Nilai Baru
                </Button>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Rata-rata Skor Teknis</CardDescription>
                        <CardTitle className="text-2xl font-bold">
                            {stats.avgScore !== null ? `${stats.avgScore} / 100` : 'Belum Ada Data'}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2 text-brand-600 text-sm font-medium">
                            <TrendingUp size={16} aria-hidden="true" />
                            Dari {grades.length} catatan penilaian
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Anggota Aktif</CardDescription>
                        <CardTitle className="text-2xl font-bold">{activeUsers.length} Orang</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2 text-slate-500 text-sm">
                            <UserCheck size={16} aria-hidden="true" />
                            {latestByUser.size} sudah memiliki nilai
                        </div>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="pb-2">
                        <CardDescription>Draft Belum Dipublish</CardDescription>
                        <CardTitle className="text-2xl font-bold text-amber-600">{stats.unpublishedCount} Penilaian</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="flex items-center gap-2 text-amber-600 text-sm">
                            <AlertTriangle size={16} aria-hidden="true" />
                            {stats.unpublishedCount > 0 ? 'Siap dipublikasikan ke anggota' : 'Semua nilai telah dipublish'}
                        </div>
                    </CardContent>
                </Card>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden space-y-2.5">
                {isLoading ? (
                    <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-xs text-slate-500">Memuat data penilaian...</div>
                ) : activeUsers.length === 0 ? (
                    <div className="rounded-2xl bg-white border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">Belum ada anggota aktif.</div>
                ) : activeUsers.map((u) => {
                    const latest = latestByUser.get(u.id)
                    return (
                        <div key={u.id} className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-3">
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <UserAvatar src={u.avatar_url} name={u.full_name || u.email} size="sm" />
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-slate-900 truncate">{u.full_name || u.email}</p>
                                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                                            <span>{u.divisi?.nama || 'Tanpa Divisi'}</span>
                                            <PresenceBadge userId={u.id} lastSeenAt={u.last_seen_at} compact />
                                        </div>
                                    </div>
                                </div>
                                {latest?.grade ? (
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <Badge variant={latest.grade === 'A' ? 'success' : latest.grade === 'B' ? 'info' : 'warning'}>
                                            Grade {latest.grade}
                                        </Badge>
                                        {!latest.is_published && <span className="text-xs font-semibold text-amber-600">Draft</span>}
                                    </div>
                                ) : (
                                    <span className="text-xs text-slate-400 shrink-0">Belum dinilai</span>
                                )}
                            </div>
                            <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2">
                                <span>Skor: <strong>{latest?.skor_teknis != null ? `${latest.skor_teknis}/100` : '-'}</strong></span>
                                <span>Periode: <strong>{latest ? latest.periode : '-'}</strong></span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {latest && !latest.is_published && (
                                    <Button variant="outline" size="sm" className="flex-1 min-h-[40px]" isLoading={publishingId === latest.id} onClick={() => handlePublish(latest.id)}>
                                        <CheckCircle2 size={14} className="mr-1" aria-hidden="true" /> Publish
                                    </Button>
                                )}
                                <Button variant="outline" size="sm" className="flex-1 min-h-[40px]" onClick={() => openInputModal(u.id)}>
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

            <Card className="hidden md:block">
                <CardHeader>
                    <CardTitle>Daftar Penilaian &amp; Grade Anggota</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <Table className="min-w-[640px]">
                        <TableHeader>
                            <TableRow>
                                <TableHead>Nama Anggota</TableHead>
                                <TableHead>Divisi</TableHead>
                                <TableHead>Skor Teknis</TableHead>
                                <TableHead>Grade</TableHead>
                                <TableHead>Periode Terakhir</TableHead>
                                <TableHead className="text-right">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow><TableCell colSpan={6} className="text-center py-8 text-slate-500">Memuat data penilaian...</TableCell></TableRow>
                            ) : activeUsers.length === 0 ? (
                                <TableRow><TableCell colSpan={6} className="text-center py-8 text-slate-500">Belum ada anggota aktif.</TableCell></TableRow>
                            ) : activeUsers.map((u) => {
                                const latest = latestByUser.get(u.id)
                                return (
                                    <TableRow key={u.id}>
                                        <TableCell className="font-medium">
                                            <div className="flex items-center gap-2.5">
                                                <UserAvatar src={u.avatar_url} name={u.full_name || u.email} size="sm" />
                                                <div className="min-w-0">
                                                    <span className="block truncate">{u.full_name || u.email}</span>
                                                    <PresenceBadge userId={u.id} lastSeenAt={u.last_seen_at} compact />
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell>{u.divisi?.nama || '-'}</TableCell>
                                        <TableCell>{latest?.skor_teknis != null ? `${latest.skor_teknis} / 100` : '-'}</TableCell>
                                        <TableCell>
                                            {latest?.grade ? (
                                                <div className="flex items-center gap-2">
                                                    <Badge variant={latest.grade === 'A' ? 'success' : latest.grade === 'B' ? 'info' : 'warning'}>
                                                        {latest.grade}
                                                    </Badge>
                                                    {!latest.is_published && (
                                                        <span className="text-[11px] font-semibold text-amber-600">Draft</span>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-400">Belum dinilai</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-slate-500 text-xs">
                                            {latest ? latest.periode : '-'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                {latest && !latest.is_published && (
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        isLoading={publishingId === latest.id}
                                                        onClick={() => handlePublish(latest.id)}
                                                    >
                                                        <CheckCircle2 size={14} className="mr-1" aria-hidden="true" /> Publish
                                                    </Button>
                                                )}
                                                <Button variant="outline" size="sm" onClick={() => openInputModal(u.id)}>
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

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title="Input / Perbarui Nilai"
                description="Nilai disimpan per anggota dan periode (YYYY-MM)."
            >
                <form onSubmit={handleSaveGrade} className="space-y-4">
                    {formError && (
                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 text-sm">
                            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                            <span>{formError}</span>
                        </div>
                    )}
                    <Select
                        label="Anggota"
                        value={form.user_id}
                        onChange={(e) => setForm({ ...form, user_id: e.target.value })}
                        options={activeUsers.map((u) => ({ value: u.id, label: `${u.full_name || u.email} (${u.divisi?.nama || 'Tanpa Divisi'})` }))}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                            type="month"
                            label="Periode (YYYY-MM)"
                            value={form.periode}
                            onChange={(e) => setForm({ ...form, periode: e.target.value })}
                            required
                        />
                        <Input
                            type="number"
                            min={0}
                            max={100}
                            label="Skor Teknis (0-100)"
                            value={form.skor_teknis}
                            onChange={(e) => setForm({ ...form, skor_teknis: e.target.value })}
                            required
                        />
                    </div>
                    <Select
                        label="Grade"
                        value={form.grade}
                        onChange={(e) => setForm({ ...form, grade: e.target.value })}
                        options={[
                            { value: 'A', label: 'Grade A (Sangat Baik)' },
                            { value: 'B', label: 'Grade B (Baik)' },
                            { value: 'C', label: 'Grade C (Cukup)' },
                            { value: 'D', label: 'Grade D (Perlu Pembinaan)' },
                        ]}
                    />
                    <div className="space-y-1.5">
                        <label htmlFor="sdm-catatan-input" className="text-sm font-bold text-slate-700 block">Catatan Evaluasi</label>
                        <textarea
                            id="sdm-catatan-input"
                            rows={3}
                            value={form.catatan}
                            onChange={(e) => setForm({ ...form, catatan: e.target.value })}
                            placeholder="Catatan performa anggota pada periode ini..."
                            className="w-full p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-[16px] sm:text-sm focus-visible:ring-2 focus-visible:ring-brand-500/30 outline-none"
                        />
                    </div>
                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Batal</Button>
                        <Button type="submit" isLoading={submitting}>Simpan Nilai</Button>
                    </div>
                </form>
            </Modal>

            <Modal
                isOpen={!!historyUser}
                onClose={() => setHistoryUser(null)}
                title={`Histori Nilai: ${historyUser?.full_name || ''}`}
                description="Riwayat evaluasi per periode."
                size="lg"
            >
                {userHistory.length === 0 ? (
                    <p className="py-8 text-center text-sm text-slate-500">Belum ada riwayat nilai untuk anggota ini.</p>
                ) : (
                    <div className="space-y-3">
                        {userHistory.map((h) => (
                            <div key={h.id} className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-4">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-800">Periode {h.periode}</span>
                                        <Badge variant={h.is_published ? 'success' : 'warning'}>
                                            {h.is_published ? 'Published' : 'Draft'}
                                        </Badge>
                                    </div>
                                    <p className="text-xs text-slate-500">{h.catatan || 'Tanpa catatan tambahan.'}</p>
                                    <p className="text-[11px] text-slate-400">
                                        Dibuat {format(new Date(h.created_at), 'dd MMM yyyy', { locale: localeId })}
                                    </p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-xl font-black text-brand-700">Grade {h.grade || '-'}</p>
                                    <p className="text-xs text-slate-500">Skor: {h.skor_teknis ?? '-'} / 100</p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Modal>
        </div>
    )
}
