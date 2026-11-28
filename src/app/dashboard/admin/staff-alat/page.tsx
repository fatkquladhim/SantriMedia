'use client'

import { Suspense } from 'react'
import { useUrlTab } from '@/hooks/useUrlTab'
import Loading from './loading'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import DashboardTab from '@/features/staff-alat/components/DashboardTab'
const DataAlatTab = dynamic(() => import('@/features/staff-alat/components/DataAlatTab'))
const SewaTab = dynamic(() => import('@/features/staff-alat/components/SewaTab'))
const TarifTab = dynamic(() => import('@/features/staff-alat/components/TarifTab'))
const ProfilKasTab = dynamic(() => import('@/features/staff-alat/components/ProfilKasTab'))
import { LayoutDashboard, Boxes, ClipboardList, Tag, User, X, Wrench } from 'lucide-react'

type TabKey = 'dashboard' | 'alat' | 'sewa' | 'tarif' | 'profil'

const TABS: { key: TabKey; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'alat', label: 'Data Alat', icon: Boxes },
    { key: 'sewa', label: 'Transaksi Sewa', icon: ClipboardList },
    { key: 'tarif', label: 'Tarif Harga', icon: Tag },
    { key: 'profil', label: 'Profil & Kas', icon: User },
]

export default function StaffAlatPage() {
    return <Suspense fallback={<Loading />}><StaffAlatContent /></Suspense>
}

function StaffAlatContent() {
    const { user, hasAnyPermission } = useAuthStore()
    const [tab, switchTab] = useUrlTab(TABS.map(item => item.key), 'dashboard')
    const allowed = hasAnyPermission('staf_alat')

    // Store belum ter-hydrasi saat render pertama: tanpa gerbang ini staf/ admin
    // yang berhak justru melihat "Akses Ditolak" sedetik sebelum kontennya muncul.
    if (!user) {
        return (
            <div className="space-y-6" aria-busy="true">
                <div className="h-28 rounded-3xl bg-slate-100 animate-pulse"></div>
                <div className="h-64 rounded-3xl bg-slate-100 animate-pulse"></div>
            </div>
        )
    }

    if (!allowed) {
        return (
            <div className="flex flex-col items-center justify-center h-[70vh] text-center space-y-4">
                <div className="w-20 h-20 bg-rose-50 text-rose-500 rounded-3xl flex items-center justify-center border border-rose-100 shadow-inner">
                    <X size={40} />
                </div>
                <h2 className="text-2xl font-black text-slate-800">Akses Ditolak</h2>
                <p className="text-slate-500 max-w-sm">Mohon maaf, halaman ini hanya dapat diakses oleh Staf Alat (Mediatech) atau Admin.</p>
                <Link scroll={false} href="/dashboard" prefetch={true} className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center rounded-xl px-8 bg-slate-800 text-white">
                    Kembali ke Dashboard
                </Link>
            </div>
        )
    }

    return (
        <div className="space-y-8 pb-20">
            <div className="flex items-center gap-5">
                <div className="w-16 h-16 rounded-2xl bg-slate-900 flex items-center justify-center text-white shadow-xl border border-white/10">
                    <Wrench size={32} />
                </div>
                <div>
                    <h1 className="text-3xl font-black tracking-tight text-slate-900 uppercase leading-none">Staff Alat</h1>
                    <p className="text-slate-500 font-medium mt-1">Modul Pengelolaan Inventaris, Penyewaan, Tarif & Kas Mediatech.</p>
                </div>
            </div>

            <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-4" role="tablist" aria-label="Menu Staff Alat">
                {TABS.map(({ key, label, icon: Icon }) => (
                    <button
                        key={key}
                        type="button"
                        role="tab"
                        aria-selected={tab === key}
                        onClick={() => switchTab(key)}
                        aria-pressed={tab === key}
                        className={`inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                            tab === key
                                ? 'bg-slate-900 text-white shadow-lg'
                                : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 hover:text-slate-800'
                        }`}
                    >
                        <Icon size={15} />
                        {label}
                    </button>
                ))}
            </div>

            {tab === 'dashboard' && (
                <DashboardTab onNavigate={(t) => switchTab(t)} />
            )}
            {tab === 'alat' && (
                <DataAlatTab />
            )}
            {tab === 'sewa' && (
                <SewaTab />
            )}
            {tab === 'tarif' && (
                <TarifTab />
            )}
            {tab === 'profil' && (
                <ProfilKasTab />
            )}
        </div>
    )
}
