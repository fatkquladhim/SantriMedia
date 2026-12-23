'use client'

import { useMemo, useState } from 'react'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Input } from '@/components/ui/Input'
import {
    Award, UserCheck, ShieldCheck, ShieldAlert, PlayCircle, RefreshCw,
    KeyRound, Eye, EyeOff, PlugZap, Trash2, CheckCircle2, AlertCircle,
    FileText, Copy, Check, ChevronDown, Clock, Wrench
} from 'lucide-react'
import type { ApiDataResponse, ApiListResponse, DivisionSummary, UserApi } from '@/types/api'
import { getApiListData } from '@/types/api'

type AgentKind = 'dispatcher' | 'grading' | 'anomaly' | 'system'

type LogEntry = {
    id: string
    time: string
    agent: string
    kind: AgentKind
    payload?: unknown
    errorText?: string
}

interface OverdueBorrowItem {
    alat_nama?: string
    peminjam?: string
    hari_dipinjam?: number
    severity?: string
    suggestion?: string
}

interface MaintenanceItem {
    alat_nama?: string
    last_maintenance?: string | null
    recommendation?: string
}

interface InventoryAnomalyResult {
    overdue_borrows?: OverdueBorrowItem[]
    maintenance_needed?: MaintenanceItem[]
    summary?: string
}

interface TaskDispatcherResult {
    recommended_member_id?: string
    recommended_name?: string
    reason?: string
    recommendation?: string
    workload_summary?: Array<{ name?: string; active_tasks?: number }>
}

interface GradingAssistantResult {
    recommended_grade?: string
    skor_teknis?: number
    skor_final?: number
    catatan_ai?: string
}

function getSeverityMeta(severity?: string): { variant: 'error' | 'warning' | 'default'; label: string } {
    const normalized = String(severity || '').toLowerCase()
    if (normalized === 'high' || normalized === 'tinggi') return { variant: 'error', label: 'Tinggi' }
    if (normalized === 'medium' || normalized === 'sedang') return { variant: 'warning', label: 'Sedang' }
    return { variant: 'default', label: 'Rendah' }
}

function getGradeBoxClass(grade?: string): string {
    const upper = String(grade || '').trim().toUpperCase()
    if (upper.startsWith('A')) return 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300'
    if (upper.startsWith('B')) return 'bg-brand-50 border-brand-200 text-brand-700 dark:bg-brand-500/15 dark:border-brand-500/30 dark:text-brand-300'
    if (upper.startsWith('C')) return 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-500/15 dark:border-amber-500/30 dark:text-amber-300'
    if (upper.startsWith('D') || upper.startsWith('E')) return 'bg-rose-50 border-rose-200 text-rose-700 dark:bg-rose-500/15 dark:border-rose-500/30 dark:text-rose-300'
    return 'bg-slate-100 border-slate-200 text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-100'
}

function formatKeyLabel(key: string): string {
    return key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

function getLogPreview(entry: LogEntry): string {
    if (entry.errorText) return entry.errorText
    if (!entry.payload || typeof entry.payload !== 'object') {
        return typeof entry.payload === 'string' ? entry.payload : 'Eksekusi selesai'
    }
    const obj = entry.payload as Record<string, unknown>
    if (entry.kind === 'anomaly') {
        const res = obj as InventoryAnomalyResult
        if (res.summary) return res.summary
        const overdue = res.overdue_borrows?.length || 0
        const maint = res.maintenance_needed?.length || 0
        return `${overdue} terlambat, ${maint} perlu perhatian`
    }
    if (entry.kind === 'dispatcher') {
        const res = obj as TaskDispatcherResult
        if (res.recommended_name) return `Rekomendasi: ${res.recommended_name}`
        if (res.recommendation) return res.recommendation
    }
    if (entry.kind === 'grading') {
        const res = obj as GradingAssistantResult
        if (res.recommended_grade) {
            return `Grade ${res.recommended_grade}${typeof res.skor_final === 'number' ? ` (Skor ${res.skor_final})` : ''}`
        }
    }
    return typeof obj.summary === 'string' ? obj.summary : 'Hasil analisis tersedia'
}

function CopyResultButton({ payload, errorText }: { payload?: unknown; errorText?: string }) {
    const [copied, setCopied] = useState(false)

    const handleCopy = async () => {
        const text = errorText
            ? errorText
            : typeof payload === 'string'
                ? payload
                : JSON.stringify(payload ?? {}, null, 2)
        try {
            await navigator.clipboard.writeText(text)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
        } catch {
            // Abaikan jika izin clipboard diblokir browser
        }
    }

    return (
        <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="gap-1.5 text-xs shrink-0"
        >
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            {copied ? 'Tersalin' : 'Salin'}
        </Button>
    )
}

function RawJsonDetails({ payload }: { payload: unknown }) {
    if (payload === undefined) return null
    return (
        <details className="group rounded-xl border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50">
            <summary className="flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer list-none min-h-[44px] sm:min-h-0">
                <span>Lihat JSON mentah</span>
                <ChevronDown size={15} className="transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="px-3.5 pb-3.5 pt-0">
                <pre className="p-3 rounded-lg bg-white border border-slate-200 text-xs font-mono text-slate-800 overflow-x-auto whitespace-pre-wrap break-words dark:bg-slate-950 dark:border-slate-800 dark:text-slate-200">
                    {typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2)}
                </pre>
            </div>
        </details>
    )
}

