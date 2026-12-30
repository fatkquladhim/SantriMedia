'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { differenceInCalendarDays, format, isSameDay, isToday, isYesterday } from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import {
    AlertCircle, ArrowLeft, Calendar, CheckCheck, CheckCircle2, Clock, Download,
    ExternalLink, FileText, FolderOpen, ImagePlus, Loader2, Lock, MessageSquare,
    PlayCircle, RefreshCw, Reply, RotateCcw, Send, Unlock, User, X
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { GRADE_BANDS, clampTaskPoints, getGradeBadgeClass, scoreToGrade } from '@/lib/grading'
import { createClient } from '@/lib/supabase/client'
import { compressImageToWebp } from '@/lib/imageCompress'
import {
    getGoogleDriveDownloadUrl,
    getGoogleDriveEmbedUrl,
    isDirectImageUrl,
    isGoogleDriveUrl,
} from '@/lib/googleDrive'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PresenceBadge } from '@/components/presence/PresenceBadge'
import { DriveFilePickerModal } from '@/components/drive/DriveFilePickerModal'
import { DriveMediaPreview } from '@/components/drive/DriveMediaPreview'
import { safeExternalUrl } from '@/lib/safeUrl'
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
    approval: { label: 'Disetujui (ACC)', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
}

const QUICK_REPLIES = [
    'Siap, segera saya revisi.',
    'Sudah diperbaiki, mohon dicek kembali.',
    'Oke, sudah sesuai arahan.',
]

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

function formatDayLabel(date: Date): string {
    if (isToday(date)) return 'Hari Ini'
    if (isYesterday(date)) return 'Kemarin'
    return format(date, 'dd MMMM yyyy', { locale: localeId })
}

function parseQuotedBody(raw: string): { quote: string | null; text: string } {
    if (!raw.startsWith('> ')) return { quote: null, text: raw }
    const sep = raw.indexOf('\n\n')
    if (sep === -1) return { quote: null, text: raw }
    return {
        quote: raw.slice(2, sep).trim(),
        text: raw.slice(sep + 2).trim(),
    }
}

