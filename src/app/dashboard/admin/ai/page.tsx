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
    Bot, Sparkles, Cpu, ShieldCheck, PlayCircle, RefreshCw,
    KeyRound, Eye, EyeOff, PlugZap, Trash2, CheckCircle2, AlertCircle
} from 'lucide-react'
import type { ApiDataResponse, ApiListResponse, DivisionSummary, UserApi } from '@/types/api'
import { getApiListData } from '@/types/api'

type LogEntry = { time: string; agent: string; text: string; isError?: boolean }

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

function loadAiConfig(): AiByokConfig {
    if (typeof window === 'undefined') return DEFAULT_AI_CONFIG
    try {
        const raw = localStorage.getItem(AI_CONFIG_KEY)
        if (!raw) return DEFAULT_AI_CONFIG
        const parsed = JSON.parse(raw) as Partial<AiByokConfig>
        return {
            baseUrl: parsed.baseUrl || DEFAULT_AI_CONFIG.baseUrl,
            apiKey: parsed.apiKey || '',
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

    const appendLog = (agent: string, text: string, isError = false) => {
        const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        setLogs((prev) => [{ time, agent, text, isError }, ...prev.slice(0, 19)])
    }

    const persistConfig = (next: AiByokConfig) => {
        setAiConfig(next)
        if (typeof window !== 'undefined') {
            localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next))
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
            appendLog(agentName, msg, true)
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
            appendLog('Task Dispatcher', 'Pilih divisi terlebih dahulu.', true)
            return
        }
        setRunningAgent('dispatcher')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>('/ai/task-dispatch', {
                method: 'POST',
                headers: buildByokHeaders(),
                body: JSON.stringify({ divisi_id: targetDivisi, task_description: taskDesc }),
            })
            appendLog('Task Dispatcher', JSON.stringify(res.data))
        } catch (err) {
            appendLog('Task Dispatcher', getApiErrorMessage(err, 'Gagal menjalankan Task Dispatcher.'), true)
        } finally {
            setRunningAgent(null)
        }
    }

    const runGradingAssistant = async () => {
        if (!ensureConfigured('Grading Assistant')) return
        const targetUser = selectedUserId || users[0]?.id
        if (!targetUser) {
            appendLog('Grading Assistant', 'Pilih anggota terlebih dahulu.', true)
            return
        }
        setRunningAgent('grading')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>(`/ai/grade-recommend/${targetUser}?periode=${encodeURIComponent(periode)}`, {
                headers: buildByokHeaders(),
            })
            appendLog('Grading Assistant', JSON.stringify(res.data))
        } catch (err) {
            appendLog('Grading Assistant', getApiErrorMessage(err, 'Gagal menjalankan Grading Assistant.'), true)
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
            appendLog('Inventory Anomaly', JSON.stringify(res.data))
        } catch (err) {
            appendLog('Inventory Anomaly', getApiErrorMessage(err, 'Gagal menjalankan deteksi anomali inventaris.'), true)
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
                    <Bot size={14} aria-hidden="true" />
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

                            <div className="flex flex-wrap items-center gap-1.5">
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
                                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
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
                                            className="flex-1 h-10 px-3 rounded-lg border border-slate-200 bg-white text-[16px] sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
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
                                            className="flex-1 h-10 px-3 rounded-lg border border-slate-200 bg-white text-[16px] sm:text-xs font-medium text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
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

            <div className="grid gap-4 sm:gap-6 md:grid-cols-3">
                <Card className="flex flex-col justify-between">
                    <CardHeader className="p-4 sm:p-6">
                        <div className="p-2.5 w-fit rounded-xl bg-brand-100 text-brand-600 mb-2">
                            <Cpu size={20} aria-hidden="true" />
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
                            <Sparkles size={20} aria-hidden="true" />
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

                <Card className="flex flex-col justify-between">
                    <CardHeader className="p-4 sm:p-6">
                        <div className="p-2.5 w-fit rounded-xl bg-emerald-100 text-emerald-600 mb-2">
                            <ShieldCheck size={20} aria-hidden="true" />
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

            <Card className="bg-slate-900 text-white overflow-hidden">
                <CardHeader className="p-4 sm:p-6">
                    <div className="flex items-center gap-3">
                        <Bot className="text-brand-400" aria-hidden="true" />
                        <CardTitle className="text-base sm:text-lg">Log Respons Eksekusi AI</CardTitle>
                    </div>
                </CardHeader>
                <CardContent className="p-4 sm:p-6 pt-0 sm:pt-0">
                    {logs.length === 0 ? (
                        <p className="text-xs sm:text-sm text-slate-400 font-mono">
                            Belum ada eksekusi. Konfigurasikan URL &amp; API Key di atas lalu tekan salah satu agen.
                        </p>
                    ) : (
                        <div className="space-y-2 font-mono text-xs max-h-80 overflow-y-auto custom-scrollbar">
                            {logs.map((entry, idx) => (
                                <div key={idx} className={`p-3 rounded-xl border ${entry.isError ? 'bg-rose-950/40 border-rose-800 text-rose-200' : 'bg-slate-800/70 border-slate-700 text-brand-100'}`}>
                                    <div className="flex items-center justify-between text-[11px] opacity-75 mb-1">
                                        <span className="font-bold">[{entry.agent}]</span>
                                        <span>{entry.time}</span>
                                    </div>
                                    <pre className="whitespace-pre-wrap break-words text-xs">{entry.text}</pre>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
