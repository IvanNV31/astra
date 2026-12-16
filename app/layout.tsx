import type { Metadata, Viewport } from "next";
import { Inter, Source_Serif_4 } from "next/font/google";
import "./globals.css";
import "../styles/astra/base.css";
import "../styles/astra/home-detail.css";
import "../styles/astra/calendar.css";
import "../styles/astra/discover.css";
import "../styles/astra/profile.css";
import "../styles/astra/search-bar.css";
import "../styles/astra/desktop-layout.css";
import "../styles/astra/pwa.css";
import "../styles/astra/settings.css";
import "../styles/astra/social.css";
import { DEVICE_PREFERENCES_BOOT } from "@/lib/device-preferences";

// Fuente del sistema con Inter de respaldo y la serif solo para el logotipo.
const SUPABASE_ORIGIN = (() => { try { return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : ""; } catch { return ""; } })();
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const brandSerif = Source_Serif_4({ subsets: ["latin"], variable: "--font-brand", display: "swap" });

export const metadata: Metadata = {
  title: "Astra",
  description: "Tu colección de películas, series y anime.",
  applicationName: "Astra",
  manifest: "/manifest.webmanifest",
  icons: { icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Astra", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf3ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0a20" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" data-theme="light" className={`${inter.variable} ${brandSerif.variable}`} suppressHydrationWarning>
    {/* Idioma, tema de color y accesibilidad del dispositivo antes de pintar, sin destellos. */}
    <head><script dangerouslySetInnerHTML={{ __html: DEVICE_PREFERENCES_BOOT }} />
      {/* Conexiones abiertas de antemano: sesión, catálogo y pósters llegan antes. */}
      {SUPABASE_ORIGIN && <link rel="preconnect" href={SUPABASE_ORIGIN} crossOrigin="anonymous" />}
      <link rel="preconnect" href="https://image.tmdb.org" />
      <link rel="dns-prefetch" href="https://s4.anilist.co" />
    </head>
    <body>{children}</body>
  </html>;
}
