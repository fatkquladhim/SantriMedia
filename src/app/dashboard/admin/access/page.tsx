'use client'

import { useUrlTab } from '@/hooks/useUrlTab'
import Loading from '../loading'

import { Suspense, useState, useMemo } from 'react'
import { apiFetch } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table'
import { Shield, ShieldAlert, User, Check, Search, Loader2, RefreshCw, AlertCircle, Info, ChevronRight, Key, CheckCircle2, Plus, Trash2, LayoutGrid } from 'lucide-react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'

type Tab = 'rbac' | 'users'
type ApiEnvelope<T> = { success: boolean; data: T }
type UserPermission = {
    id?: string
    permission: string
    target_id?: string | null
    target_name?: string | null
}
type AdminUser = {
    id: string
    full_name: string | null
    email: string | null
    base_role: string
    status?: string | null
    dynamic_permissions?: UserPermission[]
    divisi?: { nama: string } | null
    nomor_induk?: string | null
    avatar_url?: string | null
    created_at: string
}
type UserDetail = Omit<AdminUser, 'dynamic_permissions'> & {
    dynamic_permissions: UserPermission[]
}
type Division = { id: string; nama: string }

function errorMessage(error: unknown, fallback: string): string {
    if (error instanceof Error) return error.message
    if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
        return error.message
    }
    return fallback
}

export default function AdminAccessPage() {
    return <Suspense fallback={<Loading />}><AccessContent /></Suspense>
}

function AccessContent() {
    const [activeTab, setActiveTab] = useUrlTab<Tab>(['rbac', 'users'], 'rbac')

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Manajemen Akses</h1>
                    <p className="text-slate-500 mt-1">Kelola peran, izin, dan pengguna sistem.</p>
                </div>
                <div className="flex p-1.5 bg-slate-100 rounded-xl w-fit" role="tablist" aria-label="Tab manajemen akses">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'rbac'}
                        onClick={() => setActiveTab('rbac')}
                        aria-pressed={activeTab === 'rbac'}
                        className={`min-h-[44px] px-5 py-2 rounded-lg font-bold text-sm transition-all ${activeTab === 'rbac' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        RBAC
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'users'}
                        onClick={() => setActiveTab('users')}
                        aria-pressed={activeTab === 'users'}
                        className={`min-h-[44px] px-5 py-2 rounded-lg font-bold text-sm transition-all ${activeTab === 'users' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        Users
                    </button>
                </div>
            </div>

            {activeTab === 'rbac' && <RBACTab />}
            {activeTab === 'users' && <UsersTab />}
        </div>
    )
}

