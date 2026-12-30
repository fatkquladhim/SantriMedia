'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Crown, Trophy, Search, Calendar, Filter, ChevronLeft, ChevronRight, Award, AlertCircle, Sparkles } from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { GRADE_BANDS, getGradeBadgeClass } from '@/lib/grading'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { UserAvatar } from '@/components/ui/UserAvatar'
import type { ApiDataResponse, ApiListResponse, DivisionSummary, LeaderboardEntryApi, LeaderboardResponseApi } from '@/types/api'
import { getApiListData } from '@/types/api'

type TimeframeKey = 'week' | 'month' | 'quarter' | 'year' | 'all' | 'custom'

const TIMEFRAME_OPTIONS: ReadonlyArray<{ key: TimeframeKey; label: string }> = [
    { key: 'week', label: '7 Hari' },
    { key: 'month', label: 'Bulan Ini' },
    { key: 'quarter', label: '3 Bulan' },
    { key: 'year', label: 'Tahun Ini' },
    { key: 'all', label: 'Semua Waktu' },
    { key: 'custom', label: 'Kustom' },
]

// Warna mahkota khusus untuk peringkat 1 (Emas), 2 (Perak), dan 3 (Perunggu)
const CROWN_STYLE: Record<1 | 2 | 3, {
    crown: string
    ring: string
    card: string
    badge: string
    label: string
}> = {
    1: {
        crown: 'text-amber-500 fill-amber-400/80 drop-shadow-sm',
        ring: 'ring-2 ring-amber-400 dark:ring-amber-500',
        card: 'border-amber-300/90 bg-gradient-to-b from-amber-50/90 to-white dark:from-amber-950/35 dark:to-slate-900 dark:border-amber-700/70',
        badge: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700',
        label: 'Juara 1',
    },
    2: {
        crown: 'text-slate-400 fill-slate-300/80 drop-shadow-sm',
        ring: 'ring-2 ring-slate-300 dark:ring-slate-500',
        card: 'border-slate-300/90 bg-gradient-to-b from-slate-100/90 to-white dark:from-slate-800/70 dark:to-slate-900 dark:border-slate-600/80',
        badge: 'bg-slate-200/80 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600',
        label: 'Juara 2',
    },
    3: {
        crown: 'text-amber-700 fill-orange-400/70 drop-shadow-sm',
        ring: 'ring-2 ring-amber-700/60 dark:ring-amber-600/70',
        card: 'border-orange-300/80 bg-gradient-to-b from-orange-50/80 to-white dark:from-orange-950/30 dark:to-slate-900 dark:border-orange-800/70',
        badge: 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-200 dark:border-orange-800',
        label: 'Juara 3',
    },
}

function RankBadge({ rank }: { rank: number }) {
    if (rank === 1 || rank === 2 || rank === 3) {
        const s = CROWN_STYLE[rank]
        return (
            <span className="inline-flex items-center gap-1.5 font-extrabold tabular-nums">
                <Crown size={18} className={s.crown} aria-hidden="true" />
                <span className="text-slate-900 dark:text-slate-100">#{rank}</span>
            </span>
        )
    }
    return <span className="font-bold text-slate-500 dark:text-slate-400 tabular-nums">#{rank}</span>
}

