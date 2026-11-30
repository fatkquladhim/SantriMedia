import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from '@/providers/AuthProvider'
import { ThemeProvider } from '@/providers/ThemeProvider'

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  applicationName: "Santri Media",
  title: {
    default: "Santri Media",
    template: "%s · Santri Media",
  },
  description:
    "Portal ekosistem digital santri kreatif dan inovatif. Wadah kolaborasi teknologi & multimedia.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Santri Media",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/icons/icon-192.png?v=2",
    apple: "/icons/apple-touch-icon.png",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#0ea5e9" },
    { media: "(prefers-color-scheme: dark)", color: "#082f49" },
  ],
  viewportFit: "cover",
};

const THEME_INIT_SCRIPT = `(function(){try{var t=localStorage.getItem('sm_theme_v1')||'system';var d=t==='dark'||(t==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className={`${plusJakartaSans.variable} font-sans antialiased min-h-screen bg-brand-50 text-slate-800 selection:bg-brand-500 selection:text-white dark:bg-slate-950 dark:text-slate-100`}
      >
        <div className="pointer-events-none fixed inset-0 z-[-1]">
          <div className="absolute inset-0 bg-gradient-to-br from-brand-50 via-brand-100/50 to-slate-100 dark:from-slate-950 dark:via-slate-900 dark:to-brand-950/60"></div>
        </div>
        <ThemeProvider />
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
