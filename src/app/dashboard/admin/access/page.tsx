'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { apiFetch } from '@/lib/api'
import { useApi } from '@/hooks/useApi'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useAuthStore } from '@/stores/authStore'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Select } from '@/components/ui/Select'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { Input } from '@/components/ui/Input'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { UserAvatar } from '@/components/ui/UserAvatar'
import { PresenceBadge } from '@/components/presence/PresenceBadge'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '@/components/ui/Table'
import { Shield, ShieldAlert, User, Check, Search, Loader2, RefreshCw, AlertCircle, Info, ChevronRight, Key, CheckCircle2, Plus, Trash2, LayoutGrid, Ban, PauseCircle, RotateCcw } from 'lucide-react'
import { format } from 'date-fns'
import { id } from 'date-fns/locale'

type Tab = 'rbac' | 'users'
type ApiEnvelope<T> = {
    success: boolean
    data: T
    pagination?: { page: number; limit: number; total: number; totalPages: number }
}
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
    status_reason?: string | null
    dynamic_permissions?: UserPermission[]
    divisi?: { nama: string } | null
    nomor_induk?: string | null
    avatar_url?: string | null
    last_seen_at?: string | null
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
    const { user } = useAuthStore()
    const [activeTab, setActiveTab] = useState<Tab>('rbac')

    if (!user) {
        return (
            <div className="space-y-6" aria-busy="true">
                <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
                <div className="h-72 rounded-2xl bg-slate-100 animate-pulse" />
            </div>
        )
    }

    if (user.baseRole !== 'admin') {
        return (
            <div className="flex flex-col items-center justify-center h-[70vh] text-center space-y-4">
                <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-2xl flex items-center justify-center border border-rose-100">
                    <ShieldAlert size={38} aria-hidden="true" />
                </div>
                <h2 className="text-2xl font-bold text-slate-800">Akses Ditolak</h2>
                <p className="text-sm text-slate-500 max-w-sm">
                    Halaman Manajemen Akses hanya dapat dibuka oleh Admin Santri Media.
                </p>
                <Link href="/dashboard">
                    <Button className="rounded-xl px-8 bg-slate-900 text-white">Kembali ke Beranda</Button>
                </Link>
            </div>
        )
    }

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Manajemen Akses</h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-0.5">Kelola peran, hak akses, dan daftar anggota sistem.</p>
                </div>
                <div className="flex p-1.5 bg-slate-100 dark:bg-slate-800/80 rounded-xl w-fit" role="tablist" aria-label="Tab manajemen akses">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'rbac'}
                        onClick={() => setActiveTab('rbac')}
                        className={`min-h-[44px] px-5 py-2 rounded-lg font-bold text-sm transition-all ${activeTab === 'rbac' ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                    >
                        Hak Akses
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'users'}
                        onClick={() => setActiveTab('users')}
                        className={`min-h-[44px] px-5 py-2 rounded-lg font-bold text-sm transition-all ${activeTab === 'users' ? 'bg-white dark:bg-slate-900 text-brand-600 dark:text-brand-400 shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                    >
                        Daftar Anggota
                    </button>
                </div>
            </div>

            {activeTab === 'rbac' && <RBACTab />}
            {activeTab === 'users' && <UsersTab />}
        </div>
    )
}

