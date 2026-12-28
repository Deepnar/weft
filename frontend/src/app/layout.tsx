import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import { SITE_URL } from "@/lib/site";
import { Providers } from "./providers";

const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Weft: timetables for a whole college", template: "%s | Weft" },
  description: "Weft plans every class, teacher, room and lab of a college together, with no clashes. Free and open source.",
  applicationName: "Weft",
  openGraph: { type: "website", siteName: "Weft" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#0C4A3E" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <Providers>
          <AuthProvider>{children}</AuthProvider>
        </Providers>
      </body>
    </html>
  );
}
