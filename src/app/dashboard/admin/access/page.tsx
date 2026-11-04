'use client'

import { useState, useMemo } from 'react'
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
import { Shield, ShieldAlert, User, Check, Search, Loader2, RefreshCw, AlertCircle, Info, ChevronRight, Key, CheckCircle2, Plus, Trash2 } from 'lucide-react'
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
    const [activeTab, setActiveTab] = useState<Tab>('rbac')

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-black text-slate-900 tracking-tight">Manajemen Akses</h1>
                    <p className="text-slate-500 mt-1">Kelola peran, izin, dan pengguna sistem.</p>
                </div>
                <div className="flex p-1.5 bg-slate-100 rounded-2xl w-fit">
                    <button
                        onClick={() => setActiveTab('rbac')}
                        className={`min-h-[44px] px-5 py-2 rounded-xl font-bold text-sm transition-all ${activeTab === 'rbac' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                    >
                        RBAC
                    </button>
                    <button
                        onClick={() => setActiveTab('users')}
                        className={`min-h-[44px] px-5 py-2 rounded-xl font-bold text-sm transition-all ${activeTab === 'users' ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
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

// ===================== RBAC TAB =====================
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
        // Exclude users yang belum disetujui (status pending atau rejected)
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
                <div className={`fixed top-8 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl border animate-in slide-in-from-top-full duration-300 ${notification.type === 'success' ? 'bg-brand-50 border-brand-100 text-brand-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
                    {notification.type === 'success' ? <CheckCircle2 className="text-brand-500" size={24} /> : <AlertCircle className="text-rose-500" size={24} />}
                    <p className="text-sm font-black">{notification.message}</p>
                </div>
            )}

            <div className="grid gap-4 lg:gap-0 lg:grid-cols-12 h-auto lg:h-[calc(100vh-280px)] border rounded-2xl lg:overflow-hidden bg-white shadow-sm">
                {/* Sidebar: User List */}
                <div className="min-w-0 lg:col-span-4 border-b lg:border-b-0 lg:border-r bg-slate-50/30 flex flex-col min-h-[300px] lg:h-full">
                    <div className="p-4 border-b bg-white">
                        <div className="relative">
                            <Search className="absolute left-3 top-2.5 text-slate-400" size={16} />
                            <input
                                placeholder="Cari nama atau email..."
                                className="pl-10 min-h-[44px] h-11 sm:h-10 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 transition-all"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="flex-1 lg:overflow-y-auto p-2 space-y-1 custom-scrollbar">
                        {isUsersLoading ? (
                            <div className="flex flex-col items-center justify-center h-48 gap-2 text-slate-400">
                                <RefreshCw className="animate-spin" size={20} />
                                <p className="text-xs font-medium">Memuat data user...</p>
                            </div>
                        ) : filteredUsers.length > 0 ? (
                            filteredUsers.map((u) => (
                                <button
                                    key={u.id}
                                    onClick={() => handleSelectUser(u.id)}
                                    className={`w-full text-left p-3 rounded-xl flex items-center gap-3 transition-all ${selectedUserId === u.id ? 'bg-brand-600 text-white shadow-md shadow-brand-100' : 'hover:bg-white hover:shadow-sm text-slate-700'}`}
                                >
                                    <div className={`h-10 w-10 shrink-0 rounded-full flex items-center justify-center font-bold text-sm ${selectedUserId === u.id ? 'bg-white/20' : 'bg-slate-200 text-slate-500'}`}>
                                        {u.full_name?.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <p className="font-semibold truncate leading-tight">{u.full_name}</p>
                                        <p className={`text-xs sm:text-[10px] truncate ${selectedUserId === u.id ? 'text-brand-100' : 'text-slate-400'}`}>{u.email}</p>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {(u.dynamic_permissions?.length ?? 0) > 0 && (
                                            <div className="p-1 rounded-md bg-amber-500/20 text-amber-500" title="Memiliki Izin Dinamis">
                                                <Shield size={10} fill="currentColor" />
                                            </div>
                                        )}
                                        <Badge
                                            variant={u.base_role === 'admin' ? 'error' : 'info'}
                                            className={`px-2 py-0.5 text-xs sm:text-[8px] sm:h-4 sm:py-0 sm:px-1.5 uppercase ${selectedUserId === u.id ? 'bg-white/20 border-white/20 text-white' : ''}`}
                                        >
                                            {u.base_role?.replace('_', ' ')}
                                        </Badge>
                                        <ChevronRight size={14} className={selectedUserId === u.id ? 'text-white' : 'text-slate-300'} />
                                    </div>
                                </button>
                            ))
                        ) : (
                            <div className="text-center py-12 px-4">
                                <Info size={32} className="mx-auto text-slate-200 mb-2" />
                                <p className="text-sm text-slate-400">User tidak ditemukan</p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Main Content: Permissions */}
                <div className="min-w-0 lg:col-span-8 flex flex-col h-full bg-slate-50/20 min-h-[500px]">
                    {!selectedUserId ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-12 text-center opacity-60">
                            <div className="h-24 w-24 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-6">
                                <ShieldAlert size={48} className="animate-pulse" />
                            </div>
                            <h3 className="text-xl font-bold text-slate-900">Pilih Pengguna</h3>
                            <p className="text-slate-500 max-w-xs mx-auto mt-3">Pilih pengguna dari daftar di sebelah kiri untuk mengelola hak akses.</p>
                        </div>
                    ) : isDetailLoading ? (
                        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-slate-400">
                            <Loader2 className="animate-spin text-brand-600" size={32} />
                            <p className="font-medium">Menarik data perizinan...</p>
                        </div>
                    ) : detailError ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                            <AlertCircle size={48} className="text-rose-500 mb-4" />
                            <h3 className="font-bold text-slate-900">Gagal Memuat Data</h3>
                            <p className="text-sm text-slate-500 mt-2">{detailError}</p>
                            <Button variant="outline" className="mt-6" onClick={() => fetchUserDetail()}>Coba Lagi</Button>
                        </div>
                    ) : !userDetail ? (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                            <AlertCircle size={48} className="text-amber-500 mb-4" />
                            <h3 className="font-bold text-slate-900">Data akses tidak tersedia</h3>
                            <p className="text-sm text-slate-500 mt-2">Muat ulang data pengguna untuk mencoba kembali.</p>
                            <Button variant="outline" className="mt-6" onClick={() => fetchUserDetail()}>Coba Lagi</Button>
                        </div>
                    ) : (
                        <div className="flex-1 lg:overflow-y-auto p-4 lg:p-6 space-y-4 lg:space-y-6 custom-scrollbar">
                            {/* User Header */}
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 p-6 rounded-2xl bg-white border border-slate-100 shadow-sm relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-8 translate-x-4 -translate-y-4 opacity-5 text-brand-600 group-hover:scale-110 transition-transform">
                                    <Shield size={120} />
                                </div>
                                <div className="flex items-center gap-5 relative z-10">
                                    <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-brand-600 to-indigo-700 flex items-center justify-center text-white text-2xl font-black shadow-lg shadow-brand-100">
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
                                                    <Shield size={12} fill="currentColor" />
                                                    {userDetail.dynamic_permissions.length} IZIN KHUSUS
                                                </Badge>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="grid md:grid-cols-2 gap-6">
                                {/* Base Role Section */}
                                <Card className="border-slate-200/60 shadow-none">
                                    <CardHeader className="pb-4">
                                        <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm uppercase tracking-wider mb-1">
                                            <Key size={14} />
                                            Role Utama
                                        </div>
                                        <CardTitle className="text-lg">Tingkat Akses Dasar</CardTitle>
                                        <CardDescription>Menentukan menu default dan otoritas dasar sistem.</CardDescription>
                                    </CardHeader>
                                    <CardContent className="space-y-4">
                                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                                            <Select options={roles} value={userDetail.base_role} onChange={(e) => updateRole(e.target.value)} disabled={isUpdating} />
                                        </div>
                                        {isUpdating && (
                                            <div className="flex items-center gap-2 text-xs sm:text-[10px] font-bold text-brand-600 animate-pulse bg-brand-50 p-2 rounded-lg">
                                                <RefreshCw size={10} className="animate-spin" />
                                                MENYINKRONKAN KE SERVER...
                                            </div>
                                        )}
                                    </CardContent>
                                </Card>

                                {/* System Info Card */}
                                <Card className="bg-gradient-to-br from-slate-900 to-slate-800 border-none text-white overflow-hidden relative">
                                    <div className="absolute bottom-0 right-0 p-4 translate-x-4 translate-y-4 opacity-10"><Shield size={100} /></div>
                                    <CardHeader>
                                        <CardTitle className="flex items-center gap-2 text-white">
                                            <ShieldAlert size={20} className="text-amber-400" />
                                            Audit Keamanan
                                        </CardTitle>
                                    </CardHeader>
                                    <CardContent className="space-y-3 relative z-10">
                                        <div className="flex items-center justify-between py-2 border-b border-white/10">
                                            <span className="text-slate-400 text-xs">Status Akun</span>
                                            <Badge variant="success" className="bg-brand-500/20 text-brand-400 border-brand-500/30">Active</Badge>
                                        </div>
                                        <div className="flex items-center justify-between py-2 border-b border-white/10">
                                            <span className="text-slate-400 text-xs">User ID</span>
                                            <span className="text-xs sm:text-[10px] font-mono">{userDetail.id}</span>
                                        </div>
                                        <p className="text-xs sm:text-[10px] text-slate-400 mt-2 leading-relaxed italic">
                                            * Perubahan role utama akan merestart sesi pengguna secara otomatis di sisi client.
                                        </p>
                                    </CardContent>
                                </Card>
                            </div>

                            {/* Dynamic Permissions Section */}
                            <Card className="border-slate-200/60 shadow-none">
                                <CardHeader className="pb-4">
                                    <div className="flex items-center gap-2 text-brand-600 font-bold text-sm uppercase tracking-wider mb-1">
                                        <LayoutGrid size={14} />
                                        Custom Permissions
                                    </div>
                                    <CardTitle className="text-xl">Dynamic Special Privileges</CardTitle>
                                    <CardDescription>Hak akses tambahan spesifik untuk tugas operasional tertentu di pesantren.</CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        {dynamicPermissions.map((perm) => {
                                            const isScoped = perm.id === 'ketua_divisi'
                                            const scopes = userDetail.dynamic_permissions.filter((p) => p.permission === perm.id)
                                            const hasMainPerm = scopes.length > 0

                                            return (
                                                <div key={perm.id} className="space-y-3">
                                                    <div className={`group flex items-center justify-between p-4 rounded-2xl border transition-all ${hasMainPerm ? 'bg-brand-50/50 border-brand-100 shadow-sm' : 'bg-white border-slate-100 hover:border-slate-200'}`}>
                                                        <div className="flex items-center gap-3">
                                                            <div className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors ${hasMainPerm ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-400 group-hover:bg-slate-200'}`}>
                                                                {hasMainPerm ? <Shield size={18} /> : <ShieldAlert size={18} />}
                                                            </div>
                                                            <div>
                                                                <p className="text-sm font-bold text-slate-900">{perm.label}</p>
                                                                <p className="text-xs sm:text-[10px] text-slate-500">{perm.desc}</p>
                                                            </div>
                                                        </div>
                                                        <button
                                                            onClick={() => {
                                                                if (isScoped) {
                                                                    setScopingPermission(scopingPermission === perm.id ? null : perm.id)
                                                                } else {
                                                                    togglePermission(perm.id, !!hasMainPerm)
                                                                }
                                                            }}
                                                            disabled={isUpdating}
                                                            className={`h-9 w-9 rounded-full flex items-center justify-center transition-all ${hasMainPerm ? 'bg-brand-100 text-brand-700 hover:bg-rose-100 hover:text-rose-600' : 'bg-slate-100 text-slate-400 hover:bg-brand-600 hover:text-white'}`}
                                                        >
                                                            {isUpdating ? <Loader2 size={16} className="animate-spin" /> : hasMainPerm ? (isScoped ? <Key size={18} /> : <Check size={18} />) : <PlusIcon size={18} />}
                                                        </button>
                                                    </div>

                                                    {isScoped && hasMainPerm && (
                                                        <div className="pl-4 border-l-2 border-brand-100 space-y-1 ml-5">
                                                            {scopes.map((s) => (
                                                                <div key={s.id} className="flex items-center justify-between text-xs sm:text-[10px] bg-white p-2 rounded-lg border border-slate-100">
                                                                    <div className="font-bold text-slate-700">{s.target_name || "Global Access"}</div>
                                                                    <button onClick={() => togglePermission(perm.id, true, s.target_id)} className="text-rose-500 hover:text-rose-700 font-black p-1">REMOVE</button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {scopingPermission === perm.id && (
                                                        <div className="p-3 bg-slate-900 rounded-xl animate-in zoom-in-95 duration-200 ml-5 relative z-20 shadow-xl border border-slate-700">
                                                            <div className="text-xs sm:text-[10px] font-black text-slate-400 mb-2 px-1">PILIH TARGET ({perm.label.toUpperCase()})</div>
                                                            <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto custom-scrollbar">
                                                                {divisionList.map((target) => {
                                                                    const alreadyAssigned = scopes.some((s) => s.target_id === target.id)
                                                                    return (
                                                                        <button
                                                                            key={target.id}
                                                                            onClick={() => togglePermission(perm.id, alreadyAssigned, target.id)}
                                                                            className={`text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between ${alreadyAssigned ? 'bg-brand-600 text-white font-bold' : 'text-slate-300 hover:bg-slate-800'}`}
                                                                        >
                                                                            {target.nama}
                                                                            {alreadyAssigned ? <Check size={12} /> : <PlusIcon size={10} />}
                                                                        </button>
                                                                    )
                                                                })}
                                                            </div>
                                                            <button onClick={() => setScopingPermission(null)} className="w-full mt-2 text-xs sm:text-[10px] text-slate-500 hover:text-white font-bold py-1 border-t border-slate-800">BATAL</button>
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

// ===================== USERS TAB =====================
function UsersTab() {
    const [search, setSearch] = useState('')
    const { data: usersData, isLoading, fetchData } = useApi<ApiEnvelope<AdminUser[]>>('/users', { immediate: true })
    // Akun pending/rejected dikelola di halaman Registrasi, bukan di sini.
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
                badges.push(<Badge key="admin" variant="error" className="bg-rose-100 text-rose-700 border-rose-200 shadow-sm">Admin</Badge>)
                break
            default:
                badges.push(<Badge key="user" variant="default" className="bg-brand-100 text-brand-700 border-brand-200 shadow-sm">Santri</Badge>)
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
                    <p className="text-slate-500 text-sm">Kelola semua user yang terdaftar dalam sistem.</p>
                </div>
                <Button onClick={() => { setCreateError(null); setIsCreateModalOpen(true) }} className="bg-slate-900 border border-slate-700 hover:bg-slate-800 text-white h-12 px-6 rounded-2xl font-bold flex items-center gap-2 shadow-xl">
                    <Plus size={18} /> Tambah User
                </Button>
            </div>

            {actionError && (
                <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-3">
                    <AlertCircle size={20} className="shrink-0" />
                    <p className="text-sm font-medium flex-1">{actionError}</p>
                    <button type="button" onClick={() => setActionError(null)} className="text-xs font-bold underline">tutup</button>
                </div>
            )}

            <Card className="border-none shadow-2xl shadow-slate-200/50 overflow-hidden bg-white rounded-[32px]">
                <CardHeader className="border-b border-slate-50 p-8">
                    <form onSubmit={handleSearch} className="flex items-center gap-4">
                        <div className="relative flex-1 max-w-md">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                            <input
                                type="text"
                                placeholder="Cari nama atau email..."
                                className="pl-12 h-14 w-full rounded-[20px] bg-slate-50 border-none px-4 py-2 text-[16px] sm:text-sm font-bold focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-all"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                        </div>
                        <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white h-14 px-8 rounded-[20px] font-black tracking-wide shadow-lg shadow-brand-500/20">CARI</Button>
                        <Button variant="outline" type="button" onClick={() => fetchData('/users')} className="h-14 w-14 rounded-[20px] border-slate-100">
                            <RefreshCw className={isLoading ? 'animate-spin' : ''} />
                        </Button>
                    </form>
                </CardHeader>
                <CardContent className="p-0">
                    <div className="overflow-x-auto">
                        <Table className="min-w-[640px]">
                            <TableHeader className="bg-slate-50/50">
                                <TableRow>
                                    <TableHead className="px-8 font-black text-slate-400 uppercase text-xs sm:text-[10px] tracking-widest h-16">Nama</TableHead>
                                    <TableHead className="font-black text-slate-400 uppercase text-xs sm:text-[10px] tracking-widest h-16">Identitas</TableHead>
                                    <TableHead className="font-black text-slate-400 uppercase text-xs sm:text-[10px] tracking-widest h-16">Role</TableHead>
                                    <TableHead className="font-black text-slate-400 uppercase text-xs sm:text-[10px] tracking-widest h-16">Bergabung</TableHead>
                                    <TableHead className="text-right px-8 font-black text-slate-400 uppercase text-xs sm:text-[10px] tracking-widest h-16">Aksi</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    Array.from({ length: 5 }).map((_, i) => (
                                        <TableRow key={i}><TableCell colSpan={5} className="h-24"><div className="flex justify-center"><Loader2 className="animate-spin text-brand-200" size={32} /></div></TableCell></TableRow>
                                    ))
                                ) : userList.length > 0 ? (
                                    userList.map((u) => (
                                        <TableRow key={u.id} className="hover:bg-slate-50/50 transition-colors group">
                                            <TableCell className="px-8 py-5">
                                                <div className="flex items-center gap-4">
                                                    <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center font-black text-lg border border-brand-100 overflow-hidden shrink-0 shadow-sm">
                                                        {u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : u.full_name?.charAt(0) || 'U'}
                                                    </div>
                                                    <div>
                                                        <div className="font-black text-slate-800 text-lg leading-tight">{u.full_name}</div>
                                                        <div className="text-xs text-slate-400 font-bold uppercase tracking-wider">{u.divisi?.nama || 'Tanpa Divisi'}</div>
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-sm font-bold text-slate-600">{u.email}</div>
                                                <div className="text-xs sm:text-[10px] font-black text-slate-300 uppercase leading-none mt-1">NIS: {u.nomor_induk || '-'}</div>
                                            </TableCell>
                                            <TableCell>{getRoleBadge(u)}</TableCell>
                                            <TableCell className="text-slate-500 font-bold text-sm italic">
                                                {format(new Date(u.created_at), 'dd MMM yyyy', { locale: id })}
                                            </TableCell>
                                            <TableCell className="text-right px-8">
                                                <button
                                            onClick={() => { setActionError(null); setDeleteTarget(u) }}
                                                    className="h-11 w-11 rounded-xl border border-slate-200 text-slate-300 hover:text-rose-500 hover:border-rose-200 hover:bg-rose-50 transition-all flex items-center justify-center"
                                                    title="Hapus user"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-60 text-center">
                                            <div className="flex flex-col items-center justify-center gap-2 text-slate-300">
                                                <User size={48} className="opacity-20" />
                                                <p className="font-bold">Tidak ada user ditemukan.</p>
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
                <form onSubmit={handleCreateUser} className="space-y-6 py-4">
                    {createError && (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-sm font-bold text-rose-700">
                            {createError}
                        </div>
                    )}
                    <div className="space-y-4">
                        <Input label="Nama Lengkap" placeholder="Contoh: Muhammad Akhyar" value={createForm.full_name} onChange={(e) => setCreateForm({ ...createForm, full_name: e.target.value })} required />
                        <Input label="Alamat Email" type="email" placeholder="akhyar@pesantrendigital.com" value={createForm.email} onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })} required />
                        <Input label="Password Awal" type="password" placeholder="Minimal 6 karakter" value={createForm.password} onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })} required />
                        <Select label="Peran (Role) Utama" value={createForm.base_role} onChange={(e) => setCreateForm({ ...createForm, base_role: e.target.value })} options={[
                            { value: 'user', label: 'Santri / Developer' },
                            { value: 'admin', label: 'Administrator Sistem' },
                        ]} />
                    </div>
                    <div className="flex justify-end gap-3 pt-6 border-t border-slate-50">
                        <Button type="button" variant="outline" onClick={() => setIsCreateModalOpen(false)}>Batal</Button>
                        <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white rounded-xl px-10 h-12 shadow-xl shadow-brand-500/20" isLoading={isCreating}>Buat Akun</Button>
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

// ===================== IKON LOKAL =====================
function PlusIcon({ size, className }: { size: number, className?: string }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M5 12h14" /><path d="M12 5v14" /></svg>
    )
}

function LayoutGrid({ size, className }: { size: number, className?: string }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><rect width="7" height="7" x="3" y="3" rx="1" /><rect width="7" height="7" x="14" y="3" rx="1" /><rect width="7" height="7" x="14" y="14" rx="1" /><rect width="7" height="7" x="3" y="14" rx="1" /></svg>
    )
}
