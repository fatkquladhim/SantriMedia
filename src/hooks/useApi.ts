import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { apiFetch } from '@/lib/api'
import { queryCache } from '@/lib/queryCache'

export function invalidateCache(endpoint?: string) { queryCache.invalidate(endpoint) }

export function useApi<T = unknown>(initialEndpoint: string, options: { immediate?: boolean; initialData?: T } = {}) {
    const { immediate = true, initialData = null } = options
    const [override, setOverride] = useState<{ base: string; endpoint: string } | null>(null)
    const endpoint = override?.base === initialEndpoint ? override.endpoint : initialEndpoint
    const entry = useSyncExternalStore(queryCache.subscribe, () => queryCache.read(endpoint), () => queryCache.read(''))
    const fetchData = useCallback(async (overrideEndpoint?: string, background = false): Promise<T | null> => {
        const key = overrideEndpoint || initialEndpoint
        setOverride(overrideEndpoint && key !== initialEndpoint ? { base: initialEndpoint, endpoint: key } : null)
        return await queryCache.fetch(key, () => apiFetch(key), !background) as T | null
    }, [initialEndpoint])
    useEffect(() => {
        if (immediate && initialEndpoint) void queryCache.fetch(initialEndpoint, () => apiFetch(initialEndpoint))
    }, [initialEndpoint, immediate])
    return {
        data: (entry.data ?? initialData) as T | null,
        isLoading: entry.loading || (immediate && !!endpoint && entry.data === null && entry.error === null),
        error: entry.error,
        fetchData,
        mutate(newData: T | ((previous: T | null) => T)) {
            const previous = (queryCache.read(endpoint).data ?? initialData) as T | null
            queryCache.mutate(endpoint, typeof newData === 'function' ? (newData as (previous: T | null) => T)(previous) : newData)
        },
    }
}
