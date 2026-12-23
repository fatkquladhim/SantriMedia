import { useState, useCallback, useEffect, useRef } from 'react'
import { apiFetch, onApiMutation } from '@/lib/api'

interface UseApiResponse<T> {
    data: T | null
    isLoading: boolean
    error: string | null
    fetchData: (overrideEndpoint?: string) => Promise<T | null>
    mutate: (newData: T | ((prev: T | null) => T)) => void
}

interface CacheEntry {
    data: unknown
    fetchedAt: number
    inFlight: Promise<unknown> | null
}

interface RequestState<T> {
    endpoint: string
    data: T | null
    isLoading: boolean
    error: string | null
}

const CACHE_TTL_MS = 60_000
const apiCache = new Map<string, CacheEntry>()

/** Hapus satu entri cache atau seluruh cache. */
export function invalidateCache(endpoint?: string) {
    if (endpoint) {
        apiCache.delete(endpoint)
    } else {
        apiCache.clear()
    }
}

/** Hapus seluruh entri cache yang diawali prefix modul (mis. '/tasks' atau '/notifications'). */
export function invalidateCacheByPrefix(prefix: string) {
    const clean = prefix.startsWith('/') ? prefix : `/${prefix}`
    for (const key of Array.from(apiCache.keys())) {
        if (key === clean || key.startsWith(`${clean}?`) || key.startsWith(`${clean}/`)) {
            apiCache.delete(key)
        }
    }
}

// Setiap mutasi sukses (POST/PUT/PATCH/DELETE) otomatis membersihkan cache modul terkait agar pindah tab tidak pernah basi.
onApiMutation((endpoint) => {
    const pathOnly = endpoint.split('?')[0]
    const firstSegment = pathOnly.split('/').filter(Boolean)[0]
    if (firstSegment) {
        invalidateCacheByPrefix(`/${firstSegment}`)
    }
})

function readCached(endpoint: string): CacheEntry | undefined {
    if (!endpoint) return undefined
    const entry = apiCache.get(endpoint)
    if (!entry || entry.fetchedAt === 0) return undefined
    return entry
}

/**
 * Custom hook data fetching dengan cache-first + stale-while-revalidate.
 * State terikat pada endpoint aktif sehingga pergantian tab langsung sinkron dan kebal race condition.
 */
export function useApi<T = unknown>(
    initialEndpoint: string,
    options: { immediate?: boolean; initialData?: T } = {}
): UseApiResponse<T> {
    const { immediate = true, initialData = null } = options

    const [state, setState] = useState<RequestState<T>>(() => {
        const cached = readCached(initialEndpoint)
        return {
            endpoint: initialEndpoint,
            data: cached ? (cached.data as T) : (initialData ?? null),
            isLoading: Boolean(immediate && initialEndpoint && !cached),
            error: null,
        }
    })

    const mountedRef = useRef(true)
    const requestSeqRef = useRef(0)

    useEffect(() => {
        mountedRef.current = true
        return () => { mountedRef.current = false }
    }, [])

    const fetchData = useCallback(
        async (overrideEndpoint?: string): Promise<T | null> => {
            const endpoint = overrideEndpoint || initialEndpoint
            if (!endpoint) return null

            const seq = ++requestSeqRef.current
            const existing = apiCache.get(endpoint)
            const hasCachedData = Boolean(existing && existing.fetchedAt > 0)

            if (existing?.inFlight) {
                try {
                    const result = await existing.inFlight
                    if (mountedRef.current && seq === requestSeqRef.current) {
                        setState({
                            endpoint: initialEndpoint,
                            data: result as T,
                            isLoading: false,
                            error: null,
                        })
                    }
                    return result as T
                } catch {
                    return null
                }
            }

            if (mountedRef.current && !hasCachedData) {
                setState((prev) => ({
                    endpoint: initialEndpoint,
                    data: prev.endpoint === initialEndpoint ? prev.data : (initialData ?? null),
                    isLoading: true,
                    error: null,
                }))
            }

            const request = apiFetch(endpoint)
            apiCache.set(endpoint, {
                data: existing?.data ?? null,
                fetchedAt: existing?.fetchedAt ?? 0,
                inFlight: request,
            })

            try {
                const response = await request
                apiCache.set(endpoint, { data: response, fetchedAt: Date.now(), inFlight: null })
                if (mountedRef.current && seq === requestSeqRef.current) {
                    setState({
                        endpoint: initialEndpoint,
                        data: response as T,
                        isLoading: false,
                        error: null,
                    })
                }
                return response as T
            } catch (err: unknown) {
                const current = apiCache.get(endpoint)
                if (current) {
                    apiCache.set(endpoint, { ...current, inFlight: null })
                }
                if (mountedRef.current && seq === requestSeqRef.current) {
                    const fallbackData = (readCached(endpoint)?.data as T | undefined) ?? (initialData ?? null)
                    setState((prev) => ({
                        endpoint: initialEndpoint,
                        data: prev.endpoint === initialEndpoint ? prev.data : fallbackData,
                        isLoading: false,
                        error: err instanceof Error && err.message ? err.message : 'Terjadi kesalahan sistem',
                    }))
                }
                return null
            }
        },
        [initialEndpoint, initialData]
    )

    useEffect(() => {
        if (!immediate || !initialEndpoint) return

        const cached = readCached(initialEndpoint)
        if (!cached || Date.now() - cached.fetchedAt >= CACHE_TTL_MS) {
            void fetchData()
        }

        return () => {
            requestSeqRef.current += 1
        }
    }, [initialEndpoint, immediate, fetchData])

    // Saat initialEndpoint baru berubah sebelum effect selesai, langsung tampilkan data cache endpoint baru (bukan sisa tab lama).
    const cachedForCurrent = readCached(initialEndpoint)
    const isSameEndpoint = state.endpoint === initialEndpoint
    const resolvedData = isSameEndpoint
        ? state.data
        : (cachedForCurrent ? (cachedForCurrent.data as T) : (initialData ?? null))
    const resolvedLoading = isSameEndpoint
        ? state.isLoading
        : Boolean(immediate && initialEndpoint && !cachedForCurrent)
    const resolvedError = isSameEndpoint ? state.error : null

    const mutate = useCallback(
        (newData: T | ((prev: T | null) => T)) => {
            setState((prev) => {
                const base = prev.endpoint === initialEndpoint
                    ? prev.data
                    : (readCached(initialEndpoint)?.data as T | undefined) ?? null
                const resolved = typeof newData === 'function'
                    ? (newData as (previous: T | null) => T)(base)
                    : newData
                if (initialEndpoint) {
                    const entry = apiCache.get(initialEndpoint)
                    apiCache.set(initialEndpoint, {
                        data: resolved,
                        fetchedAt: entry?.fetchedAt || Date.now(),
                        inFlight: entry?.inFlight ?? null,
                    })
                }
                return {
                    endpoint: initialEndpoint,
                    data: resolved,
                    isLoading: false,
                    error: null,
                }
            })
        },
        [initialEndpoint]
    )

    return {
        data: resolvedData,
        isLoading: resolvedLoading,
        error: resolvedError,
        fetchData,
        mutate,
    }
}
