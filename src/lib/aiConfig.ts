// Konfigurasi LLM Universal (BYOK) untuk Asisten Santri Media.
// Mendukung seluruh penyedia OpenAI-compatible HTTPS (Gemini, Groq, OpenRouter, OpenAI, DeepSeek, Custom).

export type AiProviderId = 'gemini' | 'groq' | 'openrouter' | 'openai' | 'deepseek' | 'custom'

export interface AiProviderPreset {
    id: AiProviderId
    name: string
    badge: string
    baseUrl: string
    defaultModel: string
    keyPlaceholder: string
    keyUrl: string
    keyCta: string
    note: string
}

export const AI_PROVIDER_PRESETS: AiProviderPreset[] = [
    {
        id: 'gemini',
        name: 'Google Gemini',
        badge: 'Gratis & Mudah',
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        defaultModel: 'gemini-2.5-flash',
        keyPlaceholder: 'AIzaSy...',
        keyUrl: 'https://aistudio.google.com/apikey',
        keyCta: 'Ambil Kunci Gratis di Google AI Studio',
        note: 'Cukup login akun Gmail, buat API Key gratis dalam 1 menit.',
    },
    {
        id: 'groq',
        name: 'Groq Cloud',
        badge: 'Gratis & Cepat',
        baseUrl: 'https://api.groq.com/openai/v1',
        defaultModel: 'llama-3.3-70b-versatile',
        keyPlaceholder: 'gsk_...',
        keyUrl: 'https://console.groq.com/keys',
        keyCta: 'Ambil Kunci Gratis di Groq Console',
        note: 'Respon sangat cepat, gratis untuk pemakaian harian.',
    },
    {
        id: 'openrouter',
        name: 'OpenRouter',
        badge: 'Banyak Model Gratis',
        baseUrl: 'https://openrouter.ai/api/v1',
        defaultModel: 'openrouter/free',
        keyPlaceholder: 'sk-or-v1-...',
        keyUrl: 'https://openrouter.ai/keys',
        keyCta: 'Ambil Kunci Gratis di OpenRouter',
        note: 'Akses puluhan model gratis dan berbayar dari satu akun.',
    },
    {
        id: 'openai',
        name: 'OpenAI (ChatGPT)',
        badge: 'Berbayar',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4o-mini',
        keyPlaceholder: 'sk-proj-...',
        keyUrl: 'https://platform.openai.com/api-keys',
        keyCta: 'Buka OpenAI API Keys',
        note: 'Cocok jika sudah memiliki saldo OpenAI API.',
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        badge: 'Hemat',
        baseUrl: 'https://api.deepseek.com/v1',
        defaultModel: 'deepseek-chat',
        keyPlaceholder: 'sk-...',
        keyUrl: 'https://platform.deepseek.com/api_keys',
        keyCta: 'Buka DeepSeek Platform',
        note: 'Model penalaran & penulisan Bahasa Indonesia yang ekonomis.',
    },
    {
        id: 'custom',
        name: 'Provider Kustom',
        badge: 'OpenAI-Compatible',
        baseUrl: '',
        defaultModel: '',
        keyPlaceholder: 'Masukkan API Key...',
        keyUrl: '',
        keyCta: '',
        note: 'Untuk Together, Mistral, Cerebras, atau endpoint HTTPS OpenAI-compatible lainnya.',
    },
]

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
    if (lower.includes('generativelanguage.googleapis.com')) return 'gemini'
    if (lower.includes('api.groq.com')) return 'groq'
    if (lower.includes('openrouter.ai')) return 'openrouter'
    if (lower.includes('api.openai.com')) return 'openai'
    if (lower.includes('api.deepseek.com')) return 'deepseek'
    return 'custom'
}

export function getPresetById(id: AiProviderId): AiProviderPreset {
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
