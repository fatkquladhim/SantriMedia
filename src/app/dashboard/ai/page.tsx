'use client'

import { useEffect, useRef, useState } from 'react'
import {
    Bot, Send, Settings2, Trash2, Copy, Check, Loader2, AlertCircle,
    Users, Award, Wrench, RefreshCw, CheckCircle2, ShieldCheck, KeyRound,
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { TabNav, type TabItem } from '@/components/ui/TabNav'
import type { ApiDataResponse, ApiListResponse, DivisionSummary, UserApi } from '@/types/api'

const CONFIG_STORAGE_KEY = 'sm_ai_byok_config_v1'
const KEY_STORAGE_KEY = 'sm_ai_byok_key_v1'
const DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1'
const DEFAULT_MODEL = 'openrouter/free'

interface AiToolItem {
    id: 'task-dispatch' | 'grade-recommend' | 'inventory-anomaly'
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
}

interface AiModelItem {
    id: string
    name: string
    is_free?: boolean
}

interface ByokConfig {
    baseUrl: string
    apiKey: string
    model: string
}

function loadByokConfig(): ByokConfig {
    if (typeof window === 'undefined') {
        return { baseUrl: DEFAULT_BASE_URL, apiKey: '', model: DEFAULT_MODEL }
    }
    try {
        const raw = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || '{}')
        const apiKey = sessionStorage.getItem(KEY_STORAGE_KEY) || ''
        return {
            baseUrl: raw.baseUrl || DEFAULT_BASE_URL,
            apiKey,
            model: raw.model || DEFAULT_MODEL,
        }
    } catch {
        return { baseUrl: DEFAULT_BASE_URL, apiKey: '', model: DEFAULT_MODEL }
    }
}

function buildAiHeaders(cfg: ByokConfig): Record<string, string> {
    const h: Record<string, string> = {}
    if (cfg.baseUrl.trim()) h['X-AI-Base-Url'] = cfg.baseUrl.trim()
    if (cfg.apiKey.trim()) h['X-AI-Api-Key'] = cfg.apiKey.trim()
    if (cfg.model.trim()) h['X-AI-Model'] = cfg.model.trim()
    return h
}

