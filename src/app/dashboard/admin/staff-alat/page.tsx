'use client'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useAuthStore } from '@/stores/authStore'
import { TabNav, useUrlTab, type TabItem } from '@/components/ui/TabNav'
import { LayoutDashboard, Boxes, ClipboardList, Tag, User, X } from 'lucide-react'

const TabSkeleton = () => (
    <div className="space-y-4" aria-busy="true">
        <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
        <div className="h-64 rounded-2xl bg-slate-100 animate-pulse" />
    </div>
)

const DashboardTab = dynamic(() => import('@/features/staff-alat/components/DashboardTab'), { ssr: false, loading: TabSkeleton })
const DataAlatTab = dynamic(() => import('@/features/staff-alat/components/DataAlatTab'), { ssr: false, loading: TabSkeleton })
const SewaTab = dynamic(() => import('@/features/staff-alat/components/SewaTab'), { ssr: false, loading: TabSkeleton })
const TarifTab = dynamic(() => import('@/features/staff-alat/components/TarifTab'), { ssr: false, loading: TabSkeleton })
const ProfilKasTab = dynamic(() => import('@/features/staff-alat/components/ProfilKasTab'), { ssr: false, loading: TabSkeleton })

type TabKey = 'dashboard' | 'alat' | 'sewa' | 'tarif' | 'profil'
const VALID_TABS: readonly TabKey[] = ['dashboard', 'alat', 'sewa', 'tarif', 'profil']

const TABS: TabItem<TabKey>[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'alat', label: 'Data Alat', icon: Boxes },
    { id: 'sewa', label: 'Transaksi Sewa', icon: ClipboardList },
    { id: 'tarif', label: 'Tarif Harga', icon: Tag },
    { id: 'profil', label: 'Profil & Kas', icon: User },
]

export default function StaffAlatPage() {
    const { user, hasAnyPermission } = useAuthStore()
    const [tab, switchTab] = useUrlTab<TabKey>(VALID_TABS, 'dashboard')

    const allowed = hasAnyPermission('staf_alat')

    // Store belum ter-hydrasi saat render pertama: tanpa gerbang ini staf/admin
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
                <Link href="/dashboard" prefetch={true} className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center rounded-xl px-8 bg-slate-800 text-white">
                    Kembali ke Dashboard
                </Link>
            </div>
        )
    }

    return (
        <div className="space-y-4 sm:space-y-6 pb-24 sm:pb-16">
            <div className="hidden lg:block">
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">Staff Alat</h1>
                <p className="text-slate-500 text-sm mt-0.5">Pengelolaan inventaris, penyewaan, tarif, dan kas Mediatech.</p>
            </div>

            <TabNav
                tabs={TABS}
                activeTab={tab}
                onChange={switchTab}
                ariaLabel="Menu Staff Alat"
            />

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
