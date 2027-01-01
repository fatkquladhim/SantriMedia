'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import {
    addDays, addMonths, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameDay,
    isSameMonth, isToday, startOfDay, startOfMonth, startOfWeek, subMonths
} from 'date-fns'
import { id as localeId } from 'date-fns/locale'
import {
    AlertCircle, ArrowUpRight, Bell, Calendar as CalendarIcon, CalendarPlus,
    CheckCircle2, ChevronLeft, ChevronRight, Clock, Download, MapPin,
    Pencil, PlayCircle, Plus, Share2, Trash2, Users
} from 'lucide-react'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { PageTipBanner } from '@/components/onboarding/QuickGuide'
import { getHijriDate, getHijriMonthSpan, getPasaranJawa, getPasaranShort } from '@/lib/islamicJavaCalendar'
import type {
    AgendaApi, AgendaCategory, ApiListResponse, DivisionSummary,
    KaryaItemApi, TaskApi
} from '@/types/api'

type EventKind = 'agenda' | 'task_start' | 'task_deadline' | 'sosmed'

interface CalendarEvent {
    id: string
    kind: EventKind
    title: string
    date: Date
    endDate?: Date | null
    subtitle: string
    description?: string | null
    location?: string | null
    href?: string
    badgeLabel: string
    chipClass: string
    dotClass: string
    rawAgenda?: AgendaApi
}

const DAY_HEADERS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

const AGENDA_CATEGORIES: { value: AgendaCategory; label: string }[] = [
    { value: 'kegiatan', label: 'Kegiatan Pesantren' },
    { value: 'rapat', label: 'Rapat Redaksi / Divisi' },
    { value: 'liputan', label: 'Liputan & Dokumentasi' },
    { value: 'workshop', label: 'Workshop & Pelatihan' },
    { value: 'lainnya', label: 'Lainnya' },
]

const CATEGORY_LABEL: Record<AgendaCategory, string> = {
    kegiatan: 'Kegiatan',
    rapat: 'Rapat',
    liputan: 'Liputan',
    workshop: 'Workshop',
    lainnya: 'Agenda',
}

const KIND_META: Record<EventKind, { label: string; chip: string; dot: string }> = {
    agenda: {
        label: 'Agenda Kegiatan',
        chip: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
        dot: 'bg-amber-500',
    },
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
}

function eventOccursOnDay(ev: CalendarEvent, day: Date): boolean {
    if (isSameDay(ev.date, day)) return true
    if (!ev.endDate) return false
    const d = startOfDay(day).getTime()
    return d >= startOfDay(ev.date).getTime() && d <= startOfDay(ev.endDate).getTime()
}

function eventOccursInMonth(ev: CalendarEvent, month: Date): boolean {
    if (isSameMonth(ev.date, month)) return true
    if (!ev.endDate) return false
    const mStart = startOfMonth(month).getTime()
    const mEnd = endOfMonth(month).getTime()
    return ev.date.getTime() <= mEnd && ev.endDate.getTime() >= mStart
}

function getMultiDayTag(ev: CalendarEvent, day: Date): string | null {
    if (!ev.endDate || isSameDay(ev.date, ev.endDate)) return null
    const totalDays = differenceInCalendarDays(startOfDay(ev.endDate), startOfDay(ev.date)) + 1
    if (totalDays <= 1) return null
    const currentDay = differenceInCalendarDays(startOfDay(day), startOfDay(ev.date)) + 1
    if (currentDay < 1 || currentDay > totalDays) return null
    return `H${currentDay}/${totalDays}`
}

function escapeIcsText(text: string): string {
    return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
}