function getCurrentMonthPeriod() {
    const d = new Date()
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

type WorkspaceTab = 'chat' | 'tools'

export default function AiAssistantPage() {
    const { user } = useAuthStore()
    const [activeTab, setActiveTab] = useState<WorkspaceTab>('chat')
    const [cfg, setCfg] = useState<ByokConfig>(() => loadByokConfig())
    const [isSettingsOpen, setIsSettingsOpen] = useState(false)
    const [models, setModels] = useState<AiModelItem[]>([])
    const [loadingModels, setLoadingModels] = useState(false)
    const [testingConn, setTestingConn] = useState(false)
    const [settingsMsg, setSettingsMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

    const [messages, setMessages] = useState<ChatMessage[]>([])
    const [input, setInput] = useState('')
    const [isSending, setIsSending] = useState(false)
    const [chatError, setChatError] = useState<string | null>(null)
    const [copiedId, setCopiedId] = useState<string | null>(null)
    const chatBottomRef = useRef<HTMLDivElement>(null)

    // Specialist tool states
    const [dispatchDivisiId, setDispatchDivisiId] = useState('')
    const [dispatchDesc, setDispatchDesc] = useState('')
    const [dispatchLoading, setDispatchLoading] = useState(false)
    const [dispatchResult, setDispatchResult] = useState<Record<string, unknown> | null>(null)

    const [gradeUserId, setGradeUserId] = useState('')
    const [gradePeriode, setGradePeriode] = useState(getCurrentMonthPeriod)
    const [gradeLoading, setGradeLoading] = useState(false)
    const [gradeResult, setGradeResult] = useState<Record<string, unknown> | null>(null)

    const [anomalyLoading, setAnomalyLoading] = useState(false)
    const [anomalyResult, setAnomalyResult] = useState<Record<string, unknown> | null>(null)
    const [toolError, setToolError] = useState<string | null>(null)

    const { data: capRes, isLoading: loadingCaps } = useApi<ApiDataResponse<AiCapabilities>>('/ai/capabilities', { immediate: !!user })
    const caps = capRes?.data
    const tools = caps?.tools || []
    const hasTools = tools.length > 0
    const canDispatch = tools.some((t) => t.id === 'task-dispatch')
    const canGrade = tools.some((t) => t.id === 'grade-recommend')
    const canAnomaly = tools.some((t) => t.id === 'inventory-anomaly')

    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: Boolean(user && canDispatch) })
    const { data: usersRes } = useApi<ApiListResponse<UserApi>>('/users?limit=100', { immediate: Boolean(user && canGrade) })
    const divisions = divisiRes?.data || []
    const members = (usersRes?.data || []).filter((u) => u.base_role === 'user')

    useEffect(() => {
        chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, [messages, isSending])

    const isAiReady = Boolean(cfg.apiKey.trim() || caps?.server_key_configured)

    const saveConfig = (next: ByokConfig) => {
        setCfg(next)
        try {
            localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({
                baseUrl: next.baseUrl.trim() || DEFAULT_BASE_URL,
                model: next.model.trim() || DEFAULT_MODEL,
            }))
            if (next.apiKey.trim()) {
                sessionStorage.setItem(KEY_STORAGE_KEY, next.apiKey.trim())
            } else {
                sessionStorage.removeItem(KEY_STORAGE_KEY)
            }
        } catch {}
    }

    const handleLoadModels = async () => {
        setLoadingModels(true)
        setSettingsMsg(null)
        try {
            const res = await apiFetch<ApiDataResponse<AiModelItem[]>>('/ai/models', {
                method: 'POST',
                headers: buildAiHeaders(cfg),
                body: JSON.stringify({ base_url: cfg.baseUrl, model: cfg.model }),
            })
            setModels(res.data || [])
            setSettingsMsg({ type: 'success', text: `Berhasil memuat ${(res.data || []).length} model chat.` })
        } catch (err) {
            setSettingsMsg({ type: 'error', text: getApiErrorMessage(err, 'Gagal memuat daftar model.') })
        } finally {
            setLoadingModels(false)
        }
    }

    const handleTestConnection = async () => {
        setTestingConn(true)
        setSettingsMsg(null)
        try {
            saveConfig(cfg)
            const res = await apiFetch<ApiDataResponse<{ model: string; reply: string }>>('/ai/test', {
                method: 'POST',
                headers: buildAiHeaders(cfg),
                body: JSON.stringify({ base_url: cfg.baseUrl, model: cfg.model }),
            })
            setSettingsMsg({ type: 'success', text: `Terhubung ke ${res.data?.model || cfg.model}.` })
        } catch (err) {
            setSettingsMsg({ type: 'error', text: getApiErrorMessage(err, 'Koneksi AI gagal.') })
        } finally {
            setTestingConn(false)
        }
    }

    const sendMessage = async (textOverride?: string) => {
        const text = (textOverride ?? input).trim()
        if (!text || isSending) return
        setChatError(null)
        const userMsg: ChatMessage = { id: `u-${Date.now()}`, role: 'user', content: text }
        const historyPayload = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }))
        setMessages((prev) => [...prev, userMsg])
        if (!textOverride) setInput('')
        setIsSending(true)

        try {
            const res = await apiFetch<ApiDataResponse<{ reply: string }>>('/ai/chat', {
                method: 'POST',
                headers: buildAiHeaders(cfg),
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

    const copyText = async (id: string, text: string) => {
        try {
            await navigator.clipboard.writeText(text)
            setCopiedId(id)
            window.setTimeout(() => setCopiedId(null), 1600)
        } catch {}
    }

    const runTaskDispatch = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!dispatchDesc.trim()) return
        setDispatchLoading(true)
        setToolError(null)
        try {
            const res = await apiFetch<ApiDataResponse<Record<string, unknown>>>('/ai/task-dispatch', {
                method: 'POST',
                headers: buildAiHeaders(cfg),
                body: JSON.stringify({
                    divisi_id: dispatchDivisiId || user?.divisiId || undefined,
                    task_description: dispatchDesc.trim(),
                }),
            })
            setDispatchResult(res.data || null)
        } catch (err) {
            setToolError(getApiErrorMessage(err, 'Gagal menjalankan rekomendasi bagi tugas.'))
        } finally {
            setDispatchLoading(false)
        }
    }

    const runGradeRecommend = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!gradeUserId) return
        setGradeLoading(true)
        setToolError(null)
        try {
            const res = await apiFetch<ApiDataResponse<Record<string, unknown>>>(
                `/ai/grade-recommend/${gradeUserId}?periode=${encodeURIComponent(gradePeriode)}`,
                { headers: buildAiHeaders(cfg) }
            )
            setGradeResult(res.data || null)
        } catch (err) {
            setToolError(getApiErrorMessage(err, 'Gagal menjalankan analisis evaluasi.'))
        } finally {
            setGradeLoading(false)
        }
    }

    const runInventoryAnomaly = async () => {
        setAnomalyLoading(true)
        setToolError(null)
        try {
            const res = await apiFetch<ApiDataResponse<Record<string, unknown>>>('/ai/inventory-anomaly', {
                headers: buildAiHeaders(cfg),
            })
            setAnomalyResult(res.data || null)
        } catch (err) {
            setToolError(getApiErrorMessage(err, 'Gagal mendeteksi anomali alat.'))
        } finally {
            setAnomalyLoading(false)
        }
    }

    if (!user) return null

    const workspaceTabs: TabItem<WorkspaceTab>[] = [
        { id: 'chat', label: 'Chat Asisten', icon: Bot },
        { id: 'tools', label: `Alat Khusus (${tools.length})`, icon: Wrench },
    ]

    return (
        <div className="space-y-4 pb-6">
            {/* Compact Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 shadow-xs">
                <div className="flex items-start gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-xl bg-brand-600 text-white flex items-center justify-center shrink-0">
                        <Bot size={20} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 leading-tight">
                                Asisten Santri Media
                            </h1>
                            {caps && (
                                <Badge variant="info" className="text-[11px] font-bold">
                                    {caps.role_label}
                                </Badge>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                            <ShieldCheck size={13} className="text-emerald-500 shrink-0" aria-hidden="true" />
                            <span className="truncate">{caps?.scope_summary || 'Konteks data dibatasi otomatis sesuai izin peran Anda.'}</span>
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        isAiReady
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}>
                        <span className={`h-2 w-2 rounded-full ${isAiReady ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
                        {cfg.apiKey.trim() ? 'Kunci BYOK' : caps?.server_key_configured ? 'Siap Pakai' : 'Perlu API Key'}
                    </span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => { setSettingsMsg(null); setIsSettingsOpen(true) }}
                        className="rounded-xl"
                    >
                        <Settings2 size={15} aria-hidden="true" /> Pengaturan AI
                    </Button>
                </div>
            </div>

            {hasTools && (
                <TabNav
                    tabs={workspaceTabs}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                    ariaLabel="Mode Asisten AI"
                />
            )}

            {/* TAB 1: CHAT ASISTEN (UNTUK SEMUA USER SESUAI IZIN) */}
            {activeTab === 'chat' && (
                <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-xs flex flex-col min-h-[480px] h-[calc(100dvh-17.5rem)] lg:h-[calc(100dvh-16rem)] overflow-hidden">
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500">
                        <span>Percakapan dibatasi aman pada data sesuai hak akses Anda.</span>
                        {messages.length > 0 && (
                            <button
                                type="button"
                                onClick={() => { setMessages([]); setChatError(null) }}
                                className="inline-flex items-center gap-1 font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
                            >
                                <Trash2 size={13} aria-hidden="true" /> Bersihkan
                            </button>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3.5 custom-scrollbar">
                        {messages.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4 py-6">
                                <div className="h-12 w-12 rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 flex items-center justify-center border border-brand-200/70">
                                    <Bot size={24} aria-hidden="true" />
                                </div>
                                <div className="space-y-1">
                                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                                        Apa yang bisa dibantu hari ini, {user.fullName?.split(' ')[0] || 'Sobat'}?
                                    </h2>
                                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                                        Pilih pertanyaan cepat di bawah atau tulis kebutuhan Anda langsung.
                                    </p>
                                </div>
                                {!isAiReady && !loadingCaps && (
                                    <div className="w-full rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex flex-col sm:flex-row items-center justify-between gap-2">
                                        <span>API Key belum aktif. Masukkan kunci OpenRouter Anda di Pengaturan AI.</span>
                                        <Button type="button" size="sm" variant="outline" onClick={() => setIsSettingsOpen(true)} className="rounded-lg shrink-0">
                                            <KeyRound size={13} aria-hidden="true" /> Atur Kunci
                                        </Button>
                                    </div>
                                )}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full">
                                    {(caps?.quick_prompts || []).map((qp) => (
                                        <button
                                            key={qp.label}
                                            type="button"
                                            onClick={() => sendMessage(qp.prompt)}
                                            disabled={isSending}
                                            className="text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 hover:border-brand-400 hover:bg-brand-50/40 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                        >
                                            {qp.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            messages.map((m) => (
                                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                    <div className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                                        m.role === 'user'
                                            ? 'bg-brand-600 text-white rounded-br-sm'
                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-sm border border-slate-200/70 dark:border-slate-700'
                                    }`}>
                                        {m.content}
                                        {m.role === 'assistant' && (
                                            <div className="mt-2 pt-1.5 border-t border-slate-200/60 dark:border-slate-700 flex justify-end">
                                                <button
                                                    type="button"
                                                    onClick={() => copyText(m.id, m.content)}
                                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-brand-600 cursor-pointer"
                                                >
                                                    {copiedId === m.id ? <Check size={12} className="text-emerald-500" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                                                    {copiedId === m.id ? 'Tersalin' : 'Salin'}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                        {isSending && (
                            <div className="flex justify-start">
                                <div className="rounded-2xl rounded-bl-sm bg-slate-100 dark:bg-slate-800 px-4 py-3 text-xs text-slate-500 inline-flex items-center gap-2">
                                    <Loader2 size={14} className="animate-spin text-brand-600" aria-hidden="true" />
                                    Asisten sedang menyusun jawaban...
                                </div>
                            </div>
                        )}
                        <div ref={chatBottomRef} />
                    </div>

                    {chatError && (
                        <div className="mx-4 mb-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2 min-w-0">
                                <AlertCircle size={15} className="shrink-0" aria-hidden="true" />
                                <span className="break-words">{chatError}</span>
                            </span>
                            {chatError.toLowerCase().includes('api key') && (
                                <Button type="button" size="sm" variant="outline" onClick={() => setIsSettingsOpen(true)} className="shrink-0 rounded-lg">
                                    Atur Kunci
                                </Button>
                            )}
                        </div>
                    )}

                    <form
                        onSubmit={(e) => { e.preventDefault(); sendMessage() }}
                        className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-end gap-2 bg-slate-50/60 dark:bg-slate-900"
                    >
                        <textarea
                            rows={1}
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault()
                                    sendMessage()
                                }
                            }}
                            placeholder="Tulis pertanyaan atau minta bantuan draft konten..."
                            className="flex-1 min-h-[44px] max-h-28 resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-[16px] sm:text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        />
                        <Button type="submit" disabled={!input.trim() || isSending} isLoading={isSending} className="rounded-xl shrink-0">
                            <Send size={15} aria-hidden="true" />
                            <span className="hidden sm:inline">Kirim</span>
                        </Button>
                    </form>
                </div>
            )}

            {/* TAB 2: ALAT KHUSUS SESUAI IZIN PERAN */}
            {activeTab === 'tools' && hasTools && (
                <div className="space-y-4">
                    {toolError && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700 flex items-center gap-2">
                            <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                            <span>{toolError}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {canDispatch && (
                            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs">
                                <div className="flex items-center gap-2.5">
                                    <div className="h-9 w-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                                        <Users size={18} aria-hidden="true" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">Rekomendasi Bagi Tugas</h2>
                                        <p className="text-xs text-slate-500">Pilih anggota paling luang berdasarkan beban kerja aktif.</p>
                                    </div>
                                </div>
                                <form onSubmit={runTaskDispatch} className="space-y-3">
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
                                    <Button type="submit" isLoading={dispatchLoading} className="w-full sm:w-auto rounded-xl">
                                        Cari Anggota Terbaik
                                    </Button>
                                </form>
                                {dispatchResult && (
                                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-1.5 text-xs">
                                        <p className="font-bold text-emerald-900">
                                            Rekomendasi: {String(dispatchResult.recommended_name || dispatchResult.recommendation || 'Lihat hasil')}
                                        </p>
                                        {Boolean(dispatchResult.reason || dispatchResult.raw) && (
                                            <p className="text-emerald-800 leading-relaxed whitespace-pre-wrap">
                                                {String(dispatchResult.reason || dispatchResult.raw)}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </section>
                        )}

                        {canGrade && (
                            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs">
                                <div className="flex items-center gap-2.5">
                                    <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                                        <Award size={18} aria-hidden="true" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">Analisis Evaluasi &amp; Grade</h2>
                                        <p className="text-xs text-slate-500">Hitung rekomendasi skor teknis dan catatan evaluasi bulanan.</p>
                                    </div>
                                </div>
                                <form onSubmit={runGradeRecommend} className="space-y-3">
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
                                    <Button type="submit" isLoading={gradeLoading} className="w-full sm:w-auto rounded-xl">
                                        Hitung Rekomendasi Grade
                                    </Button>
                                </form>
                                {gradeResult && (
                                    <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-3.5 space-y-1.5 text-xs">
                                        <div className="flex items-center gap-2">
                                            <Badge variant="info" className="font-bold">Grade {String(gradeResult.recommended_grade || '-')}</Badge>
                                            {gradeResult.skor_teknis !== undefined && (
                                                <span className="font-mono font-bold text-slate-800">Skor: {String(gradeResult.skor_teknis)}</span>
                                            )}
                                        </div>
                                        <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                                            {String(gradeResult.catatan_ai || gradeResult.raw || '')}
                                        </p>
                                    </div>
                                )}
                            </section>
                        )}

                        {canAnomaly && (
                            <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4 shadow-xs lg:col-span-2">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5">
                                        <div className="h-9 w-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                            <Wrench size={18} aria-hidden="true" />
                                        </div>
                                        <div>
                                            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">Deteksi Anomali Inventaris</h2>
                                            <p className="text-xs text-slate-500">Periksa peminjaman alat yang terlalu lama &amp; jadwal perawatan unit.</p>
                                        </div>
                                    </div>
                                    <Button type="button" onClick={runInventoryAnomaly} isLoading={anomalyLoading} className="rounded-xl shrink-0">
                                        <RefreshCw size={15} aria-hidden="true" /> Pindai Inventaris
                                    </Button>
                                </div>
                                {anomalyResult && (
                                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-xs">
                                        <p className="font-semibold text-slate-800 whitespace-pre-wrap">
                                            {String(anomalyResult.summary || anomalyResult.raw || 'Pemindaian selesai.')}
                                        </p>
                                        {Array.isArray(anomalyResult.overdue_borrows) && anomalyResult.overdue_borrows.length > 0 && (
                                            <div className="space-y-1 pt-1">
                                                <p className="font-bold text-rose-700">Peminjaman Perlu Tindak Lanjut:</p>
                                                {(anomalyResult.overdue_borrows as Array<Record<string, unknown>>).map((o, i) => (
                                                    <p key={i} className="text-slate-700">
                                                        • <strong>{String(o.alat_nama || '')}</strong> ({String(o.peminjam || '-')}, {String(o.hari_dipinjam || 0)} hari): {String(o.suggestion || '')}
                                                    </p>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </section>
                        )}
                    </div>
                </div>
            )}

            {/* Modal Pengaturan AI (BYOK / Model) */}
            <Modal
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                title="Pengaturan Koneksi AI"
                description={
                    caps?.server_key_configured
                        ? 'Server sudah menyediakan kunci AI bawaan. Isi form ini hanya jika ingin memakai API Key atau model pribadi (BYOK).'
                        : 'Masukkan API Key OpenRouter (atau endpoint OpenAI-compatible HTTPS) untuk mengaktifkan Asisten AI.'
                }
                footer={
                    <>
                        <Button type="button" variant="outline" onClick={handleTestConnection} isLoading={testingConn}>
                            Tes Koneksi
                        </Button>
                        <Button
                            type="button"
                            onClick={() => {
                                saveConfig(cfg)
                                setIsSettingsOpen(false)
                            }}
                        >
                            Simpan Pengaturan
                        </Button>
                    </>
                }
            >
                <div className="space-y-4">
                    {settingsMsg && (
                        <div className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                            settingsMsg.type === 'success'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}>
                            {settingsMsg.type === 'success'
                                ? <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
                                : <AlertCircle size={15} className="shrink-0" aria-hidden="true" />}
                            <span>{settingsMsg.text}</span>
                        </div>
                    )}

                    <Input
                        label="Base URL Endpoint (HTTPS)"
                        value={cfg.baseUrl}
                        onChange={(e) => setCfg({ ...cfg, baseUrl: e.target.value })}
                        placeholder={DEFAULT_BASE_URL}
                    />
                    <Input
                        label="API Key Pribadi"
                        optional={Boolean(caps?.server_key_configured)}
                        type="password"
                        value={cfg.apiKey}
                        onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                        placeholder="sk-or-v1-..."
                    />
                    <div className="space-y-1.5">
                        <div className="flex items-end gap-2">
                            <div className="flex-1">
                                <Input
                                    label="Model Chat"
                                    value={cfg.model}
                                    onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
                                    placeholder={DEFAULT_MODEL}
                                />
                            </div>
                            <Button type="button" variant="outline" onClick={handleLoadModels} isLoading={loadingModels} className="shrink-0">
                                Muat Model
                            </Button>
                        </div>
                        {models.length > 0 && (
                            <Select
                                value={cfg.model}
                                onChange={(e) => setCfg({ ...cfg, model: e.target.value })}
                                options={models.map((m) => ({
                                    value: m.id,
                                    label: `${m.is_free ? '[Gratis] ' : ''}${m.id}`,
                                }))}
                                placeholder="Pilih model dari daftar..."
                            />
                        )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                        API Key pribadi disimpan sementara di sesi browser (hilang saat tab ditutup) dan tidak disimpan di database.
                    </p>
                </div>
            </Modal>
        </div>
    )
}
