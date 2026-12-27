// Konfigurasi LLM Multi-Provider ala 9Router untuk Asisten Santri Media.
// Mendukung OpenRouter OAuth PKCE 1-Klik, Multi-Provider Vault di server, dan Combo Fallback.

export type AiProviderId =
    | 'openrouter'
    | 'gemini'
    | 'groq'
    | 'cerebras'
    | 'mistral'
    | 'deepseek'
    | 'openai'
    | 'custom'

export interface AiProviderPreset {
    id: AiProviderId
    name: string
    badge: string
    baseUrl: string
    defaultModel: string
    recommendedModels: string[]
    keyPlaceholder: string
    keyUrl: string
    keyCta: string
    note: string
    supportsOAuth?: boolean
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
    {
        id: 'openrouter',
        name: 'OpenRouter',
        badge: 'OAuth 1-Klik · Gratis',
        baseUrl: 'https://openrouter.ai/api/v1',
        defaultModel: 'openrouter/free',
        recommendedModels: [
            'openrouter/free',
            'google/gemini-2.0-flash-exp:free',
            'meta-llama/llama-3.3-70b-instruct:free',
            'deepseek/deepseek-chat-v3-0324:free',
            'qwen/qwen3-235b-a22b:free',
        ],
        keyPlaceholder: 'sk-or-v1-...',
        keyUrl: 'https://openrouter.ai/keys',
        keyCta: 'Buka OpenRouter Keys',
        note: 'Bisa langsung login 1-klik lewat OAuth OpenRouter tanpa copy-paste API Key, tersedia puluhan model gratis.',
        supportsOAuth: true,
    },
    {
        id: 'gemini',
        name: 'Google Gemini',
        badge: 'Gratis & Mudah',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        defaultModel: 'gemini-2.5-flash',
        recommendedModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-2.5-flash-lite'],
        keyPlaceholder: 'AIzaSy...',
        keyUrl: 'https://aistudio.google.com/apikey',
        keyCta: 'Ambil Kunci di Google AI Studio',
        note: 'Login akun Gmail, buat API Key gratis dalam 1 menit. Mendukung tool calling dengan sangat baik.',
    },
    {
        id: 'groq',
        name: 'Groq Cloud',
        badge: 'Gratis & Cepat',
        baseUrl: 'https://api.groq.com/openai/v1',
        defaultModel: 'llama-3.3-70b-versatile',
        recommendedModels: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'qwen/qwen3-32b', 'moonshotai/kimi-k2-instruct'],
        keyPlaceholder: 'gsk_...',
        keyUrl: 'https://console.groq.com/keys',
        keyCta: 'Ambil Kunci di Groq Console',
        note: 'Kecepatan respon sangat tinggi, cocok jadi provider utama atau cadangan fallback.',
    },
    {
        id: 'cerebras',
        name: 'Cerebras',
        badge: 'Gratis & Super Cepat',
        baseUrl: 'https://api.cerebras.ai/v1',
        defaultModel: 'llama-3.3-70b',
        recommendedModels: ['llama-3.3-70b', 'qwen-3-32b', 'llama3.1-8b'],
        keyPlaceholder: 'csk-...',
        keyUrl: 'https://cloud.cerebras.ai/',
        keyCta: 'Buka Cerebras Cloud',
        note: 'Kuota harian gratis besar dengan inferensi ultra-cepat.',
    },
    {
        id: 'mistral',
        name: 'Mistral AI',
        badge: 'Gratis (Tier Eksperimen)',
        baseUrl: 'https://api.mistral.ai/v1',
        defaultModel: 'mistral-small-latest',
        recommendedModels: ['mistral-small-latest', 'mistral-large-latest', 'codestral-latest'],
        keyPlaceholder: 'Masukkan API Key Mistral...',
        keyUrl: 'https://console.mistral.ai/api-keys',
        keyCta: 'Buka Mistral Console',
        note: 'Pilihan cadangan yang stabil dengan dukungan Bahasa Indonesia baik.',
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        badge: 'Hemat',
        baseUrl: 'https://api.deepseek.com/v1',
        defaultModel: 'deepseek-chat',
        recommendedModels: ['deepseek-chat', 'deepseek-reasoner'],
        keyPlaceholder: 'sk-...',
        keyUrl: 'https://platform.deepseek.com/api_keys',
        keyCta: 'Buka DeepSeek Platform',
        note: 'Model penalaran dan penulisan ekonomis untuk pemakaian rutin.',
    },
    {
        id: 'openai',
        name: 'OpenAI (ChatGPT)',
        badge: 'Berbayar',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4o-mini',
        recommendedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'o4-mini'],
        keyPlaceholder: 'sk-proj-...',
        keyUrl: 'https://platform.openai.com/api-keys',
        keyCta: 'Buka OpenAI API Keys',
        note: 'Cocok jika sudah memiliki saldo OpenAI API.',
    },
    {
        id: 'custom',
        name: 'Custom / 9Router',
        badge: 'OpenAI-Compatible',
        baseUrl: '',
        defaultModel: '',
        recommendedModels: [],
        keyPlaceholder: 'Masukkan API Key...',
        keyUrl: '',
        keyCta: '',
        note: 'Bisa dipakai untuk Together, LiteLLM, atau gateway 9Router pribadi yang diakses via HTTPS.',
    },
]

