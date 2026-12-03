import type { Metadata, Viewport } from "next";
import "./globals.css";
import InstallApp from "@/components/InstallApp";

export const metadata: Metadata = {
  title: "FieldHero — Field Service Management",
  description: "Manage customers, jobs, quotes, invoices and teams.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3382ff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}<InstallApp /></body>
    </html>
  );
}
