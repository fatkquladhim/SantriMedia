import { useSearchParams } from 'next/navigation'

export function useUrlTab<T extends string>(tabs: readonly T[], fallback: T) {
    const selected = useSearchParams().get('tab')
    const tab = tabs.find(value => value === selected) ?? fallback

    function selectTab(next: T) {
        if (next === tab) return
        const url = new URL(window.location.href)
        if (next === fallback) url.searchParams.delete('tab')
        else url.searchParams.set('tab', next)
        window.history.pushState(null, '', url)
    }

    return [tab, selectTab] as const
}
