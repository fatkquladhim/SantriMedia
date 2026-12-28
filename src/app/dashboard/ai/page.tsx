'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
    AlertCircle, ArrowLeft, ArrowUp, Check, CheckCircle2, ChevronDown, Clock, Copy,
    FileText, History, KeyRound, Layers, Loader2, Paperclip, Settings2, ShieldCheck,
    SquarePen, Trash2, X, XCircle,
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    type AiAttachmentItem,
    type AiClientConfig,
    type AiCombo,
    type AiConversationSummary,
    type AiMessageRecord,
    type AiPendingAction,
    type AiProviderConnection,
    type AiUsedProviderMeta,
    buildAiRequestHeaders,
    loadAiClientConfig,
} from '@/lib/aiConfig'
import { KangAhmadMascot } from '@/components/onboarding/KangAhmadMascot'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { safeExternalUrl } from '@/lib/safeUrl'
import { cn } from '@/lib/utils'
import type { ApiDataResponse } from '@/types/api'

interface AiCapabilities {
    role_label: string
    server_key_configured: boolean
    connected_providers_count?: number
    combos_count?: number
    retention_days?: number
    scope_summary: string
    quick_prompts: { label: string; prompt: string }[]
}

interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    attachments?: AiAttachmentItem[]
    usedProvider?: AiUsedProviderMeta | null
    fallbackCount?: number
    pendingActionIds?: string[]
}

interface ConversationDetailResponse extends AiConversationSummary {
    messages: AiMessageRecord[]
    actions: AiPendingAction[]
}

interface ChatApiResponse {
    conversation: AiConversationSummary
    reply: string
    role_label: string
    used_provider?: AiUsedProviderMeta | null
    fallback_attempts?: { label: string; model: string; status: number; error: string }[]
    pending_actions?: AiPendingAction[]
}

interface ModelRouteChoice {
    key: string
    group: 'auto' | 'combo' | 'model'
    label: string
    sublabel: string
    comboId?: string
    providerConnectionId?: string
    modelOverride?: string
}

const ACCEPTED_AI_FILES = 'image/png,image/jpeg,image/webp,image/gif,.pdf,.txt,.md,.csv,.json,.docx,.xlsx'
const MAX_AI_ATTACHMENTS = 3

function formatDaysLeft(expiresAt: string, nowMs: number): string {
    const diffMs = Date.parse(expiresAt) - nowMs
    const days = Math.min(30, Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000))))
    return `Sisa ${days} hr`
}

function renderInlineBold(text: string): React.ReactNode {
    const parts = text.split(/(\*\*[^*\n]+\*\*)/g)
    return parts.map((part, idx) =>
        part.startsWith('**') && part.endsWith('**') && part.length > 4
            ? <strong key={idx} className="font-semibold text-slate-900 dark:text-white">{part.slice(2, -2)}</strong>
            : part
    )
}

function formatModelDisplayName(model?: string | null): string {
    const raw = String(model || '').trim()
    if (!raw) return ''
    const tail = raw.split('/').pop() || raw
    if (tail.toLowerCase() === 'free' || tail.toLowerCase() === 'auto') {
        return raw
    }
    return tail
}

