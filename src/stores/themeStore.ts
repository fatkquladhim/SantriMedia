import { create } from 'zustand'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'sm_theme_v1'

export function resolveThemeMode(mode: ThemeMode): ResolvedTheme {
    if (mode === 'light' || mode === 'dark') return mode
    if (typeof window === 'undefined') return 'light'
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyThemeToDom(mode: ThemeMode): ResolvedTheme {
    const resolved = resolveThemeMode(mode)
    if (typeof document !== 'undefined') {
        const root = document.documentElement
        root.classList.toggle('dark', resolved === 'dark')
        root.style.colorScheme = resolved
        const meta = document.querySelector('meta[name="theme-color"]')
        if (meta) {
            meta.setAttribute('content', resolved === 'dark' ? '#082f49' : '#0ea5e9')
        }
    }
    return resolved
}

export function readStoredTheme(): ThemeMode {
    if (typeof window === 'undefined') return 'system'
    try {
        const raw = localStorage.getItem(THEME_STORAGE_KEY)
        if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
    } catch {
        // Abaikan jika storage tidak dapat diakses.
    }
    return 'system'
}

interface ThemeState {
    theme: ThemeMode
    resolvedTheme: ResolvedTheme
    initialized: boolean
    setTheme: (theme: ThemeMode) => void
    syncFromSystem: () => void
    initTheme: () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
    theme: 'system',
    resolvedTheme: 'light',
    initialized: false,

    setTheme: (theme) => {
        try {
            localStorage.setItem(THEME_STORAGE_KEY, theme)
        } catch {
            // Abaikan jika storage penuh atau diblokir.
        }
        const resolvedTheme = applyThemeToDom(theme)
        set({ theme, resolvedTheme, initialized: true })
    },

    syncFromSystem: () => {
        const current = get().theme
        if (current !== 'system') return
        const resolvedTheme = applyThemeToDom('system')
        set({ resolvedTheme })
    },

    initTheme: () => {
        const theme = readStoredTheme()
        const resolvedTheme = applyThemeToDom(theme)
        set({ theme, resolvedTheme, initialized: true })
    },
}))
