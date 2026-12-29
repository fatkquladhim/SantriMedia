export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'E'

export const GRADE_BANDS: ReadonlyArray<{
    grade: GradeLetter
    min: number
    max: number
    defaultScore: number
    label: string
    badgeClass: string
}> = [
    {
        grade: 'A',
        min: 85,
        max: 100,
        defaultScore: 92,
        label: 'Sangat Baik',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    },
    {
        grade: 'B',
        min: 70,
        max: 84,
        defaultScore: 78,
        label: 'Baik',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
    },
    {
        grade: 'C',
        min: 55,
        max: 69,
        defaultScore: 62,
        label: 'Cukup',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
    },
    {
        grade: 'D',
        min: 40,
        max: 54,
        defaultScore: 48,
        label: 'Kurang',
        badgeClass: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800',
    },
    {
        grade: 'E',
        min: 1,
        max: 39,
        defaultScore: 25,
        label: 'Perlu Pembinaan',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
    },
]

export function scoreToGrade(score: number | null | undefined): GradeLetter | null {
    if (score === null || score === undefined || Number.isNaN(Number(score))) return null
    const n = Math.min(100, Math.max(0, Number(score)))
    if (n >= 85) return 'A'
    if (n >= 70) return 'B'
    if (n >= 55) return 'C'
    if (n >= 40) return 'D'
    return 'E'
}

export function getGradeBadgeClass(grade: string | null | undefined): string {
    const found = GRADE_BANDS.find((b) => b.grade === String(grade || '').toUpperCase())
    return found?.badgeClass || 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
}

export function clampTaskPoints(value: number, fallback = 50): number {
    if (!Number.isFinite(value)) return fallback
    return Math.min(100, Math.max(1, Math.round(value)))
}
