'use client'

import { useId } from 'react'
import { cn } from '@/lib/utils'

export type MascotPose = 'wave' | 'point' | 'celebrate'

interface KangMediMascotProps {
    pose?: MascotPose
    size?: 'sm' | 'md' | 'lg'
    className?: string
}

const SIZE_MAP = {
    sm: 'w-14 h-14',
    md: 'w-20 h-20 sm:w-24 sm:h-24',
    lg: 'w-24 h-24 sm:w-28 sm:h-28',
}

/**
 * Ilustrasi vektor kartun Kang Medi (maskot Santri Media) dengan 3 pose ekspresi.
 * Dipakai pada Tur Spotlight ala myIM3 dan header Panduan Penggunaan.
 */
export function KangMediMascot({
    pose = 'wave',
    size = 'md',
    className,
}: KangMediMascotProps) {
    const uid = useId().replace(/:/g, '')
    const bgId = `km-bg-${uid}`
    const skinId = `km-skin-${uid}`
    const peciId = `km-peci-${uid}`
    const shirtId = `km-shirt-${uid}`
    const glowId = `km-glow-${uid}`

    return (
        <div
            className={cn(
                'relative shrink-0 rounded-full overflow-hidden ring-4 ring-white dark:ring-slate-900 shadow-lg select-none bg-sky-100',
                SIZE_MAP[size],
                className
            )}
            aria-hidden="true"
        >
            <svg
                viewBox="0 0 160 160"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full"
            >
                <defs>
                    <linearGradient id={bgId} x1="18" y1="12" x2="146" y2="152" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#BAE6FD" />
                        <stop offset="52%" stopColor="#E0F2FE" />
                        <stop offset="100%" stopColor="#BBF7D0" />
                    </linearGradient>
                    <radialGradient id={glowId} cx="50%" cy="38%" r="55%">
                        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.85" />
                        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id={skinId} x1="56" y1="48" x2="106" y2="108" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#FCD9B6" />
                        <stop offset="100%" stopColor="#F0B584" />
                    </linearGradient>
                    <linearGradient id={peciId} x1="48" y1="22" x2="112" y2="60" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#334155" />
                        <stop offset="45%" stopColor="#1E293B" />
                        <stop offset="100%" stopColor="#0F172A" />
                    </linearGradient>
                    <linearGradient id={shirtId} x1="42" y1="104" x2="118" y2="160" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#FFFFFF" />
                        <stop offset="100%" stopColor="#E2E8F0" />
                    </linearGradient>
                </defs>

                {/* Latar studio pastel bernuansa warna logo Santri Media */}
                <rect width="160" height="160" fill={`url(#${bgId})`} />
                <circle cx="80" cy="66" r="64" fill={`url(#${glowId})`} />
                <circle cx="26" cy="30" r="10" fill="#0284C7" fillOpacity="0.18" />
                <circle cx="136" cy="34" r="14" fill="#F97316" fillOpacity="0.18" />
                <circle cx="138" cy="128" r="12" fill="#22C55E" fillOpacity="0.2" />

                {/* Aksen kilau saat pose selebrasi */}
                {pose === 'celebrate' && (
                    <g>
                        <path d="M26 42L29 34L32 42L40 45L32 48L29 56L26 48L18 45L26 42Z" fill="#F97316" />
                        <path d="M128 32L130 26L132 32L138 34L132 36L130 42L128 36L122 34L128 32Z" fill="#0284C7" />
                        <circle cx="132" cy="60" r="3.5" fill="#22C55E" />
                    </g>
                )}

                {/* Badan & Baju Koko modern */}
                <path
                    d="M34 162C36 126 52 110 80 110C108 110 124 126 126 162H34Z"
                    fill={`url(#${shirtId})`}
                />
                {/* Lis kerah koko biru khas Santri Media */}
                <path
                    d="M64 111C69 119 74 123 80 123C86 123 91 119 96 111"
                    stroke="#0284C7"
                    strokeWidth="5"
                    strokeLinecap="round"
                />
                <path d="M80 123V144" stroke="#0284C7" strokeWidth="3.5" strokeLinecap="round" />
                <circle cx="80" cy="130" r="1.8" fill="#0EA5E9" />
                <circle cx="80" cy="138" r="1.8" fill="#0EA5E9" />

                {/* Lanyard oranye & badge kamera kecil */}
                <path d="M62 114L76 146M98 114L84 146" stroke="#F97316" strokeWidth="3.5" strokeLinecap="round" />
                <rect x="69" y="141" width="22" height="16" rx="4" fill="#0F172A" />
                <circle cx="80" cy="149" r="4.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.5" />
                <rect x="84" y="143.5" width="4" height="2" rx="1" fill="#F97316" />

                {/* Headphone multimedia melingkar di leher */}
                <path
                    d="M52 113C55 123 64 127 72 126"
                    stroke="#334155"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                />
                <path
                    d="M108 113C105 123 96 127 88 126"
                    stroke="#334155"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                />
                <rect x="49" y="114" width="11" height="16" rx="5.5" transform="rotate(-14 49 114)" fill="#0284C7" />
                <rect x="100" y="111" width="11" height="16" rx="5.5" transform="rotate(14 100 111)" fill="#0284C7" />

                {/* Leher */}
                <rect x="70" y="96" width="20" height="18" rx="9" fill="#E8A977" />

                {/* Telinga */}
                <circle cx="48" cy="77" r="8" fill="#F0B584" />
                <circle cx="112" cy="77" r="8" fill="#F0B584" />
                <circle cx="49" cy="77" r="4" fill="#E09D6B" />
                <circle cx="111" cy="77" r="4" fill="#E09D6B" />

                {/* Kepala / Wajah */}
                <rect x="50" y="46" width="60" height="58" rx="28" fill={`url(#${skinId})`} />

                {/* Rambut sisi bawah peci */}
                <path d="M50 67C50 56 58 50 67 49L53 56C51 60 50 64 50 67Z" fill="#1E293B" />
                <path d="M110 67C110 56 102 50 93 49L107 56C109 60 110 64 110 67Z" fill="#1E293B" />

                {/* Peci hitam khas santri + aksen list emas lembut */}
                <path
                    d="M47 56C47 36 53 26 80 26C107 26 113 36 113 56C103 52 92 50 80 50C68 50 57 52 47 56Z"
                    fill={`url(#${peciId})`}
                />
                <path
                    d="M52 33C64 29 96 29 108 33"
                    stroke="#475569"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeOpacity="0.65"
                />
                <path
                    d="M49 53C60 49 70 48 80 48C90 48 100 49 111 53"
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeOpacity="0.7"
                />

                {/* Alis */}
                <path
                    d={pose === 'point' ? 'M60 66C64 62 70 62 73 65' : 'M60 65C64 62 70 62 73 65'}
                    stroke="#334155"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                />
                <path
                    d={pose === 'point' ? 'M87 64C90 61 96 61 100 64' : 'M87 65C90 62 96 62 100 65'}
                    stroke="#334155"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                />

                {/* Mata ekspresif */}
                {pose === 'celebrate' ? (
                    <g>
                        <path d="M61 75C64 70 70 70 73 75" stroke="#1E293B" strokeWidth="3.2" strokeLinecap="round" />
                        <path d="M87 75C90 70 96 70 99 75" stroke="#1E293B" strokeWidth="3.2" strokeLinecap="round" />
                    </g>
                ) : (
                    <g>
                        <ellipse cx="67" cy="75" rx="4.5" ry="5.5" fill="#1E293B" />
                        <ellipse cx="93" cy="75" rx="4.5" ry="5.5" fill="#1E293B" />
                        <circle cx="68.5" cy="73" r="1.8" fill="#FFFFFF" />
                        <circle cx="94.5" cy="73" r="1.8" fill="#FFFFFF" />
                    </g>
                )}

                {/* Pipi hangat */}
                <ellipse cx="59" cy="84" rx="5.5" ry="3.2" fill="#FB7185" fillOpacity="0.32" />
                <ellipse cx="101" cy="84" rx="5.5" ry="3.2" fill="#FB7185" fillOpacity="0.32" />

                {/* Senyum ramah */}
                {pose === 'celebrate' ? (
                    <path
                        d="M69 87C73 95 87 95 91 87Z"
                        fill="#FFFFFF"
                        stroke="#9A3412"
                        strokeWidth="2.2"
                        strokeLinejoin="round"
                    />
                ) : (
                    <path
                        d="M70 88C74 94 86 94 90 88"
                        stroke="#9A3412"
                        strokeWidth="3"
                        strokeLinecap="round"
                    />
                )}

                {/* Pose tangan kanan */}
                {pose === 'wave' && (
                    <g className="origin-[128px_118px] animate-[bounce_2.4s_ease-in-out_infinite] motion-reduce:animate-none">
                        <path
                            d="M118 128C126 118 130 108 132 95"
                            stroke="#FFFFFF"
                            strokeWidth="13"
                            strokeLinecap="round"
                        />
                        <circle cx="133" cy="88" r="10" fill="#F8C89C" />
                        <path d="M126 83L123 76M131 80L131 73M137 81L139 74M141 85L145 80" stroke="#F8C89C" strokeWidth="4.2" strokeLinecap="round" />
                    </g>
                )}

                {pose === 'point' && (
                    <g>
                        <path
                            d="M116 126C125 117 132 108 138 102"
                            stroke="#FFFFFF"
                            strokeWidth="12"
                            strokeLinecap="round"
                        />
                        <circle cx="138" cy="100" r="8.5" fill="#F8C89C" />
                        <path d="M142 96L151 87" stroke="#F8C89C" strokeWidth="5.5" strokeLinecap="round" />
                        <circle cx="149" cy="82" r="3" fill="#F97316" />
                    </g>
                )}

                {pose === 'celebrate' && (
                    <g>
                        <path
                            d="M116 128C124 119 129 111 133 102"
                            stroke="#FFFFFF"
                            strokeWidth="12"
                            strokeLinecap="round"
                        />
                        <rect x="125" y="92" width="16" height="15" rx="6" fill="#F8C89C" />
                        <path d="M132 93V81" stroke="#F8C89C" strokeWidth="6" strokeLinecap="round" />
                    </g>
                )}
            </svg>
        </div>
    )
}
