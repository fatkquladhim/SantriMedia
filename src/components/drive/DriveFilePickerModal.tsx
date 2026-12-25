'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { FolderOpen, Film, FileText, Image as ImageIcon, File, Search, CheckCircle2, AlertCircle } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import type { ApiDataResponse, DriveFileApi, DriveStatusApi } from '@/types/api'

interface DriveFilePickerModalProps {
    isOpen: boolean
    onClose: () => void
    onSelect: (file: DriveFileApi) => void
}

const FILE_TYPES = [
    { id: 'all', label: 'Semua' },
    { id: 'image', label: 'Gambar' },
    { id: 'video', label: 'Video' },
    { id: 'document', label: 'Dokumen' },
] as const

function formatBytes(bytes: number | null): string {
    if (!bytes || bytes <= 0) return ''
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function getFileIcon(mimeType: string) {
    if (mimeType.startsWith('image/')) return ImageIcon
    if (mimeType.startsWith('video/')) return Film
    if (mimeType === 'application/pdf' || mimeType.includes('document') || mimeType.includes('presentation') || mimeType.includes('spreadsheet')) {
        return FileText
    }
    return File
}

export function DriveFilePickerModal({ isOpen, onClose, onSelect }: DriveFilePickerModalProps) {
    const [status, setStatus] = useState<DriveStatusApi | null>(null)
    const [files, setFiles] = useState<DriveFileApi[]>([])
    const [nextPageToken, setNextPageToken] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [fileType, setFileType] = useState<'all' | 'image' | 'video' | 'document'>('all')
    const [isLoading, setIsLoading] = useState(false)
    const [isConnecting, setIsConnecting] = useState(false)
    const [error, setError] = useState<string | null>(null)

    const loadFiles = async (searchQ: string, typeFilter: string, pageTok?: string) => {
        setIsLoading(true)
        setError(null)
        try {
            const params = new URLSearchParams({ type: typeFilter })
            if (searchQ.trim()) params.set('q', searchQ.trim())
            if (pageTok) params.set('page_token', pageTok)
            const res = await apiFetch<ApiDataResponse<{ files: DriveFileApi[]; nextPageToken: string | null }>>(
                `/drive/files?${params.toString()}`
            )
            setFiles((prev) => (pageTok ? [...prev, ...(res.data.files || [])] : (res.data.files || [])))
            setNextPageToken(res.data.nextPageToken || null)
        } catch (err) {
            setError(getApiErrorMessage(err, 'Gagal membaca file dari Google Drive.'))
        } finally {
            setIsLoading(false)
        }
    }

    useEffect(() => {
        if (!isOpen) return
        let cancelled = false

        const init = async () => {
            setIsLoading(true)
            setError(null)
            try {
                const res = await apiFetch<ApiDataResponse<DriveStatusApi>>('/drive/status')
                if (cancelled) return
                setStatus(res.data)
                if (res.data.connected) {
                    await loadFiles('', 'all')
                    return
                }
                setIsLoading(false)
            } catch (err) {
                if (!cancelled) {
                    setError(getApiErrorMessage(err, 'Gagal memeriksa status Google Drive.'))
                    setIsLoading(false)
                }
            }
        }

        const timer = window.setTimeout(() => { void init() }, 0)
        return () => {
            cancelled = true
            window.clearTimeout(timer)
        }
    }, [isOpen])

    const handleConnectDrive = async () => {
        setIsConnecting(true)
        setError(null)
        try {
            const returnTo = typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/dashboard/tasks'
            const res = await apiFetch<ApiDataResponse<{ url: string }>>(
                `/drive/auth-url?return_to=${encodeURIComponent(returnTo)}`
            )
            window.location.assign(res.data.url)
        } catch (err) {
            setError(getApiErrorMessage(err, 'Gagal membuka login Google Drive.'))
            setIsConnecting(false)
        }
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Pilih File dari Google Drive" size="lg">
            <div className="space-y-4">
                {error && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
                        <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                {status && !status.connected ? (
                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
                        <div className="w-12 h-12 mx-auto rounded-2xl bg-brand-100 text-brand-700 flex items-center justify-center">
                            <FolderOpen size={22} aria-hidden="true" />
                        </div>
                        <div className="space-y-1">
                            <p className="text-sm font-bold text-slate-900">Google Drive Anda Belum Terhubung</p>
                            <p className="text-xs text-slate-600 max-w-md mx-auto">
                                Hubungkan akun Google Drive sekali saja. File pribadi Anda tetap private; hanya 1 file yang Anda pilih untuk tugas yang dibuka akses lihatnya.
                            </p>
                        </div>
                        <Button
                            type="button"
                            onClick={handleConnectDrive}
                            isLoading={isConnecting}
                            disabled={!status.configured}
                            className="rounded-xl"
                        >
                            Hubungkan Google Drive
                        </Button>
                        {!status.configured && (
                            <div className="space-y-2 pt-1">
                                <p className="text-[11px] text-amber-700 max-w-md mx-auto">
                                    Kredensial Google Cloud Console pribadi Anda belum diatur. Siapkan sekali di halaman Profil (tersedia panduan langkah demi langkah), atau langsung tempel link Google Drive di formulir tugas.
                                </p>
                                <Link
                                    href="/dashboard/profile#google-drive"
                                    onClick={onClose}
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:underline"
                                >
                                    Buka Pengaturan Drive di Profil
                                </Link>
                            </div>
                        )}
                    </div>
                ) : (
                    <>
                        {status?.google_email && (
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                                <span className="inline-flex items-center gap-1.5 font-semibold min-w-0 truncate">
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0" aria-hidden="true" />
                                    <span className="truncate">Terhubung: {status.google_email}</span>
                                </span>
                                <span className="text-[11px] text-emerald-700 sm:shrink-0">Hanya 1 file terpilih yang dibuka link-nya</span>
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                                <input
                                    type="text"
                                    placeholder="Cari nama file di Drive Anda..."
                                    value={query}
                                    onChange={(e) => setQuery(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault()
                                            loadFiles(query, fileType)
                                        }
                                    }}
                                    className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 bg-white text-[16px] sm:text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                                />
                            </div>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => loadFiles(query, fileType)}
                                disabled={isLoading}
                                className="rounded-xl shrink-0"
                            >
                                Cari
                            </Button>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                            {FILE_TYPES.map((t) => (
                                <button
                                    key={t.id}
                                    type="button"
                                    onClick={() => {
                                        setFileType(t.id)
                                        loadFiles(query, t.id)
                                    }}
                                    className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                        fileType === t.id
                                            ? 'bg-slate-900 text-white border-slate-900'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        <div className="max-h-72 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                            {isLoading && files.length === 0 ? (
                                <div className="py-10 text-center text-xs text-slate-500">Memuat file dari Google Drive...</div>
                            ) : files.length === 0 ? (
                                <div className="py-10 text-center text-xs text-slate-500">Tidak ada file yang cocok di Drive Anda.</div>
                            ) : (
                                files.map((file) => {
                                    const Icon = getFileIcon(file.mimeType)
                                    const sizeText = formatBytes(file.size)
                                    return (
                                        <button
                                            key={file.id}
                                            type="button"
                                            onClick={() => {
                                                onSelect(file)
                                                onClose()
                                            }}
                                            className="w-full p-3 flex items-center justify-between gap-3 text-left hover:bg-brand-50/50 transition-colors cursor-pointer"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                {file.thumbnailLink ? (
                                                    // eslint-disable-next-line @next/next/no-img-element
                                                    <img
                                                        src={file.thumbnailLink}
                                                        alt={file.name}
                                                        referrerPolicy="no-referrer"
                                                        className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-100"
                                                    />
                                                ) : (
                                                    <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
                                                        <Icon size={18} aria-hidden="true" />
                                                    </div>
                                                )}
                                                <div className="min-w-0">
                                                    <p className="text-xs sm:text-sm font-semibold text-slate-800 truncate">{file.name}</p>
                                                    <p className="text-[11px] text-slate-400 truncate">
                                                        {sizeText ? `${sizeText} · ` : ''}{file.mimeType.split('/').pop()}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="text-xs font-bold text-brand-600 shrink-0">Pilih</span>
                                        </button>
                                    )
                                })
                            )}
                        </div>

                        {nextPageToken && (
                            <div className="flex justify-center">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={isLoading}
                                    onClick={() => loadFiles(query, fileType, nextPageToken)}
                                >
                                    Muat lebih banyak
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </Modal>
    )
}