export default function TaskWorkspacePage() {
    const params = useParams<{ id: string }>()
    const taskId = typeof params?.id === 'string' ? params.id : ''
    const { user, hasPermission } = useAuthStore()

    const {
        data: taskRes,
        isLoading: isTaskLoading,
        error: taskError,
        fetchData: fetchTask,
    } = useApi<ApiDataResponse<TaskApi>>(taskId ? `/tasks/${taskId}` : '', { immediate: Boolean(taskId) })

    const {
        data: commentsRes,
        isLoading: isCommentsLoading,
        fetchData: fetchComments,
    } = useApi<ApiDataResponse<TaskCommentApi[]>>(taskId ? `/tasks/${taskId}/comments` : '', { immediate: Boolean(taskId) })

    const [mobilePane, setMobilePane] = useState<'chat' | 'work'>('chat')
    const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
    const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)

    const [commentBody, setCommentBody] = useState('')
    const [replyTarget, setReplyTarget] = useState<TaskCommentApi | null>(null)
    const [chatScreenshot, setChatScreenshot] = useState<UploadedScreenshot | null>(null)
    const [isUploadingChatImg, setIsUploadingChatImg] = useState(false)
    const [isSendingComment, setIsSendingComment] = useState(false)

    const [showRevisionForm, setShowRevisionForm] = useState(false)
    const [revisionNote, setRevisionNote] = useState('')
    const [revScreenshot, setRevScreenshot] = useState<UploadedScreenshot | null>(null)
    const [isUploadingRevImg, setIsUploadingRevImg] = useState(false)
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
    const [accScoreOverride, setAccScoreOverride] = useState<number | null>(null)
    const [isUnlockingSchedule, setIsUnlockingSchedule] = useState(false)

    const [showSubmitForm, setShowSubmitForm] = useState(false)
    const [revUrl, setRevUrl] = useState('')
    const [revFileId, setRevFileId] = useState('')
    const [revMimeType, setRevMimeType] = useState('')
    const [revFileName, setRevFileName] = useState('')
    const [revNote, setRevNote] = useState('')
    const [revType, setRevType] = useState<EvidenceType>('desain')
    const [revPortfolio, setRevPortfolio] = useState(true)
    const [isSendingRevision, setIsSendingRevision] = useState(false)
    const [isDrivePickerOpen, setIsDrivePickerOpen] = useState(false)
    const [nowMs] = useState(() => Date.now())

    const chatEndRef = useRef<HTMLDivElement | null>(null)
    const chatFileInputRef = useRef<HTMLInputElement | null>(null)
    const chatTextareaRef = useRef<HTMLTextAreaElement | null>(null)
    const revFileInputRef = useRef<HTMLInputElement | null>(null)

    useEffect(() => {
        if (!lightboxUrl) return
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setLightboxUrl(null)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [lightboxUrl])

    useEffect(() => {
        const el = chatTextareaRef.current
        if (!el) return
        el.style.height = '44px'
        if (!commentBody) {
            el.style.overflowY = 'hidden'
            return
        }
        const nextHeight = Math.min(Math.max(el.scrollHeight, 44), 112)
        el.style.height = `${nextHeight}px`
        el.style.overflowY = el.scrollHeight > 112 ? 'auto' : 'hidden'
    }, [commentBody])

    const showNotice = (message: string, type: 'success' | 'error' = 'success') => {
        setNotice({ message, type })
        setTimeout(() => setNotice(null), 3500)
    }

    useEffect(() => {
        if (!taskId) return
        const supabase = createClient()
        const channel = supabase
            .channel(`task-workspace-${taskId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'task_comments',
                    filter: `task_id=eq.${taskId}`,
                },
                (payload) => {
                    fetchComments()
                    const newType = (payload.new as { comment_type?: string } | null)?.comment_type
                    if (newType === 'submission' || newType === 'revision' || newType === 'approval') {
                        fetchTask()
                    }
                }
            )
            .subscribe()

        return () => {
            supabase.removeChannel(channel)
        }
    }, [taskId, fetchComments, fetchTask])

    const comments = useMemo(() => commentsRes?.data || [], [commentsRes])
    useEffect(() => {
        if (comments.length > 0) {
            chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
        }
    }, [comments.length])

    const task = taskRes?.data || null
    const isAdmin = user?.baseRole === 'admin'
    const isLeader = isAdmin || hasPermission('ketua_divisi')

    if (isTaskLoading && !task) {
        return (
            <div className="h-[calc(100dvh-8rem)] flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 size={28} className="animate-spin text-brand-600" aria-hidden="true" />
                <p className="text-sm font-medium">Memuat ruang kerja &amp; diskusi tugas...</p>
            </div>
        )
    }

    if (taskError || !task) {
        return (
            <div className="max-w-lg mx-auto py-16 text-center space-y-4">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
                    <AlertCircle size={28} aria-hidden="true" />
                </div>
                <h1 className="text-xl font-bold text-slate-900">Tugas Tidak Ditemukan</h1>
                <p className="text-sm text-slate-500">{taskError || 'Anda mungkin tidak memiliki akses ke tugas ini.'}</p>
                <Link href="/dashboard/tasks">
                    <Button className="rounded-xl">Kembali ke Papan Tugas</Button>
                </Link>
            </div>
        )
    }

    const assigneeDisplay = task.assigned_user?.full_name || task.assigned_name
    const isSelfAssigned = Boolean(user?.id && task.assigned_to === user.id)
    const isMyTask = Boolean(!isAdmin && isSelfAssigned)
    const canReview = Boolean(user && isLeader && !isSelfAssigned)
    const scheduledMs = task.scheduled_at ? Date.parse(task.scheduled_at) : NaN
    const isFutureSchedule = Boolean(!Number.isNaN(scheduledMs) && scheduledMs > nowMs)
    const daysUntilStart = isFutureSchedule && task.scheduled_at
        ? Math.max(1, differenceInCalendarDays(new Date(task.scheduled_at), new Date(nowMs)))
        : 0
    const isRevisionPending = task.status === 'in_progress' && Number(task.evidence_version || 0) > 0
    const canStartTask = Boolean(
        !isAdmin &&
        user?.id &&
        task.status === 'todo' &&
        (isMyTask || !task.assigned_to)
    )
    const canSubmitWork = Boolean(!isAdmin && isMyTask && task.status === 'in_progress')

    const driveEmbedUrl = getGoogleDriveEmbedUrl(task.evidence_url)
    const downloadUrl = getGoogleDriveDownloadUrl(task.evidence_url)
    const isDrive = isGoogleDriveUrl(task.evidence_url)
    const isDirectImg = isDirectImageUrl(task.evidence_url)
    const displayedPoints = task.status === 'done' && typeof task.awarded_points === 'number'
        ? task.awarded_points
        : clampTaskPoints(task.poin, 50)
    const isTaskLateNow = Boolean(task.deadline && Date.parse(task.deadline) < nowMs)
    const defaultAccScore = clampTaskPoints(isTaskLateNow ? Math.round(clampTaskPoints(task.poin, 50) * 0.7) : clampTaskPoints(task.poin, 50), 50)
    const effectiveAccScore = accScoreOverride ?? defaultAccScore
    const effectiveAccGrade = scoreToGrade(effectiveAccScore) || 'B'
    const displayedGrade = task.grade || (task.status === 'done' && displayedPoints > 0 ? scoreToGrade(displayedPoints) : null)

    const chatPartnerId = isMyTask ? task.creator?.id : task.assigned_user?.id
    const chatPartnerLastSeen = isMyTask ? task.creator?.last_seen_at : task.assigned_user?.last_seen_at
    const chatPartnerName = isMyTask
        ? (task.creator?.full_name || 'Ketua Divisi / Reviewer')
        : (assigneeDisplay || 'Belum Diambil')
    const chatPartnerAvatar = isMyTask
        ? task.creator?.avatar_url
        : task.assigned_user?.avatar_url
    const chatPartnerRole = isMyTask ? 'Perevisi / Pemberi Tugas' : 'Pelaksana Tugas'
    const safeEvidenceHref = safeExternalUrl(task.evidence_url)

    const uploadScreenshotFile = async (rawFile: File, target: 'revision' | 'chat') => {
        if (!rawFile.type.startsWith('image/')) {
            showNotice('Hanya file gambar (PNG/JPG/WebP) yang dapat dilampirkan.', 'error')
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
            showNotice(getApiErrorMessage(err, 'Gagal mengunggah screenshot'), 'error')
        } finally {
            setBusy(false)
        }
    }

    const handlePasteScreenshot = (e: React.ClipboardEvent<HTMLElement>, target: 'revision' | 'chat') => {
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

    const handleUnlockSchedule = async () => {
        setIsUnlockingSchedule(true)
        try {
            await apiFetch(`/tasks/${task.id}`, {
                method: 'PUT',
                body: JSON.stringify({ scheduled_at: null }),
            })
            showNotice('Jadwal mulai dibuka sekarang. Anggota sudah dapat mengerjakan tugas.')
            fetchTask()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal membuka jadwal lebih awal'), 'error')
        } finally {
            setIsUnlockingSchedule(false)
        }
    }

    const handleStartTask = async () => {
        setIsUpdatingStatus(true)
        try {
            await apiFetch(`/tasks/${task.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({ status: 'in_progress' }),
            })
            showNotice('Tugas mulai dikerjakan.')
            fetchTask()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal memulai tugas'), 'error')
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

    const handleSubmitWork = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!revUrl.trim()) {
            showNotice('Pilih file Google Drive atau tempel tautannya terlebih dahulu.', 'error')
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
            setShowSubmitForm(false)
            showNotice(`Hasil versi #${Number(task.evidence_version || 0) + 1} terkirim untuk review.`)
            fetchTask()
            fetchComments()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal mengirim hasil tugas'), 'error')
        } finally {
            setIsSendingRevision(false)
        }
    }

    const handleApprove = async () => {
        setIsUpdatingStatus(true)
        try {
            await apiFetch(`/tasks/${task.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                    status: 'done',
                    awarded_points: effectiveAccScore,
                }),
            })
            showNotice(`Tugas disetujui (Grade ${effectiveAccGrade}, +${effectiveAccScore} Poin) dan masuk ke portofolio.`)
            fetchTask()
            fetchComments()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal menyetujui tugas'), 'error')
        } finally {
            setIsUpdatingStatus(false)
        }
    }

    const handleRequestRevision = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!revisionNote.trim() && !revScreenshot) {
            showNotice('Tulis catatan revisi atau lampirkan screenshot terlebih dahulu.', 'error')
            return
        }
        setIsUpdatingStatus(true)
        try {
            await apiFetch(`/tasks/${task.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                    status: 'in_progress',
                    revision_note: revisionNote.trim() || 'Mohon periksa screenshot revisi terlampir.',
                    revision_image_url: revScreenshot?.url || undefined,
                    revision_storage_path: revScreenshot?.storagePath || undefined,
                }),
            })
            setRevisionNote('')
            setRevScreenshot(null)
            setShowRevisionForm(false)
            showNotice('Permintaan revisi dikirim ke pelaksana.')
            fetchTask()
            fetchComments()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal mengirim permintaan revisi'), 'error')
        } finally {
            setIsUpdatingStatus(false)
        }
    }

    const handleSendComment = async (e?: React.FormEvent) => {
        e?.preventDefault()
        if (!commentBody.trim() && !chatScreenshot) return
        setIsSendingComment(true)
        try {
            const rawText = commentBody.trim() || 'Melampirkan screenshot.'
            const finalBody = replyTarget
                ? `> ${replyTarget.author_name}: ${replyTarget.body.replace(/\s+/g, ' ').slice(0, 90)}\n\n${rawText}`
                : rawText
            await apiFetch(`/tasks/${task.id}/comments`, {
                method: 'POST',
                body: JSON.stringify({
                    body: finalBody,
                    comment_type: 'comment',
                    attachment_url: chatScreenshot?.url || undefined,
                    attachment_storage_path: chatScreenshot?.storagePath || undefined,
                    attachment_name: chatScreenshot ? 'Screenshot diskusi' : undefined,
                }),
            })
            setCommentBody('')
            setReplyTarget(null)
            setChatScreenshot(null)
            fetchComments()
        } catch (err) {
            showNotice(getApiErrorMessage(err, 'Gagal mengirim pesan'), 'error')
        } finally {
            setIsSendingComment(false)
        }
    }

    return (
        <div className={`flex flex-col gap-3 ${mobilePane === 'chat' ? 'h-[calc(100dvh-7.5rem)] min-h-[420px]' : ''} lg:h-[calc(100dvh-7.5rem)]`}>
            {notice && (
                <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] sm:w-auto max-w-md flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-xl border text-xs sm:text-sm font-bold ${
                    notice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}>
                    {notice.type === 'success' ? <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" /> : <AlertCircle size={16} className="shrink-0" aria-hidden="true" />}
                    <span className="break-words">{notice.message}</span>
                </div>
            )}

            {/* Top Workspace Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200/90 px-4 py-3 shadow-xs shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                    <Link
                        href="/dashboard/tasks"
                        aria-label="Kembali ke Papan Tugas"
                        className="h-10 w-10 shrink-0 rounded-xl border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:text-brand-600 flex items-center justify-center text-slate-600 transition-colors"
                    >
                        <ArrowLeft size={18} aria-hidden="true" />
                    </Link>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="outline" className="text-xs">{task.divisi?.nama || 'General'}</Badge>
                            {isRevisionPending ? (
                                <Badge className="bg-orange-100 text-orange-800 border border-orange-200 text-xs font-bold">Perlu Revisi</Badge>
                            ) : (
                                <Badge className={`text-xs ${STATUS_STYLE[task.status] || 'bg-slate-100 text-slate-600'}`}>
                                    {STATUS_LABEL[task.status] || task.status}
                                </Badge>
                            )}
                            <Badge className="bg-brand-50 text-brand-700 border border-brand-200 text-xs">
                                +{displayedPoints} Poin
                            </Badge>
                            {displayedGrade && (
                                <Badge className={`text-xs font-extrabold border ${getGradeBadgeClass(displayedGrade)}`}>
                                    Grade {displayedGrade}
                                </Badge>
                            )}
                            {Number(task.evidence_version || 0) > 0 && (
                                <Badge variant="outline" className="text-xs font-mono">v{task.evidence_version}</Badge>
                            )}
                        </div>
                        <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate mt-1">{task.judul}</h1>
                    </div>
                </div>

                {/* Mobile Pane Switcher */}
                <div className="flex lg:hidden w-full p-1 rounded-xl bg-slate-100 gap-1" role="tablist" aria-label="Tampilan ruang tugas">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mobilePane === 'chat'}
                        onClick={() => setMobilePane('chat')}
                        className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                            mobilePane === 'chat' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600'
                        }`}
                    >
                        <MessageSquare size={14} aria-hidden="true" /> Chat ({comments.length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mobilePane === 'work'}
                        onClick={() => setMobilePane('work')}
                        className={`flex-1 min-h-[40px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                            mobilePane === 'work' ? 'bg-white text-brand-700 shadow-xs' : 'text-slate-600'
                        }`}
                    >
                        <FileText size={14} aria-hidden="true" /> Karya &amp; Review
                    </button>
                </div>
            </div>

            {/* Split Workspace: Left = Karya & Review, Right = WA-style Chat */}
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* LEFT PANEL: Karya, Review & Detail */}
                <section
                    className={`${mobilePane === 'work' ? 'flex' : 'hidden'} lg:flex lg:col-span-7 flex-col gap-4 lg:overflow-y-auto lg:pr-1 custom-scrollbar`}
                >
                    {/* Schedule Lock Banner (#4) */}
                    {isFutureSchedule && task.scheduled_at && (
                        <div className="rounded-2xl bg-indigo-50 border border-indigo-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-3">
                                <div className="h-10 w-10 shrink-0 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center">
                                    <Lock size={18} aria-hidden="true" />
                                </div>
                                <div>
                                    <p className="text-sm font-bold text-indigo-900">
                                        Tugas Terjadwal (Dibuka {daysUntilStart} hari lagi)
                                    </p>
                                    <p className="text-xs text-indigo-700 mt-0.5">
                                        Baru dapat dikerjakan mulai{' '}
                                        <strong>{format(new Date(task.scheduled_at), 'dd MMMM yyyy', { locale: localeId })}</strong>.
                                    </p>
                                </div>
                            </div>
                            {isLeader && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    isLoading={isUnlockingSchedule}
                                    onClick={handleUnlockSchedule}
                                    className="bg-white border-indigo-300 text-indigo-800 hover:bg-indigo-100 rounded-xl gap-1.5 shrink-0"
                                >
                                    <Unlock size={14} aria-hidden="true" /> Buka Jadwal Sekarang
                                </Button>
                            )}
                        </div>
                    )}

                    {/* Self-Review Guard Info Banner for Ketua Divisi */}
                    {isLeader && isSelfAssigned && task.status === 'review' && (
                        <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-4 flex items-start gap-3">
                            <div className="h-9 w-9 shrink-0 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                                <Lock size={16} aria-hidden="true" />
                            </div>
                            <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Menunggu Verifikasi Admin</p>
                                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                                    Ketua divisi tidak dapat menyetujui (ACC) atau mengubah penilaian tugas milik sendiri. Tunggu verifikasi dari Admin.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Quick Review / ACC Action Bar */}
                    {canReview && task.status === 'review' && (
                        <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-sm font-bold text-amber-900 dark:text-amber-200">Keputusan Review &amp; Penilaian (1-100)</p>
                                    <p className="text-xs text-amber-800 dark:text-amber-300/90">
                                        Sesuaikan skor akhir (otomatis menentukan Grade A-E) lalu klik ACC, atau minta revisi.
                                    </p>
                                </div>
                                <span className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border ${getGradeBadgeClass(effectiveAccGrade)}`}>
                                    Grade {effectiveAccGrade} ({effectiveAccScore}/100)
                                </span>
                            </div>

                            <div className="grid grid-cols-5 gap-1.5">
                                {GRADE_BANDS.map((b) => (
                                    <button
                                        key={b.grade}
                                        type="button"
                                        onClick={() => setAccScoreOverride(b.defaultScore)}
                                        className={`py-1.5 px-1 rounded-xl text-center border text-xs font-bold transition-colors cursor-pointer ${
                                            effectiveAccGrade === b.grade
                                                ? 'bg-emerald-600 text-white border-emerald-600'
                                                : 'bg-white dark:bg-slate-900 border-amber-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                                        }`}
                                    >
                                        <span className="block font-extrabold">{b.grade}</span>
                                        <span className="block text-[10px] opacity-80">{b.min}-{b.max}</span>
                                    </button>
                                ))}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2.5">
                                <label className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                                    Skor Akhir:
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={effectiveAccScore}
                                        onChange={(e) => setAccScoreOverride(clampTaskPoints(parseInt(e.target.value, 10), defaultAccScore))}
                                        className="w-20 h-10 rounded-xl border border-amber-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-sm font-bold text-slate-900 dark:text-slate-100 text-center"
                                    />
                                </label>
                                <div className="flex flex-wrap gap-2">
                                    <Button
                                        type="button"
                                        onClick={handleApprove}
                                        isLoading={isUpdatingStatus}
                                        className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl gap-1.5 h-10"
                                    >
                                        <CheckCircle2 size={15} aria-hidden="true" /> Setujui (ACC · Grade {effectiveAccGrade})
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={() => setShowRevisionForm((v) => !v)}
                                        className="bg-white dark:bg-slate-900 border-amber-300 text-amber-900 dark:text-amber-200 hover:bg-amber-100 rounded-xl gap-1.5 h-10"
                                    >
                                        <RotateCcw size={15} aria-hidden="true" /> Minta Revisi
                                    </Button>
                                </div>
                            </div>

                            {showRevisionForm && (
                                <form onSubmit={handleRequestRevision} className="pt-3 border-t border-amber-200/70 space-y-3">
                                    <textarea
                                        rows={3}
                                        placeholder="Tulis catatan revisi atau tempel screenshot (Ctrl+V) di sini..."
                                        value={revisionNote}
                                        onChange={(e) => setRevisionNote(e.target.value)}
                                        onPaste={(e) => handlePasteScreenshot(e, 'revision')}
                                        className="w-full rounded-xl border border-amber-200 bg-white p-3 text-[16px] sm:text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                    />
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <input
                                                ref={revFileInputRef}
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0]
                                                    if (f) void uploadScreenshotFile(f, 'revision')
                                                    e.target.value = ''
                                                }}
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                disabled={isUploadingRevImg}
                                                onClick={() => revFileInputRef.current?.click()}
                                                className="bg-white border-amber-300 text-amber-800 rounded-xl gap-1.5 text-xs"
                                            >
                                                {isUploadingRevImg ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <ImagePlus size={14} aria-hidden="true" />}
                                                {isUploadingRevImg ? 'Mengompres...' : 'Lampirkan Screenshot'}
                                            </Button>
                                            {revScreenshot && (
                                                <div className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-white p-1 pr-2">
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img src={revScreenshot.url} alt="Screenshot revisi" className="h-8 w-10 rounded-lg object-cover" />
                                                    <span className="text-xs font-semibold text-slate-700">Siap</span>
                                                    <button type="button" onClick={() => setRevScreenshot(null)} aria-label="Hapus screenshot revisi" className="text-slate-400 hover:text-rose-600">
                                                        <X size={14} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                        <Button type="submit" isLoading={isUpdatingStatus} disabled={isUploadingRevImg} className="bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs">
                                            Kirim Revisi
                                        </Button>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}

                    {/* Member Action Bar: Start or Submit Work */}
                    {canStartTask && !isFutureSchedule && (
                        <div className="rounded-2xl bg-brand-50/70 border border-brand-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <p className="text-sm font-bold text-brand-900">
                                    {task.assigned_to ? 'Mulai Kerjakan Tugas' : 'Tugas Terbuka Divisi'}
                                </p>
                                <p className="text-xs text-slate-600 mt-0.5">
                                    Klik tombol ini untuk mengubah status ke Dikerjakan dan mulai mengumpulkan hasil.
                                </p>
                            </div>
                            <Button type="button" onClick={handleStartTask} isLoading={isUpdatingStatus} className="rounded-xl gap-1.5 shrink-0">
                                <PlayCircle size={16} aria-hidden="true" /> {task.assigned_to ? 'Mulai Kerjakan' : 'Ambil & Kerjakan'}
                            </Button>
                        </div>
                    )}

                    {canSubmitWork && !isFutureSchedule && (
                        <div className="rounded-2xl bg-brand-50/60 border border-brand-200 p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <p className="text-sm font-bold text-brand-900">
                                        {Number(task.evidence_version || 0) > 0
                                            ? `Kirim Revisi (Versi #${Number(task.evidence_version) + 1})`
                                            : 'Kirim Hasil Tugas (Versi #1)'}
                                    </p>
                                    <p className="text-xs text-slate-600">Pilih file dari Google Drive atau tempel tautannya.</p>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => setShowSubmitForm((v) => !v)}
                                    className="rounded-xl"
                                >
                                    {showSubmitForm ? 'Tutup Form' : 'Kirim / Perbarui Hasil'}
                                </Button>
                            </div>

                            {showSubmitForm && (
                                <form onSubmit={handleSubmitWork} className="space-y-3 pt-2 border-t border-brand-200/70">
                                    <div className="flex justify-end">
                                        <Button type="button" size="sm" variant="outline" onClick={() => setIsDrivePickerOpen(true)} className="bg-white rounded-xl gap-1.5 text-xs">
                                            <FolderOpen size={14} aria-hidden="true" /> Pilih dari Google Drive
                                        </Button>
                                    </div>
                                    <Input
                                        label="Link File Google Drive"
                                        placeholder="https://drive.google.com/file/d/..."
                                        value={revUrl}
                                        onChange={(e) => setRevUrl(e.target.value)}
                                    />
                                    {revFileName && <p className="text-xs font-semibold text-emerald-700">File terpilih: {revFileName}</p>}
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
                                            <input type="checkbox" checked={revPortfolio} onChange={(e) => setRevPortfolio(e.target.checked)} className="h-4 w-4 accent-brand-600" />
                                            <span className="text-xs font-semibold text-slate-700">Tampilkan di Portofolio Publik</span>
                                        </label>
                                    </div>
                                    <textarea
                                        rows={2}
                                        placeholder="Catatan penyerahan atau perubahan yang sudah dilakukan..."
                                        value={revNote}
                                        onChange={(e) => setRevNote(e.target.value)}
                                        className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-[16px] sm:text-xs text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                    />
                                    <div className="flex justify-end">
                                        <Button type="submit" isLoading={isSendingRevision} className="rounded-xl">
                                            Kirim untuk Review
                                        </Button>
                                    </div>
                                </form>
                            )}
                        </div>
                    )}

                    {/* Large Karya Preview */}
                    {task.evidence_url ? (
                        <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                    Pratinjau Hasil {Number(task.evidence_version || 0) > 0 ? `(Versi #${task.evidence_version})` : ''}
                                </p>
                                <div className="flex items-center gap-3">
                                    {downloadUrl && (
                                        <a href={downloadUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline">
                                            <Download size={13} aria-hidden="true" /> Unduh
                                        </a>
                                    )}
                                    {safeEvidenceHref && (
                                        <a href={safeEvidenceHref} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-bold text-brand-600 hover:underline">
                                            <ExternalLink size={13} aria-hidden="true" /> {isDrive ? 'Buka Drive' : 'Buka Tautan'}
                                        </a>
                                    )}
                                </div>
                            </div>

                            {driveEmbedUrl ? (
                                <DriveMediaPreview
                                    key={task.evidence_url || task.id}
                                    url={task.evidence_url}
                                    embedUrl={driveEmbedUrl}
                                    title={`Pratinjau ${task.judul}`}
                                    mediaType={task.evidence_type}
                                    ctaLabel="Buka Pratinjau Hasil"
                                />
                            ) : isDirectImg ? (
                                <button
                                    type="button"
                                    onClick={() => setLightboxUrl(task.evidence_url)}
                                    className="w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-50 max-h-[380px] flex items-center justify-center cursor-zoom-in"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={task.evidence_url} alt={`Hasil ${task.judul}`} className="max-h-[380px] w-auto object-contain" />
                                </button>
                            ) : null}

                            {task.evidence_note && (
                                <p className="text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">
                                    <strong className="text-slate-800">Catatan penyerahan:</strong> {task.evidence_note}
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-2xl bg-white border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                            Belum ada hasil karya yang dikirim untuk tugas ini.
                        </div>
                    )}

                    {/* Task Metadata & Description */}
                    <div className="rounded-2xl bg-white border border-slate-200/90 p-4 shadow-xs space-y-3">
                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1.5">
                                <User size={13} className="text-slate-400" aria-hidden="true" />
                                Pelaksana: <strong className="text-slate-800">{assigneeDisplay || 'Belum diambil'}</strong>
                            </span>
                            {task.scheduled_at && (
                                <span className="inline-flex items-center gap-1.5 text-indigo-700 font-medium">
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
                            {task.point_note && task.status === 'done' && (
                                <Badge variant="outline" className="text-xs text-emerald-700 border-emerald-200 bg-emerald-50">
                                    {task.point_note}
                                </Badge>
                            )}
                        </div>
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-sm text-slate-700 whitespace-pre-line">
                            {task.deskripsi || <span className="italic text-slate-400">Tidak ada deskripsi tambahan.</span>}
                        </div>
                    </div>
                </section>

                {/* RIGHT PANEL: Full-Height WhatsApp-Style Chat */}
                <section
                    className={`${mobilePane === 'chat' ? 'flex' : 'hidden'} lg:flex lg:col-span-5 flex-col rounded-2xl border border-slate-200/90 bg-white shadow-xs overflow-hidden h-full min-h-0`}
                >
                    {/* WA-Style Chat Header */}
                    <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-100 bg-white shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            <UserAvatar src={chatPartnerAvatar} name={chatPartnerName} size="md" />
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900 truncate leading-tight">{chatPartnerName}</p>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 mt-0.5">
                                    <span className="truncate">{chatPartnerRole}</span>
                                    {chatPartnerId && (
                                        <>
                                            <span aria-hidden="true" className="text-slate-300">·</span>
                                            <PresenceBadge userId={chatPartnerId} lastSeenAt={chatPartnerLastSeen} compact />
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            aria-label="Muat ulang chat"
                            onClick={() => { fetchComments(); fetchTask() }}
                            className="h-10 w-10 rounded-xl border border-slate-200 text-slate-500 hover:text-brand-600 hover:bg-slate-50 inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                            <RefreshCw size={16} aria-hidden="true" />
                        </button>
                    </div>

                    {/* WA-Style Messages Stream */}
                    <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-2.5 bg-slate-50/80 dark:bg-slate-950/50 custom-scrollbar">
                        {isCommentsLoading ? (
                            <div className="h-full flex items-center justify-center text-xs text-slate-400 gap-2">
                                <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Memuat percakapan...
                            </div>
                        ) : comments.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-center px-6 gap-2 text-slate-400">
                                <MessageSquare size={28} className="opacity-40" aria-hidden="true" />
                                <p className="text-xs font-semibold text-slate-500">Belum ada pesan di ruang tugas ini.</p>
                                <p className="text-xs text-slate-400">Mulai diskusi atau kirim screenshot (Ctrl+V) langsung dari bawah.</p>
                            </div>
                        ) : (
                            comments.map((c, idx) => {
                                const msgDate = new Date(c.created_at)
                                const prevDate = idx > 0 ? new Date(comments[idx - 1].created_at) : null
                                const showDayPill = !prevDate || !isSameDay(msgDate, prevDate)
                                const badge = COMMENT_TYPE_BADGE[c.comment_type]
                                const isMine = Boolean(user?.id && c.author_id === user.id)
                                const isBlueBubble = isMine && c.comment_type !== 'revision' && c.comment_type !== 'approval'
                                const { quote, text } = parseQuotedBody(c.body)
                                const isImageAttachment = Boolean(
                                    c.attachment_url && (c.attachment_storage_path || isDirectImageUrl(c.attachment_url))
                                )

                                return (
                                    <div key={c.id} className="space-y-2.5">
                                        {showDayPill && (
                                            <div className="flex justify-center my-2">
                                                <span className="px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 text-[11px] font-semibold text-slate-500 shadow-2xs">
                                                    {formatDayLabel(msgDate)}
                                                </span>
                                            </div>
                                        )}

                                        <div className={`group flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                                            {!isMine && (
                                                <UserAvatar src={c.author?.avatar_url} name={c.author_name} size="xs" />
                                            )}

                                            {isMine && (
                                                <button
                                                    type="button"
                                                    aria-label="Balas pesan ini"
                                                    onClick={() => setReplyTarget(c)}
                                                    className="opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 h-9 w-9 sm:h-7 sm:w-7 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-brand-600 inline-flex items-center justify-center transition-opacity shrink-0 cursor-pointer"
                                                    title="Balas pesan"
                                                >
                                                    <Reply size={14} aria-hidden="true" />
                                                </button>
                                            )}

                                            <div
                                                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 shadow-2xs space-y-1.5 border ${
                                                    c.comment_type === 'revision'
                                                        ? 'bg-amber-50 border-amber-200 text-slate-800 rounded-bl-sm'
                                                        : c.comment_type === 'approval'
                                                            ? 'bg-emerald-50 border-emerald-200 text-slate-800 rounded-bl-sm'
                                                            : isMine
                                                                ? 'bg-brand-600 border-brand-600 text-white rounded-br-sm'
                                                                : 'bg-white border-slate-200/80 text-slate-800 rounded-bl-sm'
                                                }`}
                                            >
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {!isMine && (
                                                        <span className="text-xs font-bold text-slate-900">{c.author_name}</span>
                                                    )}
                                                    {badge && (
                                                        <Badge className={`text-[11px] border ${badge.className}`}>{badge.label}</Badge>
                                                    )}
                                                    {c.attachment_version && (
                                                        <Badge variant="outline" className="text-[11px] font-mono bg-white text-slate-700">
                                                            v{c.attachment_version}
                                                        </Badge>
                                                    )}
                                                </div>

                                                {quote && (
                                                    <div className={`rounded-lg px-2.5 py-1.5 text-[11px] border-l-2 ${
                                                        isBlueBubble
                                                            ? 'bg-white/15 border-white/70 text-brand-50'
                                                            : 'bg-slate-100 border-brand-500 text-slate-600'
                                                    }`}>
                                                        {quote}
                                                    </div>
                                                )}

                                                <p className={`text-sm whitespace-pre-line leading-relaxed break-words ${isBlueBubble ? 'text-white' : 'text-slate-800'}`}>
                                                    {text}
                                                </p>

                                                {c.attachment_archived ? (
                                                    <p className={`text-[11px] italic ${isBlueBubble ? 'text-brand-100' : 'text-slate-400'}`}>
                                                        {c.attachment_version
                                                            ? `Draf versi #${c.attachment_version} telah digantikan versi final.`
                                                            : 'Screenshot revisi telah dibersihkan otomatis setelah 14 hari.'}
                                                    </p>
                                                ) : c.attachment_url ? (
                                                    isImageAttachment ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setLightboxUrl(c.attachment_url)}
                                                            className="block overflow-hidden rounded-xl border border-black/10 bg-white mt-1 cursor-zoom-in"
                                                        >
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={c.attachment_url}
                                                                alt={c.attachment_name || 'Screenshot revisi'}
                                                                loading="lazy"
                                                                decoding="async"
                                                                className="max-h-52 w-full object-contain"
                                                            />
                                                        </button>
                                                    ) : safeExternalUrl(c.attachment_url) ? (
                                                        <a
                                                            href={safeExternalUrl(c.attachment_url)!}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className={`inline-flex items-center gap-1 text-xs font-semibold hover:underline ${isBlueBubble ? 'text-white underline' : 'text-brand-600'}`}
                                                        >
                                                            <ExternalLink size={12} aria-hidden="true" />
                                                            Lihat lampiran{c.attachment_name ? `: ${c.attachment_name}` : ''}
                                                        </a>
                                                    ) : null
                                                ) : null}

                                                <div className={`flex items-center justify-end gap-1 text-[10px] ${isBlueBubble ? 'text-brand-100' : 'text-slate-400'}`}>
                                                    <span>{format(msgDate, 'HH:mm')}</span>
                                                    {isMine && <CheckCheck size={12} aria-hidden="true" />}
                                                </div>
                                            </div>

                                            {!isMine && (
                                                <button
                                                    type="button"
                                                    aria-label="Balas pesan ini"
                                                    onClick={() => setReplyTarget(c)}
                                                    className="opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 h-9 w-9 sm:h-7 sm:w-7 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-brand-600 inline-flex items-center justify-center transition-opacity shrink-0 cursor-pointer"
                                                    title="Balas pesan"
                                                >
                                                    <Reply size={14} aria-hidden="true" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                )
                            })
                        )}
                        <div ref={chatEndRef} />
                    </div>

                    {/* Sticky Bottom Composer */}
                    <div className="p-3 border-t border-slate-100 bg-white space-y-2 shrink-0">
                        {replyTarget && (
                            <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border-l-4 border-brand-500 px-3 py-1.5 text-xs">
                                <div className="min-w-0">
                                    <p className="font-bold text-brand-700 truncate">Membalas {replyTarget.author_name}</p>
                                    <p className="text-slate-500 truncate">{replyTarget.body}</p>
                                </div>
                                <button type="button" onClick={() => setReplyTarget(null)} aria-label="Batalkan balasan" className="text-slate-400 hover:text-rose-600 p-1">
                                    <X size={14} aria-hidden="true" />
                                </button>
                            </div>
                        )}

                        {chatScreenshot && (
                            <div className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50/50 p-1.5 pr-2.5">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={chatScreenshot.url} alt="Pratinjau lampiran chat" className="h-9 w-12 rounded-lg object-cover border border-slate-200" />
                                <span className="text-xs font-semibold text-brand-900">Screenshot siap</span>
                                <button type="button" aria-label="Hapus lampiran" onClick={() => setChatScreenshot(null)} className="text-slate-400 hover:text-rose-600 p-1">
                                    <X size={14} aria-hidden="true" />
                                </button>
                            </div>
                        )}

                        {!commentBody && !chatScreenshot && (
                            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                {QUICK_REPLIES.map((qr) => (
                                    <button
                                        key={qr}
                                        type="button"
                                        onClick={() => setCommentBody(qr)}
                                        className="shrink-0 px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 hover:bg-brand-50 hover:border-brand-200 hover:text-brand-700 text-[11px] font-medium text-slate-600 transition-colors"
                                    >
                                        {qr}
                                    </button>
                                ))}
                            </div>
                        )}

                        <form onSubmit={handleSendComment} className="flex items-end gap-2">
                            <input
                                ref={chatFileInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                    const f = e.target.files?.[0]
                                    if (f) void uploadScreenshotFile(f, 'chat')
                                    e.target.value = ''
                                }}
                            />
                            <button
                                type="button"
                                aria-label="Lampirkan gambar di chat"
                                title="Lampirkan screenshot (atau tekan Ctrl+V)"
                                disabled={isUploadingChatImg}
                                onClick={() => chatFileInputRef.current?.click()}
                                className="h-11 w-11 shrink-0 inline-flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:text-brand-600 hover:bg-brand-50 transition-colors"
                            >
                                {isUploadingChatImg ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <ImagePlus size={17} aria-hidden="true" />}
                            </button>
                            <textarea
                                ref={chatTextareaRef}
                                rows={1}
                                aria-label="Tulis pesan chat tugas"
                                placeholder="Tulis pesan..."
                                value={commentBody}
                                onChange={(e) => setCommentBody(e.target.value)}
                                onPaste={(e) => handlePasteScreenshot(e, 'chat')}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                        e.preventDefault()
                                        void handleSendComment()
                                    }
                                }}
                                className="flex-1 min-w-0 h-[44px] min-h-[44px] max-h-28 resize-none overflow-hidden px-3.5 py-2.5 leading-snug rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-[16px] sm:text-sm focus-visible:bg-white dark:focus-visible:bg-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                            />
                            <Button
                                type="submit"
                                isLoading={isSendingComment}
                                disabled={(!commentBody.trim() && !chatScreenshot) || isUploadingChatImg}
                                aria-label="Kirim pesan"
                                className="h-11 w-11 p-0 rounded-xl bg-brand-600 hover:bg-brand-700 text-white shrink-0"
                            >
                                <Send size={16} aria-hidden="true" />
                            </Button>
                        </form>
                    </div>
                </section>
            </div>

            <DriveFilePickerModal
                isOpen={isDrivePickerOpen}
                onClose={() => setIsDrivePickerOpen(false)}
                onSelect={handlePickDriveFile}
            />

            {lightboxUrl && (
                <div
                    className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
                    onClick={() => setLightboxUrl(null)}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Pratinjau gambar penuh"
                >
                    <button
                        type="button"
                        aria-label="Tutup pratinjau gambar"
                        onClick={() => setLightboxUrl(null)}
                        className="absolute top-4 right-4 h-11 w-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
                    >
                        <X size={22} aria-hidden="true" />
                    </button>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={lightboxUrl}
                        alt="Pratinjau penuh"
                        onClick={(e) => e.stopPropagation()}
                        className="max-h-[88dvh] max-w-[94vw] rounded-xl object-contain shadow-2xl"
                    />
                </div>
            )}
        </div>
    )
}
