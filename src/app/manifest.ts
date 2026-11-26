import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'Santri Media',
        short_name: 'Santri Media',
        description: 'Portal ekosistem digital santri kreatif dan inovatif. Wadah kolaborasi teknologi & multimedia.',
        start_url: '/dashboard',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f0f9ff',
        theme_color: '#0ea5e9',
        lang: 'id',
        icons: [
            {
                src: '/icons/icon-192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icons/icon-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any',
            },
            {
                src: '/icons/icon-maskable-512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable',
            },
        ],
        shortcuts: [
            {
                name: 'Papan Tugas',
                short_name: 'Tugas',
                url: '/dashboard/tasks',
                icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
                name: 'Izin Malam',
                short_name: 'Izin',
                url: '/dashboard/izin',
                icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
                name: 'Inventaris Alat',
                short_name: 'Alat',
                url: '/dashboard/inventaris',
                icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
            },
        ],
    }
}