export interface AiOutputPreferences {
    tone: 'santri_ramah' | 'formal' | 'santai' | 'eksekutif'
    format: 'otomatis' | 'poin' | 'langkah' | 'narasi'
    length: 'singkat' | 'sedang' | 'detail'
    custom_instructions: string
}

export const DEFAULT_AI_OUTPUT_PREFERENCES: AiOutputPreferences = {
    tone: 'santri_ramah',
    format: 'otomatis',
    length: 'sedang',
    custom_instructions: '',
}

export const AI_TONE_OPTIONS = [
    { value: 'santri_ramah', label: 'Santri Ramah (Default)' },
    { value: 'formal', label: 'Formal & Resmi' },
    { value: 'santai', label: 'Santai & Lugas' },
    { value: 'eksekutif', label: 'Eksekutif Analitis' },
]

export const AI_FORMAT_OPTIONS = [
    { value: 'otomatis', label: 'Otomatis' },
    { value: 'poin', label: 'Poin-Poin Ringkas' },
    { value: 'langkah', label: 'Langkah Bernomor' },
    { value: 'narasi', label: 'Narasi Paragraf' },
]

export const AI_LENGTH_OPTIONS = [
    { value: 'singkat', label: 'Singkat (3-5 kalimat)' },
    { value: 'sedang', label: 'Sedang (Seimbang)' },
    { value: 'detail', label: 'Detail & Mendalam' },
]

export interface AiProviderConnection {
    id: string
    provider_id: AiProviderId
    label: string
    auth_type: 'api_key' | 'oauth_pkce'
    base_url: string
    api_key_masked: string
    default_model: string
    selected_models: string[]
    priority: number
    is_enabled: boolean
    status: 'active' | 'cooldown' | 'warning' | 'disabled'
    cooldown_until: string | null
    last_error: string | null
    last_used_at: string | null
}

export interface AiComboStep {
    provider_connection_id: string
    model: string
}

export interface AiCombo {
    id: string
    name: string
    steps: AiComboStep[]
    is_default: boolean
}

export interface AiConversationSummary {
    id: string
    title: string
    last_message_at: string
    created_at: string
    expires_at: string
}

export interface AiPendingAction {
    id: string
    tool_name: string
    summary: string
    arguments: Record<string, unknown>
    status: 'pending' | 'executed' | 'cancelled' | 'expired' | 'failed'
    result?: Record<string, unknown> | null
    expires_at: string
    created_at: string
    resolved_at?: string | null
}

export interface AiUsedProviderMeta {
    id?: string | null
    provider_id?: string
    label?: string
    model?: string
    is_server_fallback?: boolean
}

export interface AiAttachmentItem {
    id: string
    file_name: string
    mime_type: string
    size_bytes: number
    url: string
    is_image?: boolean
    has_text_context?: boolean
    created_at?: string
    expires_at?: string
}

export interface AiMessageRecord {
    id: string
    role: 'user' | 'assistant' | 'tool'
    content: string
    metadata?: {
        used_provider?: AiUsedProviderMeta | null
        fallback_attempts?: { label: string; model: string; status: number; error: string }[]
        pending_action_ids?: string[]
        executed_action_id?: string
        tool_name?: string
        attachments?: AiAttachmentItem[]
    }
    created_at: string
}

// ===================== OPENROUTER OAUTH PKCE HELPERS =====================

const OR_PKCE_VERIFIER_KEY = 'sm_openrouter_pkce_verifier'

function toBase64Url(bytes: Uint8Array): string {
    let binary = ''
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i])
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

export async function startOpenRouterOAuthFlow(callbackPath = '/dashboard/settings?tab=ai'): Promise<void> {
    if (typeof window === 'undefined' || !window.crypto?.subtle) {
        throw new Error('Browser tidak mendukung Web Crypto PKCE.')
    }
    const randomBytes = new Uint8Array(32)
    window.crypto.getRandomValues(randomBytes)
    const codeVerifier = toBase64Url(randomBytes)

    const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(codeVerifier))
    const codeChallenge = toBase64Url(new Uint8Array(digest))

    sessionStorage.setItem(OR_PKCE_VERIFIER_KEY, codeVerifier)
    const callbackUrl = `${window.location.origin}${callbackPath}`
    const authUrl = new URL('https://openrouter.ai/auth')
    authUrl.searchParams.set('callback_url', callbackUrl)
    authUrl.searchParams.set('code_challenge', codeChallenge)
    authUrl.searchParams.set('code_challenge_method', 'S256')

    window.location.assign(authUrl.toString())
}

