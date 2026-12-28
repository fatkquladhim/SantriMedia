'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { useApi } from '@/hooks/useApi'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { DataTable } from '@/components/ui/DataTable'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Plus, Building2, Trash2, Edit2, AlertCircle, ShieldAlert } from 'lucide-react'
import { ColumnDef } from '@tanstack/react-table'
import type { ApiListResponse, TableRow } from '@/types/api'
import { getApiListData } from '@/types/api'

export default function AdminMasterDivisiPage() {
    const { user } = useAuthStore()
    const isAdmin = user?.baseRole === 'admin'
    const { data: divisiData, isLoading, error, fetchData } = useApi<ApiListResponse<TableRow<'divisi'>>>('/divisi', { immediate: isAdmin })
    const divisiList = getApiListData(divisiData)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [newDivisi, setNewDivisi] = useState({ nama: '', deskripsi: '' })
    const [editingDivisi, setEditingDivisi] = useState<TableRow<'divisi'> | null>(null)
    const [mutationError, setMutationError] = useState<string | null>(null)
    const [deleteTarget, setDeleteTarget] = useState<TableRow<'divisi'> | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsSubmitting(true)
        setMutationError(null)
        try {
            if (editingDivisi) {
                await apiFetch(`/divisi/${editingDivisi.id}`, {
                    method: 'PUT',
                    body: JSON.stringify(newDivisi)
                })
            } else {
                await apiFetch('/divisi', {
                    method: 'POST',
                    body: JSON.stringify(newDivisi)
                })
            }
            setIsModalOpen(false)
            setNewDivisi({ nama: '', deskripsi: '' })
            setEditingDivisi(null)
            fetchData()
        } catch (err: unknown) {
            setMutationError(getApiErrorMessage(err, 'Gagal menyimpan divisi.'))
        } finally {
            setIsSubmitting(false)
        }
    }

    const handleEdit = (d: TableRow<'divisi'>) => {
        setEditingDivisi(d)
        setMutationError(null)
        setNewDivisi({ nama: d.nama, deskripsi: d.deskripsi || '' })
        setIsModalOpen(true)
    }

    const confirmDelete = async () => {
        if (!deleteTarget) return
        setIsDeleting(true)
        setMutationError(null)
        try {
            await apiFetch(`/divisi/${deleteTarget.id}`, { method: 'DELETE' })
            setDeleteTarget(null)
            fetchData()
        } catch (err: unknown) {
            setMutationError(getApiErrorMessage(err, 'Gagal menghapus divisi.'))
        } finally {
            setIsDeleting(false)
        }
    }

    if (!user) {
        return <div className="h-48 rounded-2xl bg-slate-100 animate-pulse" aria-busy="true" />
    }

    if (!isAdmin) {
        return (
            <div className="flex flex-col items-center justify-center h-[65vh] text-center space-y-4">
                <div className="w-16 h-16 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100">
                    <ShieldAlert size={32} aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-slate-800">Akses Ditolak</h2>
                <p className="text-sm text-slate-500 max-w-sm">
                    Halaman Master Data Divisi hanya dapat diakses oleh Admin Santri Media.
                </p>
                <Link href="/dashboard">
                    <Button className="rounded-xl px-6 bg-slate-800 text-white">Kembali ke Beranda</Button>
                </Link>
            </div>
        )
    }

    const columns: ColumnDef<TableRow<'divisi'>>[] = [
        {
            accessorKey: 'nama',
            header: 'Nama Divisi',
            cell: ({ row }) => (
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-brand-50 text-brand-600 shadow-sm border border-brand-100">
                        <Building2 size={18} aria-hidden="true" />
                    </div>
                    <div>
                        <p className="font-bold text-slate-800 leading-none">{row.getValue('nama')}</p>
                        <p className="text-xs sm:text-[10px] text-slate-500 font-mono mt-1 uppercase tracking-tighter">
                            ID: {row.original.id.substring(0, 8)}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            accessorKey: 'deskripsi',
            header: 'Deskripsi',
            cell: ({ row }) => (
                <p className="text-sm text-slate-600 line-clamp-2 max-w-sm">
                    {row.getValue('deskripsi') || '-'}
                </p>
            ),
        },
        {
            id: 'actions',
            header: () => <div className="text-right">Aksi</div>,
            cell: ({ row }) => {
                const divisi = row.original
                return (
                    <div className="flex items-center justify-end gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            aria-label={`Edit divisi ${divisi.nama}`}
                            className="p-2 h-11 w-11 sm:h-9 sm:w-9 rounded-xl hover:bg-brand-50 hover:text-brand-600 hover:border-brand-200"
                            onClick={() => handleEdit(divisi)}
                        >
                            <Edit2 size={16} aria-hidden="true" />
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            aria-label={`Hapus divisi ${divisi.nama}`}
                            className="p-2 h-11 w-11 sm:h-9 sm:w-9 rounded-xl text-rose-500 hover:text-rose-600 hover:bg-rose-50 border-rose-100"
                            onClick={() => setDeleteTarget(divisi)}
                        >
                            <Trash2 size={16} aria-hidden="true" />
                        </Button>
                    </div>
                )
            },
        },
    ]

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-slate-800">Master Data Divisi</h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Kelola struktur organisasi dan unit kerja pesantren.</p>
                </div>
                <Button
                    className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white rounded-xl shadow-sm"
                    onClick={() => { setEditingDivisi(null); setNewDivisi({ nama: '', deskripsi: '' }); setMutationError(null); setIsModalOpen(true); }}
                >
                    <Plus size={18} aria-hidden="true" />
                    Tambah Divisi
                </Button>
            </div>

            {(error || mutationError) && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-3 shadow-sm">
                    <AlertCircle size={20} aria-hidden="true" />
                    <p className="text-sm font-medium">{mutationError || error}</p>
                </div>
            )}

            <div className="grid gap-6 md:grid-cols-4">
                <div className="min-w-0 md:col-span-3">
                    {isLoading ? (
                        <div className="flex flex-col justify-center items-center h-64 bg-white rounded-2xl border border-slate-200/80">
                            <div className="w-10 h-10 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin" role="status" aria-label="Memuat data divisi"></div>
                            <p className="mt-4 text-brand-800 font-medium">Memuat data divisi...</p>
                        </div>
                    ) : (
                        <DataTable
                            columns={columns}
                            data={divisiList}
                            searchKey="nama"
                            searchPlaceholder="Cari nama divisi..."
                            emptyMessage="Belum ada data divisi."
                            renderMobileCard={(divisi) => (
                                <div className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="h-9 w-9 shrink-0 rounded-xl bg-brand-50 text-brand-600 border border-brand-100 flex items-center justify-center">
                                                <Building2 size={16} aria-hidden="true" />
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-slate-900 truncate">{divisi.nama}</p>
                                                <p className="text-xs text-slate-500 font-mono">ID: {divisi.id.substring(0, 8)}</p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                aria-label={`Edit divisi ${divisi.nama}`}
                                                className="p-2 h-11 w-11 rounded-xl hover:bg-brand-50 hover:text-brand-600"
                                                onClick={() => handleEdit(divisi)}
                                            >
                                                <Edit2 size={15} aria-hidden="true" />
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                aria-label={`Hapus divisi ${divisi.nama}`}
                                                className="p-2 h-11 w-11 rounded-xl text-rose-500 hover:bg-rose-50 border-rose-100"
                                                onClick={() => setDeleteTarget(divisi)}
                                            >
                                                <Trash2 size={15} aria-hidden="true" />
                                            </Button>
                                        </div>
                                    </div>
                                    {divisi.deskripsi && (
                                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{divisi.deskripsi}</p>
                                    )}
                                </div>
                            )}
                        />
                    )}
                </div>

                <div className="min-w-0 md:col-span-1">
                    <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs sticky top-24">
                        <h3 className="text-base sm:text-lg font-bold text-slate-800 mb-3">Statistik</h3>
                        <div className="space-y-3">
                            <div className="p-4 rounded-xl bg-brand-50 border border-brand-100">
                                <p className="text-xs font-bold text-brand-700 uppercase tracking-wider">Total Divisi</p>
                                <p className="text-2xl sm:text-3xl font-bold text-brand-900 mt-1">{divisiList.length}</p>
                            </div>
                            <p className="text-xs text-slate-500 leading-relaxed font-medium">
                                Data master divisi digunakan untuk pengelompokan anggota dan delegasi tugas.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingDivisi ? "Edit Divisi" : "Tambah Divisi Baru"}
                description={editingDivisi ? "Perbarui detail divisi organisasi." : "Masukkan detail divisi organisasi baru."}
            >
                <form onSubmit={handleCreate} className="space-y-5">
                    <Input
                        label="Nama Divisi"
                        placeholder="Contoh: Divisi Desain, Divisi Video"
                        value={newDivisi.nama}
                        onChange={(e) => setNewDivisi({ ...newDivisi, nama: e.target.value })}
                        required
                    />
                    <div className="space-y-1.5">
                        <label htmlFor="divisi-deskripsi-input" className="text-sm font-bold text-slate-700 ml-1 block">Deskripsi Divisi</label>
                        <textarea
                            id="divisi-deskripsi-input"
                            className="w-full min-h-[120px] p-4 rounded-xl border border-slate-200 bg-slate-50/50 text-[16px] sm:text-sm focus-visible:ring-2 focus-visible:ring-brand-500/30 focus-visible:border-brand-500 outline-none transition-all resize-none"
                            placeholder="Jelaskan peran atau lingkup kerja divisi ini..."
                            value={newDivisi.deskripsi}
                            onChange={(e) => setNewDivisi({ ...newDivisi, deskripsi: e.target.value })}
                        />
                    </div>
                    <div className="flex justify-end gap-3 pt-6 border-t border-slate-100">
                        <Button type="button" variant="outline" className="rounded-xl" onClick={() => setIsModalOpen(false)}>Batal</Button>
                        <Button type="submit" className="rounded-xl px-6 bg-brand-600 hover:bg-brand-700" isLoading={isSubmitting}>
                            {editingDivisi ? "Simpan Perubahan" : "Simpan Divisi"}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleteTarget}
                title={`Hapus divisi "${deleteTarget?.nama ?? ''}"?`}
                description="Staf dan tugas yang menunjuk divisi ini otomatis kehilangan pengelompokannya."
                confirmLabel="Hapus Divisi"
                tone="danger"
                isLoading={isDeleting}
                onConfirm={confirmDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </div>
    )
}
