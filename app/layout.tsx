import type { Metadata, Viewport } from "next";
import "./globals.css";
import InstallApp from "@/components/InstallApp";

export const metadata: Metadata = {
  metadataBase:new URL("https://fieldhero-drab.vercel.app"),
  title: "FieldHero | Field Service Management Software South Africa",
  description: "Manage customers, schedule field employees, track jobs, create quotations and invoices, and monitor outstanding payments with FieldHero. Built for South African service businesses.",
  applicationName:"FieldHero",
  icons:{icon:"/fieldhero-icon.svg"},
  openGraph:{type:"website",siteName:"FieldHero",locale:"en_ZA",title:"FieldHero | Field Service Management Software",description:"Customers, jobs, scheduling and invoices in one business workspace."},
  twitter:{card:"summary",title:"FieldHero | Field Service Management",description:"Run your service business from one workspace."},
  verification:process.env.GOOGLE_SITE_VERIFICATION?{google:process.env.GOOGLE_SITE_VERIFICATION}:undefined,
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
