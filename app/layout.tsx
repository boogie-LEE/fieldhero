import type { Metadata, Viewport } from "next";
import "./globals.css";
import InstallApp from "@/components/InstallApp";
import WorkspaceBoundary from "@/components/WorkspaceBoundary";

const hq=process.env.FIELDHERO_HQ_MODE==="1";
export const metadata: Metadata = hq ? {title:"VEYLON HQ | Private company management",description:"Private founder administration",applicationName:"VEYLON HQ",robots:{index:false,follow:false},icons:{icon:"/veylon-mark.svg"}} : {
  metadataBase:new URL("https://fieldhero-drab.vercel.app"),
  title: "FieldHero | Field Service Management Software South Africa",
  description: "Manage customers, schedule field employees, track jobs, create quotations and invoices, and monitor outstanding payments with FieldHero. Built for South African service businesses.",
  applicationName:"FieldHero",
  robots: (process.env.FIELDHERO_HQ_MODE==="1"||process.env.NEXT_PUBLIC_FIELDHERO_PLAY_MODE==="1") ? {index:false,follow:false} : {index:true,follow:true},
  icons:{icon:"/fieldhero-icon.svg?v=3",apple:{url:"/pwa-icons/180?v=3",sizes:"180x180",type:"image/png"}},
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
      <body>{process.env.FIELDHERO_HQ_MODE==="1"?children:<><WorkspaceBoundary>{children}</WorkspaceBoundary><InstallApp /></>}</body>
    </html>
  );
}
