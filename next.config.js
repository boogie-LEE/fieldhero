/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{source:"/hq/:rest*",headers:[{key:"Cache-Control",value:"private, no-store, max-age=0"},{key:"X-Robots-Tag",value:"noindex, nofollow"}]},{source:"/:path*",headers:[
      ...((process.env.FIELDHERO_HQ_MODE==="1"||process.env.NEXT_PUBLIC_FIELDHERO_PLAY_MODE==="1")?[{key:"X-Robots-Tag",value:"noindex, nofollow"}]:[]),
      {key:"X-Content-Type-Options",value:"nosniff"},
      {key:"X-Frame-Options",value:"DENY"},
      {key:"Referrer-Policy",value:"strict-origin-when-cross-origin"},
      {key:"Permissions-Policy",value:"camera=(self), microphone=(), geolocation=(self), publickey-credentials-get=(self)"}
    ]},{source:"/:path(dashboard|home|jobs|customers|invoices|quotes|finance|reports|settings|security|payments|subscriptions|employees|employee-performance|analytics|schedule|notifications|inventory|admin|signatures|customer-portal|portal-management|timesheets|live-gps|whatsapp-notifications|announcements|messages|checklists|leave|scanner|assistant|support|search|onboarding|data-export|login|signup|auth)/:rest*",headers:[{key:"X-Robots-Tag",value:"noindex, nofollow"}]}];
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**.supabase.co' }
    ]
  }
};
module.exports = nextConfig;
