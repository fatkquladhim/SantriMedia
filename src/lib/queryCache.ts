export interface QueryEntry {
    data: unknown
    error: string | null
    loading: boolean
    fetchedAt: number
    pending?: Promise<unknown>
}
export function createQueryCache() {
    const entries = new Map<string, QueryEntry>()
    const listeners = new Set<() => void>()
    const empty: QueryEntry = { data: null, error: null, loading: false, fetchedAt: 0 }
    const notify = () => listeners.forEach(listener => listener())
    const read = (key: string) => entries.get(key) || empty
    function invalidate(prefix?: string, keepData = false) {
        for (const key of entries.keys()) {
            if (prefix && key !== prefix && !key.startsWith(prefix + '?') && !key.startsWith(prefix + '/')) continue
            const entry = read(key)
            if (keepData && entry.data !== null) entries.set(key, { ...entry, fetchedAt: 0, pending: undefined, loading: false })
            else entries.delete(key)
        }
        notify()
    }
    async function fetch(key: string, loader: () => Promise<unknown>, force = false) {
        if (!key) return null
        const current = read(key)
        if (current.pending) return current.pending
        if (!force && current.data !== null && Date.now() - current.fetchedAt < 60_000) return current.data
        const entry: QueryEntry = { ...current, loading: current.data === null, error: null }
        const pending = Promise.resolve().then(loader).then(data => {
            if (entries.get(key) !== entry) return null
            entries.set(key, { data, error: null, loading: false, fetchedAt: Date.now() })
            notify()
            return data
        }, error => {
            if (entries.get(key) === entry) {
                entries.set(key, { ...current, loading: false, error: error instanceof Error ? error.message : 'Terjadi kesalahan sistem' })
                notify()
            }
            return null
        })
        entry.pending = pending
        entries.set(key, entry)
        if (entries.size > 300) {
            for (const [oldKey, old] of entries) {
                if (!old.pending && oldKey !== key) { entries.delete(oldKey); break }
            }
        }
        notify()
        return pending
    }
    return {
        read, fetch, invalidate,
        subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
        mutate(key: string, data: unknown) {
            entries.set(key, { data, error: null, loading: false, fetchedAt: Date.now() })
            notify()
        },
    }
}
export const queryCache = createQueryCache()
