// Kerangka halaman auth "framed card" + panel hero sky dengan divider awan organik.

import Image from 'next/image'

export function AuthShell({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex min-h-[100dvh] w-full items-center justify-center bg-gradient-to-br from-brand-50 via-brand-100/50 to-slate-100 p-3 font-sans text-slate-800 antialiased selection:bg-brand-500 selection:text-white sm:p-6 lg:p-8">
            <main className="relative my-auto flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-brand-100/80 bg-white shadow-xl shadow-brand-950/10 sm:rounded-3xl lg:max-w-5xl lg:flex-row lg:rounded-[2.5rem] lg:shadow-2xl">
                {children}
            </main>
        </div>
    )
}

function CloudWaveDivider() {
    return (
        <div className="pointer-events-none absolute inset-y-0 -right-0.5 z-10 hidden w-[132px] lg:block">
            <svg className="h-full w-full" fill="none" viewBox="0 0 140 720" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,0 C40,65 60,120 32,200 C5,280 48,350 30,430 C15,510 58,600 24,680 C12,705 5,715 0,720 L140,720 L140,0 Z" className="fill-sky-300/35 dark:fill-sky-400/20" />
                <path d="M20,0 C60,75 80,140 52,220 C25,300 68,370 50,450 C32,530 75,620 42,695 C28,712 12,718 0,720 L140,720 L140,0 Z" className="fill-sky-200/55 dark:fill-slate-800/45" />
                <path d="M45,0 C85,85 102,155 78,240 C52,325 94,390 74,470 C56,550 96,635 65,720 L140,720 L140,0 Z" className="fill-sky-50/85 dark:fill-slate-800/80" />
                <path d="M70,0 C110,80 130,150 102,235 C76,320 120,395 98,480 C80,565 120,645 88,720 L140,720 L140,0 Z" className="fill-white dark:fill-slate-900" />
            </svg>
        </div>
    )
}

function WaveBottomDivider() {
    return (
        <div className="pointer-events-none absolute -bottom-px left-0 right-0 z-10 block lg:hidden">
            <svg className="h-5 w-full sm:h-12" fill="none" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0,20 C100,40 180,0 260,25 C320,42 360,15 400,25 L400,40 L0,40 Z" className="fill-sky-200/40 dark:fill-slate-800/40" />
                <path d="M0,25 C90,42 160,10 240,30 C310,45 370,18 400,32 L400,40 L0,40 Z" className="fill-sky-50/70 dark:fill-slate-800/75" />
                <path d="M0,32 C80,45 150,22 230,35 C300,46 360,26 400,35 L400,40 L0,40 Z" className="fill-white dark:fill-slate-900" />
            </svg>
        </div>
    )
}

export function BrandHero({
    eyebrow,
    children,
    footer,
    className = '',
}: {
    eyebrow?: string
    children: React.ReactNode
    footer?: React.ReactNode
    className?: string
}) {
    return (
        <section
            className={`relative z-0 hidden w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-brand-500 p-12 text-white lg:flex lg:min-h-[620px] lg:w-[52%] ${className}`}
        >
            <div className="pointer-events-none absolute -left-20 -top-20 h-80 w-80 rounded-full bg-brand-200/20 blur-3xl" />
            <div className="pointer-events-none absolute -left-10 bottom-10 h-64 w-64 rounded-full bg-brand-800/25 blur-2xl" />

            <div className="relative z-10 pt-2 text-center lg:pt-0 lg:text-left">
                {eyebrow && (
                    <span className="text-xs font-bold uppercase tracking-widest text-white drop-shadow-sm sm:text-sm">
                        {eyebrow}
                    </span>
                )}
            </div>

            {children}

            {footer && (
                <div className="relative z-10 hidden items-center justify-start gap-3 border-t border-white/30 pt-4 text-left text-[11px] font-bold uppercase tracking-wider text-white drop-shadow-sm lg:flex">
                    {footer}
                </div>
            )}

            <CloudWaveDivider />
            <WaveBottomDivider />
        </section>
    )
}

export function BrandShowcase({
    id,
    title,
    tagline,
    pills,
    className = '',
}: {
    id?: string
    title: string
    tagline?: string
    pills?: string[]
    className?: string
}) {
    return (
        <div
            id={id}
            className={`relative z-10 mx-auto my-auto flex w-full max-w-md animate-fade-in-up flex-col items-center py-1 text-center sm:py-6 lg:pr-16 ${className}`}
        >
            <div className="relative mb-4">
                <div className="absolute -inset-3 rounded-full bg-gradient-to-r from-brand-200/40 via-white/30 to-brand-400/30 opacity-70 blur-xl" />
                <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-white/60 bg-white/95 p-3 shadow-lg shadow-brand-950/20 ring-4 ring-white/20 sm:h-28 sm:w-28">
                    <Image
                        src="/logo.png"
                        alt="Logo Santri Media"
                        fill
                        sizes="(min-width: 640px) 112px, 80px"
                        className="object-contain drop-shadow-sm"
                        priority
                    />
                </div>
            </div>

            <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white drop-shadow-sm sm:text-4xl">
                {title}
            </h1>

            {tagline && (
                <p className="mx-auto mt-2 max-w-sm text-center text-xs font-medium leading-relaxed text-white/95 drop-shadow-sm sm:mt-3 sm:text-sm">
                    {tagline}
                </p>
            )}

            {pills && (
                <div className="mt-4 flex max-w-md flex-wrap items-center justify-center gap-2 sm:mt-6">
                    {pills.map((pill) => (
                        <span key={pill} className="brand-pill">
                            {pill}
                        </span>
                    ))}
                </div>
            )}
        </div>
    )
}

export function FormPanel({ children }: { children: React.ReactNode }) {
    return (
        <section className="relative z-10 flex w-full flex-1 flex-col justify-center bg-white p-5 sm:p-8 lg:w-[48%] lg:p-12">
            <div className="mx-auto w-full max-w-md">
                <div className="mb-4 flex items-center justify-center gap-2.5 lg:hidden">
                    <div className="relative h-8 w-8 shrink-0 overflow-hidden rounded-full border border-brand-100 bg-brand-50/60 p-1">
                        <Image
                            src="/logo.png"
                            alt="Logo Santri Media"
                            fill
                            sizes="32px"
                            className="object-contain"
                            priority
                        />
                    </div>
                    <span className="text-base font-extrabold tracking-tight text-slate-900">
                        Santri Media
                    </span>
                </div>
                {children}
            </div>
        </section>
    )
}

export function FormDivider({ label }: { label: string }) {
    return (
        <div className="relative my-3.5 sm:my-5">
            <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 font-medium lowercase text-slate-400">{label}</span>
            </div>
        </div>
    )
}
