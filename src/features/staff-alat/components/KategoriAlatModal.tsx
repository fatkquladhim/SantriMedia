'use client'

// src/features/staff-alat/components/KategoriAlatModal.tsx
// Kamus kategori alat: satu-satunya sumber nama kategori untuk form alat, filter, dan impor.
// Backend menolak alat dengan kategori di luar kamus, jadi halaman ini harus bisa dikelola staff.
import { useState } from 'react'
import { Modal } from '@/components/ui/Modal'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { apiFetch } from '@/lib/api'
import { KategoriAlat } from '@/features/staff-alat/lib/staffAlatTypes'
import { getErrorMessage } from '@/features/staff-alat/lib/staffAlatUtils'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'

interface KategoriAlatModalProps {
    isOpen: boolean
    onClose: () => void
    kategori: KategoriAlat[]
    onChanged: () => void | Promise<void>
}

export function KategoriAlatModal({ isOpen, onClose, kategori, onChanged }: KategoriAlatModalProps) {
    const [nama, setNama] = useState('')
    const [keterangan, setKeterangan] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [saving, setSaving] = useState(false)

    const [editId, setEditId] = useState<string | null>(null)
    const [editNama, setEditNama] = useState('')
    const [busyId, setBusyId] = useState<string | null>(null)

    const [deleteTarget, setDeleteTarget] = useState<KategoriAlat | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)

    const reset = async () => {
        setError(null)
        await onChanged()
    }

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault()
        if (nama.trim().length < 2) { setError('Nama kategori minimal 2 karakter'); return }
        setSaving(true)
        setError(null)
        try {
            await apiFetch('/inventaris/kategori', {
                method: 'POST',
                body: JSON.stringify({ nama: nama.trim(), keterangan: keterangan.trim() || null }),
            })
            setNama('')
            setKeterangan('')
            await reset()
        } catch (err: unknown) {
            setError(getErrorMessage(err, 'Gagal menambah kategori'))
        } finally {
            setSaving(false)
        }
    }

    const handleRename = async (item: KategoriAlat) => {
        if (editNama.trim().length < 2) { setError('Nama kategori minimal 2 karakter'); return }
        setBusyId(item.id)
        setError(null)
        try {
            await apiFetch(`/inventaris/kategori/${item.id}`, {
                method: 'PUT',
                body: JSON.stringify({ nama: editNama.trim() }),
            })
            setEditId(null)
            await reset()
        } catch (err: unknown) {
            setError(getErrorMessage(err, 'Gagal mengubah nama kategori'))
        } finally {
            setBusyId(null)
        }
    }

    const handleToggle = async (item: KategoriAlat) => {
        setBusyId(item.id)
        setError(null)
        try {
            await apiFetch(`/inventaris/kategori/${item.id}`, {
                method: 'PUT',
                body: JSON.stringify({ is_enabled: !item.is_enabled }),
            })
            await reset()
        } catch (err: unknown) {
            setError(getErrorMessage(err, 'Gagal mengubah status kategori'))
        } finally {
            setBusyId(null)
        }
    }

    const confirmDelete = async () => {
        if (!deleteTarget) return
        setIsDeleting(true)
        setError(null)
        try {
            await apiFetch(`/inventaris/kategori/${deleteTarget.id}`, { method: 'DELETE' })
            setDeleteTarget(null)
            await reset()
        } catch (err: unknown) {
            setError(getErrorMessage(err, 'Gagal menghapus kategori'))
        } finally {
            setIsDeleting(false)
        }
    }

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={onClose}
                title="Kamus Kategori Alat"
                description="Hanya kategori di daftar ini yang bisa dipakai alat. Nonaktifkan alih-alih menghapus bila masih ada alat yang memakai."
                size="md"
            >
                <div className="space-y-5">
                    {error && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleCreate} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <input
                                aria-label="Nama kategori baru"
                                value={nama}
                                onChange={(e) => setNama(e.target.value)}
                                placeholder="Nama kategori"
                                className="h-11 sm:h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-[16px] sm:text-sm focus:border-brand-500 focus:outline-none"
                            />
                            <input
                                aria-label="Keterangan kategori baru"
                                value={keterangan}
                                onChange={(e) => setKeterangan(e.target.value)}
                                placeholder="Keterangan (opsional)"
                                className="h-11 sm:h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-[16px] sm:text-sm focus:border-brand-500 focus:outline-none"
                            />
                        </div>
                        <Button type="submit" isLoading={saving} className="w-full sm:w-auto">
                            <Plus size={16} /> Tambah Kategori
                        </Button>
                    </form>

                    <div className="space-y-2">
                        {kategori.length === 0 ? (
                            <p className="py-6 text-center text-sm text-slate-400">Belum ada kategori. Tambahkan satu sebelum menyetor data alat.</p>
                        ) : (
                            kategori.map((item) => (
                                <div
                                    key={item.id}
                                    className={`flex flex-wrap items-center gap-2 rounded-xl border px-3 py-2.5 ${item.is_enabled ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50'}`}
                                >
                                    {editId === item.id ? (
                                        <>
                                            <input
                                                aria-label={`Nama baru untuk ${item.nama}`}
                                                value={editNama}
                                                onChange={(e) => setEditNama(e.target.value)}
                                                className="h-11 sm:h-9 min-w-0 flex-1 rounded-md border border-brand-300 bg-white px-2.5 text-[16px] sm:text-sm focus:outline-none"
                                            />
                                            <Button size="sm" variant="ghost" className="h-11 w-11 p-0 sm:h-8 sm:w-8 text-emerald-600" tooltip="Simpan nama" onClick={() => handleRename(item)}>
                                                <Check size={16} />
                                            </Button>
                                            <Button size="sm" variant="ghost" className="h-11 w-11 p-0 sm:h-8 sm:w-8 text-slate-500" tooltip="Batal" onClick={() => setEditId(null)}>
                                                <X size={16} />
                                            </Button>
                                        </>
                                    ) : (
                                        <>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-bold text-slate-900">{item.nama}</p>
                                                {item.keterangan && <p className="truncate text-xs text-slate-500">{item.keterangan}</p>}
                                            </div>
                                            <span className={`text-xs sm:text-[11px] max-sm:shrink-0 font-black uppercase tracking-wider ${item.is_enabled ? 'text-emerald-600' : 'text-rose-500'}`}>
                                                {item.is_enabled ? 'Aktif' : 'Nonaktif'}
                                            </span>
                                            <div className="flex items-center gap-1">
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-11 px-3 rounded-lg sm:h-8 sm:px-2 text-slate-600"
                                                    tooltip={item.is_enabled ? 'Nonaktifkan' : 'Aktifkan'}
                                                    disabled={busyId === item.id}
                                                    onClick={() => handleToggle(item)}
                                                >
                                                    {item.is_enabled ? 'Nonaktifkan' : 'Aktifkan'}
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 text-brand-600"
                                                    tooltip="Ganti nama"
                                                    onClick={() => { setEditId(item.id); setEditNama(item.nama); setError(null) }}
                                                >
                                                    <Pencil size={14} />
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    className="h-11 w-11 p-0 rounded-lg sm:h-8 sm:w-8 text-rose-500"
                                                    tooltip="Hapus"
                                                    onClick={() => setDeleteTarget(item)}
                                                >
                                                    <Trash2 size={14} />
                                                </Button>
                                            </div>
                                        </>
                                    )}
                                </div>
                            ))
                        )}
                    </div>

                    <div className="flex justify-end border-t border-slate-100 pt-4">
                        <Button variant="outline" onClick={onClose} className="w-full sm:w-auto">Tutup</Button>
                    </div>
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleteTarget}
                title={`Hapus kategori "${deleteTarget?.nama ?? ''}"?`}
                description="Kategori yang masih dipakai alat tidak bisa dihapus — nonaktifkan saja agar riwayat tetap terbaca."
                confirmLabel="Hapus Kategori"
                tone="danger"
                isLoading={isDeleting}
                onConfirm={confirmDelete}
                onClose={() => setDeleteTarget(null)}
            />
        </>
    )
}
