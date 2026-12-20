import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { RegisterSW } from "@/components/RegisterSW";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Fournil · Inventaire",
  description: "Inventaire des stocks de boulangerie par photo",
  appleWebApp: { capable: true, title: "Fournil", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${geistSans.variable} antialiased`}>
      <body className="min-h-dvh font-sans">
        <RegisterSW />
        <main className="mx-auto w-full max-w-xl px-4 pt-4 pb-28 lg:max-w-3xl lg:pt-8">{children}</main>
      </body>
    </html>
  );
}