function formatFileSizeKb(bytes: number): string {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

const ACTION_LABELS: Record<string, string> = {
    update_my_task_status: 'Perbarui Status Tugas',
    create_izin_malam: 'Ajukan Izin Malam',
    request_peminjaman_alat: 'Ajukan Peminjaman Alat',
    update_my_profile: 'Perbarui Profil',
    create_task: 'Buat & Delegasikan Tugas',
    review_task: 'Review / ACC Tugas',
    create_agenda: 'Tambah Agenda Kalender',
    delete_agenda: 'Hapus Agenda Kalender',
    process_izin_malam: 'Proses Izin Malam',
    process_peminjaman_alat: 'Proses Peminjaman Alat',
    update_alat_kondisi: 'Ubah Kondisi Alat',
    update_sosmed_publication: 'Perbarui Publikasi Sosmed',
}

export default function AiAssistantPage() {
    const { user } = useAuthStore()
    const [cfg, setCfg] = useState<AiClientConfig>(() => loadAiClientConfig())
    const [renderNowMs] = useState<number>(() => Date.now())
    const msgSeqRef = useRef(0)
    const nextLocalId = (prefix: string) => {
        msgSeqRef.current += 1
        return `${prefix}-${msgSeqRef.current}`
    }

    const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [actionsById, setActionsById] = useState<Record<string, AiPendingAction>>({})
    const [busyActionId, setBusyActionId] = useState<string | null>(null)
    const [loadingConvId, setLoadingConvId] = useState<string | null>(null)

    const [input, setInput] = useState('')
    const [pendingAttachments, setPendingAttachments] = useState<AiAttachmentItem[]>([])
    const [isUploadingFile, setIsUploadingFile] = useState(false)
    const [isSending, setIsSending] = useState(false)
    const [sendingLabel, setSendingLabel] = useState('Kang Ahmad sedang menyiapkan jawaban...')
    const [chatError, setChatError] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)

    // Multi-model route picker (ditempatkan di bar bawah composer)
    const [selectedRouteKey, setSelectedRouteKey] = useState<string>('auto')
    const [isModelPickerOpen, setIsModelPickerOpen] = useState(false)

    // History Drawer / Panel
    const [isHistoryOpen, setIsHistoryOpen] = useState(false)
    const [isConfirmClearAll, setIsConfirmClearAll] = useState(false)

    const chatBottomRef = useRef<HTMLDivElement>(null)
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)

    const { data: capRes, isLoading: loadingCaps } = useApi<ApiDataResponse<AiCapabilities>>('/ai/capabilities', { immediate: !!user })
    const { data: providersRes } = useApi<ApiDataResponse<AiProviderConnection[]>>('/ai/providers', { immediate: !!user })
    const { data: combosRes } = useApi<ApiDataResponse<AiCombo[]>>('/ai/combos', { immediate: !!user })
    const { data: convsRes, isLoading: loadingConvs, fetchData: reloadConversations } = useApi<ApiDataResponse<AiConversationSummary[]>>(
        '/ai/conversations?limit=30',
        { immediate: !!user }
    )

    const caps = capRes?.data
    const providers = useMemo(() => (providersRes?.data || []).filter((p) => p.is_enabled), [providersRes?.data])
    const combos = useMemo(() => combosRes?.data || [], [combosRes?.data])
    const conversations = convsRes?.data || []

    const routeChoices = useMemo<ModelRouteChoice[]>(() => {
        const defaultCombo = combos.find((c) => c.is_default)
        const list: ModelRouteChoice[] = [
            {
                key: 'auto',
                group: 'auto',
                label: defaultCombo
                    ? `Otomatis (${defaultCombo.name})`
                    : providers.length > 0
                        ? `Otomatis (${providers.length} Provider)`
                        : caps?.server_key_configured
                            ? 'Server Default'
                            : 'Pilih Model',
                sublabel: defaultCombo
                    ? `Fallback ${defaultCombo.steps.length} langkah`
                    : 'Prioritas otomatis & failover limit',
            },
        ]

        for (const c of combos) {
            list.push({
                key: `combo:${c.id}`,
                group: 'combo',
                label: c.name,
                sublabel: `Combo · ${c.steps.length} langkah fallback`,
                comboId: c.id,
            })
        }

        for (const p of providers) {
            const models = p.selected_models?.length > 0 ? p.selected_models : [p.default_model]
            for (const m of models) {
                list.push({
                    key: `model:${p.id}::${m}`,
                    group: 'model',
                    label: formatModelDisplayName(m),
                    sublabel: `${p.label} · ${m}`,
                    providerConnectionId: p.id,
                    modelOverride: m,
                })
            }
        }

        return list
    }, [combos, providers, caps?.server_key_configured])

    const activeRoute = routeChoices.find((r) => r.key === selectedRouteKey) || routeChoices[0]

    useEffect(() => {
        const refreshCfg = () => setCfg(loadAiClientConfig())
        refreshCfg()
        window.addEventListener('focus', refreshCfg)
        return () => window.removeEventListener('focus', refreshCfg)
    }, [])

    useEffect(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, isSending])

    useEffect(() => {
        const el = textareaRef.current
        if (!el) return
        el.style.height = 'auto'
        if (!input) {
            el.style.overflowY = 'hidden'
            return
        }
        const nextHeight = Math.min(el.scrollHeight, 144)
        el.style.height = `${nextHeight}px`
        el.style.overflowY = el.scrollHeight > 144 ? 'auto' : 'hidden'
    }, [input])

    useEffect(() => {
        if (!isHistoryOpen) return
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsHistoryOpen(false)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
    }, [isHistoryOpen])

    const getRoutePayload = useCallback(() => {
        if (activeRoute?.comboId) return { combo_id: activeRoute.comboId }
        if (activeRoute?.providerConnectionId) {
            return {
                provider_connection_id: activeRoute.providerConnectionId,
                model_override: activeRoute.modelOverride,
            }
        }
        return {}
    }, [activeRoute])

    const uploadAttachmentFile = async (file: File) => {
        if (pendingAttachments.length >= MAX_AI_ATTACHMENTS) {
            setChatError(`Maksimal ${MAX_AI_ATTACHMENTS} file lampiran per pesan.`)
            return
        }
        if (file.size > 5 * 1024 * 1024) {
            setChatError('Ukuran file maksimal 5 MB.')
            return
        }
        setChatError(null)
        setIsUploadingFile(true)
        try {
            const formData = new FormData()
            formData.append('file', file)
            const res = await apiFetch<ApiDataResponse<AiAttachmentItem>>('/ai/attachments', {
                method: 'POST',
                body: formData,
            })
            if (res.data) {
                setPendingAttachments((prev) => [...prev, res.data])
            }
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal mengunggah file lampiran.'))
        } finally {
            setIsUploadingFile(false)
        }
    }

    const handleRemovePendingAttachment = async (attId: string) => {
        setPendingAttachments((prev) => prev.filter((a) => a.id !== attId))
        try {
            await apiFetch(`/ai/attachments/${attId}`, { method: 'DELETE' })
        } catch {
            // Abaikan bila sudah terhapus; tetap bersih di UI
        }
    }

    const handlePasteFile = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
        const items = e.clipboardData?.items
        if (!items) return
        for (const item of Array.from(items)) {
            if (item.kind === 'file') {
                const file = item.getAsFile()
                if (file) {
                    e.preventDefault()
                    void uploadAttachmentFile(file)
                    return
                }
            }
        }
    }

    const openConversation = async (convId: string) => {
        setLoadingConvId(convId)
        setChatError(null)
        try {
            const res = await apiFetch<ApiDataResponse<ConversationDetailResponse>>(`/ai/conversations/${convId}`)
            const detail = res.data
            const mappedActions: Record<string, AiPendingAction> = {}
            for (const act of detail.actions || []) {
                mappedActions[act.id] = act
            }
            setActionsById(mappedActions)
            setActiveConversationId(detail.id)
            setMessages(
                (detail.messages || [])
                    .filter((m) => m.role === 'user' || m.role === 'assistant')
                    .map((m) => ({
                        id: m.id,
                        role: m.role as 'user' | 'assistant',
                        content: m.content,
                        attachments: Array.isArray(m.metadata?.attachments) ? m.metadata.attachments : undefined,
                        usedProvider: m.metadata?.used_provider || null,
                        fallbackCount: Array.isArray(m.metadata?.fallback_attempts) ? m.metadata.fallback_attempts.length : 0,
                        pendingActionIds: Array.isArray(m.metadata?.pending_action_ids) ? m.metadata.pending_action_ids : [],
                    }))
            )
            setIsHistoryOpen(false)
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal membuka riwayat percakapan.'))
        } finally {
            setLoadingConvId(null)
        }
    }

    const startNewChat = () => {
        setActiveConversationId(null)
        setMessages([])
        setActionsById({})
        setPendingAttachments([])
        setChatError(null)
        setIsHistoryOpen(false)
    }

    const handleDeleteConversation = async (convId: string) => {
        try {
            await apiFetch(`/ai/conversations/${convId}`, { method: 'DELETE' })
            if (activeConversationId === convId) startNewChat()
            reloadConversations()
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal menghapus percakapan.'))
        }
    }

    const handleClearAllConversations = async () => {
        try {
            await apiFetch('/ai/conversations', { method: 'DELETE' })
            setIsConfirmClearAll(false)
            startNewChat()
            reloadConversations()
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal menghapus semua riwayat percakapan.'))
        }
    }

    if (!user) return null

    const hasSavedProviders = providers.length > 0 || (caps?.connected_providers_count || 0) > 0
    const isAiReady = Boolean(hasSavedProviders || cfg.apiKey.trim() || caps?.server_key_configured)
    const firstName = user.fullName?.split(' ')[0] || 'Sobat'

    const copyText = async (id: string, text: string) => {
        try {
            await navigator.clipboard.writeText(text)
            setCopiedId(id)
            window.setTimeout(() => setCopiedId(null), 1600)
        } catch {}
    }

    const sendMessage = async (textOverride?: string) => {
        const rawText = (textOverride ?? input).trim()
        const attachedSnapshot = textOverride ? [] : pendingAttachments
        if ((!rawText && attachedSnapshot.length === 0) || isSending || isUploadingFile) return

        const displayText = rawText || 'Tolong bantu analisis file yang saya lampirkan.'
        setChatError(null)
        const userMsg: ChatMessage = {
            id: nextLocalId('u'),
            role: 'user',
            content: displayText,
            attachments: attachedSnapshot.length > 0 ? attachedSnapshot : undefined,
        }
        const historyPayload = activeConversationId
            ? []
            : messages.slice(-6).map((m) => ({ role: m.role, content: m.content }))

        setMessages((prev) => [...prev, userMsg])
        if (!textOverride) {
            setInput('')
            setPendingAttachments([])
        }
        setSendingLabel(
            attachedSnapshot.length > 0
                ? 'Kang Ahmad sedang membaca lampiran & menyusun jawaban...'
                : 'Kang Ahmad sedang menyusun jawaban...'
        )
        setIsSending(true)

        try {
            const res = await apiFetch<ApiDataResponse<ChatApiResponse>>('/ai/chat', {
                method: 'POST',
                headers: buildAiRequestHeaders(cfg),
                body: JSON.stringify({
                    message: rawText,
                    attachment_ids: attachedSnapshot.map((a) => a.id),
                    history: historyPayload,
                    conversation_id: activeConversationId || undefined,
                    ...getRoutePayload(),
                }),
            })
            const data = res.data
            if (data?.conversation?.id) {
                setActiveConversationId(data.conversation.id)
                reloadConversations()
            }
            const newActions = data?.pending_actions || []
            if (newActions.length > 0) {
                setActionsById((prev) => {
                    const next = { ...prev }
                    for (const a of newActions) next[a.id] = a
                    return next
                })
            }

            setMessages((prev) => [
                ...prev,
                {
                    id: nextLocalId('a'),
                    role: 'assistant',
                    content: data?.reply || 'Maaf, belum ada jawaban dari Kang Ahmad.',
                    usedProvider: data?.used_provider || null,
                    fallbackCount: data?.fallback_attempts?.length || 0,
                    pendingActionIds: newActions.map((a) => a.id),
                },
            ])
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal menghubungi Kang Ahmad AI.'))
        } finally {
            setIsSending(false)
        }
    }

    const handleConfirmAction = async (actionId: string) => {
        setBusyActionId(actionId)
        setChatError(null)
        try {
            const res = await apiFetch<ApiDataResponse<AiPendingAction>>(`/ai/actions/${actionId}/confirm`, {
                method: 'POST',
            })
            const updated = res.data
            setActionsById((prev) => ({ ...prev, [actionId]: updated }))
            const resultMsg = String(updated?.result?.message || 'Perubahan data berhasil dijalankan.')
            setMessages((prev) => [
                ...prev,
                {
                    id: nextLocalId('act'),
                    role: 'assistant',
                    content: `Berhasil dijalankan: ${resultMsg}`,
                },
            ])
            reloadConversations()
        } catch (err) {
            const errMsg = getApiErrorMessage(err, 'Gagal mengeksekusi aksi.')
            setChatError(errMsg)
            setActionsById((prev) => {
                const cur = prev[actionId]
                if (!cur) return prev
                return { ...prev, [actionId]: { ...cur, status: 'failed', result: { error: errMsg } } }
            })
        } finally {
            setBusyActionId(null)
        }
    }

    const handleCancelAction = async (actionId: string) => {
        setBusyActionId(actionId)
        try {
            const res = await apiFetch<ApiDataResponse<AiPendingAction>>(`/ai/actions/${actionId}/cancel`, {
                method: 'POST',
            })
            setActionsById((prev) => ({ ...prev, [actionId]: res.data }))
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal membatalkan aksi.'))
        } finally {
            setBusyActionId(null)
        }
    }

    const renderActionCard = (action: AiPendingAction) => {
        const isPending = action.status === 'pending'
        const isExecuted = action.status === 'executed'
        const isBusy = busyActionId === action.id
        const argEntries = Object.entries(action.arguments || {}).filter(([, v]) => v !== null && v !== undefined && v !== '')

        return (
            <div
                key={action.id}
                className={cn(
                    'rounded-2xl border p-3.5 space-y-2.5',
                    isExecuted
                        ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20'
                        : isPending
                            ? 'border-brand-200 dark:border-brand-800/70 bg-brand-50/50 dark:bg-brand-950/25'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50'
                )}
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {ACTION_LABELS[action.tool_name] || action.tool_name}
                    </span>
                    {isExecuted && (
                        <Badge variant="success" className="text-[10px] gap-1">
                            <CheckCircle2 size={11} aria-hidden="true" /> Dijalankan
                        </Badge>
                    )}
                    {isPending && (
                        <Badge variant="info" className="text-[10px]">Menunggu Konfirmasi</Badge>
                    )}
                    {action.status === 'cancelled' && (
                        <Badge variant="outline" className="text-[10px]">Dibatalkan</Badge>
                    )}
                    {(action.status === 'failed' || action.status === 'expired') && (
                        <Badge variant="error" className="text-[10px]">
                            {action.status === 'expired' ? 'Kedaluwarsa' : 'Gagal'}
                        </Badge>
                    )}
                </div>

                <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {action.summary}
                </p>

                {argEntries.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                        {argEntries.slice(0, 6).map(([k, v]) => (
                            <span
                                key={k}
                                className="inline-flex items-center gap-1 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 max-w-full"
                            >
                                <span className="font-semibold text-slate-500">{k}:</span>
                                <span className="truncate max-w-[180px]">{String(v)}</span>
                            </span>
                        ))}
                    </div>
                )}

                {isPending && (
                    <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 pt-1">
                        <Button
                            type="button"
                            size="sm"
                            isLoading={isBusy}
                            onClick={() => handleConfirmAction(action.id)}
                            className="rounded-xl min-h-[44px] gap-1.5"
                        >
                            <Check size={14} aria-hidden="true" /> Konfirmasi
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isBusy}
                            onClick={() => handleCancelAction(action.id)}
                            className="rounded-xl min-h-[44px] gap-1.5"
                        >
                            <XCircle size={14} aria-hidden="true" /> Batal
                        </Button>
                    </div>
                )}

                {action.result && Boolean(action.result.message || action.result.error) && (
                    <p className={cn(
                        'text-xs font-medium pt-1',
                        action.result.error ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-300'
                    )}>
                        {String(action.result.message || action.result.error)}
                    </p>
                )}
            </div>
        )
    }

    const renderHistoryList = () => (
        <div className="flex flex-col h-full min-h-0">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Riwayat Kang Ahmad</h2>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <Clock size={11} aria-hidden="true" /> Otomatis terhapus 30 hari sejak dibuat
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setIsHistoryOpen(false)}
                    aria-label="Tutup panel riwayat"
                    className="lg:hidden h-10 w-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                    <X size={18} aria-hidden="true" />
                </button>
            </div>

            <div className="py-2.5 flex items-center gap-2">
                <Button
                    type="button"
                    size="sm"
                    onClick={startNewChat}
                    className="flex-1 rounded-xl min-h-[42px] gap-1.5"
                >
                    <SquarePen size={14} aria-hidden="true" /> Chat Baru
                </Button>
                {conversations.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setIsConfirmClearAll(true)}
                        aria-label="Hapus semua riwayat"
                        title="Hapus semua riwayat"
                        className="h-[42px] w-[42px] shrink-0 rounded-xl border border-rose-200 dark:border-rose-900/60 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                    >
                        <Trash2 size={15} aria-hidden="true" />
                    </button>
                )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-1 pr-0.5">
                {loadingConvs ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                        <Loader2 size={14} className="animate-spin" aria-hidden="true" /> Memuat riwayat...
                    </div>
                ) : conversations.length === 0 ? (
                    <p className="py-8 text-center text-xs text-slate-400 px-3">
                        Belum ada riwayat percakapan tersimpan.
                    </p>
                ) : (
                    conversations.map((conv) => {
                        const isActive = conv.id === activeConversationId
                        const isLoading = conv.id === loadingConvId
                        return (
                            <div
                                key={conv.id}
                                className={cn(
                                    'group flex items-center gap-1 rounded-xl border transition-colors',
                                    isActive
                                        ? 'border-brand-300 bg-brand-50/70 dark:border-brand-800 dark:bg-brand-950/40'
                                        : 'border-transparent hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
                                )}
                            >
                                <button
                                    type="button"
                                    onClick={() => openConversation(conv.id)}
                                    className="flex-1 min-w-0 text-left px-3 py-2.5 cursor-pointer"
                                >
                                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                                        {isLoading ? 'Membuka...' : conv.title}
                                    </p>
                                    <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                                        {new Date(conv.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })} · {formatDaysLeft(conv.expires_at, renderNowMs)}
                                    </p>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleDeleteConversation(conv.id)}
                                    aria-label={`Hapus percakapan ${conv.title}`}
                                    className="h-9 w-9 shrink-0 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center opacity-80 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer mr-1"
                                >
                                    <Trash2 size={14} aria-hidden="true" />
                                </button>
                            </div>
                        )
                    })
                )}
            </div>
        </div>
    )

    const comboChoices = routeChoices.filter((r) => r.group === 'combo')
    const modelChoices = routeChoices.filter((r) => r.group === 'model')
    const canSubmit = (Boolean(input.trim()) || pendingAttachments.length > 0) && !isSending && !isUploadingFile

    return (
        <div className="flex-1 flex min-h-0 w-full gap-4">
            {/* Desktop History Sidebar */}
            <aside className="hidden lg:flex w-64 shrink-0 flex-col rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 p-3.5 min-h-0">
                {renderHistoryList()}
            </aside>

            {/* Mobile History Drawer */}
            {isHistoryOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-slate-950/50"
                        onClick={() => setIsHistoryOpen(false)}
                        aria-hidden="true"
                    />
                    <aside className="relative z-10 w-[85vw] max-w-xs h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 p-4 shadow-2xl">
                        {renderHistoryList()}
                    </aside>
                </div>
            )}

            {/* Main Chat Canvas */}
            <div className="flex-1 flex flex-col min-h-0 min-w-0 max-w-3xl mx-auto w-full">
                {/* Clean Top Strip: hanya Kembali, History, dan Settings AI */}
                <div className="shrink-0 flex items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-slate-800/80">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <Link
                            href="/dashboard"
                            aria-label="Kembali ke Beranda"
                            title="Kembali"
                            className="flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 shrink-0 transition-colors"
                        >
                            <ArrowLeft size={18} aria-hidden="true" />
                        </Link>
                        <button
                            type="button"
                            onClick={() => setIsHistoryOpen(true)}
                            aria-label="Buka riwayat percakapan"
                            title="Riwayat percakapan"
                            className="lg:hidden flex h-11 w-11 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                            <History size={18} aria-hidden="true" />
                        </button>
                        <div className="hidden lg:flex items-center gap-2 pl-1 min-w-0">
                            <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                Kang Ahmad AI
                            </span>
                            {caps?.role_label && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                                    <ShieldCheck size={12} className="text-emerald-500" aria-hidden="true" />
                                    {caps.role_label}
                                </span>
                            )}
                        </div>
                    </div>

                    <Link
                        href="/dashboard/settings?tab=ai"
                        aria-label="Setelan Kang Ahmad AI"
                        title="Setelan Provider, Model & Gaya Output AI"
                        className="inline-flex h-11 min-w-[44px] sm:h-10 items-center justify-center gap-1.5 px-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:text-brand-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-brand-400 dark:hover:bg-slate-800 transition-colors shrink-0"
                    >
                        <Settings2 size={18} aria-hidden="true" />
                        <span className="hidden sm:inline">Setelan AI</span>
                    </Link>
                </div>

                {/* Conversation Canvas */}
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-0.5 py-3">
                    {messages.length === 0 ? (
                        <div className="min-h-full flex flex-col">
                            <div className="my-auto w-full max-w-xl mx-auto flex flex-col items-center text-center space-y-4 py-2">
                                <KangAhmadMascot size="md" waving className="ring-brand-200 dark:ring-brand-800" />

                                <div className="space-y-1 px-2">
                                    <h1 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                                        Assalamu&apos;alaikum, {firstName}! Aku Kang Ahmad.
                                    </h1>
                                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                                        {caps?.scope_summary || 'Siap bantu cek data, bikin agenda, hingga kelola tugas sesuai izin akunmu.'}
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                        Riwayat chat terhapus otomatis 30 hari · Lampiran file terhapus otomatis 14 hari.
                                    </p>
                                </div>

                                {!isAiReady && !loadingCaps && (
                                    <div className="w-full rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30 p-3.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="space-y-0.5">
                                            <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                                                Tautkan Provider LLM untuk Kang Ahmad
                                            </p>
                                            <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                                                Hubungkan OpenRouter 1-klik, Gemini, atau Groq di Setelan AI.
                                            </p>
                                        </div>
                                        <Link
                                            href="/dashboard/settings?tab=ai"
                                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 transition-colors"
                                        >
                                            <KeyRound size={14} aria-hidden="true" /> Atur di Setelan
                                        </Link>
                                    </div>
                                )}

                                {(caps?.quick_prompts || []).length > 0 && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                                        {(caps?.quick_prompts || []).slice(0, 4).map((qp) => (
                                            <button
                                                key={qp.label}
                                                type="button"
                                                onClick={() => sendMessage(qp.prompt)}
                                                disabled={isSending}
                                                className="text-left min-h-[44px] rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-slate-800/80 px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                            >
                                                {qp.label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-5 pb-2">
                            {messages.map((m) => (
                                m.role === 'user' ? (
                                    <div key={m.id} className="flex justify-end">
                                        <div className="max-w-[86%] sm:max-w-[78%] space-y-2">
                                            {m.attachments && m.attachments.length > 0 && (
                                                <div className="flex flex-wrap justify-end gap-1.5">
                                                    {m.attachments.map((att) => {
                                                        const href = safeExternalUrl(att.url)
                                                        const isImg = att.is_image || att.mime_type.startsWith('image/')
                                                        if (isImg && href) {
                                                            return (
                                                                <a
                                                                    key={att.id}
                                                                    href={href}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="block rounded-2xl overflow-hidden border border-brand-200/80 dark:border-brand-800 bg-white shadow-xs"
                                                                >
                                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                                    <img
                                                                        src={href}
                                                                        alt={att.file_name}
                                                                        loading="lazy"
                                                                        className="max-h-40 max-w-[200px] object-cover"
                                                                    />
                                                                </a>
                                                            )
                                                        }
                                                        return (
                                                            <a
                                                                key={att.id}
                                                                href={href || '#'}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-700 dark:text-slate-200 shadow-xs max-w-[240px]"
                                                            >
                                                                <FileText size={14} className="text-brand-600 shrink-0" aria-hidden="true" />
                                                                <span className="truncate font-medium">{att.file_name}</span>
                                                            </a>
                                                        )
                                                    })}
                                                </div>
                                            )}
                                            <div className="rounded-3xl rounded-br-md bg-brand-600 text-white px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs">
                                                {m.content}
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <div key={m.id} className="flex items-start gap-2.5 sm:gap-3">
                                        <KangAhmadMascot size="xs" waving={false} className="h-7 w-7 mt-0.5 ring-1 ring-brand-200 dark:ring-brand-800" />
                                        <div className="flex-1 min-w-0 space-y-2.5">
                                            <p className="text-[11px] font-bold text-brand-700 dark:text-brand-400 leading-none">
                                                Kang Ahmad
                                            </p>
                                            <div className="text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                                                {renderInlineBold(m.content)}
                                            </div>

                                            {m.pendingActionIds && m.pendingActionIds.length > 0 && (
                                                <div className="space-y-2">
                                                    {m.pendingActionIds
                                                        .map((aid) => actionsById[aid])
                                                        .filter(Boolean)
                                                        .map((action) => renderActionCard(action))}
                                                </div>
                                            )}

                                            <div className="flex flex-wrap items-center gap-3">
                                                <button
                                                    type="button"
                                                    onClick={() => copyText(m.id, m.content)}
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors cursor-pointer"
                                                >
                                                    {copiedId === m.id ? <Check size={12} className="text-emerald-500" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                                                    {copiedId === m.id ? 'Tersalin' : 'Salin'}
                                                </button>
                                                {m.usedProvider?.label && (
                                                    <span className="text-[11px] text-slate-400 truncate max-w-[260px]">
                                                        {m.usedProvider.label} · {formatModelDisplayName(m.usedProvider.model)}
                                                        {m.fallbackCount && m.fallbackCount > 0 ? ` (fallback #${m.fallbackCount + 1})` : ''}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                )
                            ))}

                            {isSending && (
                                <div className="flex items-start gap-2.5 sm:gap-3">
                                    <div className="h-7 w-7 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 border border-brand-200/70 dark:border-brand-800/60 flex items-center justify-center shrink-0 mt-0.5">
                                        <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                                    </div>
                                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 pt-1">
                                        {sendingLabel}
                                    </p>
                                </div>
                            )}
                            <div ref={chatBottomRef} />
                        </div>
                    )}
                </div>

                {/* Inline Error Alert */}
                {chatError && (
                    <div className="shrink-0 mb-2 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                            <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                            <span className="break-words">{chatError}</span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                            {chatError.toLowerCase().includes('provider') || chatError.toLowerCase().includes('api key') ? (
                                <Link
                                    href="/dashboard/settings?tab=ai"
                                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold"
                                >
                                    Atur LLM
                                </Link>
                            ) : null}
                            <button type="button" onClick={() => setChatError(null)} aria-label="Tutup pesan error" className="p-1 cursor-pointer">
                                <X size={14} aria-hidden="true" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Bottom Pill Composer: Lampiran File (14 hari) + Pemilih Model + Kirim */}
                <div className="shrink-0 pt-1 pb-1">
                    <form
                        onSubmit={(e) => { e.preventDefault(); void sendMessage() }}
                        className="rounded-[24px] border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm focus-within:border-brand-400 dark:focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 px-3 pt-2.5 pb-2 transition-all space-y-2"
                    >
                        {pendingAttachments.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 px-0.5">
                                {pendingAttachments.map((att) => {
                                    const isImg = att.is_image || att.mime_type.startsWith('image/')
                                    return (
                                        <div
                                            key={att.id}
                                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 pl-1.5 pr-1 py-1 max-w-full"
                                        >
                                            {isImg ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img src={att.url} alt={att.file_name} className="h-7 w-7 rounded-lg object-cover shrink-0" />
                                            ) : (
                                                <span className="h-7 w-7 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
                                                    <FileText size={14} aria-hidden="true" />
                                                </span>
                                            )}
                                            <div className="min-w-0 leading-tight">
                                                <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-100 truncate max-w-[130px] sm:max-w-[180px]">
                                                    {att.file_name}
                                                </p>
                                                <p className="text-[10px] text-slate-400">
                                                    {formatFileSizeKb(att.size_bytes)} · Hapus otomatis 14 hr
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handleRemovePendingAttachment(att.id)}
                                                aria-label={`Hapus lampiran ${att.file_name}`}
                                                className="h-7 w-7 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                                            >
                                                <X size={13} aria-hidden="true" />
                                            </button>
                                        </div>
                                    )
                                })}
                            </div>
                        )}

                        <textarea
                            ref={textareaRef}
                            rows={1}
                            aria-label="Tanya Kang Ahmad"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onPaste={handlePasteFile}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault()
                                    void sendMessage()
                                }
                            }}
                            placeholder="Tanya Kang Ahmad..."
                            className="w-full resize-none overflow-hidden bg-transparent px-1.5 py-0.5 text-[16px] sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-36"
                        />

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                            <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={ACCEPTED_AI_FILES}
                                    className="hidden"
                                    onChange={(e) => {
                                        const f = e.target.files?.[0]
                                        if (f) void uploadAttachmentFile(f)
                                        e.target.value = ''
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={isUploadingFile || isSending || pendingAttachments.length >= MAX_AI_ATTACHMENTS}
                                    aria-label="Lampirkan file (otomatis terhapus 14 hari)"
                                    title="Lampirkan file (maks 5 MB, otomatis terhapus setelah 14 hari)"
                                    className="inline-flex h-10 w-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-full text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 hover:border-brand-400 hover:text-brand-600 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                                >
                                    {isUploadingFile ? (
                                        <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                                    ) : (
                                        <Paperclip size={16} aria-hidden="true" />
                                    )}
                                    <span className="hidden sm:inline">File</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setIsModelPickerOpen(true)}
                                    aria-label="Pilih model LLM"
                                    title="Pilih model LLM atau Combo Fallback"
                                    className="inline-flex items-center gap-1.5 min-w-0 max-w-[205px] sm:max-w-[280px] h-10 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-brand-400 px-3 text-left transition-colors cursor-pointer"
                                >
                                    <span
                                        className={`h-2 w-2 rounded-full shrink-0 ${isAiReady ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                        aria-hidden="true"
                                    />
                                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-100 truncate">
                                        {activeRoute?.label || 'Pilih Model'}
                                    </span>
                                    <ChevronDown size={14} className="text-slate-400 shrink-0 ml-auto" aria-hidden="true" />
                                </button>
                            </div>

                            <button
                                type="submit"
                                disabled={!canSubmit}
                                aria-label="Kirim pesan ke Kang Ahmad"
                                className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                                    canSubmit
                                        ? 'bg-brand-600 hover:bg-brand-700 text-white shadow-sm'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                }`}
                            >
                                {isSending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ArrowUp size={18} aria-hidden="true" />}
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Modal: Pilih Model & Combo (Multi-Model Selector) */}
            <Modal
                isOpen={isModelPickerOpen}
                onClose={() => setIsModelPickerOpen(false)}
                title="Pilih Model LLM & Combo"
                description="Pilih mode otomatis, Combo fallback, atau model spesifik yang telah Anda aktifkan."
                size="md"
            >
                <div className="space-y-4">
                    <button
                        type="button"
                        onClick={() => { setSelectedRouteKey('auto'); setIsModelPickerOpen(false) }}
                        className={cn(
                            'w-full text-left rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors cursor-pointer',
                            selectedRouteKey === 'auto'
                                ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40'
                                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                        )}
                    >
                        <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">{routeChoices[0]?.label}</p>
                            <p className="text-[11px] text-slate-500">{routeChoices[0]?.sublabel}</p>
                        </div>
                        {selectedRouteKey === 'auto' && <Check size={16} className="text-brand-600 shrink-0" aria-hidden="true" />}
                    </button>

                    {comboChoices.length > 0 && (
                        <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                                <Layers size={12} aria-hidden="true" /> Combo Fallback
                            </p>
                            <div className="space-y-1.5">
                                {comboChoices.map((choice) => {
                                    const active = selectedRouteKey === choice.key
                                    return (
                                        <button
                                            key={choice.key}
                                            type="button"
                                            onClick={() => { setSelectedRouteKey(choice.key); setIsModelPickerOpen(false) }}
                                            className={cn(
                                                'w-full text-left rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                                active
                                                    ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40'
                                                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                                            )}
                                        >
                                            <div className="min-w-0">
                                                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{choice.label}</p>
                                                <p className="text-[11px] text-slate-500 truncate">{choice.sublabel}</p>
                                            </div>
                                            {active && <Check size={16} className="text-brand-600 shrink-0" aria-hidden="true" />}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    )}

                    {modelChoices.length > 0 ? (
                        <div className="space-y-1.5">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Model Tersedia ({modelChoices.length})
                            </p>
                            <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-0.5">
                                {modelChoices.map((choice) => {
                                    const active = selectedRouteKey === choice.key
                                    return (
                                        <button
                                            key={choice.key}
                                            type="button"
                                            onClick={() => { setSelectedRouteKey(choice.key); setIsModelPickerOpen(false) }}
                                            className={cn(
                                                'w-full text-left rounded-xl border p-3 flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                                active
                                                    ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40'
                                                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                                            )}
                                        >
                                            <div className="min-w-0">
                                                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{choice.label}</p>
                                                <p className="text-[11px] font-mono text-slate-500 truncate">{choice.sublabel}</p>
                                            </div>
                                            {active && <Check size={16} className="text-brand-600 shrink-0" aria-hidden="true" />}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    ) : (
                        <p className="text-xs text-slate-500 text-center py-3">
                            Belum ada model pribadi aktif. Tambahkan provider &amp; pilih beberapa model di Setelan AI.
                        </p>
                    )}

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                        <Link
                            href="/dashboard/settings?tab=ai"
                            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-brand-600 hover:underline"
                        >
                            <Settings2 size={14} aria-hidden="true" /> Tambah Model di Setelan
                        </Link>
                        <Button type="button" variant="outline" onClick={() => setIsModelPickerOpen(false)} className="rounded-xl min-h-[44px]">
                            Tutup
                        </Button>
                    </div>
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={isConfirmClearAll}
                onClose={() => setIsConfirmClearAll(false)}
                onConfirm={handleClearAllConversations}
                title="Hapus Semua Riwayat Percakapan?"
                description="Semua riwayat chat dengan Kang Ahmad akan dihapus permanen. Aksi ini tidak bisa dibatalkan."
                confirmLabel="Hapus Semua"
                tone="danger"
            />
        </div>
    )
}
