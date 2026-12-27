'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
    ArrowDown, ArrowRight, ArrowUp, ExternalLink,
    KeyRound, Layers, Link2, Loader2, Play, Plus, Power, RefreshCw, Trash2, Edit3,
} from 'lucide-react'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import {
    AI_PROVIDER_PRESETS,
    consumeOpenRouterVerifier,
    getPresetById,
    startOpenRouterOAuthFlow,
    type AiCombo,
    type AiComboStep,
    type AiProviderConnection,
    type AiProviderId,
} from '@/lib/aiConfig'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { cn } from '@/lib/utils'
import type { ApiDataResponse } from '@/types/api'

interface AiModelOption {
    id: string
    name: string
    is_free?: boolean
}

interface AiRouterSettingsProps {
    serverKeyReady: boolean
    onFeedback: (fb: { type: 'success' | 'error'; message: string } | null) => void
}

function statusPill(status: AiProviderConnection['status']) {
    if (status === 'active') return { label: 'Aktif', cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' }
    if (status === 'cooldown') return { label: 'Cooldown Limit', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' }
    if (status === 'warning') return { label: 'Perlu Cek', cls: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' }
    return { label: 'Nonaktif', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' }
}

export function AiRouterSettings({ serverKeyReady, onFeedback }: AiRouterSettingsProps) {
    const {
        data: providersRes,
        isLoading: loadingProviders,
        fetchData: reloadProviders,
    } = useApi<ApiDataResponse<AiProviderConnection[]>>('/ai/providers', { immediate: true })
    const {
        data: combosRes,
        isLoading: loadingCombos,
        fetchData: reloadCombos,
    } = useApi<ApiDataResponse<AiCombo[]>>('/ai/combos', { immediate: true })

    const providers = providersRes?.data || []
    const combos = combosRes?.data || []

    // OAuth PKCE OpenRouter state
    const [connectingOAuth, setConnectingOAuth] = useState(false)
    const oauthHandledRef = useRef(false)

    // Provider Modal state
    const [isProviderModalOpen, setIsProviderModalOpen] = useState(false)
    const [editingProviderId, setEditingProviderId] = useState<string | null>(null)
    const [formProviderId, setFormProviderId] = useState<AiProviderId>('gemini')
    const [formLabel, setFormLabel] = useState('Google Gemini')
    const [formBaseUrl, setFormBaseUrl] = useState(getPresetById('gemini').baseUrl)
    const [formApiKey, setFormApiKey] = useState('')
    const [formModel, setFormModel] = useState(getPresetById('gemini').defaultModel)
    const [savingProvider, setSavingProvider] = useState(false)
    const [loadedModels, setLoadedModels] = useState<AiModelOption[]>([])
    const [loadingModels, setLoadingModels] = useState(false)

    // Per-row action state
    const [testingId, setTestingId] = useState<string | null>(null)
    const [reordering, setReordering] = useState(false)
    const [confirmDeleteProvider, setConfirmDeleteProvider] = useState<AiProviderConnection | null>(null)

    // Combo Modal state
    const [isComboModalOpen, setIsComboModalOpen] = useState(false)
    const [editingComboId, setEditingComboId] = useState<string | null>(null)
    const [comboName, setComboName] = useState('')
    const [comboIsDefault, setComboIsDefault] = useState(true)
    const [comboSteps, setComboSteps] = useState<AiComboStep[]>([])
    const [savingCombo, setSavingCombo] = useState(false)
    const [confirmDeleteCombo, setConfirmDeleteCombo] = useState<AiCombo | null>(null)

    // Tangkap callback ?code=... dari OpenRouter OAuth PKCE
    useEffect(() => {
        if (oauthHandledRef.current || typeof window === 'undefined') return
        const params = new URLSearchParams(window.location.search)
        const code = params.get('code')
        if (!code) return

        const verifier = consumeOpenRouterVerifier()
        if (!verifier) return
        oauthHandledRef.current = true

        // Bersihkan query ?code dari URL agar tidak terproses ulang saat refresh
        params.delete('code')
        const nextQuery = params.toString()
        const cleanUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}`
        window.history.replaceState({}, '', cleanUrl)

        const timer = window.setTimeout(async () => {
            setConnectingOAuth(true)
            try {
                await apiFetch<ApiDataResponse<AiProviderConnection>>('/ai/oauth/openrouter/exchange', {
                    method: 'POST',
                    body: JSON.stringify({ code, code_verifier: verifier, label: 'OpenRouter (OAuth)' }),
                })
                onFeedback({ type: 'success', message: 'OpenRouter berhasil ditautkan lewat OAuth 1-Klik dan tersimpan terenkripsi.' })
                reloadProviders()
            } catch (err) {
                onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menyelesaikan login OAuth OpenRouter.') })
            } finally {
                setConnectingOAuth(false)
            }
        }, 0)

        return () => window.clearTimeout(timer)
    }, [onFeedback, reloadProviders])

    const handleStartOpenRouterOAuth = async () => {
        setConnectingOAuth(true)
        onFeedback(null)
        try {
            await startOpenRouterOAuthFlow('/dashboard/settings?tab=ai')
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal memulai OAuth OpenRouter.') })
            setConnectingOAuth(false)
        }
    }

    const openAddProvider = (presetId: AiProviderId = 'gemini') => {
        const preset = getPresetById(presetId)
        setEditingProviderId(null)
        setFormProviderId(preset.id)
        setFormLabel(preset.name)
        setFormBaseUrl(preset.baseUrl)
        setFormApiKey('')
        setFormModel(preset.defaultModel)
        setLoadedModels([])
        setIsProviderModalOpen(true)
    }

    const openEditProvider = (conn: AiProviderConnection) => {
        setEditingProviderId(conn.id)
        setFormProviderId(conn.provider_id)
        setFormLabel(conn.label)
        setFormBaseUrl(conn.base_url)
        setFormApiKey('')
        setFormModel(conn.default_model)
        setLoadedModels([])
        setIsProviderModalOpen(true)
    }

    const handleSelectPreset = (id: AiProviderId) => {
        const preset = getPresetById(id)
        setFormProviderId(id)
        if (!editingProviderId) {
            setFormLabel(preset.name)
        }
        if (id !== 'custom') {
            setFormBaseUrl(preset.baseUrl)
            setFormModel(preset.defaultModel)
        }
        setLoadedModels([])
    }

    const handleLoadModelsInModal = async () => {
        setLoadingModels(true)
        try {
            let res: ApiDataResponse<AiModelOption[]>
            if (editingProviderId && !formApiKey.trim()) {
                res = await apiFetch<ApiDataResponse<AiModelOption[]>>(`/ai/providers/${editingProviderId}/models`)
            } else {
                res = await apiFetch<ApiDataResponse<AiModelOption[]>>('/ai/models', {
                    method: 'POST',
                    body: JSON.stringify({ base_url: formBaseUrl, api_key: formApiKey, model: formModel }),
                })
            }
            setLoadedModels(res.data || [])
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal memuat daftar model dari provider.') })
        } finally {
            setLoadingModels(false)
        }
    }

    const handleSaveProvider = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingProvider(true)
        onFeedback(null)
        try {
            await apiFetch('/ai/providers', {
                method: 'POST',
                body: JSON.stringify({
                    id: editingProviderId || undefined,
                    provider_id: formProviderId,
                    label: formLabel.trim(),
                    base_url: formBaseUrl.trim(),
                    api_key: formApiKey.trim() || undefined,
                    default_model: formModel.trim(),
                }),
            })
            setIsProviderModalOpen(false)
            onFeedback({ type: 'success', message: `Koneksi "${formLabel.trim()}" tersimpan terenkripsi dan sinkron di semua perangkat.` })
            reloadProviders()
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menyimpan koneksi provider.') })
        } finally {
            setSavingProvider(false)
        }
    }

    const handleTestProvider = async (conn: AiProviderConnection) => {
        setTestingId(conn.id)
        onFeedback(null)
        try {
            const res = await apiFetch<ApiDataResponse<{ model: string }>>(`/ai/providers/${conn.id}/test`, { method: 'POST' })
            onFeedback({ type: 'success', message: `Koneksi "${conn.label}" berhasil (${res.data?.model || conn.default_model}).` })
            reloadProviders()
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, `Tes koneksi "${conn.label}" gagal.`) })
            reloadProviders()
        } finally {
            setTestingId(null)
        }
    }

    const handleToggleProvider = async (conn: AiProviderConnection) => {
        try {
            await apiFetch(`/ai/providers/${conn.id}/toggle`, {
                method: 'PATCH',
                body: JSON.stringify({ is_enabled: !conn.is_enabled }),
            })
            reloadProviders()
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal mengubah status provider.') })
        }
    }

    const handleMoveProvider = async (index: number, delta: -1 | 1) => {
        const target = index + delta
        if (target < 0 || target >= providers.length || reordering) return
        const next = [...providers]
        const [moved] = next.splice(index, 1)
        next.splice(target, 0, moved)
        setReordering(true)
        try {
            await apiFetch('/ai/providers/reorder', {
                method: 'PATCH',
                body: JSON.stringify({ ordered_ids: next.map((p) => p.id) }),
            })
            reloadProviders()
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal mengubah urutan prioritas.') })
        } finally {
            setReordering(false)
        }
    }

    const handleDeleteProvider = async () => {
        if (!confirmDeleteProvider) return
        try {
            await apiFetch(`/ai/providers/${confirmDeleteProvider.id}`, { method: 'DELETE' })
            setConfirmDeleteProvider(null)
            onFeedback({ type: 'success', message: 'Koneksi provider dihapus.' })
            reloadProviders()
            reloadCombos()
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menghapus koneksi provider.') })
        }
    }

    // ===================== COMBO HANDLERS =====================

    const openNewCombo = () => {
        setEditingComboId(null)
        setComboName(combos.length === 0 ? 'Gratis Utama' : '')
        setComboIsDefault(combos.length === 0)
        setComboSteps(
            providers.slice(0, 3).map((p) => ({
                provider_connection_id: p.id,
                model: p.default_model,
            }))
        )
        setIsComboModalOpen(true)
    }

    const openEditCombo = (combo: AiCombo) => {
        setEditingComboId(combo.id)
        setComboName(combo.name)
        setComboIsDefault(combo.is_default)
        setComboSteps(combo.steps.length > 0 ? combo.steps : [])
        setIsComboModalOpen(true)
    }

    const addComboStep = () => {
        if (providers.length === 0 || comboSteps.length >= 6) return
        const first = providers[0]
        setComboSteps((prev) => [...prev, { provider_connection_id: first.id, model: first.default_model }])
    }

    const handleSaveCombo = async (e: React.FormEvent) => {
        e.preventDefault()
        setSavingCombo(true)
        onFeedback(null)
        try {
            await apiFetch('/ai/combos', {
                method: 'POST',
                body: JSON.stringify({
                    id: editingComboId || undefined,
                    name: comboName.trim(),
                    steps: comboSteps,
                    is_default: comboIsDefault,
                }),
            })
            setIsComboModalOpen(false)
            onFeedback({ type: 'success', message: `Combo "${comboName.trim()}" tersimpan.` })
            reloadCombos()
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menyimpan Combo.') })
        } finally {
            setSavingCombo(false)
        }
    }

    const handleDeleteCombo = async () => {
        if (!confirmDeleteCombo) return
        try {
            await apiFetch(`/ai/combos/${confirmDeleteCombo.id}`, { method: 'DELETE' })
            setConfirmDeleteCombo(null)
            onFeedback({ type: 'success', message: 'Combo dihapus.' })
            reloadCombos()
        } catch (err) {
            onFeedback({ type: 'error', message: getApiErrorMessage(err, 'Gagal menghapus Combo.') })
        }
    }

    const selectedPreset = getPresetById(formProviderId)
    const providerMap = new Map(providers.map((p) => [p.id, p]))

    return (
        <div className="space-y-6">
            {/* Header & Status */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-slate-800">
                <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        Router Multi-LLM &amp; Combo Fallback
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                        Tautkan lebih dari satu provider LLM (sinkron di HP &amp; Laptop). Saat provider utama kena limit (429), sistem otomatis pindah ke cadangan berikutnya.
                        {serverKeyReady ? ' Kunci bawaan server tetap aktif sebagai cadangan terakhir.' : ''}
                    </p>
                </div>
                <Link
                    href="/dashboard/ai"
                    className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-brand-600 hover:underline shrink-0"
                >
                    Buka Chat Asisten AI <ArrowRight size={13} aria-hidden="true" />
                </Link>
            </div>

            {/* 1-Klik OAuth OpenRouter Banner */}
            <div className="rounded-2xl border border-brand-200/80 dark:border-brand-800/60 bg-brand-50/60 dark:bg-brand-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            Penautan Cepat OpenRouter (OAuth 1-Klik)
                        </span>
                        <Badge variant="success" className="text-[10px]">Tanpa Copy-Paste Key</Badge>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        Login dengan akun OpenRouter (Google/GitHub) untuk langsung menautkan puluhan model gratis sekaligus. Kunci disimpan terenkripsi AES-256-GCM.
                    </p>
                </div>
                <Button
                    type="button"
                    onClick={handleStartOpenRouterOAuth}
                    isLoading={connectingOAuth}
                    className="rounded-xl shrink-0 min-h-[44px] gap-1.5"
                >
                    <Link2 size={15} aria-hidden="true" />
                    Hubungkan OpenRouter
                </Button>
            </div>

            {/* SECTION 1: DAFTAR KONEKSI PROVIDER */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                            1. Daftar Koneksi Provider ({providers.length})
                        </h3>
                        <p className="text-xs text-slate-500">
                            Urutan dari atas ke bawah menjadi prioritas failover otomatis jika belum memilih Combo.
                        </p>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openAddProvider('gemini')}
                        className="rounded-xl min-h-[44px] gap-1.5"
                    >
                        <Plus size={15} aria-hidden="true" /> Tambah Provider
                    </Button>
                </div>

                {loadingProviders ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 size={16} className="animate-spin" aria-hidden="true" /> Memuat koneksi provider...
                    </div>
                ) : providers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center space-y-3">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                            Belum ada provider LLM pribadi yang ditautkan
                        </p>
                        <p className="text-xs text-slate-500 max-w-md mx-auto">
                            Gunakan tombol Hubungkan OpenRouter di atas, atau tambah API Key gratis dari Google Gemini / Groq / Cerebras.
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                            {(['gemini', 'groq', 'openrouter'] as AiProviderId[]).map((pid) => (
                                <Button
                                    key={pid}
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => openAddProvider(pid)}
                                    className="rounded-xl min-h-[40px]"
                                >
                                    + {getPresetById(pid).name}
                                </Button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-2.5">
                        {providers.map((conn, idx) => {
                            const pill = statusPill(conn.status)
                            return (
                                <div
                                    key={conn.id}
                                    className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-3 min-w-0 flex-1">
                                        <span className="h-8 w-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                                            #{idx + 1}
                                        </span>
                                        <div className="min-w-0 flex-1 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                                    {conn.label}
                                                </p>
                                                <span className={cn('px-2 py-0.5 rounded-md text-[10px] font-bold', pill.cls)}>
                                                    {pill.label}
                                                </span>
                                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                                    {conn.auth_type === 'oauth_pkce' ? 'OAuth' : 'API Key'}
                                                </span>
                                            </div>
                                            <p className="text-xs font-mono text-slate-600 dark:text-slate-300 truncate">
                                                {conn.default_model} · {conn.api_key_masked}
                                            </p>
                                            {conn.last_error && (
                                                <p className="text-[11px] text-rose-600 dark:text-rose-400 break-words">
                                                    Terakhir gagal: {conn.last_error}
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                        <button
                                            type="button"
                                            disabled={idx === 0 || reordering}
                                            onClick={() => handleMoveProvider(idx, -1)}
                                            aria-label={`Naikkan prioritas ${conn.label}`}
                                            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                                        >
                                            <ArrowUp size={15} aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={idx === providers.length - 1 || reordering}
                                            onClick={() => handleMoveProvider(idx, 1)}
                                            aria-label={`Turunkan prioritas ${conn.label}`}
                                            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                                        >
                                            <ArrowDown size={15} aria-hidden="true" />
                                        </button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            isLoading={testingId === conn.id}
                                            onClick={() => handleTestProvider(conn)}
                                            className="rounded-xl min-h-[40px] gap-1"
                                        >
                                            <Play size={13} aria-hidden="true" /> Tes
                                        </Button>
                                        <button
                                            type="button"
                                            onClick={() => handleToggleProvider(conn)}
                                            aria-label={conn.is_enabled ? `Nonaktifkan ${conn.label}` : `Aktifkan ${conn.label}`}
                                            title={conn.is_enabled ? 'Nonaktifkan' : 'Aktifkan'}
                                            className={cn(
                                                'h-10 w-10 rounded-xl border flex items-center justify-center cursor-pointer transition-colors',
                                                conn.is_enabled
                                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                    : 'border-slate-200 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800'
                                            )}
                                        >
                                            <Power size={15} aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => openEditProvider(conn)}
                                            aria-label={`Ubah ${conn.label}`}
                                            className="h-10 w-10 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                        >
                                            <Edit3 size={15} aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setConfirmDeleteProvider(conn)}
                                            aria-label={`Hapus ${conn.label}`}
                                            className="h-10 w-10 rounded-xl border border-rose-200 dark:border-rose-900/60 flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                        >
                                            <Trash2 size={15} aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
            </section>

            {/* SECTION 2: COMBO FALLBACK CHAINS */}
            <section className="space-y-3 pt-4 border-t border-slate-200/70 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <Layers size={16} className="text-brand-600" aria-hidden="true" />
                            2. Combo Fallback ({combos.length})
                        </h3>
                        <p className="text-xs text-slate-500">
                            Gabungkan beberapa provider + model dalam satu rantai (misal: Gemini Flash -&gt; Groq Llama -&gt; OpenRouter Free).
                        </p>
                    </div>
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={providers.length === 0}
                        onClick={openNewCombo}
                        className="rounded-xl min-h-[44px] gap-1.5"
                    >
                        <Plus size={15} aria-hidden="true" /> Buat Combo
                    </Button>
                </div>

                {loadingCombos ? (
                    <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 size={15} className="animate-spin" aria-hidden="true" /> Memuat Combo...
                    </div>
                ) : combos.length === 0 ? (
                    <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 rounded-xl px-4 py-3">
                        Belum ada Combo khusus. Tanpa Combo, sistem otomatis mencoba seluruh provider aktif sesuai urutan #1, #2, dst.
                    </p>
                ) : (
                    <div className="space-y-2.5">
                        {combos.map((combo) => (
                            <div
                                key={combo.id}
                                className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="space-y-1.5 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{combo.name}</p>
                                        {combo.is_default && <Badge variant="info" className="text-[10px]">Default</Badge>}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {combo.steps.map((step, idx) => {
                                            const p = providerMap.get(step.provider_connection_id)
                                            return (
                                                <span
                                                    key={`${step.provider_connection_id}-${idx}`}
                                                    className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                                                >
                                                    <span className="font-bold text-brand-600">{idx + 1}.</span>
                                                    <span>{p?.label || 'Terhapus'}</span>
                                                    <span className="font-mono text-slate-400">({step.model.split('/').pop()})</span>
                                                </span>
                                            )
                                        })}
                                    </div>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                    <Button type="button" size="sm" variant="outline" onClick={() => openEditCombo(combo)} className="rounded-xl min-h-[40px]">
                                        Ubah
                                    </Button>
                                    <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCombo(combo)}
                                        aria-label={`Hapus combo ${combo.name}`}
                                        className="h-10 w-10 rounded-xl border border-rose-200 dark:border-rose-900/60 flex items-center justify-center text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                    >
                                        <Trash2 size={15} aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            {/* MODAL TAMBAH / EDIT PROVIDER */}
            <Modal
                isOpen={isProviderModalOpen}
                onClose={() => setIsProviderModalOpen(false)}
                title={editingProviderId ? 'Ubah Koneksi Provider LLM' : 'Tambah Koneksi Provider LLM'}
                size="lg"
            >
                <form onSubmit={handleSaveProvider} className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {AI_PROVIDER_PRESETS.map((p) => (
                            <button
                                key={p.id}
                                type="button"
                                onClick={() => handleSelectPreset(p.id)}
                                className={cn(
                                    'text-left rounded-xl p-2.5 border transition-all cursor-pointer space-y-0.5',
                                    formProviderId === p.id
                                        ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 ring-1 ring-brand-500/40'
                                        : 'border-slate-200 dark:border-slate-800 hover:border-brand-300'
                                )}
                            >
                                <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-tight">{p.name}</p>
                                <p className="text-[10px] text-slate-500 leading-tight">{p.badge}</p>
                            </button>
                        ))}
                    </div>

                    {selectedPreset.keyUrl && (
                        <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{selectedPreset.note}</p>
                            <a
                                href={selectedPreset.keyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white dark:bg-slate-900 border border-brand-300 dark:border-brand-700 px-3 py-1.5 text-xs font-bold text-brand-700 dark:text-brand-300 shrink-0"
                            >
                                <KeyRound size={13} aria-hidden="true" />
                                {selectedPreset.keyCta}
                                <ExternalLink size={12} aria-hidden="true" />
                            </a>
                        </div>
                    )}

                    <div className="grid sm:grid-cols-2 gap-3">
                        <Input
                            label="Nama Koneksi"
                            value={formLabel}
                            onChange={(e) => setFormLabel(e.target.value)}
                            placeholder="Contoh: Gemini Pribadi #1"
                            required
                        />
                        <Input
                            label={editingProviderId ? 'API Key Baru (kosongkan jika tetap)' : `API Key ${selectedPreset.name}`}
                            type="password"
                            value={formApiKey}
                            onChange={(e) => setFormApiKey(e.target.value)}
                            placeholder={selectedPreset.keyPlaceholder}
                            required={!editingProviderId}
                            optional={Boolean(editingProviderId)}
                        />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                        <Input
                            label="Base URL (HTTPS)"
                            value={formBaseUrl}
                            onChange={(e) => setFormBaseUrl(e.target.value)}
                            placeholder="https://..."
                            required
                        />
                        <div className="space-y-1.5">
                            <div className="flex items-end gap-2">
                                <div className="flex-1 min-w-0">
                                    <Input
                                        label="Model Default"
                                        value={formModel}
                                        onChange={(e) => setFormModel(e.target.value)}
                                        placeholder={selectedPreset.defaultModel || 'nama-model'}
                                        required
                                    />
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleLoadModelsInModal}
                                    isLoading={loadingModels}
                                    className="rounded-xl shrink-0 min-h-[42px]"
                                >
                                    <RefreshCw size={14} aria-hidden="true" /> Muat
                                </Button>
                            </div>
                            {loadedModels.length > 0 && (
                                <Select
                                    value={formModel}
                                    onChange={(e) => setFormModel(e.target.value)}
                                    options={loadedModels.map((m) => ({
                                        value: m.id,
                                        label: `${m.is_free ? '[Gratis] ' : ''}${m.id}`,
                                    }))}
                                    placeholder="Pilih model tersedia..."
                                />
                            )}
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setIsProviderModalOpen(false)} className="rounded-xl">
                            Batal
                        </Button>
                        <Button type="submit" isLoading={savingProvider} className="rounded-xl">
                            Simpan Koneksi
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* MODAL BUAT / EDIT COMBO */}
            <Modal
                isOpen={isComboModalOpen}
                onClose={() => setIsComboModalOpen(false)}
                title={editingComboId ? 'Ubah Combo Fallback' : 'Buat Combo Fallback'}
                size="lg"
            >
                <form onSubmit={handleSaveCombo} className="space-y-4">
                    <Input
                        label="Nama Combo"
                        value={comboName}
                        onChange={(e) => setComboName(e.target.value)}
                        placeholder="Contoh: Gratis Utama atau Coding & Tugas"
                        required
                    />

                    <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                Urutan Fallback (1 -&gt; 2 -&gt; 3)
                            </span>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={comboSteps.length >= 6 || providers.length === 0}
                                onClick={addComboStep}
                                className="rounded-xl"
                            >
                                <Plus size={13} aria-hidden="true" /> Tambah Langkah
                            </Button>
                        </div>

                        {comboSteps.map((step, idx) => (
                            <div
                                key={idx}
                                className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-end rounded-xl border border-slate-200 dark:border-slate-700 p-2.5 bg-slate-50/60 dark:bg-slate-900/60"
                            >
                                <Select
                                    label={`Langkah #${idx + 1} Provider`}
                                    value={step.provider_connection_id}
                                    onChange={(e) => {
                                        const nextId = e.target.value
                                        const nextProv = providerMap.get(nextId)
                                        setComboSteps((prev) =>
                                            prev.map((s, i) =>
                                                i === idx
                                                    ? { provider_connection_id: nextId, model: nextProv?.default_model || s.model }
                                                    : s
                                            )
                                        )
                                    }}
                                    options={providers.map((p) => ({ value: p.id, label: p.label }))}
                                />
                                <Input
                                    label="Model"
                                    value={step.model}
                                    onChange={(e) => {
                                        const val = e.target.value
                                        setComboSteps((prev) => prev.map((s, i) => (i === idx ? { ...s, model: val } : s)))
                                    }}
                                    required
                                />
                                <button
                                    type="button"
                                    disabled={comboSteps.length <= 1}
                                    onClick={() => setComboSteps((prev) => prev.filter((_, i) => i !== idx))}
                                    aria-label={`Hapus langkah ${idx + 1}`}
                                    className="h-10 w-10 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-35 flex items-center justify-center cursor-pointer"
                                >
                                    <Trash2 size={15} aria-hidden="true" />
                                </button>
                            </div>
                        ))}
                    </div>

                    <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={comboIsDefault}
                            onChange={(e) => setComboIsDefault(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                        <span>Jadikan Combo default saat membuka Asisten AI.</span>
                    </label>

                    <div className="flex justify-end gap-2 pt-2">
                        <Button type="button" variant="outline" onClick={() => setIsComboModalOpen(false)} className="rounded-xl">
                            Batal
                        </Button>
                        <Button type="submit" isLoading={savingCombo} disabled={comboSteps.length === 0} className="rounded-xl">
                            Simpan Combo
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={Boolean(confirmDeleteProvider)}
                onClose={() => setConfirmDeleteProvider(null)}
                onConfirm={handleDeleteProvider}
                tone="danger"
                title={`Hapus koneksi "${confirmDeleteProvider?.label || ''}"?`}
                description="API Key terenkripsi akan dihapus dari akun Anda dan dikeluarkan dari Combo yang memakainya."
                confirmLabel="Hapus"
            />

            <ConfirmDialog
                isOpen={Boolean(confirmDeleteCombo)}
                onClose={() => setConfirmDeleteCombo(null)}
                onConfirm={handleDeleteCombo}
                tone="danger"
                title={`Hapus Combo "${confirmDeleteCombo?.name || ''}"?`}
                description="Provider yang terhubung tetap tersimpan, hanya urutan Combo ini yang dihapus."
                confirmLabel="Hapus"
            />
        </div>
    )
}