function RBACTab() {
    const [searchTerm, setSearchTerm] = useState('')
    const debouncedSearch = useDebouncedValue(searchTerm, 300)
    const rbacUsersEndpoint = `/users?limit=100${debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : ''}`
    const { data: allUsers, isLoading: isUsersLoading, fetchData: refreshUsers } = useApi<ApiEnvelope<AdminUser[]>>(rbacUsersEndpoint, { immediate: true })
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
        { id: 'sdm', label: 'SDM / HRD', desc: 'Hak akses manajemen SDM/Staf' },
        { id: 'staf_sosmed', label: 'Staf Sosmed', desc: 'Unduh karya ACC & kelola publikasi sosmed' },
    ]

    return (
        <div className="relative">
            {notification && (
                <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-2rem)] sm:w-auto max-w-md flex items-center gap-3 px-4 py-3 sm:px-6 sm:py-4 rounded-xl shadow-2xl border animate-in slide-in-from-top-full duration-300 ${notification.type === 'success' ? 'bg-brand-50 border-brand-100 text-brand-800' : 'bg-rose-50 border-rose-100 text-rose-800'}`}>
                    {notification.type === 'success' ? <CheckCircle2 className="text-brand-500 shrink-0" size={22} aria-hidden="true" /> : <AlertCircle className="text-rose-500 shrink-0" size={22} aria-hidden="true" />}
                    <p className="text-sm font-bold break-words">{notification.message}</p>
                </div>
            )}

            <div className="grid gap-4 lg:gap-0 lg:grid-cols-12 h-auto lg:h-[calc(100vh-280px)] lg:border lg:border-slate-200/80 dark:lg:border-slate-800 lg:rounded-2xl lg:overflow-hidden lg:bg-white dark:lg:bg-slate-900 lg:shadow-sm">
                <div className="min-w-0 lg:col-span-4 rounded-2xl lg:rounded-none border border-slate-200/80 dark:border-slate-800 lg:border-0 lg:border-r bg-white dark:bg-slate-900 lg:bg-slate-50/30 dark:lg:bg-slate-950/60 overflow-hidden flex flex-col max-h-[45dvh] lg:max-h-none min-h-[240px] lg:h-full">
                    <div className="p-3.5 sm:p-4 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
                            <input
                                aria-label="Cari pengguna di RBAC"
                                placeholder="Cari nama atau email..."
                                className="pl-10 min-h-[44px] h-11 sm:h-10 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 px-3 py-2 text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 transition-all"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2 space-y-1 custom-scrollbar">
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
                                    className={`w-full text-left p-3 rounded-xl flex items-center gap-3 transition-all ${selectedUserId === u.id ? 'bg-brand-600 text-white shadow-sm' : 'hover:bg-white dark:hover:bg-slate-800/80 hover:shadow-sm text-slate-700 dark:text-slate-200'}`}
                                >
                                    <UserAvatar
                                        src={u.avatar_url}
                                        name={u.full_name || u.email}
                                        size="md"
                                        className={selectedUserId === u.id ? 'bg-white/20 text-white border-white/30' : ''}
                                    />
                                    <div className="min-w-0 flex-1">
                                        <p className={`font-semibold truncate leading-tight ${selectedUserId === u.id ? 'text-white' : 'text-slate-800 dark:text-slate-100'}`}>{u.full_name}</p>
                                        <p className={`text-xs sm:text-[10px] truncate ${selectedUserId === u.id ? 'text-brand-100' : 'text-slate-500 dark:text-slate-400'}`}>{u.email}</p>
                                        <PresenceBadge
                                            userId={u.id}
                                            lastSeenAt={u.last_seen_at}
                                            compact
                                            className={selectedUserId === u.id ? 'text-brand-100 mt-0.5' : 'mt-0.5'}
                                        />
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        {(u.dynamic_permissions?.length ?? 0) > 0 && (
                                            <div className="p-1 rounded-md bg-amber-500/20 text-amber-500" title="Memiliki Izin Dinamis">
                                                <Shield size={10} fill="currentColor" aria-hidden="true" />
                                            </div>
                                        )}
                                        <Badge
                                            variant={u.base_role === 'admin' ? 'error' : 'info'}
                                            className={`px-2 py-0.5 text-[11px] uppercase ${selectedUserId === u.id ? 'bg-white/20 border-white/20 text-white' : ''}`}
                                        >
                                            {u.base_role?.replace('_', ' ')}
                                        </Badge>
                                        <ChevronRight size={14} aria-hidden="true" className={selectedUserId === u.id ? 'text-white' : 'text-slate-400 dark:text-slate-500'} />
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

                <div className="min-w-0 lg:col-span-8 flex flex-col h-full lg:bg-slate-50/20 dark:lg:bg-slate-900/50 lg:min-h-[500px]">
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
                        <div className="flex-1 lg:overflow-y-auto p-0 lg:p-6 space-y-4 lg:space-y-6 custom-scrollbar">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6 p-4 sm:p-6 rounded-2xl bg-white border border-slate-200/80 shadow-sm relative overflow-hidden">
                                <div className="flex items-center gap-3.5 sm:gap-5 relative z-10 min-w-0">
                                    <UserAvatar
                                        src={userDetail.avatar_url}
                                        name={userDetail.full_name || userDetail.email}
                                        size="xl"
                                        rounded="2xl"
                                        className="bg-brand-600 text-white border-brand-500 shadow-sm shrink-0"
                                    />
                                    <div className="min-w-0 flex-1">
                                        <h2 className="text-lg sm:text-2xl font-bold text-slate-900 leading-snug truncate">{userDetail.full_name}</h2>
                                        <p className="text-sm text-slate-500 font-medium mt-0.5 break-all sm:truncate">{userDetail.email}</p>
                                        <div className="flex flex-wrap items-center gap-2 mt-2.5">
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
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 py-2 border-b border-white/10">
                                            <span className="text-slate-400 text-xs shrink-0">User ID</span>
                                            <span className="text-xs sm:text-[11px] font-mono break-all sm:text-right">{userDetail.id}</span>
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
    const debouncedSearch = useDebouncedValue(search, 300)
    const [statusFilter, setStatusFilter] = useState<'active' | 'inactive' | 'banned' | 'active,inactive,banned'>('active')
    const [page, setPage] = useState(1)
    const listEndpoint = `/users?page=${page}&limit=50&status=${statusFilter}${debouncedSearch.trim() ? `&search=${encodeURIComponent(debouncedSearch.trim())}` : ''}`
    const { data: usersData, isLoading, fetchData } = useApi<ApiEnvelope<AdminUser[]>>(listEndpoint, { immediate: true })
    const pagination = usersData?.pagination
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
    const [statusTarget, setStatusTarget] = useState<{ user: AdminUser; nextStatus: 'active' | 'inactive' | 'banned' } | null>(null)
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)
    const [actionError, setActionError] = useState<string | null>(null)
    const [resettingId, setResettingId] = useState<string | null>(null)
    const [resetLinkInfo, setResetLinkInfo] = useState<{ email: string; url: string } | null>(null)
    const [copiedReset, setCopiedReset] = useState(false)

    const handleResetPassword = async (target: AdminUser) => {
        setResettingId(target.id)
        setActionError(null)
        setCopiedReset(false)
        try {
            const res = await apiFetch<ApiEnvelope<{ email: string; action_link: string | null }>>(`/users/${target.id}/reset-password`, {
                method: 'POST',
            })
            if (res?.data?.action_link) {
                setResetLinkInfo({ email: res.data.email, url: res.data.action_link })
            } else {
                setActionError('Tautan reset tidak tersedia.')
            }
        } catch (err: unknown) {
            setActionError(errorMessage(err, 'Gagal membuat tautan reset kata sandi.'))
        } finally {
            setResettingId(null)
        }
    }

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault()
        fetchData(listEndpoint)
    }

    const handleCreateUser = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsCreating(true)
        setCreateError(null)
        try {
            await apiFetch('/users', { method: 'POST', body: JSON.stringify(createForm) })
            setIsCreateModalOpen(false)
            setCreateForm({ full_name: '', email: '', password: '', base_role: 'user' })
            fetchData(listEndpoint)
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
            fetchData(listEndpoint)
        } catch (err: unknown) {
            setActionError(errorMessage(err, 'Gagal menghapus user'))
            setDeleteTarget(null)
        } finally {
            setIsDeleting(false)
        }
    }

    const confirmStatusChange = async (reason?: string) => {
        if (!statusTarget) return
        setIsUpdatingStatus(true)
        setActionError(null)
        try {
            await apiFetch(`/users/${statusTarget.user.id}/status`, {
                method: 'PATCH',
                body: JSON.stringify({
                    status: statusTarget.nextStatus,
                    reason: reason?.trim() || null,
                }),
            })
            setStatusTarget(null)
            fetchData(listEndpoint)
        } catch (err: unknown) {
            setActionError(errorMessage(err, 'Gagal memperbarui status akun'))
            setStatusTarget(null)
        } finally {
            setIsUpdatingStatus(false)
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
        if (user.status === 'inactive') {
            badges.push(<Badge key="inactive" className="bg-amber-100 text-amber-800 border-amber-200">Non-Aktif</Badge>)
        } else if (user.status === 'banned') {
            badges.push(<Badge key="banned" className="bg-rose-100 text-rose-700 border-rose-200">Di-Ban</Badge>)
        }
        const perms = user.dynamic_permissions?.map((p) => p.permission) || []
        if (perms.includes('staf_alat')) badges.push(<Badge key="alat" className="bg-amber-100 text-amber-700 border-amber-200">Staf Alat</Badge>)
        if (perms.includes('staf_kantor')) badges.push(<Badge key="kantor" className="bg-slate-100 text-slate-700 border-slate-200">Staf Kantor</Badge>)
        if (perms.includes('sdm')) badges.push(<Badge key="sdm" className="bg-indigo-100 text-indigo-700 border-indigo-200">SDM</Badge>)
        if (perms.includes('ketua_divisi')) badges.push(<Badge key="ketua" className="bg-violet-100 text-violet-700 border-violet-200">Ketua</Badge>)
        if (perms.includes('staf_sosmed')) badges.push(<Badge key="sosmed" className="bg-emerald-100 text-emerald-700 border-emerald-200">Sosmed</Badge>)
        return <div className="flex flex-wrap gap-1">{badges}</div>
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">Daftar Pengguna</h2>
                    <p className="text-slate-500 text-sm">Kelola semua pengguna aktif yang terdaftar dalam sistem.</p>
                </div>
                <Button onClick={() => { setCreateError(null); setIsCreateModalOpen(true) }} className="bg-slate-900 hover:bg-slate-800 text-white h-11 px-5 rounded-xl font-bold flex items-center gap-2 shadow-sm">
                    <Plus size={18} aria-hidden="true" /> Tambah User
                </Button>
            </div>

            {actionError && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-3">
                    <AlertCircle size={18} className="shrink-0" aria-hidden="true" />
                    <p className="text-xs sm:text-sm font-medium flex-1">{actionError}</p>
                    <button type="button" onClick={() => setActionError(null)} className="text-xs font-bold underline">tutup</button>
                </div>
            )}

            {resetLinkInfo && (
                <div className="p-3.5 rounded-xl bg-brand-50 border border-brand-200 text-brand-900 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs sm:text-sm font-bold">
                            Tautan reset sekali pakai untuk {resetLinkInfo.email}
                        </p>
                        <button type="button" onClick={() => setResetLinkInfo(null)} className="text-xs font-bold underline">tutup</button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                        <input
                            type="text"
                            readOnly
                            aria-label="Tautan reset kata sandi"
                            value={resetLinkInfo.url}
                            className="flex-1 h-10 px-3 rounded-lg border border-brand-200 bg-white text-xs font-mono text-slate-700"
                        />
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                                navigator.clipboard?.writeText(resetLinkInfo.url).then(() => setCopiedReset(true)).catch(() => {})
                            }}
                            className="shrink-0 rounded-lg bg-brand-600 hover:bg-brand-700 text-white"
                        >
                            {copiedReset ? 'Tersalin!' : 'Salin Tautan'}
                        </Button>
                    </div>
                </div>
            )}

            <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                    {([
                        { id: 'active', label: 'Aktif' },
                        { id: 'inactive', label: 'Non-Aktif / Alumni' },
                        { id: 'banned', label: 'Di-Ban' },
                        { id: 'active,inactive,banned', label: 'Semua Anggota' },
                    ] as const).map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => { setStatusFilter(f.id); setPage(1) }}
                            className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                statusFilter === f.id
                                    ? 'bg-brand-600 text-white border-brand-600 shadow-xs'
                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                            }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>

                <form onSubmit={handleSearch} className="flex items-center gap-2">
                    <div className="relative flex-1 sm:max-w-md">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
                        <input
                            type="text"
                            aria-label="Cari pengguna terdaftar"
                            placeholder="Cari nama atau email..."
                            className="pl-10 h-11 w-full rounded-xl bg-white border border-slate-200 px-4 py-2 text-[16px] sm:text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/20 focus-visible:border-brand-500 transition-all shadow-xs"
                            value={search}
                            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
                        />
                    </div>
                    <Button type="submit" className="bg-brand-600 hover:bg-brand-700 text-white h-11 px-4 sm:px-6 rounded-xl font-bold shrink-0">Cari</Button>
                    <Button variant="outline" type="button" aria-label="Muat ulang daftar pengguna" onClick={() => fetchData(listEndpoint)} className="h-11 w-11 rounded-xl border-slate-200 bg-white p-0 shrink-0">
                        <RefreshCw size={17} aria-hidden="true" className={isLoading ? 'animate-spin' : ''} />
                    </Button>
                </form>

                {/* Mobile Card List */}
                <div className="md:hidden space-y-2.5">
                    {isLoading ? (
                        <div className="h-36 rounded-2xl bg-white border border-slate-200 flex items-center justify-center">
                            <Loader2 className="animate-spin text-brand-500" size={24} aria-label="Memuat pengguna" />
                        </div>
                    ) : userList.length > 0 ? (
                        userList.map((u) => (
                            <div key={u.id} className="rounded-2xl bg-white border border-slate-200/90 p-3.5 shadow-xs space-y-3">
                                <div className="flex items-center gap-3 min-w-0">
                                    <UserAvatar src={u.avatar_url} name={u.full_name || u.email} size="md" rounded="xl" className="shrink-0" />
                                    <div className="min-w-0 flex-1">
                                        <p className="font-bold text-slate-900 text-sm truncate leading-tight">{u.full_name || '(Tanpa nama)'}</p>
                                        <p className="text-xs text-slate-500 truncate">{u.email}</p>
                                        <PresenceBadge userId={u.id} lastSeenAt={u.last_seen_at} compact className="mt-0.5" />
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                                        {u.status === 'active' ? (
                                            <>
                                                <button
                                                    type="button"
                                                    aria-label={`Nonaktifkan ${u.full_name || u.email}`}
                                                    onClick={() => setStatusTarget({ user: u, nextStatus: 'inactive' })}
                                                    className="h-10 w-10 rounded-xl border border-slate-200 text-amber-600 hover:bg-amber-50 transition-all inline-flex items-center justify-center"
                                                    title="Nonaktifkan (Alumni)"
                                                >
                                                    <PauseCircle size={15} aria-hidden="true" />
                                                </button>
                                                <button
                                                    type="button"
                                                    aria-label={`Ban ${u.full_name || u.email}`}
                                                    onClick={() => setStatusTarget({ user: u, nextStatus: 'banned' })}
                                                    className="h-10 w-10 rounded-xl border border-slate-200 text-rose-600 hover:bg-rose-50 transition-all inline-flex items-center justify-center"
                                                    title="Ban / Bekukan akun"
                                                >
                                                    <Ban size={15} aria-hidden="true" />
                                                </button>
                                            </>
                                        ) : (
                                            <button
                                                type="button"
                                                aria-label={`Aktifkan kembali ${u.full_name || u.email}`}
                                                onClick={() => setStatusTarget({ user: u, nextStatus: 'active' })}
                                                className="h-10 w-10 rounded-xl border border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-all inline-flex items-center justify-center"
                                                title="Aktifkan kembali"
                                            >
                                                <RotateCcw size={15} aria-hidden="true" />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            aria-label={`Reset password ${u.full_name || u.email}`}
                                            onClick={() => handleResetPassword(u)}
                                            disabled={resettingId === u.id}
                                            className="h-10 w-10 rounded-xl border border-slate-200 text-slate-500 hover:text-brand-600 hover:border-brand-200 hover:bg-brand-50 transition-all inline-flex items-center justify-center"
                                            title="Buat tautan reset password"
                                        >
                                            {resettingId === u.id ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Key size={15} aria-hidden="true" />}
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={`Hapus akun ${u.full_name || u.email}`}
                                            onClick={() => { setActionError(null); setDeleteTarget(u) }}
                                            className="h-10 w-10 rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-all inline-flex items-center justify-center"
                                            title="Hapus permanen"
                                        >
                                            <Trash2 size={15} aria-hidden="true" />
                                        </button>
                                </div>
                                {u.status_reason && u.status !== 'active' && (
                                    <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100">
                                        Catatan: {u.status_reason}
                                    </p>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                    {getRoleBadge(u)}
                                    <span className="text-xs text-slate-500 font-mono">
                                        {u.divisi?.nama || 'Tanpa Divisi'} · {u.nomor_induk || '-'}
                                    </span>
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="rounded-2xl bg-white border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                            Tidak ada pengguna ditemukan.
                        </div>
                    )}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden bg-white">
                    <div className="overflow-x-auto">
                        <Table className="min-w-[680px]">
                            <TableHeader className="bg-slate-50/70">
                                <TableRow>
                                    <TableHead className="px-6 font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Nama</TableHead>
                                    <TableHead className="font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Identitas</TableHead>
                                    <TableHead className="font-bold text-slate-500 uppercase text-xs tracking-wider h-12">Role &amp; Status</TableHead>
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
                                            <TableCell className="px-6 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <UserAvatar src={u.avatar_url} name={u.full_name || u.email} size="md" rounded="xl" />
                                                    <div>
                                                        <div className="font-bold text-slate-800 text-sm leading-tight">{u.full_name}</div>
                                                        <div className="text-xs text-slate-500 font-medium mt-0.5">{u.divisi?.nama || 'Tanpa Divisi'}</div>
                                                        <PresenceBadge userId={u.id} lastSeenAt={u.last_seen_at} compact className="mt-0.5" />
                                                        {u.status_reason && u.status !== 'active' && (
                                                            <div className="text-[11px] text-rose-600 mt-0.5 max-w-[220px] truncate" title={u.status_reason}>
                                                                {u.status_reason}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-sm font-medium text-slate-700">{u.email}</div>
                                                <div className="text-xs font-mono text-slate-500 mt-0.5">NIS: {u.nomor_induk || '-'}</div>
                                            </TableCell>
                                            <TableCell>{getRoleBadge(u)}</TableCell>
                                            <TableCell className="text-slate-500 font-medium text-xs">
                                                {format(new Date(u.created_at), 'dd MMM yyyy', { locale: id })}
                                            </TableCell>
                                            <TableCell className="text-right px-6">
                                                <div className="inline-flex items-center gap-1.5">
                                                    {u.status === 'active' ? (
                                                        <>
                                                            <button
                                                                type="button"
                                                                aria-label={`Nonaktifkan ${u.full_name || u.email}`}
                                                                onClick={() => setStatusTarget({ user: u, nextStatus: 'inactive' })}
                                                                className="h-9 w-9 rounded-xl border border-slate-200 text-amber-600 hover:border-amber-200 hover:bg-amber-50 transition-all inline-flex items-center justify-center"
                                                                title="Nonaktifkan (Alumni)"
                                                            >
                                                                <PauseCircle size={15} aria-hidden="true" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                aria-label={`Ban ${u.full_name || u.email}`}
                                                                onClick={() => setStatusTarget({ user: u, nextStatus: 'banned' })}
                                                                className="h-9 w-9 rounded-xl border border-slate-200 text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-all inline-flex items-center justify-center"
                                                                title="Ban / Bekukan akun"
                                                            >
                                                                <Ban size={15} aria-hidden="true" />
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            aria-label={`Aktifkan kembali ${u.full_name || u.email}`}
                                                            onClick={() => setStatusTarget({ user: u, nextStatus: 'active' })}
                                                            className="h-9 px-2.5 rounded-xl border border-emerald-200 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 text-xs font-bold transition-all inline-flex items-center gap-1"
                                                            title="Aktifkan kembali"
                                                        >
                                                            <RotateCcw size={13} aria-hidden="true" /> Aktifkan
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        aria-label={`Reset password ${u.full_name || u.email}`}
                                                        onClick={() => handleResetPassword(u)}
                                                        disabled={resettingId === u.id}
                                                        className="h-9 w-9 rounded-xl border border-slate-200 text-slate-500 hover:text-brand-600 hover:border-brand-200 hover:bg-brand-50 transition-all inline-flex items-center justify-center"
                                                        title="Buat tautan reset password"
                                                    >
                                                        {resettingId === u.id ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Key size={15} aria-hidden="true" />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        aria-label={`Hapus akun ${u.full_name || u.email}`}
                                                        onClick={() => { setActionError(null); setDeleteTarget(u) }}
                                                        className="h-9 w-9 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-all inline-flex items-center justify-center"
                                                        title="Hapus permanen"
                                                    >
                                                        <Trash2 size={15} aria-hidden="true" />
                                                    </button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={5} className="h-44 text-center">
                                            <div className="flex flex-col items-center justify-center gap-2 text-slate-400">
                                                <User size={36} className="opacity-40" aria-hidden="true" />
                                                <p className="font-semibold text-sm">Tidak ada pengguna ditemukan.</p>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>
                </div>

                {pagination && pagination.totalPages > 1 && (
                    <div className="flex items-center justify-between gap-3 pt-1">
                        <p className="text-xs text-slate-500">
                            Halaman {pagination.page} dari {pagination.totalPages} ({pagination.total} anggota)
                        </p>
                        <div className="flex items-center gap-2">
                            <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-xl">
                                Sebelumnya
                            </Button>
                            <Button type="button" variant="outline" size="sm" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-xl">
                                Berikutnya
                            </Button>
                        </div>
                    </div>
                )}
            </div>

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
                isOpen={!!statusTarget}
                title={
                    statusTarget?.nextStatus === 'banned'
                        ? `Bekukan (Ban) "${statusTarget.user.full_name || statusTarget.user.email}"?`
                        : statusTarget?.nextStatus === 'inactive'
                            ? `Nonaktifkan "${statusTarget.user.full_name || statusTarget.user.email}"?`
                            : `Aktifkan kembali "${statusTarget?.user.full_name || statusTarget?.user.email}"?`
                }
                description={
                    statusTarget?.nextStatus === 'banned'
                        ? 'Sesi login langsung diblokir dan portofolio publik akun ini ikut disembunyikan.'
                        : statusTarget?.nextStatus === 'inactive'
                            ? 'Akun tidak bisa masuk dashboard (cocok untuk alumni), tetapi riwayat karya dan portofolio publik tetap terjaga.'
                            : 'Akun akan kembali memiliki akses penuh seperti anggota aktif.'
                }
                confirmLabel={
                    statusTarget?.nextStatus === 'banned'
                        ? 'Bekukan Akun'
                        : statusTarget?.nextStatus === 'inactive'
                            ? 'Nonaktifkan'
                            : 'Aktifkan'
                }
                tone={statusTarget?.nextStatus === 'banned' ? 'danger' : 'brand'}
                optionalReason={statusTarget?.nextStatus !== 'active'}
                reasonLabel={statusTarget?.nextStatus === 'banned' ? 'Alasan pembekuan' : 'Keterangan (misal: Alumni 2026)'}
                isLoading={isUpdatingStatus}
                onConfirm={confirmStatusChange}
                onClose={() => setStatusTarget(null)}
            />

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
