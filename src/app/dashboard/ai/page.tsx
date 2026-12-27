'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import {
    AlertCircle, ArrowLeft, ArrowUp, Award, Check, CheckCircle2, ChevronDown, Clock, Copy,
    History, KeyRound, Layers, Loader2, Plus, Settings2, ShieldCheck, SlidersHorizontal,
    SquarePen, Trash2, Users, Wrench, X, XCircle,
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    AI_FORMAT_OPTIONS,
    AI_LENGTH_OPTIONS,
    AI_TONE_OPTIONS,
    DEFAULT_AI_OUTPUT_PREFERENCES,
    type AiClientConfig,
    type AiCombo,
    type AiConversationSummary,
    type AiMessageRecord,
    type AiOutputPreferences,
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
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/utils'
import type { ApiDataResponse, ApiListResponse, DivisionSummary, UserApi } from '@/types/api'

type AiToolId = 'task-dispatch' | 'grade-recommend' | 'inventory-anomaly'

interface AiToolItem {
    id: AiToolId
    label: string
    desc: string
}

interface AiCapabilities {
    role_label: string
    server_key_configured: boolean
    connected_providers_count?: number
    combos_count?: number
    retention_days?: number
    ai_preferences?: AiOutputPreferences | null
    scope_summary: string
    tools: AiToolItem[]
    write_tools?: { name: string; description: string }[]
    quick_prompts: { label: string; prompt: string }[]
}

interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    toolKind?: AiToolId
    toolTitle?: string
    toolData?: Record<string, unknown>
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

