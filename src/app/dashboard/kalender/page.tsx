'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
    addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay,
    isSameMonth, isToday, startOfMonth, startOfWeek, subMonths
} from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import {
    ArrowUpRight, Calendar as CalendarIcon, ChevronLeft, ChevronRight,
    Clock, Download, Moon, PlayCircle, Share2
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import type { ApiListResponse, IzinApi, KaryaItemApi, TaskApi } from '@/types/api'

type EventKind = 'task_start' | 'task_deadline' | 'sosmed' | 'izin'

interface CalendarEvent {
    id: string
    kind: EventKind
    title: string
    date: Date
    subtitle: string
    href: string
    badgeLabel: string
    chipClass: string
    dotClass: string
}

const DAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

const KIND_META: Record<EventKind, { label: string; chip: string; dot: string }> = {
    task_start: {
        label: 'Mulai Tugas',
        chip: 'bg-brand-50 text-brand-700 border-brand-200 hover:bg-brand-100',
        dot: 'bg-brand-500',
    },
    task_deadline: {
        label: 'Deadline Tugas',
        chip: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100',
        dot: 'bg-rose-500',
    },
    sosmed: {
        label: 'Tayang Sosmed',
        chip: 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100',
        dot: 'bg-violet-500',
    },
    izin: {
        label: 'Izin Malam',
        chip: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100',
        dot: 'bg-emerald-500',
    },
}

function escapeIcsText(text: string): string {
    return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}

function formatIcsUtc(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function downloadIcsFile(events: CalendarEvent[], monthLabel: string) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Santri Media//Kalender Agenda//ID',
        'CALSCALE:GREGORIAN',
    ]
    const stamp = formatIcsUtc(new Date())
    for (const ev of events) {
        const start = formatIcsUtc(ev.date)
        const end = formatIcsUtc(new Date(ev.date.getTime() + 60 * 60 * 1000))
        lines.push(
            'BEGIN:VEVENT',
            `UID:${ev.id}@santrimedia`,
            `DTSTAMP:${stamp}`,
            `DTSTART:${start}`,
            `DTEND:${end}`,
            `SUMMARY:${escapeIcsText(`[${ev.badgeLabel}] ${ev.title}`)}`,
            `DESCRIPTION:${escapeIcsText(ev.subtitle)}`,
            'END:VEVENT'
        )
    }
    lines.push('END:VCALENDAR')

    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `santri-media-agenda-${monthLabel.toLowerCase().replace(/\s+/g, '-')}.ics`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
}