function formatIcsUtc(date: Date): string {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function toDatetimeLocalValue(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function downloadIcsFile(events: CalendarEvent[], monthLabel: string) {
    const lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Multimedia//Kalender Agenda//ID',
        'CALSCALE:GREGORIAN',
    ]
    const stamp = formatIcsUtc(new Date())
    for (const ev of events) {
        const start = formatIcsUtc(ev.date)
        const end = formatIcsUtc(ev.endDate && ev.endDate > ev.date ? ev.endDate : new Date(ev.date.getTime() + 60 * 60 * 1000))
        lines.push(
            'BEGIN:VEVENT',
            `UID:${ev.id}@multimedia.annur2.net`,
            `DTSTAMP:${stamp}`,
            `DTSTART:${start}`,
            `DTEND:${end}`,
            `SUMMARY:${escapeIcsText(`[${ev.badgeLabel}] ${ev.title}`)}`,
            `DESCRIPTION:${escapeIcsText(ev.description ? `${ev.subtitle}\n${ev.description}` : ev.subtitle)}`
        )
        if (ev.location) {
            lines.push(`LOCATION:${escapeIcsText(ev.location)}`)
        }
        lines.push('END:VEVENT')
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

interface AgendaFormState {
    judul: string
    kategori: AgendaCategory
    mulai_at: string
    selesai_at: string
    lokasi: string
    divisi_id: string
    deskripsi: string
    notify_members: boolean
}

export default function KalenderAgendaPage() {
    const isClient = useSyncExternalStore(() => () => {}, () => true, () => false)
    const { user, hasPermission, hasAnyPermission } = useAuthStore()
    const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()))
    const [selectedDate, setSelectedDate] = useState(() => new Date())
    const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month')
    const [activeEvent, setActiveEvent] = useState<CalendarEvent | null>(null)
    const [enabledKinds, setEnabledKinds] = useState<Record<EventKind, boolean>>({
        agenda: true,
        task_start: true,
        task_deadline: true,
        sosmed: true,
    })

    const [isFormOpen, setIsFormOpen] = useState(false)
    const [editingAgenda, setEditingAgenda] = useState<AgendaApi | null>(null)
    const [deletingAgenda, setDeletingAgenda] = useState<AgendaApi | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [isDeleting, setIsDeleting] = useState(false)
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
    const [form, setForm] = useState<AgendaFormState>({
        judul: '',
        kategori: 'kegiatan',
        mulai_at: '',
        selesai_at: '',
        lokasi: '',
        divisi_id: '',
        deskripsi: '',
        notify_members: true,
    })

    const gridStart = useMemo(() => startOfWeek(startOfMonth(currentMonth), { weekStartsOn: 1 }), [currentMonth])
    const gridEnd = useMemo(() => endOfWeek(endOfMonth(currentMonth), { weekStartsOn: 1 }), [currentMonth])
    const rangeFromIso = useMemo(() => gridStart.toISOString(), [gridStart])
    const rangeToIso = useMemo(() => addDays(gridEnd, 1).toISOString(), [gridEnd])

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
    const isKetua = hasPermission('ketua_divisi')
    const isCrossDivisionStaff = hasAnyPermission('staf_kantor', 'staf_alat', 'sdm', 'staf_sosmed')
    const canPickAnyDivision = Boolean(isAdmin || isCrossDivisionStaff)
    // Semua peran selain anggota biasa (Admin, Ketua Divisi, Staf Kantor/Alat/Sosmed, SDM) dapat membuat agenda.
    const canManageAgenda = Boolean(isAdmin || (user?.dynamicPermissions?.length ?? 0) > 0)

    const agendasEndpoint = user
        ? `/agendas?from=${encodeURIComponent(rangeFromIso)}&to=${encodeURIComponent(rangeToIso)}`
        : ''
    const tasksEndpoint = user
        ? `/tasks?limit=100&calendar_from=${encodeURIComponent(rangeFromIso)}&calendar_to=${encodeURIComponent(rangeToIso)}`
        : ''

    const { data: agendasRes, isLoading: loadingAgendas, fetchData: refetchAgendas } = useApi<ApiListResponse<AgendaApi>>(agendasEndpoint, { immediate: Boolean(agendasEndpoint) })
    const { data: tasksRes, isLoading: loadingTasks } = useApi<ApiListResponse<TaskApi>>(tasksEndpoint, { immediate: Boolean(tasksEndpoint) })
    const { data: karyaRes, isLoading: loadingKarya } = useApi<ApiListResponse<KaryaItemApi>>('/tasks/karya?limit=100', { immediate: Boolean(user) })
    const { data: divisiRes } = useApi<ApiListResponse<DivisionSummary>>('/divisi', { immediate: Boolean(user && canPickAnyDivision) })

    const divisions = divisiRes?.data || []

    const showFeedback = (type: 'success' | 'error', message: string) => {
        setFeedback({ type, message })
        window.setTimeout(() => setFeedback(null), 4500)
    }

    const openCreateModal = (baseDate: Date) => {
        const start = new Date(baseDate)
        start.setHours(9, 0, 0, 0)
        const end = new Date(baseDate)
        end.setHours(10, 30, 0, 0)
        setEditingAgenda(null)
        setForm({
            judul: '',
            kategori: 'kegiatan',
            mulai_at: toDatetimeLocalValue(start),
            selesai_at: toDatetimeLocalValue(end),
            lokasi: '',
            divisi_id: canPickAnyDivision ? '' : (user?.divisiId || ''),
            deskripsi: '',
            notify_members: true,
        })
        setIsFormOpen(true)
    }

    const openEditModal = (agenda: AgendaApi) => {
        setActiveEvent(null)
        setEditingAgenda(agenda)
        setForm({
            judul: agenda.judul,
            kategori: agenda.kategori || 'kegiatan',
            mulai_at: toDatetimeLocalValue(new Date(agenda.mulai_at)),
            selesai_at: agenda.selesai_at ? toDatetimeLocalValue(new Date(agenda.selesai_at)) : '',
            lokasi: agenda.lokasi || '',
            divisi_id: agenda.divisi_id || '',
            deskripsi: agenda.deskripsi || '',
            notify_members: false,
        })
        setIsFormOpen(true)
    }

    const canEditAgenda = (agenda?: AgendaApi) => {
        if (!agenda || !canManageAgenda) return false
        if (isAdmin) return true
        if (isCrossDivisionStaff && agenda.created_by === user?.id) return true
        return Boolean(isKetua && agenda.divisi_id && agenda.divisi_id === user?.divisiId)
    }

    const handleSaveAgenda = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!form.judul.trim() || !form.mulai_at) return
        setIsSaving(true)
        try {
            const payload = {
                judul: form.judul.trim(),
                kategori: form.kategori,
                mulai_at: new Date(form.mulai_at).toISOString(),
                selesai_at: form.selesai_at ? new Date(form.selesai_at).toISOString() : null,
                lokasi: form.lokasi.trim() || null,
                divisi_id: canPickAnyDivision ? (form.divisi_id || null) : (user?.divisiId || null),
                deskripsi: form.deskripsi.trim() || null,
                ...(editingAgenda ? {} : { notify_members: form.notify_members }),
            }

            if (editingAgenda) {
                await apiFetch(`/agendas/${editingAgenda.id}`, {
                    method: 'PUT',
                    body: JSON.stringify(payload),
                })
                showFeedback('success', 'Agenda berhasil diperbarui.')
            } else {
                await apiFetch('/agendas', {
                    method: 'POST',
                    body: JSON.stringify(payload),
                })
                showFeedback('success', form.notify_members ? 'Agenda ditambahkan dan notifikasi terkirim ke anggota.' : 'Agenda berhasil ditambahkan ke kalender.')
            }

            setIsFormOpen(false)
            setEditingAgenda(null)
            refetchAgendas()
        } catch (err) {
            showFeedback('error', getApiErrorMessage(err, 'Gagal menyimpan agenda.'))
        } finally {
            setIsSaving(false)
        }
    }

    const handleDeleteAgenda = async () => {
        if (!deletingAgenda) return
        setIsDeleting(true)
        try {
            await apiFetch(`/agendas/${deletingAgenda.id}`, { method: 'DELETE' })
            setDeletingAgenda(null)
            setActiveEvent(null)
            showFeedback('success', 'Agenda berhasil dihapus.')
            refetchAgendas()
        } catch (err) {
            showFeedback('error', getApiErrorMessage(err, 'Gagal menghapus agenda.'))
        } finally {
            setIsDeleting(false)
        }
    }

    const allEvents = useMemo(() => {
        const list: CalendarEvent[] = []

        for (const ag of agendasRes?.data || []) {
            const d = new Date(ag.mulai_at)
            if (Number.isNaN(d.getTime())) continue
            const endD = ag.selesai_at ? new Date(ag.selesai_at) : null
            const scopeLabel = ag.divisi?.nama ? `Divisi ${ag.divisi.nama}` : 'Semua Anggota'
            const catLabel = CATEGORY_LABEL[ag.kategori] || 'Agenda'
            list.push({
                id: `agenda-${ag.id}`,
                kind: 'agenda',
                title: ag.judul,
                date: d,
                endDate: endD && !Number.isNaN(endD.getTime()) ? endD : null,
                subtitle: `${catLabel} · ${scopeLabel}${ag.lokasi ? ` · ${ag.lokasi}` : ''}`,
                description: ag.deskripsi,
                location: ag.lokasi,
                badgeLabel: catLabel,
                chipClass: KIND_META.agenda.chip,
                dotClass: KIND_META.agenda.dot,
                rawAgenda: ag,
            })
        }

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

        return list
            .filter((ev) => enabledKinds[ev.kind])
            .sort((a, b) => a.date.getTime() - b.date.getTime())
    }, [agendasRes, tasksRes, karyaRes, enabledKinds])

    const monthEvents = useMemo(
        () => allEvents.filter((ev) => eventOccursInMonth(ev, currentMonth)),
        [allEvents, currentMonth]
    )

    const selectedDayEvents = useMemo(
        () => allEvents.filter((ev) => eventOccursOnDay(ev, selectedDate)),
        [allEvents, selectedDate]
    )

    const monthTitle = format(currentMonth, 'MMMM yyyy', { locale: localeId })
    const hijriMonthLabel = useMemo(
        () => getHijriMonthSpan(startOfMonth(currentMonth), endOfMonth(currentMonth)),
        [currentMonth]
    )
    const selectedDayHijri = useMemo(() => getHijriDate(selectedDate), [selectedDate])
    const selectedDayPasaran = useMemo(() => getPasaranJawa(selectedDate), [selectedDate])
    const isLoading = loadingAgendas || loadingTasks || loadingKarya

    // Hindari React hydration mismatch (#418) akibat perbedaan zona waktu server (UTC) vs browser (WIB).
    if (!isClient) {
        return (
            <div className="space-y-5" aria-busy="true">
                <div className="h-14 rounded-2xl bg-slate-100 animate-pulse" />
                <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
                <div className="h-[520px] rounded-2xl bg-slate-100 animate-pulse" />
            </div>
        )
    }

    const toggleKind = (kind: EventKind) => {
        setEnabledKinds((prev) => ({ ...prev, [kind]: !prev[kind] }))
    }

    return (
        <div className="space-y-5 animate-in fade-in duration-300">
            {feedback && (
                <div className={`p-3.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                    feedback.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}>
                    {feedback.type === 'success'
                        ? <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
                        : <AlertCircle size={16} className="shrink-0" aria-hidden="true" />}
                    <span>{feedback.message}</span>
                </div>
            )}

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
                            Pantau kegiatan bulanan, jadwal tugas, dan tayang sosmed sebulan penuh.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {canManageAgenda && (
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => openCreateModal(selectedDate)}
                            className="h-11 rounded-xl gap-1.5 text-xs bg-brand-600 hover:bg-brand-700 text-white"
                        >
                            <CalendarPlus size={15} aria-hidden="true" /> Tambah Agenda
                        </Button>
                    )}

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

            <PageTipBanner
                pageKey="kalender"
                title="Satu Kalender untuk Semua Jadwal"
                message="Filter warna di bawah memudahkan Anda memisahkan Agenda Kegiatan, Mulai Tugas, Deadline, dan Tayang Sosmed. Agenda multi-hari tampil otomatis di seluruh hari pelaksanaan."
            />

            {/* Month Label + Hijri Span + Color Filter Chips */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100 capitalize">{monthTitle}</h2>
                        <Badge variant="outline" className="text-xs font-bold bg-white">
                            {isLoading ? 'Memuat...' : `${monthEvents.length} agenda`}
                        </Badge>
                    </div>
                    {hijriMonthLabel && (
                        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {hijriMonthLabel}
                        </p>
                    )}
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
                            const dayEvs = allEvents.filter((ev) => eventOccursOnDay(ev, day))
                            const inMonth = isSameMonth(day, currentMonth)
                            const today = isToday(day)
                            const selected = isSameDay(day, selectedDate)
                            const hijri = getHijriDate(day)
                            const pasaran = getPasaranJawa(day)

                            return (
                                <div
                                    key={day.toISOString()}
                                    onClick={() => setSelectedDate(day)}
                                    title={hijri ? `${format(day, 'EEEE', { locale: localeId })} ${pasaran}, ${hijri.formatted}` : pasaran}
                                    className={`group min-h-[124px] p-2 transition-colors cursor-pointer ${
                                        inMonth ? 'bg-white' : 'bg-slate-50/50 text-slate-400'
                                    } ${selected ? 'ring-2 ring-inset ring-brand-500/40 bg-brand-50/20' : 'hover:bg-slate-50/70'}`}
                                >
                                    <div className="flex items-start justify-between gap-1 mb-1.5">
                                        <div className="flex items-center gap-1.5 min-w-0">
                                            <span
                                                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                                    today
                                                        ? 'bg-brand-600 text-white'
                                                        : inMonth
                                                            ? 'text-slate-800'
                                                            : 'text-slate-400'
                                                }`}
                                            >
                                                {format(day, 'd')}
                                            </span>
                                            <div className="min-w-0 leading-tight">
                                                <p className={`text-[10px] font-semibold truncate ${inMonth ? 'text-slate-500' : 'text-slate-400'}`}>
                                                    {pasaran}
                                                </p>
                                                {hijri && (
                                                    <p className={`text-[10px] truncate ${inMonth ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-400'}`}>
                                                        {hijri.compact}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1">
                                            {dayEvs.length > 0 && (
                                                <span className="text-[11px] font-semibold text-slate-400">{dayEvs.length}</span>
                                            )}
                                            {canManageAgenda && (
                                                <button
                                                    type="button"
                                                    aria-label={`Tambah agenda pada ${format(day, 'dd MMMM yyyy', { locale: localeId })}`}
                                                    title="Tambah agenda di tanggal ini"
                                                    onClick={(e) => { e.stopPropagation(); setSelectedDate(day); openCreateModal(day) }}
                                                    className={`h-6 w-6 rounded-md items-center justify-center text-slate-400 hover:bg-brand-100 hover:text-brand-700 transition-all ${selected ? 'inline-flex' : 'hidden group-hover:inline-flex'}`}
                                                >
                                                    <Plus size={13} aria-hidden="true" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        {dayEvs.slice(0, 3).map((ev) => {
                                            const dayTag = getMultiDayTag(ev, day)
                                            return (
                                                <button
                                                    key={ev.id}
                                                    type="button"
                                                    onClick={(e) => { e.stopPropagation(); setActiveEvent(ev) }}
                                                    className={`w-full text-left px-1.5 py-1 rounded-md border text-[11px] font-semibold truncate transition-colors ${ev.chipClass}`}
                                                    title={`${ev.badgeLabel}: ${ev.title}${dayTag ? ` (${dayTag})` : ''}`}
                                                >
                                                    {dayTag ? `[${dayTag}] ` : ''}{ev.title}
                                                </button>
                                            )
                                        })}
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
                            const dayEvs = allEvents.filter((ev) => eventOccursOnDay(ev, day))
                            const inMonth = isSameMonth(day, currentMonth)
                            const today = isToday(day)
                            const selected = isSameDay(day, selectedDate)
                            const uniqueDots = Array.from(new Set(dayEvs.map((e) => e.dotClass))).slice(0, 3)
                            const hijri = getHijriDate(day)
                            const pasaranShort = getPasaranShort(day)

                            return (
                                <button
                                    key={day.toISOString()}
                                    type="button"
                                    onClick={() => setSelectedDate(day)}
                                    className={`flex flex-col items-center justify-center min-h-[50px] py-1 rounded-xl transition-colors ${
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
                                    <span className={`text-[9px] leading-none mt-1 font-medium ${selected ? 'text-white/85' : inMonth ? 'text-slate-400' : 'text-slate-300'}`}>
                                        {hijri ? `${hijri.day}·${pasaranShort}` : pasaranShort}
                                    </span>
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
                    <div className="flex items-start justify-between gap-2 px-1">
                        <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 leading-snug">
                                {format(selectedDate, 'EEEE', { locale: localeId })} {selectedDayPasaran}, {format(selectedDate, 'dd MMMM yyyy', { locale: localeId })}
                            </h3>
                            {selectedDayHijri && (
                                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                                    {selectedDayHijri.formatted}
                                </p>
                            )}
                        </div>
                        {canManageAgenda && (
                            <button
                                type="button"
                                onClick={() => openCreateModal(selectedDate)}
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-bold text-brand-700 bg-brand-50 hover:bg-brand-100 shrink-0"
                            >
                                <Plus size={14} aria-hidden="true" /> Tambah
                            </button>
                        )}
                    </div>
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
                                        <span className="text-xs text-slate-400">
                                            {format(ev.date, 'HH:mm')}
                                            {ev.endDate ? ` - ${format(ev.endDate, 'HH:mm')}` : ''}
                                        </span>
                                    </div>
                                    <p className="text-sm font-bold text-slate-900 mt-1">{ev.title}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">{ev.subtitle}</p>
                                </div>
                            </button>
                        ))
                    )}
                </div>
            </div>

            {/* DESKTOP AGENDA LIST VIEW */}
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
                        <div className="space-y-2">
                            <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                                {activeEvent.kind === 'agenda' ? <CalendarIcon size={14} className="text-amber-600" aria-hidden="true" /> :
                                    activeEvent.kind === 'sosmed' ? <Share2 size={14} className="text-violet-600" aria-hidden="true" /> :
                                        activeEvent.kind === 'task_start' ? <PlayCircle size={14} className="text-brand-600" aria-hidden="true" /> :
                                            <Clock size={14} className="text-rose-600" aria-hidden="true" />}
                                <span>
                                    {format(activeEvent.date, 'EEEE', { locale: localeId })} {getPasaranJawa(activeEvent.date)}, {format(activeEvent.date, 'dd MMMM yyyy · HH:mm', { locale: localeId })}
                                    {activeEvent.endDate
                                        ? isSameDay(activeEvent.date, activeEvent.endDate)
                                            ? ` - ${format(activeEvent.endDate, 'HH:mm')}`
                                            : ` s/d ${format(activeEvent.endDate, 'dd MMMM yyyy · HH:mm', { locale: localeId })}`
                                        : ''}
                                </span>
                            </div>
                            {getHijriDate(activeEvent.date) && (
                                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                    {getHijriDate(activeEvent.date)?.formatted}
                                </p>
                            )}
                            <h3 className="text-base font-bold text-slate-900">{activeEvent.title}</h3>
                            <p className="text-sm text-slate-600">{activeEvent.subtitle}</p>
                            {activeEvent.location && (
                                <p className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                    <MapPin size={14} className="text-slate-400 shrink-0" aria-hidden="true" />
                                    {activeEvent.location}
                                </p>
                            )}
                            {activeEvent.rawAgenda?.creator?.full_name && (
                                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                                    <Users size={14} className="text-slate-400 shrink-0" aria-hidden="true" />
                                    Dibuat oleh {activeEvent.rawAgenda.creator.full_name}
                                </p>
                            )}
                            {activeEvent.description && (
                                <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-xs sm:text-sm text-slate-700 whitespace-pre-line">
                                    {activeEvent.description}
                                </div>
                            )}
                        </div>
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2">
                            <Button type="button" variant="outline" size="sm" onClick={() => setActiveEvent(null)} className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] rounded-xl">
                                Tutup
                            </Button>
                            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full sm:w-auto">
                                {activeEvent.rawAgenda && canEditAgenda(activeEvent.rawAgenda) && (
                                    <>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => setDeletingAgenda(activeEvent.rawAgenda!)}
                                            className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] rounded-xl text-rose-600 border-rose-200 hover:bg-rose-50 gap-1"
                                        >
                                            <Trash2 size={14} aria-hidden="true" /> Hapus
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => openEditModal(activeEvent.rawAgenda!)}
                                            className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] rounded-xl gap-1"
                                        >
                                            <Pencil size={14} aria-hidden="true" /> Edit
                                        </Button>
                                    </>
                                )}
                                {activeEvent.href && (
                                    <Link href={activeEvent.href} className="col-span-2 sm:col-span-1">
                                        <Button type="button" size="sm" className="w-full sm:w-auto min-h-[44px] sm:min-h-[38px] bg-brand-600 hover:bg-brand-700 text-white rounded-xl gap-1.5">
                                            Buka Halaman <ArrowUpRight size={14} aria-hidden="true" />
                                        </Button>
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>
                )}
            </Modal>

            {/* Create / Edit Monthly Agenda Modal */}
            <Modal
                isOpen={isFormOpen}
                onClose={() => setIsFormOpen(false)}
                title={editingAgenda ? 'Edit Agenda Kegiatan' : 'Tambah Agenda Bulanan'}
                description={canPickAnyDivision
                    ? 'Agenda dapat ditujukan ke seluruh anggota atau khusus satu divisi (tampil otomatis di dashboard & kalender mereka).'
                    : `Agenda akan tampil di dashboard dan kalender khusus anggota divisi ${user?.divisiNama || 'Anda'}.`}
                size="md"
            >
                <form onSubmit={handleSaveAgenda} className="space-y-4">
                    <Input
                        label="Judul Agenda"
                        placeholder="Contoh: Kumpul Anggota Cyber di MM / Harlah Ponpes"
                        value={form.judul}
                        onChange={(e) => setForm({ ...form, judul: e.target.value })}
                        required
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Select
                            label="Kategori"
                            value={form.kategori}
                            onChange={(e) => setForm({ ...form, kategori: e.target.value as AgendaCategory })}
                            options={AGENDA_CATEGORIES}
                        />
                        {canPickAnyDivision ? (
                            <Select
                                label="Target Peserta"
                                value={form.divisi_id}
                                onChange={(e) => setForm({ ...form, divisi_id: e.target.value })}
                                options={[
                                    { value: '', label: 'Semua Anggota (Global)' },
                                    ...divisions.map((d) => ({ value: d.id, label: `Divisi ${d.nama}` })),
                                ]}
                            />
                        ) : (
                            <Input
                                label="Target Peserta"
                                value={user?.divisiNama ? `Divisi ${user.divisiNama}` : 'Divisi Anda'}
                                disabled
                            />
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <Input
                            label="Mulai"
                            type="datetime-local"
                            value={form.mulai_at}
                            onChange={(e) => setForm({ ...form, mulai_at: e.target.value })}
                            required
                        />
                        <Input
                            label="Selesai (opsional)"
                            type="datetime-local"
                            value={form.selesai_at}
                            onChange={(e) => setForm({ ...form, selesai_at: e.target.value })}
                        />
                    </div>

                    <Input
                        label="Lokasi (opsional)"
                        placeholder="Contoh: Kantor Multimedia / Aula Pesantren"
                        value={form.lokasi}
                        onChange={(e) => setForm({ ...form, lokasi: e.target.value })}
                    />

                    <div>
                        <label htmlFor="agenda-desc" className="text-sm font-medium text-slate-700 block">
                            Catatan / Detail (opsional)
                        </label>
                        <textarea
                            id="agenda-desc"
                            className="mt-1.5 w-full min-h-[84px] p-3 rounded-xl border border-slate-200 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 resize-none"
                            placeholder="Perlengkapan yang perlu dibawa, pembagian tim, atau catatan penting..."
                            value={form.deskripsi}
                            onChange={(e) => setForm({ ...form, deskripsi: e.target.value })}
                        />
                    </div>

                    {!editingAgenda && (
                        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 p-3 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={form.notify_members}
                                onChange={(e) => setForm({ ...form, notify_members: e.target.checked })}
                                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                            />
                            <span className="text-xs text-slate-700 leading-relaxed">
                                <span className="font-bold flex items-center gap-1.5 text-slate-900">
                                    <Bell size={13} className="text-brand-600" aria-hidden="true" />
                                    Kirim notifikasi ke anggota target
                                </span>
                                Anggota terkait akan langsung menerima pemberitahuan jadwal agenda baru ini.
                            </span>
                        </label>
                    )}

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setIsFormOpen(false)}>Batal</Button>
                        <Button type="submit" isLoading={isSaving} className="bg-brand-600 hover:bg-brand-700 text-white">
                            {editingAgenda ? 'Simpan Perubahan' : 'Simpan Agenda'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!deletingAgenda}
                onClose={() => setDeletingAgenda(null)}
                onConfirm={handleDeleteAgenda}
                title="Hapus Agenda Kegiatan?"
                description={deletingAgenda ? `Agenda "${deletingAgenda.judul}" akan dihapus permanen dari kalender semua anggota.` : ''}
                confirmLabel="Hapus Agenda"
                tone="danger"
                isLoading={isDeleting}
            />
        </div>
    )
}