export function consumeOpenRouterVerifier(): string | null {
    if (typeof window === 'undefined') return null
    try {
        const val = sessionStorage.getItem(OR_PKCE_VERIFIER_KEY)
        if (val) sessionStorage.removeItem(OR_PKCE_VERIFIER_KEY)
        return val
    } catch {
        return null
    }
}

// ===================== LEGACY BYOK STORAGE (BACKWARD COMPAT) =====================

const CONFIG_STORAGE_KEY = 'sm_ai_byok_config_v1'
const SESSION_KEY_STORAGE = 'sm_ai_byok_key_v1'
const PERSIST_KEY_STORAGE = 'sm_ai_byok_key_persist_v1'

export interface AiClientConfig {
    provider: AiProviderId
    baseUrl: string
    apiKey: string
    model: string
    rememberKey: boolean
}

export function detectProviderFromUrl(baseUrl: string): AiProviderId {
    const lower = (baseUrl || '').toLowerCase()
    if (lower.includes('openrouter.ai')) return 'openrouter'
    if (lower.includes('generativelanguage.googleapis.com')) return 'gemini'
    if (lower.includes('api.groq.com')) return 'groq'
    if (lower.includes('api.cerebras.ai')) return 'cerebras'
    if (lower.includes('api.mistral.ai')) return 'mistral'
    if (lower.includes('api.openai.com')) return 'openai'
    if (lower.includes('api.deepseek.com')) return 'deepseek'
    return 'custom'
}

export function getPresetById(id: AiProviderId | string): AiProviderPreset {
    return AI_PROVIDER_PRESETS.find((p) => p.id === id) || AI_PROVIDER_PRESETS[0]
}

export function loadAiClientConfig(): AiClientConfig {
    const fallback = AI_PROVIDER_PRESETS[0]
    if (typeof window === 'undefined') {
        return {
            provider: fallback.id,
            baseUrl: fallback.baseUrl,
            apiKey: '',
            model: fallback.defaultModel,
            rememberKey: false,
        }
    }
    try {
        const raw = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || '{}')
        const persistedKey = localStorage.getItem(PERSIST_KEY_STORAGE) || ''
        const sessionKey = sessionStorage.getItem(SESSION_KEY_STORAGE) || ''
        const baseUrl = typeof raw.baseUrl === 'string' && raw.baseUrl.trim()
            ? raw.baseUrl.trim()
            : fallback.baseUrl
        const provider: AiProviderId = raw.provider && AI_PROVIDER_PRESETS.some((p) => p.id === raw.provider)
            ? raw.provider
            : detectProviderFromUrl(baseUrl)
        const preset = getPresetById(provider)
        const model = typeof raw.model === 'string' && raw.model.trim()
            ? raw.model.trim()
            : preset.defaultModel
        return {
            provider,
            baseUrl,
            apiKey: sessionKey || persistedKey,
            model,
            rememberKey: Boolean(persistedKey),
        }
    } catch {
        return {
            provider: fallback.id,
            baseUrl: fallback.baseUrl,
            apiKey: '',
            model: fallback.defaultModel,
            rememberKey: false,
        }
    }
}

export function saveAiClientConfig(cfg: AiClientConfig): void {
    if (typeof window === 'undefined') return
    try {
        localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({
            provider: cfg.provider,
            baseUrl: cfg.baseUrl.trim(),
            model: cfg.model.trim(),
        }))
        const cleanKey = cfg.apiKey.trim()
        if (cleanKey) {
            sessionStorage.setItem(SESSION_KEY_STORAGE, cleanKey)
            if (cfg.rememberKey) {
                localStorage.setItem(PERSIST_KEY_STORAGE, cleanKey)
            } else {
                localStorage.removeItem(PERSIST_KEY_STORAGE)
            }
        } else {
            sessionStorage.removeItem(SESSION_KEY_STORAGE)
            localStorage.removeItem(PERSIST_KEY_STORAGE)
        }
    } catch {}
}

export function buildAiRequestHeaders(cfg: AiClientConfig): Record<string, string> {
    const headers: Record<string, string> = {}
    if (cfg.baseUrl.trim()) headers['X-AI-Base-Url'] = cfg.baseUrl.trim()
    if (cfg.apiKey.trim()) headers['X-AI-Api-Key'] = cfg.apiKey.trim()
    if (cfg.model.trim()) headers['X-AI-Model'] = cfg.model.trim()
    return headers
}