export default function KalenderAgendaPage() {
    const { user, hasPermission } = useAuthStore()
    const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()))
    const [selectedDate, setSelectedDate] = useState(() => new Date())
    const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month')
    const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null)
    const [enabledKinds, setEnabledKinds] = useState<Record<EventKind, boolean>>({
        task_start: true,
        task_deadline: true,
        sosmed: true,
        izin: true,
    })

    const gridStart = useMemo(() => startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 }), [currentMonth])
    const gridEnd = useMemo(() => endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 }), [currentMonth])

    const calendarDays = useMemo(() => {
        const days: Date[] = []
        let cursor = gridStart
        while (cursor <= gridEnd) {
            days.push(cursor)
            cursor = addDays(cursor, 1)
        }
        return days
    }, [gridStart, gridEnd])

    const isAdmin = user?.baseRole === 'admin'
    const canManageIzin = Boolean(isAdmin || hasPermission('staf_kantor'))

    const tasksEndpoint = user
        ? `/tasks?limit=100&calendar_from=${encodeURIComponent(gridStart.toISOString())}&calendar_to=${encodeURIComponent(addDays(gridEnd, 1).toISOString())}`
        : ''
    const izinEndpoint = user ? (canManageIzin ? '/izin?mode=management&limit=100' : '/izin?limit=100') : ''

    const { data: tasksRes, isLoading: loadingTasks } = useApi<ApiListResponse<TaskApi>>(tasksEndpoint, { immediate: Boolean(tasksEndpoint) })
    const { data: karyaRes, isLoading: loadingKarya } = useApi<ApiListResponse<KaryaItemApi>>('/tasks/karya?limit=100', { immediate: Boolean(user) })
    const { data: izinRes, isLoading: loadingIzin } = useApi<ApiListResponse<IzinApi>>(izinEndpoint, { immediate: Boolean(izinEndpoint) })

    const allEvents = useMemo(() => {
        const list: CalendarEvent[] = []

        for (const t of tasksRes?.data || []) {
            if (t.status === 'cancelled') continue
            const assignee = t.assigned_user?.full_name || t.assigned_name || 'Antrean terbuka'
            if (t.scheduled_at) {
                const d = new Date(t.scheduled_at)
                if (!Number.isNaN(d.getTime())) {
                    list.push({
                        id: `start-${t.id}`,
                        kind: 'task_start',
                        title: t.judul,
                        date: d,
                        subtitle: `Mulai dikerjakan · ${t.divisi?.nama || 'General'} · ${assignee}`,
                        href: `/dashboard/tasks/${t.id}`,
                        badgeLabel: 'Mulai Tugas',
                        chipClass: KIND_META.task_start.chip,
                        dotClass: KIND_META.task_start.dot,
                    })
                }
            }
            if (t.deadline) {
                const d = new Date(t.deadline)
                if (!Number.isNaN(d.getTime())) {
                    list.push({
                        id: `deadline-${t.id}`,
                        kind: 'task_deadline',
                        title: t.judul,
                        date: d,
                        subtitle: `Batas waktu · ${t.divisi?.nama || 'General'} · ${assignee}`,
                        href: `/dashboard/tasks/${t.id}`,
                        badgeLabel: 'Deadline',
                        chipClass: KIND_META.task_deadline.chip,
                        dotClass: KIND_META.task_deadline.dot,
                    })
                }
            }
        }

        for (const k of karyaRes?.data || []) {
            if (!k.social_media_scheduled_at) continue
            const d = new Date(k.social_media_scheduled_at)
            if (Number.isNaN(d.getTime())) continue
            list.push({
                id: `sosmed-${k.id}`,
                kind: 'sosmed',
                title: k.judul,
                date: d,
                subtitle: `${k.social_media_platform || 'Media Sosial'} · ${k.social_media_status === 'sudah_tayang' ? 'Sudah Tayang' : 'Jadwal Tayang'}`,
                href: '/dashboard/sosmed',
                badgeLabel: 'Sosmed',
                chipClass: KIND_META.sosmed.chip,
                dotClass: KIND_META.sosmed.dot,
            })
        }

        for (const iz of izinRes?.data || []) {
            if (iz.status === 'rejected') continue
            const d = new Date(iz.jam_keluar)
            if (Number.isNaN(d.getTime())) continue
            list.push({
                id: `izin-${iz.id}`,
                kind: 'izin',
                title: `${iz.user?.full_name || 'Santri'}: ${iz.tujuan || 'Izin Malam'}`,
                date: d,
                subtitle: `${iz.alasan} (${iz.status === 'approved' ? 'Disetujui' : 'Menunggu'})`,
                href: isAdmin ? '/dashboard/admin/izin' : canManageIzin ? '/dashboard/approval/izin' : '/dashboard/izin',
                badgeLabel: 'Izin Malam',
                chipClass: KIND_META.izin.chip,
                dotClass: KIND_META.izin.dot,
            })
        }

        return list
            .filter((ev) => enabledKinds[ev.kind])
            .sort((a, b) => a.date.getTime() - b.date.getTime())
    }, [tasksRes, karyaRes, izinRes, enabledKinds, isAdmin, canManageIzin])

    const monthEvents = useMemo(
        () => allEvents.filter((ev) => isSameMonth(ev.date, currentMonth)),
        [allEvents, currentMonth]
    )

    const selectedDayEvents = useMemo(
        () => allEvents.filter((ev) => isSameDay(ev.date, selectedDate)),
        [allEvents, selectedDate]
    )

    const monthTitle = format(currentMonth, 'MMMM yyyy', { locale: localeId })
    const isLoading = loadingTasks || loadingKarya || loadingIzin

    const toggleKind = (kind: EventKind) => {
        setEnabledKinds((prev) => ({ ...prev, [kind]: !prev[kind] }))
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {/* Header & Month Controls */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="hidden sm:flex h-12 w-12 shrink-0 rounded-2xl bg-brand-600 items-center justify-center text-white shadow-xs">
                        <CalendarIcon size={22} aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
                            Kalender Agenda
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                            Pantau jadwal tugas, deadline, tayang sosmed, dan izin malam sebulan penuh.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                        <button
                            type="button"
                            aria-label="Bulan sebelumnya"
                            onClick={() => setCurrentMonth((m) => subMonths(m, 1))}
                            className="h-9 w-9 rounded-lg hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center"
                        >
                            <ChevronLeft size={17} aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => { const today = new Date(); setCurrentMonth(startOfMonth(today)); setSelectedDate(today) }}
                            className="px-3 h-9 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                            Hari Ini
                        </button>
                        <button
                            type="button"
                            aria-label="Bulan berikutnya"
                            onClick={() => setCurrentMonth((m) => addMonths(m, 1))}
                            className="h-9 w-9 rounded-lg hover:bg-slate-100 text-slate-600 inline-flex items-center justify-center"
                        >
                            <ChevronRight size={17} aria-hidden="true" />
                        </button>
                    </div>

                    <div className="hidden md:inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                        <button
                            type="button"
                            onClick={() => setViewMode('month')}
                            className={`px-3 h-9 rounded-lg text-xs font-bold ${viewMode === 'month' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                        >
                            Bulan
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('agenda')}
                            className={`px-3 h-9 rounded-lg text-xs font-bold ${viewMode === 'agenda' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                        >
                            Daftar Agenda
                        </button>
                    </div>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={monthEvents.length === 0}
                        onClick={() => downloadIcsFile(monthEvents, monthTitle)}
                        className="h-11 rounded-xl gap-1.5 text-xs bg-white"
                    >
                        <Download size={14} aria-hidden="true" /> Ekspor .ics
                    </Button>
                </div>
            </div>

            {/* Month Label + Color Filter Chips */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 capitalize">{monthTitle}</h2>
                    <Badge variant="outline" className="text-xs font-bold bg-white">
                        {isLoading ? 'Memuat...' : `${monthEvents.length} agenda`}
                    </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(KIND_META) as EventKind[]).map((kind) => {
                        const active = enabledKinds[kind]
                        return (
                            <button
                                key={kind}
                                type="button"
                                onClick={() => toggleKind(kind)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                                    active
                                        ? 'bg-white border-slate-300 text-slate-800 shadow-2xs'
                                        : 'bg-slate-100/70 border-slate-200 text-slate-400 line-through'
                                }`}
                            >
                                <span className={`h-2 w-2 rounded-full ${KIND_META[kind].dot}`} aria-hidden="true" />
                                {KIND_META[kind].label}
                            </button>
                        )
                    })}
                </div>
            </div>

            {/* DESKTOP MONTH GRID */}
            {viewMode === 'month' && (
                <div className="hidden md:block rounded-2xl border border-slate-200/90 bg-white overflow-hidden shadow-xs">
                    <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80">
                        {DAY_HEADERS.map((day) => (
                            <div key={day} className="py-2.5 px-3 text-center text-xs font-bold uppercase tracking-wider text-slate-500">
                                {day}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 divide-x divide-y divide-slate-100">
                        {calendarDays.map((day) => {
                            const dayEvs = allEvents.filter((ev) => isSameDay(ev.date, day))
                            const inMonth = isSameMonth(day, currentMonth)
                            const today = isToday(day)
                            const selected = isSameDay(day, selectedDate)

                            return (
                                <div
                                    key={day.toISOString()}
                                    onClick={() => setSelectedDate(day)}
                                    className={`min-h-[118px] p-2 transition-colors cursor-pointer ${
                                        inMonth ? 'bg-white' : 'bg-slate-50/50 text-slate-400'
                                    } ${selected ? 'ring-2 ring-inset ring-brand-500/40 bg-brand-50/20' : 'hover:bg-slate-50/70'}`}
                                >
                                    <div className="flex items-center justify-between mb-1.5">
                                        <span
                                            className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                                                today
                                                    ? 'bg-brand-600 text-white'
                                                    : inMonth
                                                        ? 'text-slate-800'
                                                        : 'text-slate-400'
                                            }`}
                                        >
                                            {format(day, 'd')}
                                        </span>
                                        {dayEvs.length > 0 && (
                                            <span className="text-[10px] font-semibold text-slate-400">{dayEvs.length}</span>
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        {dayEvs.slice(0, 3).map((ev) => (
                                            <button
                                                key={ev.id}
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); setActiveEvent(ev) }}
                                                className={`w-full text-left px-1.5 py-1 rounded-md border text-[11px] font-semibold truncate transition-colors ${ev.chipClass}`}
                                                title={`${ev.badgeLabel}: ${ev.title}`}
                                            >
                                                {ev.title}
                                            </button>
                                        ))}
                                        {dayEvs.length > 3 && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.stopPropagation(); setSelectedDate(day); setViewMode('agenda') }}
                                                className="w-full text-left px-1.5 text-[11px] font-bold text-brand-600 hover:underline"
                                            >
                                                +{dayEvs.length - 3} lainnya
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            )}

            {/* MOBILE COMPACT MONTH GRID + SELECTED DAY LIST */}
            <div className="md:hidden space-y-4">
                <div className="rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs">
                    <div className="grid grid-cols-7 mb-1.5">
                        {DAY_HEADERS.map((day) => (
                            <div key={day} className="text-center text-[11px] font-bold text-slate-400 py-1">
                                {day}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 gap-y-1">
                        {calendarDays.map((day) => {
                            const dayEvs = allEvents.filter((ev) => isSameDay(ev.date, day))
                            const inMonth = isSameMonth(day, currentMonth)
                            const today = isToday(day)
                            const selected = isSameDay(day, selectedDate)
                            const uniqueDots = Array.from(new Set(dayEvs.map((e) => e.dotClass))).slice(0, 3)

                            return (
                                <button
                                    key={day.toISOString()}
                                    type="button"
                                    onClick={() => setSelectedDate(day)}
                                    className={`flex flex-col items-center justify-center min-h-[44px] rounded-xl transition-colors ${
                                        selected
                                            ? 'bg-brand-600 text-white'
                                            : today
                                                ? 'bg-brand-50 text-brand-700 font-bold'
                                                : inMonth
                                                    ? 'text-slate-800 hover:bg-slate-100'
                                                    : 'text-slate-300'
                                    }`}
                                >
                                    <span className="text-xs font-bold leading-none">{format(day, 'd')}</span>
                                    <div className="flex items-center gap-0.5 mt-1 h-1.5">
                                        {uniqueDots.map((dot, idx) => (
                                            <span key={idx} className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : dot}`} />
                                        ))}
                                    </div>
                                </button>
                            )
                        })}
                    </div>
                </div>

                <div className="space-y-2.5">
                    <h3 className="text-sm font-bold text-slate-800 px-1">
                        Agenda {format(selectedDate, 'EEEE, dd MMMM yyyy', { locale: localeId })}
                    </h3>
                    {selectedDayEvents.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-8 text-center text-xs text-slate-500">
                            Tidak ada agenda pada tanggal ini.
                        </div>
                    ) : (
                        selectedDayEvents.map((ev) => (
                            <button
                                key={ev.id}
                                type="button"
                                onClick={() => setActiveEvent(ev)}
                                className="w-full text-left rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs flex items-start gap-3"
                            >
                                <span className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${ev.dotClass}`} aria-hidden="true" />
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <Badge className={`text-[11px] border ${ev.chipClass}`}>{ev.badgeLabel}</Badge>
                                        <span className="text-xs text-slate-400">{format(ev.date, 'HH:mm')}</span>
                                    </div>
                                    <p className="text-sm font-bold text-slate-900 mt-1">{ev.title}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">{ev.subtitle}</p>
                                </div>
                            </button>
                        ))
                    )}
                </div>
            </div>

            {/* DESKTOP AGENDA LIST VIEW (when viewMode === 'agenda') */}
            {viewMode === 'agenda' && (
                <div className="hidden md:block rounded-2xl border border-slate-200/90 bg-white divide-y divide-slate-100 shadow-xs overflow-hidden">
                    {monthEvents.length === 0 ? (
                        <div className="py-14 text-center text-sm text-slate-500">
                            Tidak ada agenda tercatat di bulan {monthTitle}.
                        </div>
                    ) : (
                        monthEvents.map((ev) => (
                            <button
                                key={ev.id}
                                type="button"
                                onClick={() => setActiveEvent(ev)}
                                className="w-full text-left px-5 py-3.5 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-4"
                            >
                                <div className="flex items-center gap-4 min-w-0">
                                    <div className="w-16 text-center shrink-0">
                                        <p className="text-[11px] font-bold uppercase text-slate-400">
                                            {format(ev.date, 'EEE', { locale: localeId })}
                                        </p>
                                        <p className="text-lg font-bold text-slate-900 leading-tight">{format(ev.date, 'dd')}</p>
                                    </div>
                                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${ev.dotClass}`} aria-hidden="true" />
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <Badge className={`text-xs border ${ev.chipClass}`}>{ev.badgeLabel}</Badge>
                                            <p className="text-sm font-bold text-slate-900 truncate">{ev.title}</p>
                                        </div>
                                        <p className="text-xs text-slate-500 mt-0.5 truncate">{ev.subtitle}</p>
                                    </div>
                                </div>
                                <span className="text-xs font-semibold text-brand-600 shrink-0 inline-flex items-center gap-1">
                                    Detail <ArrowUpRight size={14} aria-hidden="true" />
                                </span>
                            </button>
                        ))
                    )}
                </div>
            )}

            {/* Event Detail Modal */}
            <Modal
                isOpen={!!activeEvent}
                onClose={() => setActiveEvent(null)}
                title={activeEvent?.badgeLabel || 'Detail Agenda'}
                size="sm"
            >
                {activeEvent && (
                    <div className="space-y-4">
                        <div className="space-y-1.5">
                            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                                {activeEvent.kind === 'sosmed' ? <Share2 size={14} className="text-violet-600" aria-hidden="true" /> :
                                    activeEvent.kind === 'izin' ? <Moon size={14} className="text-emerald-600" aria-hidden="true" /> :
                                        activeEvent.kind === 'task_start' ? <PlayCircle size={14} className="text-brand-600" aria-hidden="true" /> :
                                            <Clock size={14} className="text-rose-600" aria-hidden="true" />}
                                <span>{format(activeEvent.date, 'EEEE, dd MMMM yyyy · HH:mm', { locale: localeId })}</span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900">{activeEvent.title}</h3>
                            <p className="text-sm text-slate-600">{activeEvent.subtitle}</p>
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                            <Button type="button" variant="outline" onClick={() => setActiveEvent(null)}>Tutup</Button>
                            <Link href={activeEvent.href}>
                                <Button type="button" className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl gap-1.5">
                                    Buka Halaman <ArrowUpRight size={14} aria-hidden="true" />
                                </Button>
                            </Link>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    )
}
