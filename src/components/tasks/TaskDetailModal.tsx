'use client'

import { useState } from 'react'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import {
    Calendar, CheckCircle2, Clock, ExternalLink, FolderOpen,
    MessageSquare, PlayCircle, RotateCcw, Send, User
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { DriveFilePickerModal } from '@/components/drive/DriveFilePickerModal'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    getGoogleDriveEmbedUrl,
    isDirectImageUrl,
    isGoogleDriveUrl,
} from '@/lib/googleDrive'
import type { ApiDataResponse, DriveFileApi, TaskApi, TaskCommentApi } from '@/types/api'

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

const COMMENT_TYPE_BADGE: Record<string, { label: string; className: string }> = {
    submission: { label: 'Penyerahan', className: 'bg-brand-50 text-brand-700 border-brand-200' },
    revision: { label: 'Minta Revisi', className: 'bg-amber-50 text-amber-700 border-amber-200' },
    approval: { label: 'Disetujui', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

type EvidenceType = 'foto' | 'video' | 'desain' | 'dokumen' | 'lainnya'

function inferEvidenceType(mimeType: string): EvidenceType {
    if (mimeType.startsWith('image/')) return 'foto'
    if (mimeType.startsWith('video/')) return 'video'
    if (mimeType === 'application/pdf' || mimeType.includes('document') || mimeType.includes('presentation')) return 'dokumen'
    return 'lainnya'
}

interface TaskDetailModalProps {
    task: TaskApi | null
    isOpen: boolean
    canReview: boolean
    canClaimOpen?: boolean
    currentUserId?: string
    onClose: () => void
    onUpdated: () => void
    onNotify: (message: string, type?: 'success' | 'error') => void
}

export function TaskDetailModal({
    task,
    isOpen,
    canReview,
    canClaimOpen = false,
    currentUserId,
    onClose,
    onUpdated,
    onNotify,
}: TaskDetailModalProps) {
    const commentsEndpoint = isOpen && task ? `/tasks/${task.id}/comments` : ''
    const {
        data: commentsRes,
        isLoading: isCommentsLoading,
        fetchData: fetchComments,
    } = useApi<ApiDataResponse<TaskCommentApi[]>>(commentsEndpoint, { immediate: Boolean(commentsEndpoint) })

    const [commentBody, setCommentBody] = useState('')
    const [revisionNote, setRevisionNote] = useState('')
    const [isSendingComment, setIsSendingComment] = useState(false)
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)

    // Form inline pengiriman hasil / revisi (100% Google Drive)
    const [revUrl, setRevUrl] = useState('')
    const [revFileId, setRevFileId] = useState('')
    const [revMimeType, setRevMimeType] = useState('')
    const [revFileName, setRevFileName] = useState('')
    const [revNote, setRevNote] = useState('')
    const [revType, setRevType] = useState<EvidenceType>('desain')
    const [revPortfolio, setRevPortfolio] = useState(true)
    const [isSendingRevision, setIsSendingRevision] = useState(false)
    const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false)

    if (!task) return null

    const comments = commentsRes?.data || []
    const assigneeDisplay = task.assigned_user?.full_name || task.assigned_name
    const driveEmbedUrl = getGoogleDriveEmbedUrl(task.evidence_url)
    const isDrive = isGoogleDriveUrl(task.evidence_url)
    const isDirectImg = isDirectImageUrl(task.evidence_url)
    const canStartTask = Boolean(currentUserId && task.status === 'todo' && (task.assigned_to === currentUserId || (!task.assigned_to && canClaimOpen)))
    const canSubmitRevision = Boolean(currentUserId && task.assigned_to === currentUserId && task.status === 'in_progress')

    const handleStartTask = async () => {
        setIsUpdatingStatus(true)
        try {
            await apiFetch(`/tasks/${task.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status: 'in_progress' }),
            })
            onNotify('Tugas mulai dikerjakan')
            onUpdated()
            onClose()
        } catch (err) {
            onNotify(getApiErrorMessage(err, 'Gagal memulai pengerjaan tugas'), 'error')
        } finally {
            setIsUpdatingStatus(false)
        }
    }

    const handlePickDriveFile = (file: DriveFileApi) => {
        setRevUrl(file.webViewLink)
        setRevFileId(file.id)
        setRevMimeType(file.mimeType)
        setRevFileName(file.name)
        setRevType(inferEvidenceType(file.mimeType))
    }

    const handleSubmitRevision = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!revUrl.trim()) {
            onNotify('Pilih file dari Google Drive atau tempel link Google Drive terlebih dahulu.', 'error')
            return
        }
        setIsSendingRevision(true)
        try {
            await apiFetch(`/tasks/${task.id}/evidence`, {
                method: 'PUT',
                body: JSON.stringify({
                    evidence_url: revUrl.trim(),
                    evidence_file_id: revFileId || undefined,
                    evidence_mime_type: revMimeType || undefined,
                    evidence_name: revFileName || undefined,
                    evidence_note: revNote.trim() || undefined,
                    evidence_type: revType,
                    show_in_portfolio: revPortfolio,
                }),
            })
            setRevUrl('')
            setRevFileId('')
            setRevMimeType('')
            setRevFileName('')
            setRevNote('')
            onNotify(`Versi #${Number(task.evidence_version || 0) + 1} berhasil dikirim untuk review`)
            fetchComments()
            onUpdated()
            onClose()
        } catch (err) {
            onNotify(getApiErrorMessage(err, 'Gagal mengirim hasil tugas'), 'error')
        } finally {
            setIsSendingRevision(false)
        }
    }

    const handleSendComment = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!commentBody.trim()) return
        setIsSendingComment(true)
        try {
            await apiFetch(`/tasks/${task.id}/comments`, {
                method: 'POST',
                body: JSON.stringify({ body: commentBody.trim(), comment_type: 'comment' }),
            })
            setCommentBody('')
            fetchComments()
        } catch (err) {
            onNotify(getApiErrorMessage(err, 'Gagal mengirim komentar'), 'error')
        } finally {
            setIsSendingComment(false)
        }
    }

    const handleApprove = async () => {
        setIsUpdatingStatus(true)
        try {
            await apiFetch(`/tasks/${task.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status: 'done' }),
            })
            onNotify('Tugas disetujui (ACC) & masuk Portofolio')
            onUpdated()
            onClose()
        } catch (err) {
            onNotify(getApiErrorMessage(err, 'Gagal menyetujui tugas'), 'error')
        } finally {
            setIsUpdatingStatus(false)
        }
    }

    const handleRequestRevision = async () => {
        if (!revisionNote.trim()) {
            onNotify('Isi catatan revisi terlebih dahulu agar pelaksana tahu bagian yang diperbaiki.', 'error')
            return
        }
        setIsUpdatingStatus(true)
        try {
            await apiFetch(`/tasks/${task.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                    status: 'in_progress',
                    revision_note: revisionNote.trim(),
                }),
            })
            setRevisionNote('')
            onNotify('Permintaan revisi dikirim ke pelaksana')
            onUpdated()
            fetchComments()
            onClose()
        } catch (err) {
            onNotify(getApiErrorMessage(err, 'Gagal meminta revisi'), 'error')
        } finally {
            setIsUpdatingStatus(false)
        }
    }

    return (
        <>
            <Modal isOpen={isOpen} onClose={onClose} title="Detail &amp; Diskusi Tugas" size="lg">
                <div className="space-y-5 max-h-[76vh] overflow-y-auto pr-1 custom-scrollbar">
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">{task.divisi?.nama || 'General'}</Badge>
                            <Badge className={STATUS_STYLE[task.status] || 'bg-slate-100 text-slate-600'}>
                                {STATUS_LABEL[task.status] || task.status}
                            </Badge>
                            <Badge className="bg-brand-50 text-brand-700 border border-brand-200">
                                +{task.poin} XP
                            </Badge>
                            {Number(task.evidence_version || 0) > 0 && (
                                <Badge variant="outline" className="text-[11px] font-mono">
                                    Versi #{task.evidence_version}
                                </Badge>
                            )}
                            {task.evidence_type && (
                                <Badge variant="outline" className="uppercase text-[10px]">
                                    {task.evidence_type}
                                </Badge>
                            )}
                        </div>
                        <h3 className="text-lg sm:text-xl font-bold text-slate-900">{task.judul}</h3>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                                <User size={13} className="text-slate-400" aria-hidden="true" />
                                Pelaksana:{' '}
                                <strong className="text-slate-800">
                                    {assigneeDisplay || (task.status === 'todo' ? 'Belum diambil' : 'Terdata')}
                                </strong>
                            </span>
                            {task.scheduled_at && (
                                <span className="inline-flex items-center gap-1.5 text-indigo-700">
                                    <Calendar size={13} aria-hidden="true" />
                                    Mulai: {format(new Date(task.scheduled_at), 'dd MMM yyyy', { locale: localeId })}
                                </span>
                            )}
                            {task.deadline && (
                                <span className="inline-flex items-center gap-1.5">
                                    <Clock size={13} className="text-slate-400" aria-hidden="true" />
                                    Deadline: {format(new Date(task.deadline), 'dd MMM yyyy', { locale: localeId })}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 text-sm text-slate-700 whitespace-pre-line">
                        {task.deskripsi || <span className="italic text-slate-400">Tidak ada deskripsi tambahan.</span>}
                    </div>

                    {task.evidence_url && (
                        <div className="space-y-2.5 p-3.5 rounded-xl bg-white border border-slate-200 shadow-xs">
                            <div className="flex items-center justify-between gap-3">
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Hasil Terkirim {Number(task.evidence_version || 0) > 0 ? `(Versi #${task.evidence_version})` : ''}
                                </p>
                                <a
                                    href={task.evidence_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-600 hover:underline"
                                >
                                    <ExternalLink size={13} aria-hidden="true" />
                                    {isDrive ? 'Buka di Google Drive' : 'Buka Tautan'}
                                </a>
                            </div>

                            {driveEmbedUrl ? (
                                <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-video">
                                    <iframe
                                        src={driveEmbedUrl}
                                        title={`Pratinjau ${task.judul}`}
                                        className="w-full h-full border-0"
                                        allow="autoplay"
                                    />
                                </div>
                            ) : isDirectImg ? (
                                <div className="rounded-lg overflow-hidden border border-slate-200 bg-slate-50 max-h-64 flex items-center justify-center">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={task.evidence_url} alt={`Hasil ${task.judul}`} className="max-h-64 w-auto object-contain" />
                                </div>
                            ) : null}

                            {task.evidence_note && (
                                <p className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3 border border-slate-100">
                                    <strong className="text-slate-800">Catatan penyerahan:</strong> {task.evidence_note}
                                </p>
                            )}
                        </div>
                    )}

                    {canStartTask && (
                        <div className="p-4 rounded-xl bg-brand-50/50 border border-brand-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <p className="text-xs font-bold text-brand-900">
                                    {task.assigned_to ? 'Mulai Kerjakan Tugas' : 'Tugas Terbuka Divisi'}
                                </p>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    Klik tombol berikut agar status berubah ke Dikerjakan dan Anda dapat mengirim hasil Google Drive.
                                </p>
                            </div>
                            <Button
                                type="button"
                                onClick={handleStartTask}
                                isLoading={isUpdatingStatus}
                                className="rounded-xl gap-1.5 shrink-0"
                            >
                                <PlayCircle size={15} aria-hidden="true" /> {task.assigned_to ? 'Mulai Kerjakan' : 'Ambil & Kerjakan'}
                            </Button>
                        </div>
                    )}

                    {canSubmitRevision && (
                        <form onSubmit={handleSubmitRevision} className="p-4 rounded-xl bg-brand-50/50 border border-brand-200 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-brand-900">
                                    {Number(task.evidence_version || 0) > 0
                                        ? `Kirim Revisi (Versi #${Number(task.evidence_version) + 1})`
                                        : 'Kirim Hasil Tugas (Versi #1)'}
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

                            <Input
                                label="Link File Google Drive"
                                placeholder="https://drive.google.com/file/d/..."
                                value={revUrl}
                                onChange={(e) => setRevUrl(e.target.value)}
                            />
                            {revFileName && (
                                <p className="text-[11px] font-semibold text-emerald-700">
                                    File Drive terpilih: {revFileName}
                                </p>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <Select
                                    label="Tipe Karya"
                                    value={revType}
                                    onChange={(e) => setRevType(e.target.value as EvidenceType)}
                                    options={[
                                        { value: 'desain', label: 'Desain Grafis / Poster' },
                                        { value: 'foto', label: 'Foto / Dokumentasi' },
                                        { value: 'video', label: 'Video / Reels / YouTube' },
                                        { value: 'dokumen', label: 'Dokumen / Artikel' },
                                        { value: 'lainnya', label: 'Lainnya' },
                                    ]}
                                />
                                <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 cursor-pointer self-end min-h-[44px]">
                                    <input
                                        type="checkbox"
                                        checked={revPortfolio}
                                        onChange={(e) => setRevPortfolio(e.target.checked)}
                                        className="h-4 w-4 accent-brand-600"
                                    />
                                    <span className="text-xs font-semibold text-slate-700">Tampilkan di Portofolio Publik</span>
                                </label>
                            </div>

                            <textarea
                                rows={2}
                                placeholder="Catatan perubahan (misal: warna sudah diperbaiki sesuai arahan)..."
                                value={revNote}
                                onChange={(e) => setRevNote(e.target.value)}
                                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-[16px] sm:text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            />
                            <div className="flex justify-end">
                                <Button type="submit" isLoading={isSendingRevision} className="rounded-xl">
                                    Kirim untuk Review
                                </Button>
                            </div>
                        </form>
                    )}

                    {canReview && task.status === 'review' && (
                        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                            <p className="text-xs font-bold text-amber-900">Keputusan Review</p>
                            <textarea
                                rows={2}
                                placeholder="Tulis catatan revisi jika ada bagian yang perlu diperbaiki (wajib saat minta revisi)..."
                                value={revisionNote}
                                onChange={(e) => setRevisionNote(e.target.value)}
                                className="w-full rounded-lg border border-amber-200 bg-white p-2.5 text-[16px] sm:text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            />
                            <div className="flex flex-col sm:flex-row gap-2">
                                <Button
                                    type="button"
                                    onClick={handleApprove}
                                    isLoading={isUpdatingStatus}
                                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-1.5"
                                >
                                    <CheckCircle2 size={15} aria-hidden="true" /> Setujui (ACC)
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleRequestRevision}
                                    disabled={isUpdatingStatus}
                                    className="flex-1 border-amber-300 text-amber-800 hover:bg-amber-100/70 rounded-xl gap-1.5"
                                >
                                    <RotateCcw size={15} aria-hidden="true" /> Minta Revisi
                                </Button>
                            </div>
                        </div>
                    )}

                    <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                            <MessageSquare size={14} aria-hidden="true" />
                            <span>Diskusi &amp; Riwayat Revisi ({comments.length})</span>
                        </div>

                        {isCommentsLoading ? (
                            <p className="text-xs text-slate-400 py-3">Memuat diskusi...</p>
                        ) : comments.length === 0 ? (
                            <p className="text-xs text-slate-400 py-2">Belum ada catatan atau diskusi pada tugas ini.</p>
                        ) : (
                            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
                                {comments.map((c) => {
                                    const badge = COMMENT_TYPE_BADGE[c.comment_type]
                                    return (
                                        <div key={c.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    <span className="text-xs font-bold text-slate-800">{c.author_name}</span>
                                                    {badge && (
                                                        <Badge className={`text-[10px] border ${badge.className}`}>{badge.label}</Badge>
                                                    )}
                                                    {c.attachment_version && (
                                                        <Badge variant="outline" className="text-[10px] font-mono">
                                                            v{c.attachment_version}
                                                        </Badge>
                                                    )}
                                                </div>
                                                <span className="text-[11px] text-slate-400 shrink-0">
                                                    {format(new Date(c.created_at), 'dd MMM HH:mm', { locale: localeId })}
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-700 whitespace-pre-line">{c.body}</p>
                                            {c.attachment_archived ? (
                                                <p className="text-[11px] italic text-slate-400">
                                                    Draf versi #{c.attachment_version || '?'} sudah digantikan versi final; file draf aman dihapus dari Google Drive.
                                                </p>
                                            ) : c.attachment_url ? (
                                                <a
                                                    href={c.attachment_url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-600 hover:underline"
                                                >
                                                    <ExternalLink size={11} aria-hidden="true" />
                                                    Lihat lampiran{c.attachment_name ? `: ${c.attachment_name}` : ''}
                                                </a>
                                            ) : null}
                                        </div>
                                    )
                                })}
                            </div>
                        )}

                        <form onSubmit={handleSendComment} className="flex items-center gap-2 pt-1">
                            <input
                                type="text"
                                aria-label="Tulis komentar diskusi tugas"
                                placeholder="Tulis balasan atau catatan (mis. Siap, saya revisi...)"
                                value={commentBody}
                                onChange={(e) => setCommentBody(e.target.value)}
                                className="flex-1 h-11 sm:h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            />
                            <Button
                                type="submit"
                                isLoading={isSendingComment}
                                disabled={!commentBody.trim()}
                                className="h-11 sm:h-10 px-4 rounded-xl gap-1.5"
                            >
                                <Send size={14} aria-hidden="true" /> Kirim
                            </Button>
                        </form>
                    </div>
                </div>
            </Modal>

            <DriveFilePickerModal
                isOpen={isDrivePickerOpen}
                onClose={() => setIsDrivePickerOpen(false)}
                onSelect={handlePickDriveFile}
            />
        </>
    )
}
