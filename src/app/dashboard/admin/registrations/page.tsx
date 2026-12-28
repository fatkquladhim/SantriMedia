'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import type { ApiDataResponse, ApiListResponse } from '@/types/api'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { useAuthStore } from '@/stores/authStore'
import { UserCheck, UserX, RotateCcw, Search, MailCheck, MailWarning, AlertCircle, CheckCircle2, Trash2, Copy, Check, Send } from 'lucide-react'

type Status = 'pending' | 'active' | 'rejected'

interface Registration {
    id: string
    email: string
    full_name: string | null
    avatar_url?: string | null
    status: Status
    email_verified: boolean
    base_role: string
    nomor_induk: string | null
    rejection_reason: string | null
    created_at: string
    approved_at: string | null
}

const TABS: { key: Status | 'all'; label: string }[] = [
    { key: 'pending', label: 'Menunggu' },
    { key: 'active', label: 'Disetujui' },
    { key: 'rejected', label: 'Ditolak' },
]

export default function RegistrationsPage() {
    const { user, hasRole } = useAuthStore()
    const router = useRouter()

    const [tab, setTab] = useState<Status | 'all'>('pending')
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)
    const [totalPages, setTotalPages] = useState(1)
    const [totalRows, setTotalRows] = useState(0)
    const [rows, setRows] = useState<Registration[]>([])
    const [loading, setLoading] = useState(true)
    const [busyId, setBusyId] = useState<string | null>(null)
    const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string; waMessage?: string } | null>(null)
    const [copiedWa, setCopiedWa] = useState(false)
    const [rejectTarget, setRejectTarget] = useState<Registration | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<Registration | null>(null)

    const isAdmin = hasRole('admin')

    useEffect(() => {
        if (user && !isAdmin) router.replace('/dashboard')
    }, [user, isAdmin, router])

    const load = useCallback(async () => {
        setLoading(true)
        try {
            const params = new URLSearchParams()
            params.set('page', String(page))
            params.set('limit', '50')
            if (tab !== 'all') params.set('status', tab)
            if (search.trim()) params.set('search', search.trim())
            const res = await apiFetch<ApiListResponse<Registration>>(`/admin/registrations?${params.toString()}`)
            setRows(res.data || [])
            setTotalPages(Math.max(1, res.pagination?.totalPages ?? 1))
            setTotalRows(res.pagination?.total ?? (res.data?.length || 0))
        } catch (err: unknown) {
            setNotice({ type: 'err', text: getApiErrorMessage(err, 'Gagal memuat daftar pendaftaran.') })
        } finally {
            setLoading(false)
        }
    }, [tab, search, page])

    useEffect(() => {
        const t = setTimeout(load, search ? 350 : 0)
        return () => clearTimeout(t)
    }, [load, search])

    const approve = async (id: string) => {
        setBusyId(id)
        setNotice(null)
        setCopiedWa(false)
        const targetRow = rows.find((r) => r.id === id)
        try {
            const res = await apiFetch<ApiDataResponse<{
                email: string
                email_sent: boolean
                verified_by_admin?: boolean
                nomor_induk: string
            }>>(`/admin/registrations/${id}/approve`, { method: 'POST' })
            const d = res.data || {}
            const loginUrl = typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://santri-media.vercel.app/login'
            const nama = targetRow?.full_name || d.email
            const waMessage = [
                `Assalamu'alaikum ${nama},`,
                `Akun Santri Media Anda sudah disetujui dan aktif.`,
                `NIS: ${d.nomor_induk}`,
                `Email: ${d.email}`,
                `Silakan masuk langsung dengan email & kata sandi (atau akun Google) di: ${loginUrl}`,
            ].join('\n')
            const verifiedNote = d.verified_by_admin ? ' Email diverifikasi otomatis oleh Admin.' : ''
            setNotice({
                type: 'ok',
                text: d.email_sent
                    ? `${d.email} disetujui (NIS: ${d.nomor_induk}) dan email pemberitahuan terkirim.${verifiedNote}`
                    : `${d.email} disetujui dan aktif (NIS: ${d.nomor_induk}).${verifiedNote} Anggota sudah bisa langsung login dengan email & kata sandi (atau Google).`,
                waMessage,
            })
            load()
        } catch (err: unknown) {
            setNotice({ type: 'err', text: getApiErrorMessage(err, 'Gagal menyetujui.') })
        } finally {
            setBusyId(null)
        }
    }

    const resendVerification = async (id: string) => {
        setBusyId(id)
        setNotice(null)
        try {
            const res = await apiFetch<ApiDataResponse<{ email: string; sent: boolean; reason?: string | null }> & { message?: string }>(
                `/admin/registrations/${id}/resend-verification`,
                { method: 'POST' }
            )
            const sent = res.data?.sent
            setNotice({
                type: sent ? 'ok' : 'err',
                text: res.message || (sent ? 'Email verifikasi berhasil dikirim ulang.' : 'Email verifikasi gagal dikirim.'),
            })
        } catch (err: unknown) {
            setNotice({ type: 'err', text: getApiErrorMessage(err, 'Gagal mengirim ulang email verifikasi.') })
        } finally {
            setBusyId(null)
        }
    }

    const handleCopyWaMessage = async () => {
        if (!notice?.waMessage || typeof navigator === 'undefined') return
        try {
            await navigator.clipboard.writeText(notice.waMessage)
            setCopiedWa(true)
            setTimeout(() => setCopiedWa(false), 2500)
        } catch {}
    }

    const reject = async (id: string, reason?: string) => {
        setBusyId(id)
        setNotice(null)
        try {
            await apiFetch(`/admin/registrations/${id}/reject`, {
                method: 'POST',
                body: JSON.stringify({ reason: reason?.trim() || undefined }),
            })
            setNotice({ type: 'ok', text: 'Pendaftaran ditolak.' })
            setRejectTarget(null)
            load()
        } catch (err: unknown) {
            setNotice({ type: 'err', text: getApiErrorMessage(err, 'Gagal menolak.') })
        } finally {
            setBusyId(null)
        }
    }

    const reinstate = async (id: string) => {
        setBusyId(id)
        setNotice(null)
        try {
            await apiFetch(`/admin/registrations/${id}/reinstate`, { method: 'POST' })
            setNotice({ type: 'ok', text: 'Dikembalikan ke antrean menunggu.' })
            load()
        } catch (err: unknown) {
            setNotice({ type: 'err', text: getApiErrorMessage(err, 'Gagal mengembalikan.') })
        } finally {
            setBusyId(null)
        }
    }

    const deleteRejected = async (id: string) => {
        setBusyId(id)
        setNotice(null)
        try {
            await apiFetch(`/admin/registrations/${id}`, { method: 'DELETE' })
            setNotice({ type: 'ok', text: 'Data pendaftaran yang ditolak berhasil dihapus permanen.' })
            setDeleteTarget(null)
            load()
        } catch (err: unknown) {
            setNotice({ type: 'err', text: getApiErrorMessage(err, 'Gagal menghapus pendaftaran.') })
        } finally {
            setBusyId(null)
        }
    }

    if (!user || !isAdmin) return null

    return (
        <div className="space-y-6 pb-24 lg:pb-6 animate-in fade-in duration-500">
            <div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900">Persetujuan Pendaftaran</h1>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Verifikasi anggota baru sebelum mereka bisa masuk aplikasi. NIS dibuat otomatis saat pendaftaran disetujui.
                </p>
            </div>

            {notice && (
                <div
                    className={`p-3.5 rounded-xl text-sm flex flex-col sm:flex-row sm:items-center gap-2.5 border ${
                        notice.type === 'ok'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-red-50 text-red-600 border-red-200'
                    }`}
                >
                    <div className="flex items-start gap-2 flex-1 min-w-0">
                        {notice.type === 'ok' ? (
                            <CheckCircle2 size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                        ) : (
                            <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                        )}
                        <p className="flex-1">{notice.text}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        {notice.waMessage && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={handleCopyWaMessage}
                                className="rounded-lg bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100 gap-1.5 text-xs h-9"
                            >
                                {copiedWa ? <Check size={13} className="text-emerald-600" aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
                                {copiedWa ? 'Pesan WA Tersalin' : 'Salin Pesan WA'}
                            </Button>
                        )}
                        <button type="button" onClick={() => setNotice(null)} className="text-xs font-semibold underline px-1 cursor-pointer">
                            tutup
                        </button>
                    </div>
                </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex gap-2 flex-wrap" role="tablist" aria-label="Filter status pendaftaran">
                    {TABS.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            role="tab"
                            aria-selected={tab === t.key}
                            onClick={() => { setTab(t.key); setPage(1) }}
                            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium transition ${
                                tab === t.key
                                    ? 'bg-brand-600 text-white shadow'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                <div className="relative w-full sm:w-72">
                    <Search
                        size={16}
                        aria-hidden="true"
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <Input
                        aria-label="Cari email pendaftar"
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                        placeholder="Cari email..."
                        className="pl-9"
                    />
                </div>
            </div>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <UserCheck size={18} className="text-brand-600" aria-hidden="true" />
                        Daftar Pendaftaran
                    </CardTitle>
                    <CardDescription>
                        {loading ? 'Memuat daftar pendaftaran...' : `${rows.length} dari ${totalRows} data ditampilkan`}
                    </CardDescription>
                </CardHeader>
                <CardContent className="p-0">
                    {rows.length === 0 && !loading ? (
                        <p className="p-8 text-center text-slate-500 text-sm">Belum ada data pendaftaran pada tab ini.</p>
                    ) : (
                        <div className="divide-y divide-slate-100">
                            {rows.map((r) => (
                                <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                                    <div className="flex items-start gap-3 flex-1 min-w-0">
                                        <UserAvatar src={r.avatar_url} name={r.full_name || r.email} size="md" />
                                        <div className="flex-1 min-w-0">
                                        <p className="font-semibold text-slate-800 truncate">
                                            {r.full_name || '(nama belum diisi)'}
                                        </p>
                                        <p className="text-sm text-slate-500 font-mono truncate">
                                            {r.email}
                                        </p>
                                        <div className="flex flex-wrap items-center gap-2 mt-2">
                                            <Badge
                                                variant={
                                                    r.status === 'active'
                                                        ? 'success'
                                                        : r.status === 'rejected'
                                                          ? 'error'
                                                          : 'warning'
                                                }
                                            >
                                                {r.status}
                                            </Badge>
                                            {r.email_verified ? (
                                                <Badge variant="success" className="gap-1">
                                                    <MailCheck size={12} aria-hidden="true" /> email terverifikasi
                                                </Badge>
                                            ) : (
                                                <Badge variant="warning" className="gap-1">
                                                    <MailWarning size={12} aria-hidden="true" /> email belum diverifikasi
                                                </Badge>
                                            )}
                                            {r.nomor_induk && (
                                                <Badge variant="outline" className="font-mono">
                                                    {r.nomor_induk}
                                                </Badge>
                                            )}
                                        </div>
                                        {r.rejection_reason && (
                                            <p className="text-xs text-red-600 mt-2">
                                                Alasan: {r.rejection_reason}
                                            </p>
                                        )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2 flex-shrink-0">
                                        {r.status === 'pending' && (
                                            <>
                                                {!r.email_verified && (
                                                    <Button
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() => resendVerification(r.id)}
                                                        disabled={busyId === r.id}
                                                        title="Kirim ulang tautan verifikasi ke email pendaftar"
                                                    >
                                                        <Send size={13} className="mr-1.5" aria-hidden="true" />
                                                        Kirim Ulang Email
                                                    </Button>
                                                )}
                                                <Button
                                                    size="sm"
                                                    onClick={() => approve(r.id)}
                                                    disabled={busyId === r.id}
                                                    title={
                                                        r.email_verified
                                                            ? 'Setujui dan buat NIS'
                                                            : 'Verifikasi email secara otomatis oleh Admin, setujui pendaftaran, dan buat NIS'
                                                    }
                                                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                                                >
                                                    <UserCheck size={14} className="mr-1.5" aria-hidden="true" />
                                                    {r.email_verified ? 'Setujui' : 'Verifikasi & Setujui'}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setRejectTarget(r)}
                                                    disabled={busyId === r.id}
                                                >
                                                    <UserX size={14} className="mr-1.5" aria-hidden="true" />
                                                    Tolak
                                                </Button>
                                            </>
                                        )}
                                        {r.status === 'rejected' && (
                                            <>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => reinstate(r.id)}
                                                    disabled={busyId === r.id}
                                                >
                                                    <RotateCcw size={14} className="mr-1.5" aria-hidden="true" />
                                                    Kembalikan
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => setDeleteTarget(r)}
                                                    disabled={busyId === r.id}
                                                    className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                                >
                                                    <Trash2 size={14} className="mr-1.5" aria-hidden="true" />
                                                    Hapus Permanen
                                                </Button>
                                            </>
                                        )}
                                        {r.status === 'active' && (
                                            <span className="text-xs text-slate-500 self-center">
                                                Diproses {r.approved_at ? new Date(r.approved_at).toLocaleDateString('id-ID') : '-'}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {totalPages > 1 && (
                <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-slate-500">
                        Halaman {page} dari {totalPages} ({totalRows} pendaftaran)
                    </p>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-xl">
                            Sebelumnya
                        </Button>
                        <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-xl">
                            Berikutnya
                        </Button>
                    </div>
                </div>
            )}

            <ConfirmDialog
                isOpen={!!rejectTarget}
                title={`Tolak pendaftaran "${rejectTarget?.full_name || rejectTarget?.email || ''}"?`}
                description="Akun tidak bisa masuk aplikasi. Alasan yang ditulis akan terlihat oleh pendaftar. Masih bisa dikembalikan ke antrean menunggu."
                confirmLabel="Tolak Pendaftaran"
                tone="danger"
                optionalReason
                reasonLabel="Alasan penolakan (3-300 karakter)"
                isLoading={busyId !== null}
                onConfirm={(reason) => { if (rejectTarget) reject(rejectTarget.id, reason) }}
                onClose={() => setRejectTarget(null)}
            />

            <ConfirmDialog
                isOpen={!!deleteTarget}
                title={`Hapus permanen "${deleteTarget?.email || ''}"?`}
                description="Profil dan akun login pendaftar yang ditolak ini akan dihapus total dan tidak bisa dikembalikan."
                confirmLabel="Hapus Permanen"
                tone="danger"
                isLoading={busyId !== null}
                onConfirm={() => { if (deleteTarget) deleteRejected(deleteTarget.id) }}
                onClose={() => setDeleteTarget(null)}
            />
        </div>
    )
}