function RBACTab() {
    const { data: allUsers, isLoading: isUsersLoading, fetchData: refreshUsers } = useApi<ApiEnvelope<AdminUser[]>>('/users', { immediate: true })
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
    const [notification, setNotification] = useState<{ message: string, type: 'success' | 'error' } | null>(null)
    const {
        data: userData,
        isLoading: isDetailLoading,
        error: detailError,
        fetchData: fetchUserDetail
    } = useApi<ApiEnvelope<UserDetail>>(selectedUserId ? `/rbac/${selectedUserId}/permissions` : '', { immediate: false })
    const [isUpdating, setIsUpdating] = useState(false)
    const [scopingPermission, setScopingPermission] = useState<string | null>(null)
    const { data: divisions } = useApi<ApiEnvelope<Division[]> | Division[]>('/divisi', { immediate: true })
    const divisionList = Array.isArray(divisions) ? divisions : (divisions?.data || [])
    const userDetail = userData?.data

    const showNotification = (message: string, type: 'success' | 'error' = 'success') => {
        setNotification({ message, type })
        setTimeout(() => setNotification(null), 3000)
    }

    const filteredUsers = useMemo(() => {
        const list = allUsers?.data || []
        const activeList = list.filter((u) => {
            const status = u.status?.toLowerCase()
            return status !== 'pending' && status !== 'rejected'
        })
        if (!searchTerm) return activeList
        return activeList.filter((u) =>
            u.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            u.email?.toLowerCase().includes(searchTerm.toLowerCase())
        )
    }, [allUsers, searchTerm])

    const handleSelectUser = (id: string) => {
        setSelectedUserId(id)
        fetchUserDetail(`/rbac/${id}/permissions`)
    }

    const updateRole = async (newRole: string) => {
        if (!selectedUserId) return
        setIsUpdating(true)
        try {
            await apiFetch(`/rbac/${selectedUserId}/role`, {
                method: 'PUT',
                body: JSON.stringify({ role: newRole })
            })
            fetchUserDetail()
            refreshUsers()
            showNotification(`Role berhasil diubah ke ${newRole.replace('_', ' ')}`)
        } catch (err: unknown) {
            showNotification(errorMessage(err, 'Gagal mengubah role'), 'error')
        } finally {
            setIsUpdating(false)
        }
    }

    const togglePermission = async (permission: string, hasPerm: boolean, targetId: string | null = null) => {
        if (!selectedUserId) return
        setIsUpdating(true)
        try {
            if (hasPerm) {
                await apiFetch(`/rbac/${selectedUserId}/permissions`, {
                    method: 'DELETE',
                    body: JSON.stringify(targetId ? { permission, target_id: targetId } : { permission })
                })
                showNotification(`Izin ${permission.replace('_', ' ')} dicabut`)
            } else {
                await apiFetch(`/rbac/${selectedUserId}/permissions`, {
                    method: 'POST',
                    body: JSON.stringify(targetId ? { permission, target_id: targetId } : { permission })
                })
                showNotification(`Izin ${permission.replace('_', ' ')} diberikan`)
            }
            fetchUserDetail()
            setScopingPermission(null)
        } catch (err: unknown) {
            showNotification(errorMessage(err, 'Gagal memperbarui izin'), 'error')
        } finally {
            setIsUpdating(false)
        }
    }

    const roles = [
        { value: 'user', label: 'Santri / Regular User' },
        { value: 'admin', label: 'Administrator System' },
    ]

    const getRoleVariant = (role: string) => {
        switch (role?.toLowerCase()) {
            case 'admin': return 'error'
            case 'sdm': return 'success'
            default: return 'info'
        }
    }

    const dynamicPermissions = [
        { id: 'staf_kantor', label: 'Staf Kantor', desc: 'Akses ke administrasi kantor' },
        { id: 'staf_alat', label: 'Staf Alat', desc: 'Kelola inventaris alat' },
        { id: 'ketua_divisi', label: 'Ketua Divisi', desc: 'Akses delegasi tugas divisi' },
        { id: 'sdm', label: 'SDM / HRD', desc: 'Hak akses manajemen SDM/Staf' }
    ]

    return (
        <div className="relative">
            {notification && (
                <div className={`fixed top-8 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-6 py-4 rounded-xl shadow-2xl border animate-in slide-in-from-top-full duration-300 ${notification.type === 'success' ? 'bg-brand-50 border-brand-100 text-brand-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
                    {notification.type === 'success' ? <CheckCircle2 className="text-brand-500" size={24} aria-hidden="true" /> : <AlertCircle className="text-rose-500" size={24} aria-hidden="true" />}
                    <p className="text-sm font-black">{notification.message}</p>
                </div>
            )}

            <div className="grid gap-4 lg:gap-0 lg:grid-cols-12 h-auto lg:h-[calc(100vh-280px)] border border-slate-200/80 rounded-2xl lg:overflow-hidden bg-white shadow-sm">
                <div className="min-w-0 lg:col-span-4 border-b lg:border-b-0 lg:border-r bg-slate-50/30 flex flex-col min-h-[300px] lg:h-full">
                    <div className="p-4 border-b bg-white">
                        <div className="relative">
                            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} aria-hidden="true" />
                            <input
                                aria-label="Cari pengguna di RBAC"
                                placeholder="Cari nama atau email..."
                                className="pl-10 min-h-[44px] h-11 sm:h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 transition-all"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="flex-1 lg:overflow-y-auto p-2 space-y-1 custom-scrollbar">
                        {isUsersLoading ? (
                            <div className="flex flex-col items-center justify-center h-48 gap-2 text-slate-500">
                                <RefreshCw className="animate-spin" size={20} aria-hidden="true" />
                                <p className="text-xs font-medium">Memuat daftar pengguna...</p>
                            </div>
                        ) : filteredUsers.length > 0 ? (
                            filteredUsers.map((u) => (
                                <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => handleSelectUser(u.id)}
                                    className={`w-full text-left p-3 rounded-xl flex items-center gap-3 transition-all ${selectedUserId === u.id ? 'bg-brand-600 text-white shadow-sm' : 'hover:bg-white hover:shadow-sm text-slate-700'}`}
                                >
                                    <div className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center font-bold text-sm ${selectedUserId === u.id ? 'bg-white/20' : 'bg-slate-200 text-slate-600'}`}>
                                        {u.full_name?.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold truncate leading-tight">{u.full_name}</p>
                                        <p className={`text-xs sm:text-[10px] truncate ${selectedUserId === u.id ? 'text-brand-100' : 'text-slate-500'}`}>{u.email}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {(u.dynamic_permissions?.length ?? 0) > 0 && (
                                            <div className="p-1 rounded-md bg-amber-500/20 text-amber-500" title="Memiliki Izin Dinamis">
                                                <Shield size={10} fill="currentColor" aria-hidden="true" />
                                            </div>
                                        )}
                                        <Badge
                                            variant={u.base_role === 'admin' ? 'error' : 'info'}
                                            className={`px-2 py-0.5 text-xs sm:text-[8px] sm:h-4 sm:py-0 sm:px-1.5 uppercase ${selectedUserId === u.id ? 'bg-white/20 border-white/20 text-white' : ''}`}
                                        >
                                            {u.base_role?.replace('_', ' ')}
                                        </Badge>
                                        <ChevronRight size={14} aria-hidden="true" className={selectedUserId === u.id ? 'text-white' : 'text-slate-300'} />
                                    </div>
                                </button>
                            ))
                        ) : (
                            <div className="text-center py-12 px-4">
                                <Info size={32} className="mx-auto text-slate-300 mb-2" aria-hidden="true" />
                                <p className="text-sm text-slate-500">Pengguna tidak ditemukan</p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="min-w-0 lg:col-span-8 flex flex-col h-full bg-slate-50/20 min-h-[500px]">
                    {!selectedUserId ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
                            <div className="h-20 w-20 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-5">
                                <ShieldAlert size={40} aria-hidden="true" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900">Pilih Pengguna</h3>
                            <p className="text-slate-500 max-w-xs mx-auto mt-2 text-sm">Pilih pengguna dari daftar di sebelah kiri untuk mengelola peran dan hak akses.</p>
                        </div>
                    ) : isDetailLoading ? (
                        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-500">
                            <Loader2 className="animate-spin text-brand-600" size={32} aria-hidden="true" />
                            <p className="font-medium">Memuat data perizinan...</p>
                        </div>
                    ) : detailError ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                            <AlertCircle size={48} className="text-rose-500 mb-4" aria-hidden="true" />
                            <h3 className="font-bold text-slate-900">Gagal Memuat Data</h3>
                            <p className="text-sm text-slate-500 mt-2">{detailError}</p>
                            <Button variant="outline" className="mt-6" onClick={() => fetchUserDetail()}>Coba Lagi</Button>
                        </div>
                    ) : !userDetail ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                            <AlertCircle size={48} className="text-amber-500 mb-4" aria-hidden="true" />
                            <h3 className="font-bold text-slate-900">Data akses tidak tersedia</h3>
                            <p className="text-sm text-slate-500 mt-2">Muat ulang data pengguna untuk mencoba kembali.</p>
                            <Button variant="outline" className="mt-6" onClick={() => fetchUserDetail()}>Coba Lagi</Button>
                        </div>
                    ) : (
                        <div className="flex-1 lg:overflow-y-auto p-4 lg:p-6 space-y-4 lg:space-y-6 custom-scrollbar">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden">
                                <div className="flex items-center gap-5 relative z-10">
                                    <div className="h-16 w-16 rounded-2xl bg-brand-600 flex items-center justify-center text-white text-2xl font-black shadow-sm">
                                        {userDetail.full_name?.charAt(0).toUpperCase()}
                                    </div>
                                    <div>
                                        <h2 className="text-2xl font-black text-slate-900 leading-none">{userDetail.full_name}</h2>
                                        <p className="text-slate-500 font-medium mt-1">{userDetail.email}</p>
                                        <div className="flex items-center gap-2 mt-3">
                                            <Badge variant={getRoleVariant(userDetail.base_role)} className="px-3 py-0.5 rounded-full font-bold tracking-tight uppercase">
                                                {userDetail.base_role?.toUpperCase() || "-"}
                                            </Badge>
                                            {userDetail.dynamic_permissions.length > 0 && (
                                                <Badge variant="warning" className="px-3 py-0.5 rounded-full font-bold tracking-tight uppercase flex items-center gap-1.5 bg-amber-100 text-amber-700 border-amber-200">
                                                    <Shield size={12} fill="currentColor" aria-hidden="true" />
                                                    {userDetail.dynamic_permissions.length} Izin Khusus
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 gap-6">
                                <Card className="border-slate-200/80 shadow-none">
                                    <CardHeader className="pb-4">
                                        <div className="flex items-center gap-2 text-brand-600 font-bold text-sm uppercase tracking-wider mb-1">
                                            <Key size={14} aria-hidden="true" />
                                            Role Utama
                                        </div>
                                        <CardTitle className="text-lg">Tingkat Akses Dasar</CardTitle>
                                        <CardDescription>Menentukan menu default dan otoritas dasar sistem.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                            <Select label="Role Utama" options={roles} value={userDetail.base_role} onChange={(e) => updateRole(e.target.value)} disabled={isUpdating} />
                                        </div>
                                        {isUpdating && (
                                            <div className="flex items-center gap-2 text-xs font-bold text-brand-700 bg-brand-50 p-2 rounded-lg">
                                                <RefreshCw size={12} className="animate-spin" aria-hidden="true" />
                                                Menyimpan perubahan ke server...
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>

                                <Card className="bg-slate-900 border-none text-white overflow-hidden relative">
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2 text-white">
                                            <ShieldAlert size={20} className="text-amber-400" aria-hidden="true" />
                                            Audit Keamanan
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-3 relative z-10">
                                        <div className="flex items-center justify-between py-2 border-b border-white/10">
                                            <span className="text-slate-400 text-xs">Status Akun</span>
                                            <Badge variant="success" className="bg-brand-500/20 text-brand-300 border-brand-500/30">Active</Badge>
                                        </div>
                                        <div className="flex items-center justify-between py-2 border-b border-white/10">
                                            <span className="text-slate-400 text-xs">User ID</span>
                                            <span className="text-xs sm:text-[10px] font-mono">{userDetail.id}</span>
                                        </div>
                                        <p className="text-xs text-slate-400 mt-2 leading-relaxed">
                                            Perubahan role utama akan memperbarui sesi pengguna secara otomatis.
                                        </p>
                                    </CardContent>
                                </Card>
                            </div>

                            <Card className="border-slate-200/80 shadow-none">
                                <CardHeader className="pb-4">
                                    <div className="flex items-center gap-2 text-brand-600 font-bold text-sm uppercase tracking-wider mb-1">
                                        <LayoutGrid size={14} aria-hidden="true" />
                                        Izin Tambahan
                                    </div>
                                    <CardTitle className="text-xl">Hak Akses Operasional</CardTitle>
                                    <CardDescription>Hak akses tambahan spesifik untuk tugas operasional di pesantren.</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        {dynamicPermissions.map((perm) => {
                                            const isScoped = perm.id === 'ketua_divisi'
                                            const scopes = userDetail.dynamic_permissions.filter((p) => p.permission === perm.id)
                                            const hasMainPerm = scopes.length > 0

                                            return (
                                                <div key={perm.id} className="space-y-3">
                                                    <div className={`group flex items-center justify-between p-4 rounded-xl border transition-all ${hasMainPerm ? 'bg-brand-50/50 border-brand-200 shadow-sm' : 'bg-white border-slate-200 hover:border-slate-300'}`}>
                                                        <div className="flex items-center gap-3">
                                                            <div className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors ${hasMainPerm ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                                                                {hasMainPerm ? <Shield size={18} aria-hidden="true" /> : <ShieldAlert size={18} aria-hidden="true" />}
                                                            </div>
                                                            <div>
                                                                <p className="text-sm font-bold text-slate-900">{perm.label}</p>
                                                                <p className="text-xs text-slate-500">{perm.desc}</p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            aria-label={hasMainPerm ? `Kelola atau cabut izin ${perm.label}` : `Berikan izin ${perm.label}`}
                                                            onClick={() => {
                                                                if (isScoped) {
                                                                    setScopingPermission(scopingPermission === perm.id ? null : perm.id)
                                                                } else {
                                                                    togglePermission(perm.id, !!hasMainPerm)
                                                                }
                                                            }}
                                                            disabled={isUpdating}
                                                            className={`min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 h-9 w-9 rounded-full flex items-center justify-center transition-all ${hasMainPerm ? 'bg-brand-100 text-brand-700 hover:bg-rose-100 hover:text-rose-600' : 'bg-slate-100 text-slate-500 hover:bg-brand-600 hover:text-white'}`}
                                                        >
                                                            {isUpdating ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : hasMainPerm ? (isScoped ? <Key size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />) : <Plus size={18} aria-hidden="true" />}
                                                        </button>
                                                    </div>

                                                    {isScoped && hasMainPerm && (
                                                        <div className="pl-4 border-l-2 border-brand-200 space-y-1 ml-5">
                                                            {scopes.map((s) => (
                                                                <div key={s.id} className="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-slate-200">
                                                                    <div className="font-bold text-slate-700">{s.target_name || "Akses Global"}</div>
                                                                    <button type="button" onClick={() => togglePermission(perm.id, true, s.target_id)} className="text-rose-600 hover:text-rose-700 font-bold px-2 py-1">Cabut</button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {scopingPermission === perm.id && (
                                                        <div className="p-3 bg-slate-900 rounded-xl animate-in zoom-in-95 duration-200 ml-5 relative z-20 shadow-xl border border-slate-700">
                                                            <div className="text-xs font-bold text-slate-400 mb-2 px-1">Pilih Divisi ({perm.label})</div>
                                                            <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto custom-scrollbar">
                                                                {divisionList.map((target) => {
                                                                    const alreadyAssigned = scopes.some((s) => s.target_id === target.id)
                                                                    return (
                                                                        <button
                                                                            key={target.id}
                                                                            type="button"
                                                                            onClick={() => togglePermission(perm.id, alreadyAssigned, target.id)}
                                                                            className={`text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${alreadyAssigned ? 'bg-brand-600 text-white font-bold' : 'text-slate-300 hover:bg-slate-800'}`}
                                                                        >
                                                                            {target.nama}
                                                                            {alreadyAssigned ? <Check size={12} aria-hidden="true" /> : <Plus size={12} aria-hidden="true" />}
                                                                        </button>
                                                                    )
                                                                })}
                                                            </div>
                                                            <button type="button" onClick={() => setScopingPermission(null)} className="w-full mt-2 text-xs text-slate-400 hover:text-white font-bold py-1.5 border-t border-slate-800">Tutup</button>
                                                        </div>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                </CardContent>
                            </Card>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

function UsersTab() {
    const [search, setSearch] = useState('')
    const { data: usersData, isLoading, fetchData } = useApi<ApiEnvelope<AdminUser[]>>('/users', { immediate: true })
    // Akun pending/rejected dikelola di halaman Registrasi.
    const userList = (usersData?.data || []).filter((u) => {
        const status = u.status?.toLowerCase()
        return status !== 'pending' && status !== 'rejected'
    })
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
    const [isCreating, setIsCreating] = useState(false)
    const [createError, setCreateError] = useState<string | null>(null)
    const [createForm, setCreateForm] = useState({ full_name: '', email: '', password: '', base_role: 'user' })
    const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null)
    const [isDeleting, setIsDeleting] = useState(false)
    const [actionError, setActionError] = useState<string | null>(null)

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault()
        fetchData(`/users?search=${encodeURIComponent(search)}`)
    }

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsCreating(true)
        setCreateError(null)
        try {
            await apiFetch('/users', { method: 'POST', body: JSON.stringify(createForm) })
            setIsCreateModalOpen(false)
            setCreateForm({ full_name: '', email: '', password: '', base_role: 'user' })
            fetchData('/users')
        } catch (err: unknown) {
            setCreateError(errorMessage(err, 'Gagal membuat user'))
        } finally {
            setIsCreating(false)
        }
    }

    const confirmDeleteUser = async () => {
        if (!deleteTarget) return
        setIsDeleting(true)
        try {
            await apiFetch(`/users/${deleteTarget.id}`, { method: 'DELETE' })
            setDeleteTarget(null)
            fetchData('/users')
        } catch (err: unknown) {
            setActionError(errorMessage(err, 'Gagal menghapus user'))
            setDeleteTarget(null)
        } finally {
            setIsDeleting(false)
        }
    }

    const getRoleBadge = (user: AdminUser) => {
        const badges = []
        switch (user.base_role) {
            case 'admin':
                badges.push(<Badge key="admin" variant="error" className="bg-rose-100 text-rose-700 border-rose-200">Admin</Badge>)
                break
            default:
                badges.push(<Badge key="user" variant="default" className="bg-brand-100 text-brand-700 border-brand-200">Santri</Badge>)
        }
        const perms = user.dynamic_permissions?.map((p) => p.permission) || []
        if (perms.includes('staf_alat')) badges.push(<Badge key="alat" className="bg-amber-100 text-amber-700 border-amber-200 ml-1">Staf Alat</Badge>)
        if (perms.includes('staf_kantor')) badges.push(<Badge key="kantor" className="bg-slate-100 text-slate-700 border-slate-200 ml-1">Staf Kantor</Badge>)
        if (perms.includes('sdm')) badges.push(<Badge key="sdm" className="bg-indigo-100 text-indigo-700 border-indigo-200 ml-1">SDM</Badge>)
        if (perms.includes('ketua_divisi')) badges.push(<Badge key="ketua" className="bg-violet-100 text-violet-700 border-violet-200 ml-1">Ketua</Badge>)
        return <div className="flex flex-wrap gap-1">{badges}</div>
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-black text-slate-900">Daftar Pengguna</h2>
                    <p className="text-slate-500 text-sm">Kelola semua pengguna aktif yang terdaftar dalam sistem.</p>
                </div>
                <Button onClick={() => { setCreateError(null); setIsCreateModalOpen(true) }} className="bg-slate-900 hover:bg-slate-800 text-white h-11 px-5 rounded-xl font-bold flex items-center gap-2 shadow-sm">
                    <Plus size={18} aria-hidden="true" /> Tambah User
                </Button>
            </div>

            {actionError && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-3">
                    <AlertCircle size={20} className="shrink-0" aria-hidden="true" />
                    <p className="text-sm font-medium flex-1">{actionError}</p>
                    <button type="button" onClick={() => setActionError(null)} className="text-xs font-bold underline">tutup</button>
                </div>
            )}

            <Card className="border-slate-200/80 shadow-sm overflow-hidden bg-white rounded-2xl">
                <CardHeader className="border-b border-slate-100 p-6">
                    <form onSubmit={handleSearch} className="flex items-center gap-3">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} aria-hidden="true" />
                            <input
                                type="text"
                                aria-label="Cari pengguna terdaftar"
                                placeholder="Cari nama atau email..."
                                className="pl-11 h-11 w-full rounded-xl bg-slate-50 border border-slate-200 px-4 py-2 text-[16px] sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/20 focus-visible:border-brand-500 transition-all"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white h-11 px-6 rounded-xl font-bold">Cari</Button>
                        <Button variant="outline" type="button" aria-label="Muat ulang daftar pengguna" onClick={() => fetchData('/users')} className="h-11 w-11 rounded-xl border-slate-200 p-0">
                            <RefreshCw size={18} aria-hidden="true" className={isLoading ? 'animate-spin' : ''} />
                        </Button>
                    </form>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table className="min-w-[640px]">
                            <TableHeader className="bg-slate-50/50">
                                <TableRow>
                                    <TableHead className="px-6 font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Nama</TableHead>
                                    <TableHead className="font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Identitas</TableHead>
                                    <TableHead className="font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Role</TableHead>
                                    <TableHead className="font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Bergabung</TableHead>
                                    <TableHead className="text-right px-6 font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Aksi</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    Array.from({ length: 5 }).map((_, i) => (
                                        <TableRow key={i}><TableCell colSpan={5} className="h-20"><div className="flex justify-center"><Loader2 className="animate-spin text-brand-400" size={28} aria-label="Memuat pengguna" /></div></TableCell></TableRow>
                                    ))
                                ) : userList.length > 0 ? (
                                    userList.map((u) => (
                                        <TableRow key={u.id} className="hover:bg-slate-50/50 transition-colors">
                                            <TableCell className="px-6 py-4">
                                                <div className="flex items-center gap-3.5">
                                                    <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center font-bold text-base border border-brand-100 overflow-hidden shrink-0">
                                                        {u.avatar_url ? <img src={u.avatar_url} alt="" width={40} height={40} className="w-full h-full object-cover" /> : u.full_name?.charAt(0) || 'U'}
                                                    </div>
                                                    <div>
                                                        <div className="font-bold text-slate-800 text-base leading-tight">{u.full_name}</div>
                                                        <div className="text-xs text-slate-500 font-medium mt-0.5">{u.divisi?.nama || 'Tanpa Divisi'}</div>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-sm font-semibold text-slate-700">{u.email}</div>
                                                <div className="text-xs font-mono text-slate-500 mt-0.5">NIS: {u.nomor_induk || '-'}</div>
                                            </TableCell>
                                            <TableCell>{getRoleBadge(u)}</TableCell>
                                            <TableCell className="text-slate-500 font-medium text-xs">
                                                {format(new Date(u.created_at), 'dd MMM yyyy', { locale: id })}
                                            </TableCell>
                                            <TableCell className="text-right px-6">
                                                <button
                                                    type="button"
                                                    aria-label={`Hapus akun ${u.full_name || u.email}`}
                                                    onClick={() => { setActionError(null); setDeleteTarget(u) }}
                                                    className="h-11 w-11 sm:h-9 sm:w-9 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-all inline-flex items-center justify-center"
                                                    title="Hapus user"
                                                >
                                                    <Trash2 size={16} aria-hidden="true" />
                                                </button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-48 text-center">
                                            <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                                                <User size={40} className="opacity-40" aria-hidden="true" />
                                                <p className="font-semibold text-sm">Tidak ada pengguna ditemukan.</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </CardContent>
            </Card>

            <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Tambah User / Staf Baru" size="md">
                <form onSubmit={handleCreateUser} className="space-y-5 py-2">
                    {createError && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm font-bold text-rose-700">
                            {createError}
                        </div>
                    )}
                    <div className="space-y-4">
                        <Input label="Nama Lengkap" placeholder="Nama lengkap anggota" value={createForm.full_name} onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })} required />
                        <Input label="Alamat Email" type="email" placeholder="nama@pesantren.com" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} required />
                        <Input label="Password Awal" type="password" placeholder="Minimal 6 karakter" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} required />
                        <Select label="Peran (Role) Utama" value={createForm.base_role} onChange={(e) => setCreateForm({ ...createForm, base_role: e.target.value })} options={[
                            { value: 'user', label: 'Santri / Anggota' },
                            { value: 'admin', label: 'Administrator Sistem' },
                        ]} />
                    </div>
                    <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                        <Button type="button" variant="outline" onClick={() => setIsCreateModalOpen(false)}>Batal</Button>
                        <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl px-6" isLoading={isCreating}>Buat Akun</Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleteTarget}
                title={`Hapus akun "${deleteTarget?.full_name || deleteTarget?.email || 'User'}"?`}
                description="Tugas, izin malam, dan peminjaman alat milik akun ini ikut terhapus. Akses login dicabut permanen dan tidak bisa dibatalkan."
                confirmLabel="Hapus Permanen"
                tone="danger"
                isLoading={isDeleting}
                onConfirm={confirmDeleteUser}
                onClose={() => setDeleteTarget(null)}
            />
        </div>
    )
}