function AiResultBody({ entry }: { entry: LogEntry }) {
    if (entry.errorText) {
        return (
            <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-200 flex items-start gap-2.5 text-sm leading-relaxed">
                <AlertCircle size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
                <p className="min-w-0 break-words">{entry.errorText}</p>
            </div>
        )
    }

    const payload = entry.payload
    if (!payload) return null

    if (entry.kind === 'anomaly' && typeof payload === 'object') {
        const data = payload as InventoryAnomalyResult
        const overdue = Array.isArray(data.overdue_borrows) ? data.overdue_borrows : []
        const maintenance = Array.isArray(data.maintenance_needed) ? data.maintenance_needed : []

        return (
            <div className="space-y-4">
                {data.summary && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 sm:p-4 dark:bg-slate-800/60 dark:border-slate-700">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                            Ringkasan Analisis
                        </p>
                        <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-100 break-words">
                            {data.summary}
                        </p>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Peminjaman Terlambat</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">{overdue.length}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                        <p className="text-xs text-slate-500 dark:text-slate-400">Perlu Perhatian</p>
                        <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5 tabular-nums">{maintenance.length}</p>
                    </div>
                </div>

                <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Clock size={15} className="text-amber-600 dark:text-amber-400" aria-hidden="true" />
                        Peminjaman Terlambat
                    </h3>
                    {overdue.length === 0 ? (
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                            Tidak ada peminjaman yang melewati batas waktu.
                        </p>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {overdue.map((item, idx) => {
                                const sev = getSeverityMeta(item.severity)
                                return (
                                    <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-900">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 break-words">
                                                    {item.alat_nama || 'Alat tanpa nama'}
                                                </p>
                                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                                    Peminjam: {item.peminjam || '-'} ({item.hari_dipinjam ?? 0} hari)
                                                </p>
                                            </div>
                                            <Badge variant={sev.variant} className="shrink-0">{sev.label}</Badge>
                                        </div>
                                        {item.suggestion && (
                                            <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 break-words">
                                                {item.suggestion}
                                            </p>
                                        )}
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </div>

                <div className="space-y-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Wrench size={15} className="text-brand-600 dark:text-brand-400" aria-hidden="true" />
                        Alat Perlu Perhatian &amp; Maintenance
                    </h3>
                    {maintenance.length === 0 ? (
                        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900/50">
                            Semua peralatan dalam kondisi terawat.
                        </p>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {maintenance.map((item, idx) => (
                                <div key={idx} className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5 dark:border-slate-800 dark:bg-slate-900">
                                    <div className="flex items-start justify-between gap-2">
                                        <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 break-words">
                                            {item.alat_nama || 'Peralatan'}
                                        </p>
                                        <Badge variant="outline" className="shrink-0 text-[11px]">
                                            {item.last_maintenance ? `Servis: ${item.last_maintenance}` : 'Belum diservis'}
                                        </Badge>
                                    </div>
                                    {item.recommendation && (
                                        <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 break-words">
                                            {item.recommendation}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        )
    }

    if (entry.kind === 'dispatcher' && typeof payload === 'object') {
        const data = payload as TaskDispatcherResult
        const workloads = Array.isArray(data.workload_summary) ? data.workload_summary : []

        return (
            <div className="space-y-4">
                <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-4 dark:border-brand-700/40 dark:bg-brand-900/20">
                    <p className="text-xs font-medium text-brand-700 dark:text-brand-300">
                        Anggota Direkomendasikan
                    </p>
                    <p className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                        {data.recommended_name || data.recommendation || 'Tidak ada rekomendasi'}
                    </p>
                    {data.reason && (
                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 mt-2 break-words">
                            {data.reason}
                        </p>
                    )}
                </div>

                {workloads.length > 0 && (
                    <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            Ringkasan Beban Kerja Divisi
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {workloads.map((w, idx) => {
                                const isPicked = Boolean(
                                    data.recommended_name &&
                                    w.name &&
                                    w.name.toLowerCase() === data.recommended_name.toLowerCase()
                                )
                                return (
                                    <div
                                        key={idx}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                                    >
                                        <span className="text-sm font-medium text-slate-800 dark:text-slate-100 truncate">
                                            {w.name || '-'}
                                        </span>
                                        <Badge variant={isPicked ? 'success' : 'default'} className="shrink-0 tabular-nums">
                                            {w.active_tasks ?? 0} tugas aktif
                                        </Badge>
                                    </div>
                                )
                            })}
                        </div>
                    </div>
                )}
            </div>
        )
    }

    if (entry.kind === 'grading' && typeof payload === 'object') {
        const data = payload as GradingAssistantResult
        return (
            <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-stretch gap-3">
                    <div className={`rounded-xl border px-5 py-4 flex flex-col items-center justify-center min-w-[110px] ${getGradeBoxClass(data.recommended_grade)}`}>
                        <span className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Grade</span>
                        <span className="text-3xl font-extrabold leading-tight mt-0.5">
                            {data.recommended_grade || '-'}
                        </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 flex-1">
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Skor Teknis</p>
                            <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                                {typeof data.skor_teknis === 'number' ? data.skor_teknis : '-'}
                            </p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Skor Final</p>
                            <p className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                                {typeof data.skor_final === 'number' ? data.skor_final : '-'}
                            </p>
                        </div>
                    </div>
                </div>

                {data.catatan_ai && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 sm:p-4 dark:bg-slate-800/60 dark:border-slate-700">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                            Catatan Evaluasi
                        </p>
                        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 break-words">
                            {data.catatan_ai}
                        </p>
                    </div>
                )}
            </div>
        )
    }

    if (typeof payload === 'object' && !Array.isArray(payload)) {
        const entries = Object.entries(payload as Record<string, unknown>)
        return (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {entries.map(([key, val]) => (
                    <div key={key} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/50">
                        <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{formatKeyLabel(key)}</dt>
                        <dd className="text-sm text-slate-800 dark:text-slate-100 mt-1 break-words">
                            {typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean'
                                ? String(val)
                                : JSON.stringify(val)}
                        </dd>
                    </div>
                ))}
            </dl>
        )
    }

    return (
        <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200 break-words">
            {typeof payload === 'string' ? payload : JSON.stringify(payload, null, 2)}
        </p>
    )
}

interface AiByokConfig {
    baseUrl: string
    apiKey: string
    model: string
}

interface RemoteModelOption {
    id: string
    name: string
    is_free: boolean
}

const AI_CONFIG_KEY = 'sm_ai_byok_config_v1'
const DEFAULT_AI_CONFIG: AiByokConfig = {
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    model: 'openrouter/free',
}

const MODEL_PRESETS = [
    { id: 'openrouter/free', label: 'OpenRouter Free' },
    { id: 'google/gemini-2.0-flash-001', label: 'Gemini 2.0 Flash' },
    { id: 'meta-llama/llama-3.3-70b-instruct:free', label: 'Llama 3.3 70B Free' },
    { id: 'openai/gpt-4o-mini', label: 'GPT-4o Mini' },
]

const AI_KEY_SESSION_KEY = 'sm_ai_byok_key_v1'
let logSeq = 0

function nextLogMeta() {
    logSeq += 1
    return {
        id: `log-${logSeq}`,
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    }
}

function loadAiConfig(): AiByokConfig {
    if (typeof window === 'undefined') return DEFAULT_AI_CONFIG
    try {
        const raw = localStorage.getItem(AI_CONFIG_KEY)
        const parsed = raw ? (JSON.parse(raw) as Partial<AiByokConfig>) : {}
        // Bersihkan legacy apiKey dari localStorage agar tidak tersimpan permanen di komputer bersama.
        if (parsed.apiKey) {
            sessionStorage.setItem(AI_KEY_SESSION_KEY, parsed.apiKey)
            localStorage.setItem(AI_CONFIG_KEY, JSON.stringify({
                baseUrl: parsed.baseUrl || DEFAULT_AI_CONFIG.baseUrl,
                model: parsed.model || DEFAULT_AI_CONFIG.model,
            }))
        }
        const sessionKey = sessionStorage.getItem(AI_KEY_SESSION_KEY) || ''
        return {
            baseUrl: parsed.baseUrl || DEFAULT_AI_CONFIG.baseUrl,
            apiKey: sessionKey,
            model: parsed.model || DEFAULT_AI_CONFIG.model,
        }
    } catch {
        return DEFAULT_AI_CONFIG
    }
}

export default function AdminAiAgentPage() {
    const { data: divisionsData } = useApi<ApiListResponse<DivisionSummary> | DivisionSummary[]>('/divisi', { immediate: true })
    const { data: usersData } = useApi<ApiListResponse<UserApi>>('/users', { immediate: true })

    const divisions = getApiListData(divisionsData)
    const users = usersData?.data || []

    const [aiConfig, setAiConfig] = useState<AiByokConfig>(loadAiConfig)
    const [showApiKey, setShowApiKey] = useState(false)
    const [testStatus, setTestStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
    const [isTesting, setIsTesting] = useState(false)
    const [availableModels, setAvailableModels] = useState<RemoteModelOption[]>([])
    const [modelFilter, setModelFilter] = useState('')
    const [isLoadingModels, setIsLoadingModels] = useState(false)

    const [divisiId, setDivisiId] = useState('')
    const [taskDesc, setTaskDesc] = useState('Liputan dokumentasi foto dan video kegiatan kajian akbar')
    const [selectedUserId, setSelectedUserId] = useState('')
    const [periode, setPeriode] = useState(() => new Date().toISOString().slice(0, 7))
    const [runningAgent, setRunningAgent] = useState<string | null>(null)
    const [logs, setLogs] = useState<LogEntry[]>([])

    const appendLog = (kind: AgentKind, agent: string, options: { payload?: unknown; errorText?: string }) => {
        const { id, time } = nextLogMeta()
        setLogs((prev) => [{ id, time, agent, kind, ...options }, ...prev.slice(0, 19)])
    }

    const persistConfig = (next: AiByokConfig) => {
        setAiConfig(next)
        if (typeof window !== 'undefined') {
            localStorage.setItem(AI_CONFIG_KEY, JSON.stringify({
                baseUrl: next.baseUrl,
                model: next.model,
            }))
            if (next.apiKey.trim()) {
                sessionStorage.setItem(AI_KEY_SESSION_KEY, next.apiKey)
            } else {
                sessionStorage.removeItem(AI_KEY_SESSION_KEY)
            }
        }
    }

    const buildByokHeaders = () => ({
        'X-AI-Base-Url': aiConfig.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
        'X-AI-Api-Key': aiConfig.apiKey.trim(),
        'X-AI-Model': aiConfig.model.trim() || DEFAULT_AI_CONFIG.model,
    })

    const ensureConfigured = (agentName: string): boolean => {
        if (!aiConfig.apiKey.trim()) {
            const msg = 'API Key AI belum diisi. Masukkan Base URL dan API Key Anda terlebih dahulu.'
            setTestStatus({ type: 'error', message: msg })
            appendLog('system', agentName, { errorText: msg })
            return false
        }
        return true
    }

    const handleSaveConfig = (e: React.FormEvent) => {
        e.preventDefault()
        persistConfig({
            baseUrl: aiConfig.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
            apiKey: aiConfig.apiKey.trim(),
            model: aiConfig.model.trim() || DEFAULT_AI_CONFIG.model,
        })
        setTestStatus({ type: 'success', message: 'Konfigurasi AI tersimpan di browser Anda.' })
    }

    const handleClearKey = () => {
        const cleared = { ...aiConfig, apiKey: '' }
        persistConfig(cleared)
        setAvailableModels([])
        setTestStatus(null)
    }

    const handleLoadModels = async () => {
        setIsLoadingModels(true)
        setTestStatus(null)
        try {
            const res = await apiFetch<ApiDataResponse<RemoteModelOption[]>>('/ai/models', {
                method: 'POST',
                headers: buildByokHeaders(),
                body: JSON.stringify({
                    base_url: aiConfig.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
                    api_key: aiConfig.apiKey.trim(),
                }),
            })
            const models = res.data || []
            setAvailableModels(models)
            if (models.length === 0) {
                setTestStatus({ type: 'error', message: 'Tidak ditemukan model chat yang kompatibel pada endpoint ini.' })
            }
        } catch (err) {
            setTestStatus({
                type: 'error',
                message: getApiErrorMessage(err, 'Gagal memuat daftar model dari endpoint Anda.'),
            })
        } finally {
            setIsLoadingModels(false)
        }
    }

    const filteredModels = useMemo(() => {
        const q = modelFilter.trim().toLowerCase()
        if (!q) return availableModels
        return availableModels.filter((m) => m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q))
    }, [availableModels, modelFilter])

    const handleTestConnection = async () => {
        if (!ensureConfigured('Koneksi AI')) return
        setIsTesting(true)
        setTestStatus(null)
        try {
            persistConfig({
                baseUrl: aiConfig.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
                apiKey: aiConfig.apiKey.trim(),
                model: aiConfig.model.trim() || DEFAULT_AI_CONFIG.model,
            })
            const res = await apiFetch<ApiDataResponse<{ model: string; reply: string }>>('/ai/test', {
                method: 'POST',
                headers: buildByokHeaders(),
                body: JSON.stringify({
                    base_url: aiConfig.baseUrl.trim() || DEFAULT_AI_CONFIG.baseUrl,
                    api_key: aiConfig.apiKey.trim(),
                    model: aiConfig.model.trim() || DEFAULT_AI_CONFIG.model,
                }),
            })
            setTestStatus({
                type: 'success',
                message: `Terhubung ke model ${res.data.model} (Balasan: "${res.data.reply}")`,
            })
        } catch (err) {
            setTestStatus({
                type: 'error',
                message: getApiErrorMessage(err, 'Gagal menghubungi endpoint AI Anda.'),
            })
        } finally {
            setIsTesting(false)
        }
    }

    const runTaskDispatcher = async () => {
        if (!ensureConfigured('Task Dispatcher')) return
        const targetDivisi = divisiId || divisions[0]?.id
        if (!targetDivisi) {
            appendLog('dispatcher', 'Task Dispatcher', { errorText: 'Pilih divisi terlebih dahulu.' })
            return
        }
        setRunningAgent('dispatcher')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>('/ai/task-dispatch', {
                method: 'POST',
                headers: buildByokHeaders(),
                body: JSON.stringify({ divisi_id: targetDivisi, task_description: taskDesc }),
            })
            appendLog('dispatcher', 'Task Dispatcher', { payload: res.data })
        } catch (err) {
            appendLog('dispatcher', 'Task Dispatcher', {
                errorText: getApiErrorMessage(err, 'Gagal menjalankan Task Dispatcher.'),
            })
        } finally {
            setRunningAgent(null)
        }
    }

    const runGradingAssistant = async () => {
        if (!ensureConfigured('Grading Assistant')) return
        const targetUser = selectedUserId || users[0]?.id
        if (!targetUser) {
            appendLog('grading', 'Grading Assistant', { errorText: 'Pilih anggota terlebih dahulu.' })
            return
        }
        setRunningAgent('grading')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>(`/ai/grade-recommend/${targetUser}?periode=${encodeURIComponent(periode)}`, {
                headers: buildByokHeaders(),
            })
            appendLog('grading', 'Grading Assistant', { payload: res.data })
        } catch (err) {
            appendLog('grading', 'Grading Assistant', {
                errorText: getApiErrorMessage(err, 'Gagal menjalankan Grading Assistant.'),
            })
        } finally {
            setRunningAgent(null)
        }
    }

    const runInventoryAnomaly = async () => {
        if (!ensureConfigured('Inventory Anomaly')) return
        setRunningAgent('anomaly')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>('/ai/inventory-anomaly', {
                headers: buildByokHeaders(),
            })
            appendLog('anomaly', 'Inventory Anomaly', { payload: res.data })
        } catch (err) {
            appendLog('anomaly', 'Inventory Anomaly', {
                errorText: getApiErrorMessage(err, 'Gagal menjalankan deteksi anomali inventaris.'),
            })
        } finally {
            setRunningAgent(null)
        }
    }

    const isKeyReady = Boolean(aiConfig.apiKey.trim())

    return (
        <div className="space-y-5 sm:space-y-6 animate-in fade-in duration-500 pb-24 sm:pb-16">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
                <div className="hidden lg:block">
                    <h1 className="text-2xl font-bold text-slate-900">Panel AI Agent</h1>
                    <p className="text-slate-500 text-sm mt-0.5">Gunakan API AI milik Anda sendiri untuk menjalankan asisten rekomendasi tugas, grade, dan anomali inventaris.</p>
                </div>
                <Badge variant={isKeyReady ? 'success' : 'warning'} className="h-8 px-3.5 flex items-center gap-2 w-fit">
                    <ShieldCheck size={14} aria-hidden="true" />
                    {isKeyReady ? 'BYOK Aktif (Kunci Lokal)' : 'Menunggu API Key Anda'}
                </Badge>
            </div>

            <Card>
                <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4">
                    <div className="flex items-start gap-3">
                        <div className="p-2.5 rounded-xl bg-slate-900 text-white shrink-0">
                            <KeyRound size={18} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                            <CardTitle className="text-base sm:text-lg">Konfigurasi AI Anda (BYOK)</CardTitle>
                            <CardDescription className="text-xs sm:text-sm mt-0.5">
                                Base URL, API Key, dan Model Chat disimpan di browser Anda. Kunci tidak pernah disimpan di server.
                            </CardDescription>
                        </div>
                    </div>
                </CardHeader>
                <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
                    <form onSubmit={handleSaveConfig} className="space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Input
                                label="Base URL Endpoint (OpenAI Compatible)"
                                placeholder="https://openrouter.ai/api/v1"
                                value={aiConfig.baseUrl}
                                onChange={(e) => setAiConfig({ ...aiConfig, baseUrl: e.target.value })}
                                required
                            />
                            <div className="space-y-1.5">
                                <label htmlFor="ai-byok-key" className="text-sm font-medium text-slate-700 block">
                                    API Key Anda
                                </label>
                                <div className="relative">
                                    <input
                                        id="ai-byok-key"
                                        type={showApiKey ? 'text' : 'password'}
                                        placeholder="sk-..."
                                        value={aiConfig.apiKey}
                                        onChange={(e) => setAiConfig({ ...aiConfig, apiKey: e.target.value })}
                                        className="w-full min-h-[44px] pl-3 pr-11 rounded-md border border-slate-300 bg-white text-[16px] sm:text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:border-brand-400"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowApiKey((v) => !v)}
                                        aria-label={showApiKey ? 'Sembunyikan API key' : 'Lihat API key'}
                                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                        {showApiKey ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                                <div className="flex-1 min-w-0">
                                    <Input
                                        label="Model Chat"
                                        placeholder="openrouter/free"
                                        value={aiConfig.model}
                                        onChange={(e) => setAiConfig({ ...aiConfig, model: e.target.value })}
                                    />
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleLoadModels}
                                    isLoading={isLoadingModels}
                                    className="rounded-xl gap-1.5 shrink-0"
                                >
                                    <RefreshCw size={14} aria-hidden="true" /> Muat Model
                                </Button>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs text-slate-500 mr-1">Pilihan cepat:</span>
                                {MODEL_PRESETS.map((preset) => {
                                    const active = aiConfig.model.trim() === preset.id
                                    return (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => {
                                                setAiConfig({ ...aiConfig, model: preset.id })
                                                setTestStatus(null)
                                            }}
                                            className={`min-h-[44px] sm:min-h-0 px-3 py-1.5 sm:px-2.5 sm:py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                                active
                                                    ? 'bg-brand-50 border-brand-300 text-brand-700'
                                                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            {preset.label}
                                        </button>
                                    )
                                })}
                            </div>

                            {availableModels.length > 0 && (
                                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                    <div className="flex flex-col sm:flex-row gap-2">
                                        <input
                                            type="text"
                                            aria-label="Filter model chat"
                                            placeholder="Filter daftar model (mis. free, gemini, llama)..."
                                            value={modelFilter}
                                            onChange={(e) => setModelFilter(e.target.value)}
                                            className="flex-1 min-h-[44px] sm:min-h-0 sm:h-10 px-3 rounded-lg border border-slate-200 bg-white text-[16px] sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                        />
                                        <select
                                            aria-label="Pilih model chat dari endpoint"
                                            value={aiConfig.model}
                                            onChange={(e) => {
                                                if (e.target.value) {
                                                    setAiConfig({ ...aiConfig, model: e.target.value })
                                                    setTestStatus(null)
                                                }
                                            }}
                                            className="flex-1 min-h-[44px] sm:min-h-0 sm:h-10 px-3 rounded-lg border border-slate-200 bg-white text-[16px] sm:text-xs font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                        >
                                            <option value="">Pilih dari {filteredModels.length} model chat...</option>
                                            {filteredModels.map((m) => (
                                                <option key={m.id} value={m.id}>
                                                    {m.is_free ? `[Gratis] ${m.id}` : m.id}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            )}
                        </div>

                        {testStatus && (
                            <div className={`p-3.5 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5 font-medium ${
                                testStatus.type === 'success'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : 'bg-rose-50 border-rose-200 text-rose-700'
                            }`}>
                                {testStatus.type === 'success'
                                    ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                                    : <AlertCircle size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                                }
                                <span className="break-words min-w-0">{testStatus.message}</span>
                            </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                            <Button type="submit" className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl">
                                Simpan Konfigurasi
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={handleTestConnection}
                                isLoading={isTesting}
                                className="rounded-xl gap-1.5"
                            >
                                <PlugZap size={15} aria-hidden="true" /> Tes Koneksi
                            </Button>
                            {isKeyReady && (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    onClick={handleClearKey}
                                    className="rounded-xl text-rose-600 hover:bg-rose-50 gap-1.5"
                                >
                                    <Trash2 size={15} aria-hidden="true" /> Hapus Kunci
                                </Button>
                            )}
                        </div>
                    </form>
                </CardContent>
            </Card>

            <div className="grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
                <Card className="flex flex-col justify-between">
                    <CardHeader className="p-4 sm:p-6">
                        <div className="p-2.5 w-fit rounded-xl bg-brand-100 text-brand-600 mb-2">
                            <UserCheck size={20} aria-hidden="true" />
                        </div>
                        <CardTitle className="text-base sm:text-lg">Task Dispatcher</CardTitle>
                        <CardDescription className="text-xs sm:text-sm">Rekomendasi pembagian tugas berdasarkan beban kerja anggota divisi.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 space-y-3">
                        <Select
                            label="Divisi"
                            value={divisiId || divisions[0]?.id || ''}
                            onChange={(e) => setDivisiId(e.target.value)}
                            options={divisions.map((d) => ({ value: d.id, label: d.nama }))}
                        />
                        <Input
                            label="Deskripsi Tugas"
                            value={taskDesc}
                            onChange={(e) => setTaskDesc(e.target.value)}
                        />
                        <Button
                            className="w-full flex items-center justify-center gap-2 mt-2"
                            isLoading={runningAgent === 'dispatcher'}
                            onClick={runTaskDispatcher}
                        >
                            <PlayCircle size={16} aria-hidden="true" />
                            Jalankan Rekomendasi
                        </Button>
                    </CardContent>
                </Card>

                <Card className="flex flex-col justify-between">
                    <CardHeader className="p-4 sm:p-6">
                        <div className="p-2.5 w-fit rounded-xl bg-amber-100 text-amber-600 mb-2">
                            <Award size={20} aria-hidden="true" />
                        </div>
                        <CardTitle className="text-base sm:text-lg">Grading Assistant</CardTitle>
                        <CardDescription className="text-xs sm:text-sm">Kalkulasi rekomendasi grade dari riwayat penyelesaian tugas dan ketepatan waktu.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 space-y-3">
                        <Select
                            label="Anggota"
                            value={selectedUserId || users[0]?.id || ''}
                            onChange={(e) => setSelectedUserId(e.target.value)}
                            options={users.map((u) => ({ value: u.id, label: u.full_name || u.email || u.id }))}
                        />
                        <Input
                            type="month"
                            label="Periode"
                            value={periode}
                            onChange={(e) => setPeriode(e.target.value)}
                        />
                        <Button
                            className="w-full flex items-center justify-center gap-2 mt-2"
                            isLoading={runningAgent === 'grading'}
                            onClick={runGradingAssistant}
                        >
                            <PlayCircle size={16} aria-hidden="true" />
                            Hitung Rekomendasi Grade
                        </Button>
                    </CardContent>
                </Card>

                <Card className="flex flex-col justify-between md:col-span-2 xl:col-span-1">
                    <CardHeader className="p-4 sm:p-6">
                        <div className="p-2.5 w-fit rounded-xl bg-emerald-100 text-emerald-600 mb-2">
                            <ShieldAlert size={20} aria-hidden="true" />
                        </div>
                        <CardTitle className="text-base sm:text-lg">Inventory Anomaly</CardTitle>
                        <CardDescription className="text-xs sm:text-sm">Pindai ketidaksesuaian stok alat, keterlambatan peminjaman, dan jadwal maintenance.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0 space-y-3">
                        <p className="text-xs text-slate-500">
                            Memeriksa tabel inventaris dan riwayat peminjaman aktif secara langsung dari database.
                        </p>
                        <Button
                            className="w-full flex items-center justify-center gap-2"
                            isLoading={runningAgent === 'anomaly'}
                            onClick={runInventoryAnomaly}
                        >
                            <PlayCircle size={16} aria-hidden="true" />
                            Pindai Anomali Sekarang
                        </Button>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2 rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/35 dark:text-brand-300 shrink-0">
                                <FileText size={18} aria-hidden="true" />
                            </div>
                            <div className="min-w-0">
                                <CardTitle className="text-base sm:text-lg">Hasil Analisis AI</CardTitle>
                                <CardDescription className="text-xs sm:text-sm">
                                    {logs.length > 0
                                        ? `Menampilkan hasil terbaru dari ${logs.length} eksekusi.`
                                        : 'Ringkasan terstruktur muncul di sini setelah agen dijalankan.'}
                                </CardDescription>
                            </div>
                        </div>
                        {logs.length > 0 && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setLogs([])}
                                className="text-slate-500 hover:text-rose-600 gap-1.5 shrink-0"
                            >
                                <Trash2 size={14} aria-hidden="true" /> Bersihkan
                            </Button>
                        )}
                    </div>
                </CardHeader>
                <CardContent className="p-4 sm:p-6 space-y-5">
                    {logs.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center dark:border-slate-800 dark:bg-slate-900/40">
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                                Belum ada hasil analisis
                            </p>
                            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                                Konfigurasikan Base URL serta API Key Anda di atas, lalu jalankan salah satu agen.
                            </p>
                        </div>
                    ) : (
                        <>
                            {(() => {
                                const latest = logs[0]
                                return (
                                    <div className="space-y-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <Badge variant={latest.errorText ? 'error' : 'info'}>
                                                    {latest.agent}
                                                </Badge>
                                                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                                    {latest.time}
                                                </span>
                                            </div>
                                            <CopyResultButton payload={latest.payload} errorText={latest.errorText} />
                                        </div>

                                        <AiResultBody entry={latest} />

                                        <RawJsonDetails payload={latest.payload} />
                                    </div>
                                )
                            })()}

                            {logs.length > 1 && (
                                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                        Riwayat Sebelumnya ({logs.length - 1})
                                    </p>
                                    <div className="space-y-2">
                                        {logs.slice(1).map((entry) => (
                                            <details key={entry.id} className="group rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/70">
                                                <summary className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer list-none min-h-[44px]">
                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                        <Badge variant={entry.errorText ? 'error' : 'outline'} className="shrink-0">
                                                            {entry.agent}
                                                        </Badge>
                                                        <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 truncate">
                                                            {getLogPreview(entry)}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <span className="text-[11px] text-slate-400 tabular-nums">{entry.time}</span>
                                                        <ChevronDown size={15} className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden="true" />
                                                    </div>
                                                </summary>
                                                <div className="px-3.5 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
                                                    <div className="flex justify-end">
                                                        <CopyResultButton payload={entry.payload} errorText={entry.errorText} />
                                                    </div>
                                                    <AiResultBody entry={entry} />
                                                    <RawJsonDetails payload={entry.payload} />
                                                </div>
                                            </details>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
