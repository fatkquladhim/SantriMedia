'use client'

import { useEffect } from 'react'
import { useThemeStore } from '@/stores/themeStore'

export function ThemeProvider() {
    const initTheme = useThemeStore((s) => s.initTheme)
    const syncFromSystem = useThemeStore((s) => s.syncFromSystem)

    useEffect(() => {
        initTheme()
        const media = window.matchMedia('(prefers-color-scheme: dark)')
        const onChange = () => syncFromSystem()
        media.addEventListener('change', onChange)
        return () => media.removeEventListener('change', onChange)
    }, [initTheme, syncFromSystem])

    return null
}