export default function LeaderboardPage() {
    const { user } = useAuthStore()
    const isAdmin = user?.baseRole === 'admin'

    const [timeframe, setTimeframe] = useState<TimeframeKey>('month')
    const [customFrom, setCustomFrom] = useState('')
    const [customTo, setCustomTo] = useState('')
    const [divisiId, setDivisiId] = useState('')
    const [gradeFilter, setGradeFilter] = useState('')
    const [search, setSearch] = useState('')
    const [page, setPage] = useState(1)
    const debouncedSearch = useDebouncedValue(search, 250)

    const { data: divisionsRes } = useApi<ApiListResponse<DivisionSummary> | DivisionSummary[]>('/divisi', { immediate: true })
    const divisions = getApiListData(divisionsRes)

    const endpoint = useMemo(() => {
        const params = new URLSearchParams({
            timeframe,
            page: String(page),
            limit: '20',
        })
        if (timeframe === 'custom' && customFrom) {
            params.set('from', customFrom)
            if (customTo) params.set('to', customTo)
        }
        if (divisiId) params.set('divisi_id', divisiId)
        if (gradeFilter) params.set('grade', gradeFilter)
        if (debouncedSearch.trim()) params.set('search', debouncedSearch.trim())
        return `/users/leaderboard?${params.toString()}`
    }, [timeframe, customFrom, customTo, divisiId, gradeFilter, debouncedSearch, page])

    const { data: res, isLoading, error, fetchData } = useApi<ApiDataResponse<LeaderboardResponseApi>>(endpoint, { immediate: true })
    const board = res?.data
    const items = board?.items || []
    const top3 = board?.top3 || []
    const myRank = board?.my_rank || null
    const pagination = board?.pagination

    const podiumOrder: LeaderboardEntryApi[] = useMemo(() => {
        if (top3.length < 3) return top3
        // Susunan podium visual di mobile maupun desktop: Peringkat 2 (kiri), Peringkat 1 (tengah menonjol), Peringkat 3 (kanan)
        return [top3[1], top3[0], top3[2]]
    }, [top3])

    const handleTimeframeChange = (key: TimeframeKey) => {
        setTimeframe(key)
        setPage(1)
    }

    return (
        <div className="space-y-6 pb-24 lg:pb-8 animate-in fade-in duration-300">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2 text-brand-600 dark:text-brand-400 text-xs font-bold uppercase tracking-wider mb-1">
                        <Trophy size={14} aria-hidden="true" />
                        Peringkat Kontribusi Anggota
                    </div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 dark:text-slate-100">
                        Leaderboard Santri Media
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Peringkat seluruh anggota aktif berdasarkan poin penugasan (skala 1-100 dan Grade A-E). Akun Admin tidak diikutkan dalam perhitungan poin.
                    </p>
                </div>

                {/* Timeframe Pills */}
                <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs">
                    {TIMEFRAME_OPTIONS.map((opt) => (
                        <button
                            key={opt.key}
                            type="button"
                            onClick={() => handleTimeframeChange(opt.key)}
                            className={`px-3 min-h-[38px] rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                timeframe === opt.key
                                    ? 'bg-brand-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {timeframe === 'custom' && (
                <div className="flex flex-wrap items-end gap-3 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 mr-1 self-center">
                        <Calendar size={15} className="text-brand-600" aria-hidden="true" />
                        Rentang Tanggal:
                    </div>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex flex-col gap-1">
                        Dari
                        <input
                            type="date"
                            value={customFrom}
                            onChange={(e) => { setCustomFrom(e.target.value); setPage(1) }}
                            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-800 dark:text-slate-100"
                        />
                    </label>
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex flex-col gap-1">
                        Sampai
                        <input
                            type="date"
                            value={customTo}
                            min={customFrom || undefined}
                            onChange={(e) => { setCustomTo(e.target.value); setPage(1) }}
                            className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-800 dark:text-slate-100"
                        />
                    </label>
                </div>
            )}

            {/* Posisi Saya (khusus Anggota non-admin) */}
            {!isAdmin && myRank && (
                <div className="rounded-2xl bg-slate-900 dark:bg-slate-900/95 border border-slate-800 p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-3.5">
                        <div className="h-12 w-12 rounded-2xl bg-brand-500/20 border border-brand-400/30 flex items-center justify-center shrink-0">
                            {myRank.rank <= 3 ? (
                                <Crown size={24} className={CROWN_STYLE[myRank.rank as 1 | 2 | 3].crown} aria-hidden="true" />
                            ) : (
                                <span className="font-extrabold text-brand-300 text-base tabular-nums">#{myRank.rank}</span>
                            )}
                        </div>
                        <div>
                            <p className="text-xs font-semibold text-brand-300 uppercase tracking-wider">Posisi Anda Saat Ini</p>
                            <p className="text-base sm:text-lg font-bold">
                                Peringkat #{myRank.rank} · {myRank.points} Poin
                                {myRank.grade && <span className="ml-2 text-xs font-bold px-2 py-0.5 rounded-md bg-white/15">Grade {myRank.grade}</span>}
                            </p>
                            <p className="text-xs text-slate-300 mt-0.5">
                                {myRank.rank === 1
                                    ? 'MasyaAllah, Anda berada di posisi teratas pada periode ini.'
                                    : `Butuh +${myRank.points_to_next ?? 0} poin lagi untuk naik ke peringkat #${myRank.rank - 1}.`}
                            </p>
                        </div>
                    </div>
                    <Link href="/dashboard/tasks" className="shrink-0">
                        <Button size="sm" className="w-full sm:w-auto rounded-xl bg-brand-600 hover:bg-brand-500 text-white min-h-[42px]">
                            Kejar Poin di Papan Tugas
                        </Button>
                    </Link>
                </div>
            )}

            {/* Podium Top 3 (urutan horizontal 2 - 1 - 3 konsisten di mobile dan desktop) */}
            {!isLoading && top3.length > 0 && (
                <div
                    className={`grid items-end pt-3 sm:pt-4 ${
                        top3.length === 1
                            ? 'grid-cols-1 max-w-xs mx-auto'
                            : top3.length === 2
                                ? 'grid-cols-2 max-w-md mx-auto gap-2.5 sm:gap-4'
                                : 'grid-cols-3 gap-2 sm:gap-4'
                    }`}
                >
                    {podiumOrder.map((entry) => {
                        const r = (entry.rank === 1 || entry.rank === 2 || entry.rank === 3 ? entry.rank : 3) as 1 | 2 | 3
                        const style = CROWN_STYLE[r]
                        const isFirst = r === 1
                        return (
                            <div
                                key={entry.id}
                                className={`min-w-0 rounded-2xl border flex flex-col items-center text-center shadow-xs transition-all ${style.card} ${
                                    isFirst
                                        ? '-translate-y-2 sm:-translate-y-3 px-2 pt-3.5 pb-3 sm:p-6 shadow-md'
                                        : 'px-1.5 pt-2.5 pb-2.5 sm:p-5'
                                }`}
                            >
                                <div className="flex flex-col sm:flex-row items-center gap-1 sm:gap-1.5 mb-2 sm:mb-3">
                                    <Crown
                                        size={isFirst ? 22 : 18}
                                        className={`${style.crown} sm:hidden`}
                                        aria-hidden="true"
                                    />
                                    <Crown
                                        size={isFirst ? 28 : 22}
                                        className={`${style.crown} hidden sm:block`}
                                        aria-hidden="true"
                                    />
                                    <span className={`px-1.5 sm:px-2.5 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold border whitespace-nowrap ${style.badge}`}>
                                        <span className="sm:hidden">#{r}</span>
                                        <span className="hidden sm:inline">{style.label}</span>
                                    </span>
                                </div>

                                <div className={`rounded-full p-0.5 ${style.ring}`}>
                                    <div className="sm:hidden">
                                        <UserAvatar src={entry.avatar_url} name={entry.full_name} size={isFirst ? 'md' : 'sm'} />
                                    </div>
                                    <div className="hidden sm:block">
                                        <UserAvatar src={entry.avatar_url} name={entry.full_name} size={isFirst ? 'lg' : 'md'} />
                                    </div>
                                </div>

                                <h2 className="mt-2 sm:mt-3 w-full text-xs sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                                    {entry.full_name}
                                </h2>
                                <p className="w-full text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
                                    {entry.divisi_nama}
                                    {entry.nomor_induk ? <span className="hidden sm:inline"> · {entry.nomor_induk}</span> : null}
                                </p>

                                {/* Mobile compact stats (rapi di 3 kolom 360px+) */}
                                <div className="mt-2.5 w-full pt-2 border-t border-slate-200/70 dark:border-slate-700/60 sm:hidden space-y-1">
                                    <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums leading-tight">
                                        {entry.points} <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">Poin</span>
                                    </p>
                                    <div className="flex items-center justify-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                                        <span className="tabular-nums">{entry.tasks_completed} tugas</span>
                                        {entry.grade && (
                                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold border leading-none ${getGradeBadgeClass(entry.grade)}`}>
                                                {entry.grade}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Tablet & Desktop 3-column stats */}
                                <div className="hidden sm:grid mt-4 w-full grid-cols-3 gap-2 pt-3 border-t border-slate-200/70 dark:border-slate-700/60">
                                    <div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Poin</p>
                                        <p className="text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">{entry.points}</p>
                                    </div>
                                    <div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Tugas</p>
                                        <p className="text-base font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">{entry.tasks_completed}</p>
                                    </div>
                                    <div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">Grade</p>
                                        <div className="mt-0.5 flex justify-center">
                                            {entry.grade ? (
                                                <span className={`px-2 py-0.5 rounded-md text-xs font-extrabold border ${getGradeBadgeClass(entry.grade)}`}>
                                                    {entry.grade}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-400">-</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )
                    })}
                </div>
            )}

            {/* Filter Bar */}
            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-4 space-y-3 shadow-xs">
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
                    <div className="relative h-11">
                        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                            placeholder="Cari nama anggota atau NIS..."
                            aria-label="Cari anggota di leaderboard"
                            className="w-full h-11 pl-10 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                        />
                    </div>

                    <select
                        aria-label="Filter divisi"
                        value={divisiId}
                        onChange={(e) => { setDivisiId(e.target.value); setPage(1) }}
                        className="h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-sm text-slate-800 dark:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                    >
                        <option value="">Semua Divisi</option>
                        {divisions.map((d) => (
                            <option key={d.id} value={d.id}>{d.nama}</option>
                        ))}
                    </select>

                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
                            <Filter size={13} aria-hidden="true" /> Grade:
                        </span>
                        <button
                            type="button"
                            onClick={() => { setGradeFilter(''); setPage(1) }}
                            className={`px-2.5 min-h-[34px] rounded-lg text-xs font-bold border cursor-pointer ${
                                !gradeFilter
                                    ? 'bg-brand-600 text-white border-brand-600'
                                    : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            }`}
                        >
                            Semua
                        </button>
                        {GRADE_BANDS.map((b) => (
                            <button
                                key={b.grade}
                                type="button"
                                onClick={() => { setGradeFilter(gradeFilter === b.grade ? '' : b.grade); setPage(1) }}
                                className={`px-2.5 min-h-[34px] rounded-lg text-xs font-bold border cursor-pointer ${
                                    gradeFilter === b.grade
                                        ? 'bg-brand-600 text-white border-brand-600'
                                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                                }`}
                            >
                                {b.grade}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {error && (
                <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-4 flex items-center justify-between gap-3 text-sm text-rose-700 dark:text-rose-300">
                    <div className="flex items-center gap-2">
                        <AlertCircle size={18} aria-hidden="true" />
                        <span>Gagal memuat leaderboard: {error}</span>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => fetchData()}>Coba Lagi</Button>
                </div>
            )}

            {/* Mobile & Tablet Card List */}
            <div className="lg:hidden space-y-2.5">
                {isLoading ? (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-500">
                        Memuat peringkat anggota...
                    </div>
                ) : items.length === 0 ? (
                    <div className="rounded-2xl bg-white dark:bg-slate-900 border border-dashed border-slate-200 dark:border-slate-700 p-8 text-center text-sm text-slate-500">
                        Tidak ada anggota yang cocok dengan filter ini.
                    </div>
                ) : items.map((entry) => {
                    const isMe = user?.id === entry.id
                    return (
                        <div
                            key={entry.id}
                            className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 ${
                                isMe
                                    ? 'bg-brand-50/60 border-brand-300 dark:bg-brand-950/30 dark:border-brand-700'
                                    : 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800'
                            }`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 flex justify-center shrink-0">
                                    <RankBadge rank={entry.rank} />
                                </div>
                                <UserAvatar src={entry.avatar_url} name={entry.full_name} size="sm" />
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                        {entry.full_name} {isMe && <span className="text-xs font-semibold text-brand-600 dark:text-brand-400">(Anda)</span>}
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                        {entry.divisi_nama} · {entry.tasks_completed} tugas
                                    </p>
                                </div>
                            </div>
                            <div className="text-right shrink-0">
                                <p className="text-sm font-extrabold text-slate-900 dark:text-slate-100 tabular-nums">{entry.points} Poin</p>
                                {entry.grade ? (
                                    <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-bold border ${getGradeBadgeClass(entry.grade)}`}>
                                        Grade {entry.grade}
                                    </span>
                                ) : (
                                    <span className="text-[11px] text-slate-400">Belum ada</span>
                                )}
                            </div>
                        </div>
                    )
                })}
            </div>

            {/* Desktop Table */}
            <Card className="hidden lg:block overflow-hidden">
                <CardHeader className="flex flex-row items-center justify-between">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Award size={18} className="text-brand-600" aria-hidden="true" />
                        Peringkat Lengkap ({pagination?.total ?? items.length} Anggota)
                    </CardTitle>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                        Skala Grade: A (85-100), B (70-84), C (55-69), D (40-54), E (1-39)
                    </span>
                </CardHeader>
                <CardContent className="p-0 overflow-x-auto">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-24">Peringkat</TableHead>
                                <TableHead>Anggota</TableHead>
                                <TableHead>Divisi</TableHead>
                                <TableHead className="text-right">Tugas Selesai</TableHead>
                                <TableHead className="text-right">Rata-rata Skor</TableHead>
                                <TableHead className="text-center">Grade</TableHead>
                                <TableHead className="text-right">Total Poin</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-10 text-slate-500">Memuat data leaderboard...</TableCell>
                                </TableRow>
                            ) : items.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="text-center py-10 text-slate-500">Tidak ada anggota yang sesuai dengan filter.</TableCell>
                                </TableRow>
                            ) : items.map((entry) => {
                                const isMe = user?.id === entry.id
                                return (
                                    <TableRow key={entry.id} className={isMe ? 'bg-brand-50/50 dark:bg-brand-950/25' : undefined}>
                                        <TableCell>
                                            <RankBadge rank={entry.rank} />
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2.5">
                                                <UserAvatar src={entry.avatar_url} name={entry.full_name} size="sm" />
                                                <div className="min-w-0">
                                                    <p className="font-bold text-slate-900 dark:text-slate-100 truncate">
                                                        {entry.full_name}
                                                        {isMe && <Badge className="ml-2 bg-brand-100 text-brand-700 border-brand-200 text-[10px]">Anda</Badge>}
                                                    </p>
                                                    {entry.nomor_induk && (
                                                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400">{entry.nomor_induk}</p>
                                                    )}
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-slate-600 dark:text-slate-300">{entry.divisi_nama}</TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums">{entry.tasks_completed}</TableCell>
                                        <TableCell className="text-right tabular-nums text-slate-600 dark:text-slate-300">
                                            {entry.avg_score !== null ? `${entry.avg_score} / 100` : '-'}
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {entry.grade ? (
                                                <span className={`inline-flex px-2.5 py-0.5 rounded-lg text-xs font-extrabold border ${getGradeBadgeClass(entry.grade)}`}>
                                                    Grade {entry.grade}
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-400">-</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right font-extrabold text-brand-700 dark:text-brand-400 tabular-nums">
                                            {entry.points} Poin
                                        </TableCell>
                                    </TableRow>
                                )
                            })}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {/* Pagination */}
            {pagination && pagination.totalPages > 1 && (
                <div className="flex items-center justify-between gap-3 px-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Halaman {pagination.page} dari {pagination.totalPages} ({pagination.total} anggota)</span>
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={pagination.page <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                            className="rounded-xl min-h-[40px]"
                        >
                            <ChevronLeft size={15} aria-hidden="true" /> Sebelumnya
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={pagination.page >= pagination.totalPages}
                            onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                            className="rounded-xl min-h-[40px]"
                        >
                            Berikutnya <ChevronRight size={15} aria-hidden="true" />
                        </Button>
                    </div>
                </div>
            )}

            {/* Unused import guard */}
            <span className="sr-only"><Sparkles size={1} aria-hidden="true" /></span>
        </div>
    )
}
