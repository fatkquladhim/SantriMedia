import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AuthProvider } from '@/providers/AuthProvider'

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  applicationName: "Santri Media",
  title: {
    default: "Santri Media - Portal Ekosistem & Literasi Digital",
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
    apple: "/icons/apple-touch-icon.png",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#0ea5e9",
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body
        className={`${plusJakartaSans.variable} font-sans antialiased min-h-screen bg-brand-50 text-slate-800 selection:bg-brand-500 selection:text-white dark:bg-brand-950 dark:text-slate-100`}
      >
        <div className="pointer-events-none fixed inset-0 z-[-1]">
          <div className="absolute inset-0 bg-gradient-to-br from-brand-50 via-brand-100/50 to-slate-100 dark:from-brand-950 dark:via-brand-900 dark:to-brand-950"></div>
        </div>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