function getCurrentMonthPeriod() {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function formatDaysLeft(expiresAt: string, nowMs: number): string {
    const diffMs = Date.parse(expiresAt) - nowMs
    const days = Math.max(1, Math.ceil(diffMs / (24 * 60 * 60 * 1000)))
    return `Sisa ${days} hr`
}

function toolMeta(id: AiToolId) {
    if (id === 'task-dispatch') {
        return { icon: Users, tint: 'text-brand-600 bg-brand-50 dark:bg-brand-950/50 dark:text-brand-400' }
    }
    if (id === 'grade-recommend') {
        return { icon: Award, tint: 'text-amber-600 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-400' }
    }
    return { icon: Wrench, tint: 'text-rose-600 bg-rose-50 dark:bg-rose-950/50 dark:text-rose-400' }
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
    const [isSending, setIsSending] = useState(false)
    const [sendingLabel, setSendingLabel] = useState('Kang Ahmad sedang menyiapkan jawaban...')
    const [chatError, setChatError] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)

    // Multi-model route picker
    const [selectedRouteKey, setSelectedRouteKey] = useState<string>('auto')
    const [isModelPickerOpen, setIsModelPickerOpen] = useState(false)

    // Kang Ahmad Output Style Modal
    const [isStyleModalOpen, setIsStyleModalOpen] = useState(false)
    const [outputPrefs, setOutputPrefs] = useState<AiOutputPreferences>(DEFAULT_AI_OUTPUT_PREFERENCES)
    const [prefsSynced, setPrefsSynced] = useState(false)
    const [savingPrefs, setSavingPrefs] = useState(false)
    const [prefsSavedNotice, setPrefsSavedNotice] = useState(false)

    // History Drawer / Panel
    const [isHistoryOpen, setIsHistoryOpen] = useState(false)
    const [isConfirmClearAll, setIsConfirmClearAll] = useState(false)

    // Specialist tool modals
    const [isToolMenuOpen, setIsToolMenuOpen] = useState(false)
    const [activeToolModal, setActiveToolModal] = useState<'task-dispatch' | 'grade-recommend' | null>(null)
    const [dispatchDivisiId, setDispatchDivisiId] = useState('')
    const [dispatchDesc, setDispatchDesc] = useState('')
    const [gradeUserId, setGradeUserId] = useState('')
    const [gradePeriode, setGradePeriode] = useState(getCurrentMonthPeriod)

    const chatBottomRef = useRef<HTMLDivElement>(null)
    const textareaRef = useRef<HTMLTextAreaElement>(null)
    const toolMenuRef = useRef<HTMLDivElement>(null)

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
    const tools = caps?.tools || []
    const hasTools = tools.length > 0
    const canDispatch = tools.some((t) => t.id === 'task-dispatch')
    const canGrade = tools.some((t) => t.id === 'grade-recommend')

    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: Boolean(user && canDispatch) })
    const { data: usersRes } = useApi<ApiListResponse<UserApi>>('/users?limit=100', { immediate: Boolean(user && canGrade) })
    const divisions = divisiRes?.data || []
    const members = (usersRes?.data || []).filter((u) => u.base_role === 'user')

    // Build flat list of selectable routes (Auto + Combos + ALL selected_models across every connected provider)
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
                            ? 'Kang Ahmad · Server Default'
                            : 'Atur Model LLM',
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
                    label: m.split('/').pop() || m,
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
        if (!caps?.ai_preferences || prefsSynced) return
        const t = window.setTimeout(() => {
            setOutputPrefs(caps.ai_preferences!)
            setPrefsSynced(true)
        }, 0)
        return () => window.clearTimeout(t)
    }, [caps?.ai_preferences, prefsSynced])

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
        const nextHeight = Math.min(el.scrollHeight, 144)
        el.style.height = `${nextHeight}px`
        el.style.overflowY = el.scrollHeight > 144 ? 'auto' : 'hidden'
    }, [input])

    useEffect(() => {
        if (!isToolMenuOpen) return
        const onClick = (e: MouseEvent) => {
            if (toolMenuRef.current && !toolMenuRef.current.contains(e.target as Node)) {
                setIsToolMenuOpen(false)
            }
        }
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsToolMenuOpen(false)
        }
        document.addEventListener('mousedown', onClick)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('mousedown', onClick)
            document.removeEventListener('keydown', onKey)
        }
    }, [isToolMenuOpen])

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

    const handleSaveOutputPrefs = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingPrefs(true)
        try {
            const res = await apiFetch<ApiDataResponse<AiOutputPreferences>>('/ai/preferences', {
                method: 'PUT',
                body: JSON.stringify(outputPrefs),
            })
            if (res.data) setOutputPrefs(res.data)
            setPrefsSavedNotice(true)
            window.setTimeout(() => setPrefsSavedNotice(false), 2000)
            setIsStyleModalOpen(false)
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal menyimpan gaya output Kang Ahmad.'))
        } finally {
            setSavingPrefs(false)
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
        const text = (textOverride ?? input).trim()
        if (!text || isSending) return
        setChatError(null)
        const userMsg: ChatMessage = { id: nextLocalId('u'), role: 'user', content: text }
        const historyPayload = activeConversationId
            ? []
            : messages.slice(-6).map((m) => ({ role: m.role, content: m.content }))

        setMessages((prev) => [...prev, userMsg])
        if (!textOverride) setInput('')
        setSendingLabel('Kang Ahmad sedang mengecek data & menyusun jawaban...')
        setIsSending(true)

        try {
            const res = await apiFetch<ApiDataResponse<ChatApiResponse>>('/ai/chat', {
                method: 'POST',
                headers: buildAiRequestHeaders(cfg),
                body: JSON.stringify({
                    message: text,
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

    const runInventoryAnomaly = async () => {
        if (isSending) return
        setIsToolMenuOpen(false)
        setChatError(null)
        setMessages((prev) => [
            ...prev,
            { id: nextLocalId('u'), role: 'user', content: 'Jalankan Deteksi Anomali Inventaris sekarang.' },
        ])
        setSendingLabel('Kang Ahmad sedang memindai peminjaman & kondisi alat...')
        setIsSending(true)
        try {
            const res = await apiFetch<ApiDataResponse<Record<string, unknown>>>('/ai/inventory-anomaly', {
                headers: buildAiRequestHeaders(cfg),
            })
            const data = res.data || {}
            const summary = String(data.summary || data.raw || 'Pemindaian inventaris selesai.')
            setMessages((prev) => [
                ...prev,
                {
                    id: nextLocalId('a'),
                    role: 'assistant',
                    content: summary,
                    toolKind: 'inventory-anomaly',
                    toolTitle: 'Hasil Deteksi Anomali Inventaris',
                    toolData: data,
                },
            ])
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal mendeteksi anomali alat.'))
        } finally {
            setIsSending(false)
        }
    }

    const runTaskDispatch = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!dispatchDesc.trim() || isSending) return
        const desc = dispatchDesc.trim()
        const targetDivId = dispatchDivisiId || user.divisiId || undefined
        const divName = divisions.find((d) => d.id === targetDivId)?.nama
        setActiveToolModal(null)
        setDispatchDesc('')
        setChatError(null)
        setMessages((prev) => [
            ...prev,
            {
                id: nextLocalId('u'),
                role: 'user',
                content: `Rekomendasi Bagi Tugas${divName ? ` (${divName})` : ''}: ${desc}`,
            },
        ])
        setSendingLabel('Kang Ahmad sedang menganalisis beban kerja anggota divisi...')
        setIsSending(true)
        try {
            const res = await apiFetch<ApiDataResponse<Record<string, unknown>>>('/ai/task-dispatch', {
                method: 'POST',
                headers: buildAiRequestHeaders(cfg),
                body: JSON.stringify({ divisi_id: targetDivId, task_description: desc, ...getRoutePayload() }),
            })
            const data = res.data || {}
            const recName = String(data.recommended_name || data.recommendation || 'Lihat hasil')
            const reason = String(data.reason || data.raw || '')
            setMessages((prev) => [
                ...prev,
                {
                    id: nextLocalId('a'),
                    role: 'assistant',
                    content: `Rekomendasi: ${recName}${reason ? `\n${reason}` : ''}`,
                    toolKind: 'task-dispatch',
                    toolTitle: 'Rekomendasi Bagi Tugas',
                    toolData: data,
                },
            ])
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal menjalankan rekomendasi bagi tugas.'))
        } finally {
            setIsSending(false)
        }
    }

    const runGradeRecommend = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!gradeUserId || isSending) return
        const memberName = members.find((m) => m.id === gradeUserId)?.full_name || 'Anggota'
        const targetId = gradeUserId
        const periode = gradePeriode
        setActiveToolModal(null)
        setChatError(null)
        setMessages((prev) => [
            ...prev,
            {
                id: nextLocalId('u'),
                role: 'user',
                content: `Analisis Evaluasi & Grade untuk ${memberName} periode ${periode}.`,
            },
        ])
        setSendingLabel('Kang Ahmad sedang menghitung performa & rekomendasi grade...')
        setIsSending(true)
        try {
            const res = await apiFetch<ApiDataResponse<Record<string, unknown>>>(
                `/ai/grade-recommend/${targetId}?periode=${encodeURIComponent(periode)}`,
                { headers: buildAiRequestHeaders(cfg) }
            )
            const data = res.data || {}
            const grade = String(data.recommended_grade || '-')
            const score = data.skor_teknis !== undefined ? ` (Skor ${data.skor_teknis})` : ''
            const note = String(data.catatan_ai || data.raw || '')
            setMessages((prev) => [
                ...prev,
                {
                    id: nextLocalId('a'),
                    role: 'assistant',
                    content: `Grade ${grade}${score} untuk ${memberName}${note ? `\n${note}` : ''}`,
                    toolKind: 'grade-recommend',
                    toolTitle: `Analisis Evaluasi: ${memberName} (${periode})`,
                    toolData: data,
                },
            ])
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal menjalankan analisis evaluasi.'))
        } finally {
            setIsSending(false)
        }
    }

    const handleTriggerTool = (id: AiToolId) => {
        setIsToolMenuOpen(false)
        if (id === 'inventory-anomaly') {
            void runInventoryAnomaly()
        } else {
            setActiveToolModal(id)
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

    const renderToolCard = (m: ChatMessage) => {
        const d = m.toolData || {}
        if (m.toolKind === 'task-dispatch') {
            return (
                <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/25 p-3.5 sm:p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                        <Users size={14} aria-hidden="true" />
                        <span>{m.toolTitle}</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Rekomendasi: {String(d.recommended_name || d.recommendation || 'Lihat catatan')}
                    </p>
                    {Boolean(d.reason || d.raw) && (
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {String(d.reason || d.raw)}
                        </p>
                    )}
                </div>
            )
        }

        if (m.toolKind === 'grade-recommend') {
            return (
                <div className="rounded-2xl border border-brand-200/80 dark:border-brand-900/60 bg-brand-50/40 dark:bg-brand-950/25 p-3.5 sm:p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-brand-700 dark:text-brand-400">
                        <Award size={14} aria-hidden="true" />
                        <span>{m.toolTitle}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="info" className="font-bold">Grade {String(d.recommended_grade || '-')}</Badge>
                        {d.skor_teknis !== undefined && (
                            <span className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                                Skor Teknis: {String(d.skor_teknis)}
                            </span>
                        )}
                    </div>
                    {Boolean(d.catatan_ai || d.raw) && (
                        <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                            {String(d.catatan_ai || d.raw)}
                        </p>
                    )}
                </div>
            )
        }

        if (m.toolKind === 'inventory-anomaly') {
            const overdue = Array.isArray(d.overdue_borrows) ? d.overdue_borrows : []
            const maintenance = Array.isArray(d.maintenance_needed) ? d.maintenance_needed : Array.isArray(d.maintenance_alerts) ? d.maintenance_alerts : []
            return (
                <div className="rounded-2xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-3.5 sm:p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-400">
                        <Wrench size={14} aria-hidden="true" />
                        <span>{m.toolTitle}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {String(d.summary || d.raw || 'Pemindaian selesai.')}
                    </p>
                    {overdue.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-rose-200/60 dark:border-rose-900/50">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                                Peminjaman Terlambat ({overdue.length})
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-700 dark:text-slate-300">
                                {overdue.map((item, idx) => (
                                    <li key={idx}>
                                        {typeof item === 'string'
                                            ? item
                                            : String((item as Record<string, unknown>).alat_nama || (item as Record<string, unknown>).nama_alat || (item as Record<string, unknown>).reason || JSON.stringify(item))}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                    {maintenance.length > 0 && (
                        <div className="space-y-1 pt-1 border-t border-rose-200/60 dark:border-rose-900/50">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                Perlu Perawatan ({maintenance.length})
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-700 dark:text-slate-300">
                                {maintenance.map((item, idx) => (
                                    <li key={idx}>
                                        {typeof item === 'string'
                                            ? item
                                            : String((item as Record<string, unknown>).alat_nama || (item as Record<string, unknown>).nama_alat || (item as Record<string, unknown>).recommendation || JSON.stringify(item))}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )
        }

        return null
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
                {/* Top Strip with Multi-Model Picker & Kang Ahmad Output Settings */}
                <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-slate-800/80">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <Link
                            href="/dashboard"
                            aria-label="Kembali ke Beranda"
                            className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 shrink-0 transition-colors"
                        >
                            <ArrowLeft size={18} aria-hidden="true" />
                        </Link>
                        <button
                            type="button"
                            onClick={() => setIsHistoryOpen(true)}
                            aria-label="Buka riwayat percakapan"
                            className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                        >
                            <History size={18} aria-hidden="true" />
                        </button>

                        <button
                            type="button"
                            onClick={() => setIsModelPickerOpen(true)}
                            className="inline-flex items-center gap-2 min-w-0 max-w-[210px] sm:max-w-[290px] h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-brand-400 px-2.5 text-left transition-colors cursor-pointer"
                            title="Pilih model LLM atau Combo Fallback"
                        >
                            <span
                                className={`h-2 w-2 rounded-full shrink-0 ${isAiReady ? 'bg-emerald-500' : 'bg-amber-500'}`}
                                aria-hidden="true"
                            />
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                                {activeRoute?.label || 'Kang Ahmad AI'}
                            </span>
                            <ChevronDown size={14} className="text-slate-400 shrink-0 ml-auto" aria-hidden="true" />
                        </button>

                        {caps?.role_label && (
                            <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                                <ShieldCheck size={12} className="text-emerald-500" aria-hidden="true" />
                                {caps.role_label}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={() => setIsStyleModalOpen(true)}
                            aria-label="Atur gaya output Kang Ahmad"
                            title="Atur gaya & format output Kang Ahmad"
                            className="inline-flex h-10 items-center gap-1.5 px-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                            <SlidersHorizontal size={15} aria-hidden="true" />
                            <span className="hidden sm:inline">Gaya Output</span>
                        </button>
                        {messages.length > 0 && (
                            <button
                                type="button"
                                onClick={startNewChat}
                                className="inline-flex h-10 items-center gap-1.5 px-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                title="Mulai percakapan baru"
                            >
                                <SquarePen size={15} aria-hidden="true" />
                                <span className="hidden sm:inline">Baru</span>
                            </button>
                        )}
                        <Link
                            href="/dashboard/settings?tab=ai"
                            aria-label="Setelan Router & Model LLM"
                            title="Setelan Provider & Multi-Model LLM"
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-brand-400 dark:hover:bg-slate-800 transition-colors"
                        >
                            <Settings2 size={17} aria-hidden="true" />
                        </Link>
                    </div>
                </div>

                {prefsSavedNotice && (
                    <div className="shrink-0 mt-2 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>Gaya &amp; format output Kang Ahmad diperbarui.</span>
                    </div>
                )}

                {/* Conversation Canvas */}
                <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-0.5 py-4">
                    {messages.length === 0 ? (
                        <div className="min-h-full flex flex-col">
                            <div className="my-auto w-full max-w-xl mx-auto flex flex-col items-center text-center space-y-5 py-4">
                                <KangAhmadMascot size="md" waving className="ring-brand-200 dark:ring-brand-800" />

                                <div className="space-y-1.5 px-2">
                                    <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                                        Assalamu&apos;alaikum, {firstName}! Aku Kang Ahmad.
                                    </h1>
                                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                                        {caps?.scope_summary || 'Siap bantu cek data, bikin agenda, hingga kelola tugas sesuai izin akunmu.'}
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                        {modelChoices.length > 0
                                            ? `${modelChoices.length} model siap dipilih · Riwayat chat otomatis terhapus 30 hari sejak dibuat.`
                                            : 'Riwayat chat tersimpan aman dan otomatis terhapus 30 hari sejak dibuat.'}
                                    </p>
                                </div>

                                {!isAiReady && !loadingCaps && (
                                    <div className="w-full rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30 p-3.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="space-y-0.5">
                                            <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                                                Tautkan Provider LLM untuk Kang Ahmad
                                            </p>
                                            <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                                                Hubungkan OpenRouter 1-klik, Gemini, atau Groq dan pilih beberapa model di Setelan AI.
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
                                                className="text-left rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/80 dark:bg-slate-900/70 hover:border-brand-400 hover:bg-brand-50/40 dark:hover:bg-slate-800/80 px-4 py-3 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                            >
                                                {qp.label}
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {hasTools && (
                                    <div className="w-full pt-1 space-y-2">
                                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                            Alat Analisis Terintegrasi
                                        </p>
                                        <div className="flex flex-wrap items-center justify-center gap-2">
                                            {tools.map((tool) => {
                                                const meta = toolMeta(tool.id)
                                                const Icon = meta.icon
                                                return (
                                                    <button
                                                        key={tool.id}
                                                        type="button"
                                                        onClick={() => handleTriggerTool(tool.id)}
                                                        disabled={isSending}
                                                        className="inline-flex min-h-[44px] items-center gap-2 px-3.5 py-2 rounded-full border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-brand-400 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                                    >
                                                        <span className={`h-5 w-5 rounded-full flex items-center justify-center ${meta.tint}`}>
                                                            <Icon size={12} aria-hidden="true" />
                                                        </span>
                                                        <span>{tool.label}</span>
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-5 pb-2">
                            {messages.map((m) => (
                                m.role === 'user' ? (
                                    <div key={m.id} className="flex justify-end">
                                        <div className="max-w-[86%] sm:max-w-[78%] rounded-3xl rounded-br-md bg-brand-600 text-white px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs">
                                            {m.content}
                                        </div>
                                    </div>
                                ) : (
                                    <div key={m.id} className="flex items-start gap-2.5 sm:gap-3">
                                        <KangAhmadMascot size="xs" waving={false} className="h-7 w-7 mt-0.5 ring-1 ring-brand-200 dark:ring-brand-800" />
                                        <div className="flex-1 min-w-0 space-y-2.5">
                                            <p className="text-[11px] font-bold text-brand-700 dark:text-brand-400 leading-none">
                                                Kang Ahmad
                                            </p>
                                            {m.toolKind ? (
                                                renderToolCard(m)
                                            ) : (
                                                <div className="text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                                                    {m.content}
                                                </div>
                                            )}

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
                                                    <span className="text-[11px] text-slate-400 truncate max-w-[240px]">
                                                        {m.usedProvider.label} · {String(m.usedProvider.model || '').split('/').pop()}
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

                {/* Floating Pill Composer */}
                <div className="shrink-0 pt-1 pb-1 relative" ref={toolMenuRef}>
                    {isToolMenuOpen && hasTools && (
                        <div className="absolute bottom-full left-0 mb-2 w-full sm:w-80 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-30 animate-in fade-in slide-in-from-bottom-2 duration-150">
                            <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Alat Analisis Kang Ahmad
                            </div>
                            {tools.map((tool) => {
                                const meta = toolMeta(tool.id)
                                const Icon = meta.icon
                                return (
                                    <button
                                        key={tool.id}
                                        type="button"
                                        onClick={() => handleTriggerTool(tool.id)}
                                        className="w-full text-left flex items-start gap-2.5 px-3 py-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    >
                                        <span className={`h-8 w-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${meta.tint}`}>
                                            <Icon size={15} aria-hidden="true" />
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                                                {tool.label}
                                            </span>
                                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                                                {tool.desc}
                                            </span>
                                        </span>
                                    </button>
                                )
                            })}
                        </div>
                    )}

                    <form
                        onSubmit={(e) => { e.preventDefault(); void sendMessage() }}
                        className="rounded-[26px] border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm focus-within:border-brand-400 dark:focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 px-3 pt-2.5 pb-2 transition-all"
                    >
                        <textarea
                            ref={textareaRef}
                            rows={1}
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault()
                                    void sendMessage()
                                }
                            }}
                            placeholder="Tanya Kang Ahmad, minta buat tugas/agenda, atau ajukan izin..."
                            className="w-full resize-none bg-transparent px-1.5 py-0.5 text-[16px] sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-36"
                        />

                        <div className="flex items-center justify-between gap-2 pt-1.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                                {hasTools && (
                                    <button
                                        type="button"
                                        onClick={() => setIsToolMenuOpen((v) => !v)}
                                        disabled={isSending}
                                        className={`inline-flex h-10 items-center gap-1.5 px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                                            isToolMenuOpen
                                                ? 'bg-brand-50 border-brand-300 text-brand-700 dark:bg-brand-950/60 dark:border-brand-700 dark:text-brand-300'
                                                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400'
                                        }`}
                                    >
                                        <Plus size={15} aria-hidden="true" className={isToolMenuOpen ? 'rotate-45 transition-transform' : 'transition-transform'} />
                                        <span>Alat</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setIsModelPickerOpen(true)}
                                    className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 truncate px-1.5 cursor-pointer"
                                >
                                    Ganti Model ({modelChoices.length || 1})
                                </button>
                            </div>

                            <button
                                type="submit"
                                disabled={!input.trim() || isSending}
                                aria-label="Kirim pesan ke Kang Ahmad"
                                className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                                    input.trim() && !isSending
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
                    {/* Otomatis */}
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

            {/* Modal: Atur Gaya & Format Output Kang Ahmad */}
            <Modal
                isOpen={isStyleModalOpen}
                onClose={() => setIsStyleModalOpen(false)}
                title="Gaya & Format Output Kang Ahmad"
                description="Atur nada bicara, format jawaban, dan instruksi khusus sesuai keputusan Anda."
                size="md"
            >
                <form onSubmit={handleSaveOutputPrefs} className="space-y-4">
                    <Select
                        label="Gaya Bahasa"
                        value={outputPrefs.tone}
                        onChange={(e) => setOutputPrefs((p) => ({ ...p, tone: e.target.value as AiOutputPreferences['tone'] }))}
                        options={AI_TONE_OPTIONS}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                            label="Format Output"
                            value={outputPrefs.format}
                            onChange={(e) => setOutputPrefs((p) => ({ ...p, format: e.target.value as AiOutputPreferences['format'] }))}
                            options={AI_FORMAT_OPTIONS}
                        />
                        <Select
                            label="Panjang Jawaban"
                            value={outputPrefs.length}
                            onChange={(e) => setOutputPrefs((p) => ({ ...p, length: e.target.value as AiOutputPreferences['length'] }))}
                            options={AI_LENGTH_OPTIONS}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label htmlFor="chat-custom-rules" className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                            Instruksi Khusus (Opsional)
                        </label>
                        <textarea
                            id="chat-custom-rules"
                            rows={3}
                            maxLength={600}
                            value={outputPrefs.custom_instructions}
                            onChange={(e) => setOutputPrefs((p) => ({ ...p, custom_instructions: e.target.value }))}
                            placeholder="Contoh: Selalu tampilkan ringkasan 1 kalimat di atas, sertakan tanggal & prioritas..."
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        />
                    </div>
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setIsStyleModalOpen(false)} className="w-full sm:w-auto min-h-[44px] rounded-xl">
                            Batal
                        </Button>
                        <Button type="submit" isLoading={savingPrefs} className="w-full sm:w-auto min-h-[44px] rounded-xl">
                            Simpan Pengaturan
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Rekomendasi Bagi Tugas */}
            <Modal
                isOpen={activeToolModal === 'task-dispatch'}
                onClose={() => setActiveToolModal(null)}
                title="Rekomendasi Bagi Tugas"
                size="md"
            >
                <form onSubmit={runTaskDispatch} className="space-y-4">
                    <p className="text-xs text-slate-500">
                        Kang Ahmad akan membandingkan beban tugas aktif anggota divisi dan menampilkan rekomendasinya langsung di chat.
                    </p>
                    {user.baseRole === 'admin' && (
                        <Select
                            label="Divisi Target"
                            value={dispatchDivisiId}
                            onChange={(e) => setDispatchDivisiId(e.target.value)}
                            options={divisions.map((d) => ({ value: d.id, label: d.nama }))}
                            placeholder="Pilih divisi..."
                            required
                        />
                    )}
                    <div className="space-y-1.5">
                        <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Deskripsi Tugas Baru</label>
                        <textarea
                            rows={3}
                            required
                            value={dispatchDesc}
                            onChange={(e) => setDispatchDesc(e.target.value)}
                            placeholder="Contoh: Liputan video pengajian malam Jumat & edit reels 60 detik..."
                            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        />
                    </div>
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setActiveToolModal(null)} className="w-full sm:w-auto min-h-[44px] rounded-xl">
                            Batal
                        </Button>
                        <Button type="submit" disabled={!dispatchDesc.trim()} className="w-full sm:w-auto min-h-[44px] rounded-xl">
                            Analisis di Chat
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal: Analisis Evaluasi & Grade */}
            <Modal
                isOpen={activeToolModal === 'grade-recommend'}
                onClose={() => setActiveToolModal(null)}
                title="Analisis Evaluasi & Grade"
                size="md"
            >
                <form onSubmit={runGradeRecommend} className="space-y-4">
                    <p className="text-xs text-slate-500">
                        Kang Ahmad menghitung rekomendasi skor teknis dan catatan evaluasi bulanan lalu menampilkannya langsung di chat.
                    </p>
                    <Select
                        label="Anggota"
                        value={gradeUserId}
                        onChange={(e) => setGradeUserId(e.target.value)}
                        options={members.map((m) => ({ value: m.id, label: m.full_name || m.email }))}
                        placeholder="Pilih anggota..."
                        required
                    />
                    <Input
                        label="Periode (YYYY-MM)"
                        type="month"
                        value={gradePeriode}
                        onChange={(e) => setGradePeriode(e.target.value)}
                        required
                    />
                    <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setActiveToolModal(null)} className="w-full sm:w-auto min-h-[44px] rounded-xl">
                            Batal
                        </Button>
                        <Button type="submit" disabled={!gradeUserId} className="w-full sm:w-auto min-h-[44px] rounded-xl">
                            Analisis di Chat
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={isConfirmClearAll}
                onClose={() => setIsConfirmClearAll(false)}
                onConfirm={handleClearAllConversations}
                tone="danger"
                title="Hapus semua riwayat percakapan?"
                description="Seluruh riwayat percakapan Kang Ahmad pada akun Anda akan dihapus permanen."
                confirmLabel="Hapus Semua"
            />
        </div>
    )
}
