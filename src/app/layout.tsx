import type { Metadata } from "next";
import { Manrope, Inter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { CompareTrayProvider } from "@/hooks/useCompareTray";
import { LanguageProvider } from "@/hooks/useLanguage";
import { AccountProvider } from "@/hooks/useAccount";
import { AppShell } from "@/components/AppShell";
import { loadRodsSnapshot } from "@/lib/data";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Fisch Field Journal — v2.14.2 (Fischmas 3)",
  description:
    "Roblox Fisch v2.14.2 Field Journal: 285 Wiki-verified rods, Build Lab, Santa's Wish 2-slot planner, rankings, and update log (VI / EN).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const rods = loadRodsSnapshot();
  const directory = rods.map((r) => ({
    rod_id: r.rod_id,
    canonical_name: r.canonical_name,
  }));

  return (
    <html
      lang="vi"
      className={`${manrope.variable} ${inter.variable} ${ibmPlexMono.variable}`}
    >
      <body className="min-h-screen bg-parchment text-ocean-ink antialiased">
        <LanguageProvider>
          <AccountProvider>
            <CompareTrayProvider>
              <AppShell directory={directory}>{children}</AppShell>
            </CompareTrayProvider>
          </AccountProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
