// src/config/sidebarMenu.ts
import {
    LayoutDashboard,
    ClipboardList,
    Moon,
    Package,
    BarChart3,
    Building2,
    Shield,
    Bot,
    Wrench,
    UserCheck,
    ClipboardCheck,
    Images,
    Share2,
    CalendarDays,
    Boxes,
    ReceiptText,
    Trophy,
    type LucideIcon,
} from 'lucide-react'
import type { BaseRole, DynamicPermission } from '@/stores/authStore'

export interface SidebarMenuItem {
    id: string
    label: string
    icon: LucideIcon
    href: string
    // Base role filter
    roles?: BaseRole[]
    // Dynamic permission filter
    permissions?: DynamicPermission[]
    // Admin only
    adminOnly?: boolean
}

export interface SidebarMenuGroup {
    id: string
    label: string
    items: SidebarMenuItem[]
}

export const sidebarMenuConfig: SidebarMenuGroup[] = [
    {
        id: 'main',
        label: 'Menu Utama',
        items: [
            {
                id: 'dashboard',
                label: 'Beranda',
                icon: LayoutDashboard,
                href: '/dashboard',
            },
            {
                id: 'tasks',
                label: 'Papan Tugas',
                icon: ClipboardList,
                href: '/dashboard/tasks',
                roles: ['user'],
            },
            {
                id: 'izin',
                label: 'Izin Malam',
                icon: Moon,
                href: '/dashboard/izin',
                roles: ['user'],
            },
            {
                id: 'inventaris',
                label: 'Inventaris Alat',
                icon: Package,
                href: '/dashboard/inventaris',
                roles: ['user'],
            },
            {
                id: 'galeri-karya',
                label: 'Galeri Karya',
                icon: Images,
                href: '/dashboard/karya',
            },
            {
                id: 'leaderboard',
                label: 'Leaderboard',
                icon: Trophy,
                href: '/dashboard/leaderboard',
            },
            {
                id: 'kalender-agenda',
                label: 'Kalender Agenda',
                icon: CalendarDays,
                href: '/dashboard/kalender',
            },
            {
                id: 'asisten-ai',
                label: 'Kang Ahmad AI',
                icon: Bot,
                href: '/dashboard/ai',
            },
        ],
    },
    {
        id: 'special',
        label: 'Modul Khusus',
        items: [
            {
                id: 'publikasi-sosmed',
                label: 'Publikasi Sosmed',
                icon: Share2,
                href: '/dashboard/sosmed',
                permissions: ['staf_sosmed'],
            },
            {
                id: 'approval-izin',
                label: 'Approval Izin',
                icon: Moon,
                href: '/dashboard/approval/izin',
                permissions: ['staf_kantor'],
            },
            {
                id: 'kepegawaian',
                label: 'Kepegawaian & Penilaian',
                icon: BarChart3,
                href: '/dashboard/sdm',
                permissions: ['sdm'],
            },
        ],
    },
    {
        id: 'alat',
        label: 'Manajemen Alat',
        items: [
            {
                id: 'staff-alat-ringkasan',
                label: 'Ringkasan & Kas',
                icon: Wrench,
                href: '/dashboard/admin/staff-alat?tab=dashboard',
                permissions: ['staf_alat'],
            },
            {
                id: 'staff-alat-data',
                label: 'Data & Tarif Alat',
                icon: Boxes,
                href: '/dashboard/admin/staff-alat?tab=alat',
                permissions: ['staf_alat'],
            },
            {
                id: 'staff-alat-sewa',
                label: 'Transaksi Sewa',
                icon: ReceiptText,
                href: '/dashboard/admin/staff-alat?tab=sewa',
                permissions: ['staf_alat'],
            },
            {
                id: 'approval-peminjaman',
                label: 'Approval Peminjaman',
                icon: ClipboardCheck,
                href: '/dashboard/admin/inventaris',
                permissions: ['staf_alat'],
            },
        ],
    },
    {
        id: 'admin',
        label: 'Sistem & SDM',
        items: [
            {
                id: 'registrations',
                label: 'Persetujuan Daftar',
                icon: UserCheck,
                href: '/dashboard/admin/registrations',
                roles: ['admin'],
            },
            {
                id: 'manage-users',
                label: 'Manajemen Akses',
                icon: Shield,
                href: '/dashboard/admin/access',
                roles: ['admin'],
            },
            {
                id: 'monitor-izin',
                label: 'Monitor Izin Global',
                icon: Moon,
                href: '/dashboard/admin/izin',
                adminOnly: true,
            },
        ],
    },
    {
        id: 'master',
        label: 'Data Master',
        items: [
            {
                id: 'master-divisi',
                label: 'Struktur Divisi',
                icon: Building2,
                href: '/dashboard/admin/divisi',
                adminOnly: true,
            },
        ],
    },
]
