/**
 * Helper Kalender Hijriyah (Umm al-Qura) & Pasaran Jawa (Legi, Pahing, Pon, Wage, Kliwon).
 * Zero dependency eksternal, deterministik lintas zona waktu.
 */

export type PasaranJawa = 'Legi' | 'Pahing' | 'Pon' | 'Wage' | 'Kliwon'

const PASARAN_LIST: readonly PasaranJawa[] = ['Legi', 'Pahing', 'Pon', 'Wage', 'Kliwon']
const PASARAN_SHORT: Record<PasaranJawa, string> = {
    Legi: 'Lg',
    Pahing: 'Ph',
    Pon: 'Pn',
    Wage: 'Wg',
    Kliwon: 'Kl',
}

const HIJRI_MONTHS = [
    'Muharram',
    'Safar',
    'Rabiul Awal',
    'Rabiul Akhir',
    'Jumadil Awal',
    'Jumadil Akhir',
    'Rajab',
    'Syaban',
    'Ramadhan',
    'Syawal',
    'Zulkaidah',
    'Zulhijah',
] as const

const HIJRI_MONTHS_SHORT = [
    'Muh',
    'Saf',
    'Rab I',
    'Rab II',
    'Jum I',
    'Jum II',
    'Raj',
    'Sya',
    'Ram',
    'Syw',
    'Zulq',
    'Zulh',
] as const

export interface HijriDateInfo {
    day: number
    month: number
    year: number
    monthName: string
    monthShort: string
    formatted: string
    compact: string
}

/**
 * Menghitung Pasaran Jawa berdasarkan epoch deterministik:
 * 17 Agustus 1945 = Jumat Legi (index 0) -> 1 Januari 1970 (UTC day 0) = Kamis Wage (index 3).
 */
export function getPasaranJawa(date: Date): PasaranJawa {
    const dayNumber = Math.floor(
        Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000
    )
    const idx = (((dayNumber + 3) % 5) + 5) % 5
    return PASARAN_LIST[idx]
}

export function getPasaranShort(date: Date): string {
    return PASARAN_SHORT[getPasaranJawa(date)]
}

let cachedFormatter: Intl.DateTimeFormat | null | undefined

function getHijriFormatter(): Intl.DateTimeFormat | null {
    if (cachedFormatter !== undefined) return cachedFormatter
    const locales = ['en-u-ca-islamic-umalqura', 'en-u-ca-islamic-civil', 'en-u-ca-islamic']
    for (const loc of locales) {
        try {
            const fmt = new Intl.DateTimeFormat(loc, {
                day: 'numeric',
                month: 'numeric',
                year: 'numeric',
            })
            const parts = fmt.formatToParts(new Date(2026, 0, 1))
            const yr = Number(parts.find((p) => p.type === 'year')?.value)
            if (yr > 1300 && yr < 1700) {
                cachedFormatter = fmt
                return fmt
            }
        } catch {
            // coba kalender berikutnya
        }
    }
    cachedFormatter = null
    return null
}

export function getHijriDate(date: Date): HijriDateInfo | null {
    const fmt = getHijriFormatter()
    if (!fmt) return null
    try {
        const parts = fmt.formatToParts(date)
        const day = Number(parts.find((p) => p.type === 'day')?.value)
        const month = Number(parts.find((p) => p.type === 'month')?.value)
        const year = Number(parts.find((p) => p.type === 'year')?.value)
        if (!day || !month || !year || month < 1 || month > 12) return null

        const monthName = HIJRI_MONTHS[month - 1]
        const monthShort = HIJRI_MONTHS_SHORT[month - 1]
        return {
            day,
            month,
            year,
            monthName,
            monthShort,
            formatted: `${day} ${monthName} ${year} H`,
            compact: `${day} ${monthShort}`,
        }
    } catch {
        return null
    }
}

export function getHijriMonthSpan(startDate: Date, endDate: Date): string {
    const startH = getHijriDate(startDate)
    const endH = getHijriDate(endDate)
    if (!startH || !endH) return ''
    if (startH.month === endH.month && startH.year === endH.year) {
        return `${startH.monthName} ${startH.year} H`
    }
    if (startH.year === endH.year) {
        return `${startH.monthName} - ${endH.monthName} ${startH.year} H`
    }
    return `${startH.monthName} ${startH.year} - ${endH.monthName} ${endH.year} H`
}
