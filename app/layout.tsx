import type { Metadata } from "next";
import Link from "next/link";
import "leaflet/dist/leaflet.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "./globals.css";
import { Monogramme } from "@/components/Logo";
import { EnteteDroite, Garde } from "@/components/Session";
import BoutonTheme, { SCRIPT_THEME } from "@/components/Theme";

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f5f2" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  colorScheme: "light dark" as const,
};

export const metadata: Metadata = {
  title: "MADRIMMO",
  description: "Recherche et analyse de biens pour marchands de biens en Occitanie",
  applicationName: "MADRIMMO",
  appleWebApp: { capable: true, title: "MADRIMMO", statusBarStyle: "black" },
  formatDetection: { telephone: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_THEME }} />
      </head>
      <body>
        <Garde>
          <header className="barre">
            <Link href="/" className="logo" aria-label="MADRIMMO, tableau de bord">
              <Monogramme largeur={30} />
              <span>MADRIMMO</span>
            </Link>
            <nav>
              <Link href="/"><span className="long">Tableau de bord</span><span className="court">Accueil</span></Link>
              <Link href="/analyse">Analyse</Link>
              <Link href="/marche">Marché</Link>
              <Link href="/projets/mdb"><span className="long">Projets </span>MDB</Link>
              <Link href="/projets/rp"><span className="long">Projets </span>RP</Link>
              <Link href="/importer">Importer</Link>
            </nav>
            <EnteteDroite />
            <BoutonTheme />
          </header>
          <main>{children}</main>
        </Garde>
      </body>
    </html>
  );
}
