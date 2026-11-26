'use client'

import { useState } from 'react'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Select } from '@/components/ui/Select'
import { Input } from '@/components/ui/Input'
import { Bot, Sparkles, Cpu, ShieldCheck, PlayCircle } from 'lucide-react'
import type { ApiDataResponse, ApiListResponse, DivisionSummary, UserApi } from '@/types/api'
import { getApiListData } from '@/types/api'

type LogEntry = { time: string; agent: string; text: string; isError?: boolean }

export default function AdminAiAgentPage() {
    const { data: divisionsData } = useApi<ApiListResponse<DivisionSummary> | DivisionSummary[]>('/divisi', { immediate: true })
    const { data: usersData } = useApi<ApiListResponse<UserApi>>('/users', { immediate: true })

    const divisions = getApiListData(divisionsData)
    const users = usersData?.data || []

    const [divisiId, setDivisiId] = useState('')
    const [taskDesc, setTaskDesc] = useState('Liputan dokumentasi foto dan video kegiatan kajian akbar')
    const [selectedUserId, setSelectedUserId] = useState('')
    const [periode, setPeriode] = useState(() => new Date().toISOString().slice(0, 7))
    const [runningAgent, setRunningAgent] = useState<string | null>(null)
    const [logs, setLogs] = useState<LogEntry[]>([])

    const appendLog = (agent: string, text: string, isError = false) => {
        const time = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        setLogs((prev) => [{ time, agent, text, isError }, ...prev.slice(0, 19)])
    }

    const runTaskDispatcher = async () => {
        const targetDivisi = divisiId || divisions[0]?.id
        if (!targetDivisi) {
            appendLog('Task Dispatcher', 'Pilih divisi terlebih dahulu.', true)
            return
        }
        setRunningAgent('dispatcher')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>('/ai/task-dispatch', {
                method: 'POST',
                body: JSON.stringify({ divisi_id: targetDivisi, task_description: taskDesc }),
            })
            appendLog('Task Dispatcher', JSON.stringify(res.data))
        } catch (err) {
            appendLog('Task Dispatcher', getApiErrorMessage(err, 'Gagal menjalankan Task Dispatcher.'), true)
        } finally {
            setRunningAgent(null)
        }
    }

    const runGradingAssistant = async () => {
        const targetUser = selectedUserId || users[0]?.id
        if (!targetUser) {
            appendLog('Grading Assistant', 'Pilih anggota terlebih dahulu.', true)
            return
        }
        setRunningAgent('grading')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>(`/ai/grade-recommend/${targetUser}?periode=${encodeURIComponent(periode)}`)
            appendLog('Grading Assistant', JSON.stringify(res.data))
        } catch (err) {
            appendLog('Grading Assistant', getApiErrorMessage(err, 'Gagal menjalankan Grading Assistant.'), true)
        } finally {
            setRunningAgent(null)
        }
    }

    const runInventoryAnomaly = async () => {
        setRunningAgent('anomaly')
        try {
            const res = await apiFetch<ApiDataResponse<unknown>>('/ai/inventory-anomaly')
            appendLog('Inventory Anomaly', JSON.stringify(res.data))
        } catch (err) {
            appendLog('Inventory Anomaly', getApiErrorMessage(err, 'Gagal menjalankan deteksi anomali inventaris.'), true)
        } finally {
            setRunningAgent(null)
        }
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-slate-900">Panel AI Agent</h1>
                    <p className="text-slate-500 mt-1">Uji langsung asisten rekomendasi tugas, evaluasi grade, dan deteksi anomali inventaris.</p>
                </div>
                <Badge variant="info" className="h-8 px-4 flex items-center gap-2 w-fit">
                    <Bot size={14} />
                    3 Endpoint Terhubung
                </Badge>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
                {/* 1. Task Dispatcher */}
                <Card className="flex flex-col justify-between">
                    <CardHeader>
                        <div className="p-3 w-fit rounded-xl bg-brand-100 text-brand-600 mb-2">
                            <Cpu size={24} />
                        </div>
                        <CardTitle>Task Dispatcher</CardTitle>
                        <CardDescription>Rekomendasi pembagian tugas berdasarkan beban kerja anggota divisi.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <Select
                            label="Divisi"
                            value={divisiId || divisions[0]?.id || ''}
                            onChange={(e) => setDivisiId(e.target.value)}
                            options={divisions.map((d) => ({ value: d.id, label: d.nama }))}
                        />
                        <Input
                            label="Deskripsi Tugas"
                            value={taskDesc}
                            onChange={(e) => setTaskDesc(e.target.value)}
                        />
                        <Button
                            className="w-full flex items-center justify-center gap-2 mt-2"
                            isLoading={runningAgent === 'dispatcher'}
                            onClick={runTaskDispatcher}
                        >
                            <PlayCircle size={16} />
                            Jalankan Rekomendasi
                        </Button>
                    </CardContent>
                </Card>

                {/* 2. Grading Assistant */}
                <Card className="flex flex-col justify-between">
                    <CardHeader>
                        <div className="p-3 w-fit rounded-xl bg-amber-100 text-amber-600 mb-2">
                            <Sparkles size={24} />
                        </div>
                        <CardTitle>Grading Assistant</CardTitle>
                        <CardDescription>Kalkulasi rekomendasi grade dari riwayat penyelesaian tugas dan ketepatan waktu.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <Select
                            label="Anggota"
                            value={selectedUserId || users[0]?.id || ''}
                            onChange={(e) => setSelectedUserId(e.target.value)}
                            options={users.map((u) => ({ value: u.id, label: u.full_name || u.email || u.id }))}
                        />
                        <Input
                            type="month"
                            label="Periode"
                            value={periode}
                            onChange={(e) => setPeriode(e.target.value)}
                        />
                        <Button
                            className="w-full flex items-center justify-center gap-2 mt-2"
                            isLoading={runningAgent === 'grading'}
                            onClick={runGradingAssistant}
                        >
                            <PlayCircle size={16} />
                            Hitung Rekomendasi Grade
                        </Button>
                    </CardContent>
                </Card>

                {/* 3. Inventory Anomaly */}
                <Card className="flex flex-col justify-between">
                    <CardHeader>
                        <div className="p-3 w-fit rounded-xl bg-emerald-100 text-emerald-600 mb-2">
                            <ShieldCheck size={24} />
                        </div>
                        <CardTitle>Inventory Anomaly</CardTitle>
                        <CardDescription>Pindai ketidaksesuaian stok alat, keterlambatan peminjaman, dan jadwal maintenance.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <p className="text-xs text-slate-500">
                            Memeriksa tabel inventaris dan riwayat peminjaman aktif secara langsung dari database.
                        </p>
                        <Button
                            className="w-full flex items-center justify-center gap-2"
                            isLoading={runningAgent === 'anomaly'}
                            onClick={runInventoryAnomaly}
                        >
                            <PlayCircle size={16} />
                            Pindai Anomali Sekarang
                        </Button>
                    </CardContent>
                </Card>
            </div>

            <Card className="bg-slate-900 text-white overflow-hidden">
                <CardHeader>
                    <div className="flex items-center gap-3">
                        <Bot className="text-brand-400" />
                        <CardTitle>Log Respons Eksekusi AI</CardTitle>
                    </div>
                </CardHeader>
                <CardContent>
                    {logs.length === 0 ? (
                        <p className="text-sm text-slate-400 font-mono">
                            Belum ada eksekusi. Tekan salah satu tombol di atas untuk melihat respons asli dari backend `/api/v1/ai/*`.
                        </p>
                    ) : (
                        <div className="space-y-2 font-mono text-xs max-h-80 overflow-y-auto custom-scrollbar">
                            {logs.map((entry, idx) => (
                                <div key={idx} className={`p-3 rounded-xl border ${entry.isError ? 'bg-rose-950/40 border-rose-800 text-rose-200' : 'bg-slate-800/70 border-slate-700 text-brand-100'}`}>
                                    <div className="flex items-center justify-between text-[11px] opacity-75 mb-1">
                                        <span className="font-bold">[{entry.agent}]</span>
                                        <span>{entry.time}</span>
                                    </div>
                                    <pre className="whitespace-pre-wrap break-words text-xs">{entry.text}</pre>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
