'use client'

import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import {
    Calendar, CheckCircle2, Clock, Download, ExternalLink, FolderOpen,
    ImagePlus, Loader2, MessageSquare, PlayCircle, RotateCcw, Send, User, X
} from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { DriveFilePickerModal } from '@/components/drive/DriveFilePickerModal'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { createClient } from '@/lib/supabase/client'
import { compressImageToWebp } from '@/lib/imageCompress'
import {
    getGoogleDriveDownloadUrl,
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

interface UploadedScreenshot {
    url: string
    storagePath: string
}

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
    const [chatScreenshot, setChatScreenshot] = useState<UploadedScreenshot | null>(null)
    const [isUploadingChatImg, setIsUploadingChatImg] = useState(false)

    const [revisionNote, setRevisionNote] = useState('')
    const [revScreenshot, setRevScreenshot] = useState<UploadedScreenshot | null>(null)
    const [isUploadingRevImg, setIsUploadingRevImg] = useState(false)
    const [revisionSubmittedLocal, setRevisionSubmittedLocal] = useState(false)

    const [isSendingComment, setIsSendingComment] = useState(false)
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)

    const [revUrl, setRevUrl] = useState('')
    const [revFileId, setRevFileId] = useState('')
    const [revMimeType, setRevMimeType] = useState('')
    const [revFileName, setRevFileName] = useState('')
    const [revNote, setRevNote] = useState('')
    const [revType, setRevType] = useState<EvidenceType>('desain')
    const [revPortfolio, setRevPortfolio] = useState(true)
    const [isSendingRevision, setIsSendingRevision] = useState(false)
    const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false)

    const chatEndRef = useRef<HTMLDivElement | null>(null)
    const revFileInputRef = useRef<HTMLInputElement | null>(null)
    const chatFileInputRef = useRef<HTMLInputElement | null>(null)

    const taskId = task?.id

    // Subscribe Supabase Realtime hanya saat modal terbuka agar koneksi tetap hemat.
    useEffect(() => {
        if (!isOpen || !taskId) return
        const supabase = createClient()
        const channel = supabase
            .channel(`task-comments-${taskId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'task_comments',
                    filter: `task_id=eq.${taskId}`,
                },
                () => {
                    fetchComments()
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [isOpen, taskId, fetchComments])

    const commentsCount = commentsRes?.data?.length || 0
    useEffect(() => {
        if (isOpen && commentsCount > 0) {
            chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
        }
    }, [isOpen, commentsCount])

    if (!task) return null

    const comments = commentsRes?.data || []
    const assigneeDisplay = task.assigned_user?.full_name || task.assigned_name
    const driveEmbedUrl = getGoogleDriveEmbedUrl(task.evidence_url)
    const downloadUrl = getGoogleDriveDownloadUrl(task.evidence_url)
    const isDrive = isGoogleDriveUrl(task.evidence_url)
    const isDirectImg = isDirectImageUrl(task.evidence_url)
    const effectiveStatus = revisionSubmittedLocal ? 'in_progress' : task.status
    const isRevisionPending = effectiveStatus === 'in_progress' && Number(task.evidence_version || 0) > 0
    const canStartTask = Boolean(currentUserId && effectiveStatus === 'todo' && (task.assigned_to === currentUserId || (!task.assigned_to && canClaimOpen)))
    const canSubmitRevision = Boolean(currentUserId && task.assigned_to === currentUserId && effectiveStatus === 'in_progress')

    const uploadScreenshotFile = async (
        rawFile: File,
        target: 'revision' | 'chat'
    ) => {
        if (!rawFile.type.startsWith('image/')) {
            onNotify('Hanya file gambar (PNG/JPG/WebP) yang dapat dilampirkan.', 'error')
            return
        }
        const setBusy = target === 'revision' ? setIsUploadingRevImg : setIsUploadingChatImg
        const setShot = target === 'revision' ? setRevScreenshot : setChatScreenshot
        setBusy(true)
        try {
            const compressed = await compressImageToWebp(rawFile)
            const fd = new FormData()
            fd.append('file', compressed)
            fd.append('task_id', task.id)
            const res = await apiFetch<ApiDataResponse<{ url: string; storage_path: string }>>('/upload/revision-image', {
                method: 'POST',
                body: fd,
            })
            if (res.data?.url && res.data?.storage_path) {
                setShot({ url: res.data.url, storagePath: res.data.storage_path })
            }
        } catch (err) {
            onNotify(getApiErrorMessage(err, 'Gagal mengunggah screenshot revisi'), 'error')
        } finally {
            setBusy(false)
        }
    }

    const handlePasteScreenshot = (
        e: React.ClipboardEvent<HTMLElement>,
        target: 'revision' | 'chat'
    ) => {
        const items = e.clipboardData?.items
        if (!items) return
        for (const item of Array.from(items)) {
            if (item.type.startsWith('image/')) {
                const file = item.getAsFile()
                if (file) {
                    e.preventDefault()
                    void uploadScreenshotFile(file, target)
                    return
                }
            }
        }
    }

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
        if (!commentBody.trim() && !chatScreenshot) return
        setIsSendingComment(true)
        try {
            await apiFetch(`/tasks/${task.id}/comments`, {
                method: 'POST',
                body: JSON.stringify({
                    body: commentBody.trim() || 'Melampirkan screenshot.',
                    comment_type: 'comment',
                    attachment_url: chatScreenshot?.url || undefined,
                    attachment_storage_path: chatScreenshot?.storagePath || undefined,
                    attachment_name: chatScreenshot ? 'Screenshot diskusi' : undefined,
                }),
            })
            setCommentBody('')
            setChatScreenshot(null)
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
        if (!revisionNote.trim() && !revScreenshot) {
            onNotify('Isi catatan revisi atau lampirkan screenshot agar pelaksana tahu bagian yang diperbaiki.', 'error')
            return
        }
        setIsUpdatingStatus(true)
        try {
            await apiFetch(`/tasks/${task.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                    status: 'in_progress',
                    revision_note: revisionNote.trim() || 'Periksa screenshot revisi terlampir.',
                    revision_image_url: revScreenshot?.url || undefined,
                    revision_storage_path: revScreenshot?.storagePath || undefined,
                }),
            })
            setRevisionNote('')
            setRevScreenshot(null)
            setRevisionSubmittedLocal(true)
            onNotify('Permintaan revisi dikirim ke pelaksana')
            onUpdated()
            fetchComments()
        } catch (err) {
            onNotify(getApiErrorMessage(err, 'Gagal meminta revisi'), 'error')
        } finally {
            setIsUpdatingStatus(false)
        }
    }

    const displayedPoints = task.status === 'done' && typeof task.awarded_points === 'number'
        ? task.awarded_points
        : task.poin

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={() => {
                    setRevisionSubmittedLocal(false)
                    onClose()
                }}
                title="Detail &amp; Diskusi Tugas"
                size="lg"
            >
                <div className="space-y-5 max-h-[76vh] overflow-y-auto pr-1 custom-scrollbar">
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline">{task.divisi?.nama || 'General'}</Badge>
                            {isRevisionPending ? (
                                <Badge className="bg-orange-100 text-orange-800 border border-orange-200 font-bold">
                                    Perlu Revisi
                                </Badge>
                            ) : (
                                <Badge className={STATUS_STYLE[effectiveStatus] || 'bg-slate-100 text-slate-600'}>
                                    {STATUS_LABEL[effectiveStatus] || effectiveStatus}
                                </Badge>
                            )}
                            <Badge className="bg-brand-50 text-brand-700 border border-brand-200">
                                +{displayedPoints} Poin
                            </Badge>
                            {task.point_note && task.status === 'done' && (
                                <Badge variant="outline" className="text-[11px] text-slate-600">
                                    {task.point_note}
                                </Badge>
                            )}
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
                                    {assigneeDisplay || (effectiveStatus === 'todo' ? 'Belum diambil' : 'Terdata')}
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
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Hasil Terkirim {Number(task.evidence_version || 0) > 0 ? `(Versi #${task.evidence_version})` : ''}
                                </p>
                                <div className="flex items-center gap-3">
                                    {downloadUrl && (
                                        <a
                                            href={downloadUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                                        >
                                            <Download size={13} aria-hidden="true" /> Unduh
                                        </a>
                                    )}
                                    <a
                                        href={task.evidence_url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline"
                                    >
                                        <ExternalLink size={13} aria-hidden="true" />
                                        {isDrive ? 'Buka Drive' : 'Buka Tautan'}
                                    </a>
                                </div>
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

                    {canReview && effectiveStatus === 'review' && (
                        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold text-amber-900">Keputusan Review</p>
                                <span className="text-[11px] text-amber-700">
                                    Bisa tempel screenshot (Ctrl+V). Otomatis dikompres &amp; dihapus saat ACC.
                                </span>
                            </div>
                            <textarea
                                rows={2}
                                placeholder="Tulis catatan revisi atau tempel screenshot (Ctrl+V) di sini..."
                                value={revisionNote}
                                onChange={(e) => setRevisionNote(e.target.value)}
                                onPaste={(e) => handlePasteScreenshot(e, 'revision')}
                                className="w-full rounded-lg border border-amber-200 bg-white p-2.5 text-[16px] sm:text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            />

                            <div className="flex flex-wrap items-center gap-2">
                                <input
                                    ref={revFileInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0]
                                        if (file) void uploadScreenshotFile(file, 'revision')
                                        e.target.value = ''
                                    }}
                                />
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={isUploadingRevImg}
                                    onClick={() => revFileInputRef.current?.click()}
                                    className="bg-white border-amber-300 text-amber-800 hover:bg-amber-100/60 rounded-xl gap-1.5 text-xs"
                                >
                                    {isUploadingRevImg
                                        ? <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                                        : <ImagePlus size={14} aria-hidden="true" />}
                                    {isUploadingRevImg ? 'Mengompres...' : 'Lampirkan Screenshot'}
                                </Button>

                                {revScreenshot && (
                                    <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white p-1.5 pr-2.5">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img src={revScreenshot.url} alt="Pratinjau screenshot revisi" className="h-9 w-12 rounded-lg object-cover border border-slate-200" />
                                        <span className="text-xs font-semibold text-slate-700">Screenshot siap</span>
                                        <button
                                            type="button"
                                            aria-label="Hapus screenshot revisi"
                                            onClick={() => setRevScreenshot(null)}
                                            className="p-1 rounded-md text-slate-400 hover:text-rose-600"
                                        >
                                            <X size={14} aria-hidden="true" />
                                        </button>
                                    </div>
                                )}
                            </div>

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
                                    disabled={isUpdatingStatus || isUploadingRevImg}
                                    className="flex-1 border-amber-300 text-amber-800 hover:bg-amber-100/70 rounded-xl gap-1.5"
                                >
                                    <RotateCcw size={15} aria-hidden="true" /> Minta Revisi
                                </Button>
                            </div>
                        </div>
                    )}

                    <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                                <MessageSquare size={14} aria-hidden="true" />
                                <span>Diskusi &amp; Riwayat Revisi ({comments.length})</span>
                            </div>
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                                Live
                            </span>
                        </div>

                        {isCommentsLoading ? (
                            <p className="text-xs text-slate-400 py-3">Memuat diskusi...</p>
                        ) : comments.length === 0 ? (
                            <p className="text-xs text-slate-400 py-2">Belum ada catatan atau diskusi pada tugas ini.</p>
                        ) : (
                            <div className="space-y-3 max-h-72 overflow-y-auto px-1 py-1 custom-scrollbar">
                                {comments.map((c) => {
                                    const badge = COMMENT_TYPE_BADGE[c.comment_type]
                                    const isMine = Boolean(currentUserId && c.author_id === currentUserId)
                                    const isImageAttachment = Boolean(
                                        c.attachment_url && (c.attachment_storage_path || isDirectImageUrl(c.attachment_url))
                                    )
                                    return (
                                        <div key={c.id} className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                                            {!isMine && (
                                                <UserAvatar src={c.author?.avatar_url} name={c.author_name} size="xs" />
                                            )}
                                            <div
                                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 space-y-1.5 border ${
                                                    c.comment_type === 'revision'
                                                        ? 'bg-amber-50 border-amber-200 text-slate-800'
                                                        : c.comment_type === 'approval'
                                                            ? 'bg-emerald-50 border-emerald-200 text-slate-800'
                                                            : isMine
                                                                ? 'bg-brand-600 border-brand-600 text-white'
                                                                : 'bg-slate-50 border-slate-200/80 text-slate-800'
                                                }`}
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className={`text-xs font-bold ${isMine && !badge ? 'text-white' : 'text-slate-800'}`}>
                                                            {isMine ? 'Anda' : c.author_name}
                                                        </span>
                                                        {badge && (
                                                            <Badge className={`text-[10px] border ${badge.className}`}>{badge.label}</Badge>
                                                        )}
                                                        {c.attachment_version && (
                                                            <Badge variant="outline" className="text-[10px] font-mono bg-white">
                                                                v{c.attachment_version}
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <span className={`text-[10px] shrink-0 ${isMine && !badge ? 'text-brand-100' : 'text-slate-400'}`}>
                                                        {format(new Date(c.created_at), 'dd MMM HH:mm', { locale: localeId })}
                                                    </span>
                                                </div>

                                                <p className={`text-xs whitespace-pre-line leading-relaxed ${isMine && !badge ? 'text-white' : 'text-slate-700'}`}>
                                                    {c.body}
                                                </p>

                                                {c.attachment_archived ? (
                                                    <p className={`text-[11px] italic ${isMine && !badge ? 'text-brand-100' : 'text-slate-400'}`}>
                                                        {c.attachment_version
                                                            ? `Draf versi #${c.attachment_version} sudah digantikan versi final; file draf aman dihapus dari Google Drive.`
                                                            : 'Lampiran screenshot revisi dibersihkan otomatis setelah tugas di-ACC untuk menghemat ruang.'}
                                                    </p>
                                                ) : c.attachment_url ? (
                                                    isImageAttachment ? (
                                                        <a
                                                            href={c.attachment_url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="block overflow-hidden rounded-xl border border-slate-200 bg-white mt-1"
                                                        >
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={c.attachment_url}
                                                                alt={c.attachment_name || 'Lampiran screenshot revisi'}
                                                                className="max-h-52 w-full object-contain bg-slate-900/5"
                                                            />
                                                        </a>
                                                    ) : (
                                                        <a
                                                            href={c.attachment_url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className={`inline-flex items-center gap-1 text-[11px] font-semibold hover:underline ${isMine && !badge ? 'text-white underline' : 'text-brand-600'}`}
                                                        >
                                                            <ExternalLink size={11} aria-hidden="true" />
                                                            Lihat lampiran{c.attachment_name ? `: ${c.attachment_name}` : ''}
                                                        </a>
                                                    )
                                                ) : null}
                                            </div>
                                        </div>
                                    )
                                })}
                                <div ref={chatEndRef} />
                            </div>
                        )}

                        {chatScreenshot && (
                            <div className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50/50 p-1.5 pr-2.5">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={chatScreenshot.url} alt="Pratinjau lampiran chat" className="h-9 w-12 rounded-lg object-cover border border-slate-200" />
                                <span className="text-xs font-semibold text-brand-900">Screenshot siap dikirim</span>
                                <button
                                    type="button"
                                    aria-label="Hapus lampiran screenshot"
                                    onClick={() => setChatScreenshot(null)}
                                    className="p-1 rounded-md text-slate-400 hover:text-rose-600"
                                >
                                    <X size={14} aria-hidden="true" />
                                </button>
                            </div>
                        )}

                        <form onSubmit={handleSendComment} className="flex items-center gap-2 pt-1">
                            <input
                                ref={chatFileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                    const file = e.target.files?.[0]
                                    if (file) void uploadScreenshotFile(file, 'chat')
                                    e.target.value = ''
                                }}
                            />
                            <button
                                type="button"
                                aria-label="Lampirkan screenshot di diskusi"
                                title="Lampirkan gambar (atau tekan Ctrl+V di kolom pesan)"
                                disabled={isUploadingChatImg}
                                onClick={() => chatFileInputRef.current?.click()}
                                className="h-11 w-11 sm:h-10 sm:w-10 shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:text-brand-600 hover:border-brand-200 transition-colors"
                            >
                                {isUploadingChatImg
                                    ? <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                                    : <ImagePlus size={16} aria-hidden="true" />}
                            </button>
                            <input
                                type="text"
                                aria-label="Tulis komentar diskusi tugas"
                                placeholder="Tulis balasan atau tempel screenshot (Ctrl+V)..."
                                value={commentBody}
                                onChange={(e) => setCommentBody(e.target.value)}
                                onPaste={(e) => handlePasteScreenshot(e, 'chat')}
                                className="flex-1 h-11 sm:h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            />
                            <Button
                                type="submit"
                                isLoading={isSendingComment}
                                disabled={(!commentBody.trim() && !chatScreenshot) || isUploadingChatImg}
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
