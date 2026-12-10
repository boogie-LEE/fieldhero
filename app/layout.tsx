import type { Metadata, Viewport } from "next";
import "./globals.css";
import InstallApp from "@/components/InstallApp";
import WorkspaceBoundary from "@/components/WorkspaceBoundary";

export const metadata: Metadata = {
  metadataBase:new URL("https://fieldhero-drab.vercel.app"),
  title: "FieldHero | Field Service Management Software South Africa",
  description: "Manage customers, schedule field employees, track jobs, create quotations and invoices, and monitor outstanding payments with FieldHero. Built for South African service businesses.",
  applicationName:"FieldHero",
  icons:{icon:"/fieldhero-icon.svg?v=2",apple:{url:"/pwa-icons/180?v=2",sizes:"180x180",type:"image/png"}},
  openGraph:{type:"website",siteName:"FieldHero",locale:"en_ZA",title:"FieldHero | Field Service Management Software",description:"Customers, jobs, scheduling and invoices in one business workspace.",images:[{url:"/social-preview",width:1200,height:630,alt:"FieldHero — run your service business from one workspace"}]},
  twitter:{card:"summary_large_image",title:"FieldHero | Field Service Management",description:"Run your service business from one workspace.",images:["/social-preview"]},
  verification:{google:process.env.GOOGLE_SITE_VERIFICATION||"ALEHwikItMGKXbZcTHW6zA3upCH7SEDXr-mv6ULa6GA"},
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#3382ff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body><WorkspaceBoundary>{children}</WorkspaceBoundary><InstallApp /></body>
    </html>
  );
}
