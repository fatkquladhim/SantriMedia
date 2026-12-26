'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
    ArrowLeft, ArrowUp, Award, Bot, Check, Copy, KeyRound, Loader2,
    Plus, Settings2, ShieldCheck, SquarePen, Users, Wrench, AlertCircle, X,
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    type AiClientConfig,
    buildAiRequestHeaders,
    getPresetById,
    loadAiClientConfig,
} from '@/lib/aiConfig'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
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
    scope_summary: string
    tools: AiToolItem[]
    quick_prompts: { label: string; prompt: string }[]
}

interface ChatMessage {
    id: string
    role: 'user' | 'assistant'
    content: string
    toolKind?: AiToolId
    toolTitle?: string
    toolData?: Record<string, unknown>
}

function getCurrentMonthPeriod() {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function shortModelLabel(model: string): string {
    const clean = model.trim()
    if (!clean) return 'Default'
    const parts = clean.split('/')
    return parts[parts.length - 1] || clean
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

export default function AiAssistantPage() {
    const { user } = useAuthStore()
    const [cfg, setCfg] = useState<AiClientConfig>(() => loadAiClientConfig())
    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [isSending, setIsSending] = useState(false)
    const [sendingLabel, setSendingLabel] = useState('Sedang menyusun jawaban...')
    const [chatError, setChatError] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)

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
    const caps = capRes?.data
    const tools = caps?.tools || []
    const hasTools = tools.length > 0
    const canDispatch = tools.some((t) => t.id === 'task-dispatch')
    const canGrade = tools.some((t) => t.id === 'grade-recommend')

    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: Boolean(user && canDispatch) })
    const { data: usersRes } = useApi<ApiListResponse<UserApi>>('/users?limit=100', { immediate: Boolean(user && canGrade) })
    const divisions = divisiRes?.data || []
    const members = (usersRes?.data || []).filter((u) => u.base_role === 'user')

    // Sinkronkan ulang konfigurasi LLM jika pengguna baru selesai mengubahnya di Pengaturan.
    useEffect(() => {
        const refreshCfg = () => setCfg(loadAiClientConfig())
        refreshCfg()
        window.addEventListener('focus', refreshCfg)
        return () => window.removeEventListener('focus', refreshCfg)
    }, [])

    useEffect(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, isSending])

    // Auto-resize textarea tanpa scrollbar kasar untuk 1-4 baris teks.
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

    if (!user) return null

    const activePreset = getPresetById(cfg.provider)
    const isAiReady = Boolean(cfg.apiKey.trim() || caps?.server_key_configured)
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
        const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', content: text }
        const historyPayload = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }))
        setMessages((prev) => [...prev, userMsg])
        if (!textOverride) setInput('')
        setSendingLabel('Sedang menyusun jawaban...')
        setIsSending(true)

        try {
            const res = await apiFetch<ApiDataResponse<{ reply: string }>>('/ai/chat', {
                method: 'POST',
                headers: buildAiRequestHeaders(cfg),
                body: JSON.stringify({ message: text, history: historyPayload }),
            })
            const replyText = res.data?.reply || 'Maaf, belum ada jawaban dari AI.'
            setMessages((prev) => [...prev, { id: `a-${Date.now()}`, role: 'assistant', content: replyText }])
        } catch (err) {
            setChatError(getApiErrorMessage(err, 'Gagal menghubungi Asisten AI.'))
        } finally {
            setIsSending(false)
        }
    }

    const runInventoryAnomaly = async () => {
        if (isSending) return
        setIsToolMenuOpen(false)
        setChatError(null)
        setMessages((prev) => [
            ...prev,
            { id: `u-${Date.now()}`, role: 'user', content: 'Jalankan Deteksi Anomali Inventaris sekarang.' },
        ])
        setSendingLabel('Memindai data peminjaman & kondisi alat...')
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
                    id: `a-${Date.now()}`,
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
                id: `u-${Date.now()}`,
                role: 'user',
                content: `Rekomendasi Bagi Tugas${divName ? ` (${divName})` : ''}: ${desc}`,
            },
        ])
        setSendingLabel('Menganalisis beban kerja anggota divisi...')
        setIsSending(true)
        try {
            const res = await apiFetch<ApiDataResponse<Record<string, unknown>>>('/ai/task-dispatch', {
                method: 'POST',
                headers: buildAiRequestHeaders(cfg),
                body: JSON.stringify({ divisi_id: targetDivId, task_description: desc }),
            })
            const data = res.data || {}
            const recName = String(data.recommended_name || data.recommendation || 'Lihat hasil')
            const reason = String(data.reason || data.raw || '')
            setMessages((prev) => [
                ...prev,
                {
                    id: `a-${Date.now()}`,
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
                id: `u-${Date.now()}`,
                role: 'user',
                content: `Analisis Evaluasi & Grade untuk ${memberName} periode ${periode}.`,
            },
        ])
        setSendingLabel('Menghitung performa & rekomendasi grade...')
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
                    id: `a-${Date.now()}`,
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
            const maintenance = Array.isArray(d.maintenance_alerts) ? d.maintenance_alerts : []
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
                                            : String((item as Record<string, unknown>).nama_alat || (item as Record<string, unknown>).reason || JSON.stringify(item))}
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
                                            : String((item as Record<string, unknown>).nama_alat || (item as Record<string, unknown>).reason || JSON.stringify(item))}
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

    return (
        <div className="flex-1 flex flex-col min-h-0 w-full max-w-3xl mx-auto">
            {/* Minimal Single-Row Top Strip (Gemini / ChatGPT / Claude style) */}
            <div className="shrink-0 flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/70 dark:border-slate-800/80">
                <div className="flex items-center gap-1.5 min-w-0">
                    <Link
                        href="/dashboard"
                        aria-label="Kembali ke Beranda"
                        className="lg:hidden flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 shrink-0 transition-colors"
                    >
                        <ArrowLeft size={18} aria-hidden="true" />
                    </Link>
                    <Link
                        href="/dashboard/settings?tab=ai"
                        className="inline-flex items-center gap-2 min-w-0 max-w-full rounded-xl px-2.5 py-1.5 hover:bg-slate-100/80 dark:hover:bg-slate-800/70 transition-colors"
                        title="Ubah provider & model LLM di Pengaturan"
                    >
                        <span
                            className={`h-2 w-2 rounded-full shrink-0 ${isAiReady ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            aria-hidden="true"
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 truncate">
                            {cfg.apiKey.trim()
                                ? `${activePreset.name} · ${shortModelLabel(cfg.model)}`
                                : caps?.server_key_configured
                                    ? 'Asisten AI · Siap Pakai'
                                    : 'Atur Model LLM'}
                        </span>
                    </Link>
                    {caps?.role_label && (
                        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                            <ShieldCheck size={12} className="text-emerald-500" aria-hidden="true" />
                            {caps.role_label}
                        </span>
                    )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                    {messages.length > 0 && (
                        <button
                            type="button"
                            onClick={() => { setMessages([]); setChatError(null) }}
                            className="inline-flex h-9 items-center gap-1.5 px-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Mulai percakapan baru"
                        >
                            <SquarePen size={15} aria-hidden="true" />
                            <span className="hidden sm:inline">Chat Baru</span>
                        </button>
                    )}
                    <Link
                        href="/dashboard/settings?tab=ai"
                        aria-label="Setelan Model AI"
                        title="Setelan Provider & API Key LLM"
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:text-brand-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-brand-400 dark:hover:bg-slate-800 transition-colors"
                    >
                        <Settings2 size={17} aria-hidden="true" />
                    </Link>
                </div>
            </div>

            {/* Frameless Scrollable Conversation Canvas */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-0.5 py-4">
                {messages.length === 0 ? (
                    <div className="min-h-full flex flex-col">
                        <div className="my-auto w-full max-w-xl mx-auto flex flex-col items-center text-center space-y-5 py-4">
                            <div className="h-12 w-12 rounded-2xl bg-brand-600 text-white flex items-center justify-center shadow-sm shadow-brand-600/25">
                                <Bot size={24} aria-hidden="true" />
                            </div>

                            <div className="space-y-1.5 px-2">
                                <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                                    Halo, {firstName}. Ada yang bisa dibantu?
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                                    {caps?.scope_summary || 'Percakapan dibatasi aman pada data sesuai hak akses akun Anda.'}
                                </p>
                            </div>

                            {!isAiReady && !loadingCaps && (
                                <div className="w-full rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/30 p-3.5 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-bold text-amber-900 dark:text-amber-300">
                                            Hubungkan API Key LLM Gratis
                                        </p>
                                        <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                                            Pilih Google Gemini, Groq, OpenRouter, DeepSeek, atau OpenAI di Setelan AI.
                                        </p>
                                    </div>
                                    <Link
                                        href="/dashboard/settings?tab=ai"
                                        className="inline-flex min-h-[40px] items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0 transition-colors"
                                    >
                                        <KeyRound size={14} aria-hidden="true" /> Atur di Setelan
                                    </Link>
                                </div>
                            )}

                            {/* Prompt Starters */}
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

                            {/* Integrated Specialist Tools (merged directly in chat) */}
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
                                                    className="inline-flex min-h-[40px] items-center gap-2 px-3.5 py-2 rounded-full border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-brand-400 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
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
                                    <div className="h-7 w-7 rounded-full bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 border border-brand-200/70 dark:border-brand-800/60 flex items-center justify-center shrink-0 mt-0.5">
                                        <Bot size={15} aria-hidden="true" />
                                    </div>
                                    <div className="flex-1 min-w-0 space-y-2">
                                        {m.toolKind ? (
                                            renderToolCard(m)
                                        ) : (
                                            <div className="text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words">
                                                {m.content}
                                            </div>
                                        )}
                                        <div className="flex items-center gap-3">
                                            <button
                                                type="button"
                                                onClick={() => copyText(m.id, m.content)}
                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 transition-colors cursor-pointer"
                                            >
                                                {copiedId === m.id ? <Check size={12} className="text-emerald-500" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                                                {copiedId === m.id ? 'Tersalin' : 'Salin'}
                                            </button>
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
                        {chatError.toLowerCase().includes('api key') && (
                            <Link
                                href="/dashboard/settings?tab=ai"
                                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-bold"
                            >
                                Atur Kunci
                            </Link>
                        )}
                        <button type="button" onClick={() => setChatError(null)} aria-label="Tutup pesan error" className="p-1">
                            <X size={14} aria-hidden="true" />
                        </button>
                    </div>
                </div>
            )}

            {/* Floating Pill Composer (Gemini / ChatGPT / Claude style) */}
            <div className="shrink-0 pt-1 pb-1 relative" ref={toolMenuRef}>
                {isToolMenuOpen && hasTools && (
                    <div className="absolute bottom-full left-0 mb-2 w-full sm:w-80 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 z-30 animate-in fade-in slide-in-from-bottom-2 duration-150">
                        <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Alat Analisis Sesuai Peran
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
                        placeholder="Tanya apa saja atau minta bantuan draft konten..."
                        className="w-full resize-none bg-transparent px-1.5 py-0.5 text-[16px] sm:text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none max-h-36"
                    />

                    <div className="flex items-center justify-between gap-2 pt-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                            {hasTools && (
                                <button
                                    type="button"
                                    onClick={() => setIsToolMenuOpen((v) => !v)}
                                    disabled={isSending}
                                    className={`inline-flex h-9 items-center gap-1.5 px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                                        isToolMenuOpen
                                            ? 'bg-brand-50 border-brand-300 text-brand-700 dark:bg-brand-950/60 dark:border-brand-700 dark:text-brand-300'
                                            : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-400'
                                    }`}
                                >
                                    <Plus size={15} aria-hidden="true" className={isToolMenuOpen ? 'rotate-45 transition-transform' : 'transition-transform'} />
                                    <span>Alat</span>
                                </button>
                            )}
                            <Link
                                href="/dashboard/settings?tab=ai"
                                className="hidden sm:inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-brand-600 dark:hover:text-brand-400 truncate px-1.5"
                            >
                                {cfg.apiKey.trim() ? activePreset.name : 'Ganti LLM'}
                            </Link>
                        </div>

                        <button
                            type="submit"
                            disabled={!input.trim() || isSending}
                            aria-label="Kirim pesan"
                            className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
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

            {/* Compact Modal: Rekomendasi Bagi Tugas */}
            <Modal
                isOpen={activeToolModal === 'task-dispatch'}
                onClose={() => setActiveToolModal(null)}
                title="Rekomendasi Bagi Tugas"
                size="md"
            >
                <form onSubmit={runTaskDispatch} className="space-y-4">
                    <p className="text-xs text-slate-500">
                        AI akan membandingkan beban tugas aktif anggota divisi dan menampilkan rekomendasinya langsung di chat.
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
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setActiveToolModal(null)} className="rounded-xl">
                            Batal
                        </Button>
                        <Button type="submit" disabled={!dispatchDesc.trim()} className="rounded-xl">
                            Analisis di Chat
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Compact Modal: Analisis Evaluasi & Grade */}
            <Modal
                isOpen={activeToolModal === 'grade-recommend'}
                onClose={() => setActiveToolModal(null)}
                title="Analisis Evaluasi & Grade"
                size="md"
            >
                <form onSubmit={runGradeRecommend} className="space-y-4">
                    <p className="text-xs text-slate-500">
                        AI menghitung rekomendasi skor teknis dan catatan evaluasi bulanan lalu menampilkannya langsung di chat.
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
                    <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setActiveToolModal(null)} className="rounded-xl">
                            Batal
                        </Button>
                        <Button type="submit" disabled={!gradeUserId} className="rounded-xl">
                            Analisis di Chat
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    )
}
