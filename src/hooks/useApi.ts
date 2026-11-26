import { useState, useCallback, useEffect, useRef } from 'react'
import { apiFetch } from '@/lib/api'

interface UseApiResponse<T> {
    data: T | null
    isLoading: boolean
    error: string | null
    fetchData: (overrideEndpoint?: string) => Promise<T | null>
    mutate: (newData: T | ((prev: T | null) => T)) => void
}

// Disimpan di luar React agar cache bertahan saat komponen unmount/remount selama navigasi.
interface CacheEntry {
    data: unknown
    fetchedAt: number
    inFlight: Promise<unknown> | null
}

const CACHE_TTL_MS = 60_000       // 60s: serve from cache, no network call
const STALE_TTL_MS = 300_000      // 5min: serve stale data immediately, revalidate in background

const apiCache = new Map<string, CacheEntry>()

/** Manually invalidate one or all cache entries. Call after mutations. */
export function invalidateCache(endpoint?: string) {
    if (endpoint) {
        apiCache.delete(endpoint)
    } else {
        apiCache.clear()
    }
}

/**
 * Custom hook to handle data fetching via apiFetch wrapper.
 * Strategy: cache-first with stale-while-revalidate.
 */
export function useApi<T = unknown>(
    initialEndpoint: string,
    options: { immediate?: boolean; initialData?: T } = {}
): UseApiResponse<T> {
    const { immediate = true, initialData = null } = options

    const getCachedData = (): T | null => {
        const entry = apiCache.get(initialEndpoint)
        if (!entry) return initialData ?? null
        return entry.data as T
    }

    const [data, setData] = useState<T | null>(getCachedData)
    const [isLoading, setIsLoading] = useState<boolean>(() => {
        if (!immediate) return false
        const entry = apiCache.get(initialEndpoint)
        if (!entry) return true
        return false
    })
    const [error, setError] = useState<string | null>(null)
    const mountedRef = useRef(true)

    useEffect(() => {
        mountedRef.current = true
        return () => { mountedRef.current = false }
    }, [])

    const fetchData = useCallback(
        async (overrideEndpoint?: string): Promise<T | null> => {
            const endpoint = overrideEndpoint || initialEndpoint

            const existing = apiCache.get(endpoint)
            if (existing?.inFlight) {
                try {
                    const result = await existing.inFlight
                    if (mountedRef.current) setData(result as T)
                    return result as T
                } catch {
                    return null
                }
            }

            if (mountedRef.current) {
                setIsLoading(true)
                setError(null)
            }

            const request = apiFetch(endpoint)

            apiCache.set(endpoint, { data: existing?.data ?? null, fetchedAt: existing?.fetchedAt ?? 0, inFlight: request })

            try {
                const response = await request
                apiCache.set(endpoint, { data: response, fetchedAt: Date.now(), inFlight: null })
                if (mountedRef.current) setData(response as T)
                return response as T
            } catch (err: unknown) {
                apiCache.set(endpoint, { ...(apiCache.get(endpoint)!), inFlight: null })
                if (mountedRef.current) {
                    setError(
                        err instanceof Error && err.message
                            ? err.message
                            : 'Terjadi kesalahan sistem'
                    )
                }
                return null
            } finally {
                if (mountedRef.current) setIsLoading(false)
            }
        },
        [initialEndpoint]
    )

    useEffect(() => {
        if (!immediate) return

        const entry = apiCache.get(initialEndpoint)
        const age = entry ? Date.now() - entry.fetchedAt : Infinity

        if (age < CACHE_TTL_MS) {
            return
        }

        if (age < STALE_TTL_MS) {
            fetchData()
            return
        }

        fetchData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialEndpoint, immediate])

    return {
        data,
        isLoading,
        error,
        fetchData,
        mutate: (newData) => {
            const resolved = typeof newData === 'function'
                ? (newData as (previous: T | null) => T)(data)
                : newData
            setData(resolved)
            const entry = apiCache.get(initialEndpoint)
            if (entry) {
                apiCache.set(initialEndpoint, { ...entry, data: resolved })
            }
        }
    }
}
