import type { Metadata, Viewport } from "next";
import "./globals.css";
import InstallApp from "@/components/InstallApp";
import WorkspaceBoundary from "@/components/WorkspaceBoundary";

export const metadata: Metadata = {
  metadataBase:new URL("https://fieldhero-pilot-14d.vercel.app"),
  title: "FieldHero Beta",
  description: "Manage customers, schedule field employees, track jobs, create quotations and invoices, and monitor outstanding payments with FieldHero. Built for South African service businesses.",
  applicationName:"FieldHero Beta",
  robots:{index:false,follow:false},
  icons:{icon:"/fieldhero-icon.svg?v=3",apple:{url:"/pwa-icons/180?v=3",sizes:"180x180",type:"image/png"}},

};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3382ff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{process.env.FIELDHERO_HQ_MODE==="1"?children:<><WorkspaceBoundary>{children}</WorkspaceBoundary><InstallApp /></>}</body>
    </html>
  );
}
