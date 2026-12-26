'use client'

import { Suspense } from 'react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuthStore } from '@/stores/authStore'
import { TabNav, type TabItem } from '@/components/ui/TabNav'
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

const SUMMARY_TABS: TabItem<TabKey>[] = [
    { id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'profil', label: 'Profil & Kas', icon: User },
]

const CATALOG_TABS: TabItem<TabKey>[] = [
    { id: 'alat', label: 'Data Alat', icon: Boxes },
    { id: 'tarif', label: 'Tarif Harga', icon: Tag },
]

function StaffAlatContent() {
    const { user, hasAnyPermission } = useAuthStore()
    const router = useRouter()
    const searchParams = useSearchParams()
    const rawTab = searchParams.get('tab') as TabKey | null
    const tab: TabKey = rawTab && VALID_TABS.includes(rawTab) ? rawTab : 'dashboard'

    const switchTab = (next: TabKey) => {
        router.replace(`/dashboard/admin/staff-alat?tab=${next}`, { scroll: false })
    }

    const allowed = hasAnyPermission('staf_alat')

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
                <Link href="/dashboard" className="inline-flex min-h-[44px] sm:min-h-0 items-center justify-center rounded-xl px-8 bg-slate-800 text-white">
                    Kembali ke Dashboard
                </Link>
            </div>
        )
    }

    const sectionMeta = tab === 'alat' || tab === 'tarif'
        ? {
            title: 'Data & Tarif Alat',
            desc: 'Satu pusat pengelolaan inventaris alat multimedia beserta standar tarif sewanya.',
            tabs: CATALOG_TABS,
        }
        : tab === 'sewa'
            ? {
                title: 'Transaksi Sewa',
                desc: 'Pencatatan penyewaan alat, pembayaran, dan status pengembalian.',
                tabs: [{ id: 'sewa' as TabKey, label: 'Transaksi Sewa', icon: ClipboardList }],
            }
            : {
                title: 'Ringkasan & Kas Alat',
                desc: 'Statistik ketersediaan inventaris, profil pengelola, dan ledger kas alat.',
                tabs: SUMMARY_TABS,
            }

    return (
        <div className="space-y-4 sm:space-y-6 pb-8">
            <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">{sectionMeta.title}</h1>
                <p className="text-slate-500 text-xs sm:text-sm mt-0.5">{sectionMeta.desc}</p>
            </div>

            {sectionMeta.tabs.length > 1 && (
                <TabNav
                    tabs={sectionMeta.tabs}
                    activeTab={tab}
                    onChange={switchTab}
                    ariaLabel={sectionMeta.title}
                />
            )}

            {tab === 'dashboard' && <DashboardTab onNavigate={(t) => switchTab(t)} />}
            {tab === 'alat' && <DataAlatTab />}
            {tab === 'sewa' && <SewaTab />}
            {tab === 'tarif' && <TarifTab />}
            {tab === 'profil' && <ProfilKasTab />}
        </div>
    )
}

export default function StaffAlatPage() {
    return (
        <Suspense fallback={<TabSkeleton />}>
            <StaffAlatContent />
        </Suspense>
    )
}
