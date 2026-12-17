import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Source_Serif_4 } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import { Appearance, APPEARANCE_SCRIPT } from "@/components/Appearance";
import { BottomNav, Sidebar, TopBar } from "@/components/Nav";
import { Pwa } from "@/components/Pwa";
import { Reminders } from "@/components/Reminders";
import { INSTALL_CAPTURE_SCRIPT } from "@/lib/pwa";
import { Sync } from "@/components/Sync";

const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", weight: ["400", "500", "600"], subsets: ["latin"] });
const serif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", weight: ["400", "500"], subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MedCycle",
  description:
    "Medicines, prescriptions, the nearest hospital, certificates, and safe medicine take-back for students.",
  applicationName: "MedCycle",
  appleWebApp: { capable: true, title: "MedCycle", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#f6f4ef",
  // Use the whole screen on phones with a notch; the nav bars pad themselves with the safe-area insets.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${serif.variable} ${mono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_CAPTURE_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <a
          href="#main"
          className="sr-only z-[2000] rounded-sm bg-teal-700 px-4 py-3 font-bold text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
        >
          Skip to content
        </a>
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="min-w-0 flex-1">
            <TopBar />
            <main
              id="main"
              tabIndex={-1}
              className="px-4 pb-28 pt-5 focus:outline-none sm:px-6 md:pb-12 md:pt-8 lg:px-10"
            >
              <div className="mx-auto max-w-5xl">{children}</div>
            </main>
          </div>
        </div>
        <BottomNav />
        <Appearance />
        <Reminders />
        <Pwa />
        <Sync />
      </body>
    </html>
  );
}
