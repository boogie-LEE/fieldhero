import Link from "next/link";
import {playMode} from "@/lib/play-mode";
import LegalContact from "@/components/LegalContact";

export const metadata={title:"FieldHero | Privacy notice",alternates:{canonical:"/privacy"}};

export default function Page(){
  return <main className="max-w-3xl mx-auto p-5 sm:p-10 space-y-6 [overflow-wrap:anywhere] leading-relaxed">
    <Link href="/" className="text-blue-600 underline">← FieldHero</Link>
    <header className="space-y-3">
      <h1 className="text-3xl font-bold">Privacy notice</h1>
      <p className="text-sm font-semibold">VEYLON (Pty) Ltd · 2026/377501/07 · Draft 4.0 · 21 December 2026</p>
      <p>These draft documents describe VEYLON (Pty) Ltd as the proposed supplier of FieldHero. They do not transfer an existing contract, payment instruction or personal record. Until a change takes effect, use the supplier named on your agreement or receipt. You can still contact FieldHero about your records, payments or account.</p>
      <p className="text-sm">VEYLON’s service and postal addresses, company Information Officer details and VAT status await confirmation. No effective date has been set. The existing FieldHero registration below applies only to the sole proprietorship.</p>
    </header>
    <LegalContact />
    <div className="flex flex-wrap gap-4">
      <a className="underline" href="mailto:fieldherosa@gmail.com?subject=FieldHero%20privacy%20request">Request access, correction, deletion or objection</a>
      <a className="underline" href="mailto:fieldherosa@gmail.com?subject=FieldHero%20security%20incident">Report a suspected security incident</a>
    </div>
    <nav className="space-y-1 print:hidden" aria-label="On this page">
      <h2 className="text-xl font-semibold">On this page</h2>
      <ol className="list-decimal pl-6">
        <li><a className="inline-block underline py-1.5" href="#part-1">Who uses your information</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-2">What we collect and why</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-3">Legal grounds and choices</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-4">Location, messages and employee records</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-5">Assistant and offline work</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-6">Access, providers and countries</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-7">Retention, deletion and security</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-8">Your rights and complaints</a></li>
      </ol>
    </nav>
    <section className="space-y-3 scroll-mt-20" id="part-1">
      <h2 className="text-xl font-semibold">1. Who uses your information</h2>
      <p>For the service described here, VEYLON (Pty) Ltd would be responsible for its own sign-in, subscription, support and security records. When a business decides why to collect customer or employee information, that business is the responsible party. VEYLON would process its workspace records as an operator under written instructions and appropriate security terms.</p>
      <p>For a question about an employer’s job or payroll records, contact that employer. For a FieldHero account, payment or security concern, use the contact on this page. If you are unsure who controls a record, identify the workspace and the type of record so we can route your request.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-2">
      <h2 className="text-xl font-semibold">2. What we collect and why</h2>
      <p>You provide your name, business, email and sign-in details to set up and secure an account. Recovery contact details support identity checks. Authentication events, session and technical logs, usage totals and support messages help diagnose faults, protect accounts and resolve requests. Without the necessary identity and contact information we may be unable to provide access.</p>
      <p>Businesses and their authorised staff supply customer and employee details, service addresses, jobs, schedules, checklists, photos, documents, signatures, stock records, timesheets, leave requests, quotations, invoices and expenses. We process them to deliver the work that business requests. Keep unnecessary health details, identity documents and confidential personal information out of messages and uploads.</p>
      <p>When a subscription is authorised, Paystack handles card entry. FieldHero receives billing contacts and transaction, customer, plan and subscription references, amounts, dates and payment status for access decisions, accounting and disputes. Do not send payment card details to FieldHero.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-3">
      <h2 className="text-xl font-semibold">3. Legal grounds and choices</h2>
      <p>Depending on the purpose, processing may be necessary to perform a contract with you, meet a legal obligation, protect your interests or pursue legitimate interests such as preventing fraud where justified. If we rely on consent, you can refuse or withdraw it for future processing. This does not undo earlier lawful processing. Workspace owners must identify their own lawful grounds and inform affected people, including when information comes from another person.</p>
      <p>Optional location, notification and contact choices can be declined. The corresponding feature may then be unavailable. Service messages do not give permission for advertising. Electronic direct marketing requires a lawful basis under section 69 of POPIA, including the conditions on existing customers. You can opt out without charge.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-4">
      <h2 className="text-xl font-semibold">4. Location, messages and employee records</h2>
      <p>A GPS clock-in or clock-out can record a point and its accuracy. Separate live sharing starts when a linked employee chooses it while clocked in. It updates while the sharing page is visible. Authorised managers see the latest point. The point stops displaying after two minutes without an update. The cleanup task runs every five minutes. Stopping sharing or ending the shift removes the live point. A recorded attendance point is a separate record. Opening Google Maps shares the selected coordinates with Google.</p>
      <p>The employer must explain its purpose, assess necessity and restrict access. Do not track staff secretly or off duty. A location estimate cannot establish attendance on its own. Assignment, time and completion reports need human review before any employment decision.</p>
      <p>Conversation participants can see their messages and attachments. Announcements go to the selected audience. Opening a WhatsApp draft sends the selected number and text to WhatsApp for review. Separately enabled service templates may send opted-in contacts and appointment or invoice references to Meta. Opting out disables FieldHero’s WhatsApp shortcuts.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-5">
      <h2 className="text-xl font-semibold">5. Assistant and offline work</h2>
      <p>The built-in calculators and templates do not send workspace records to Google. The restricted AI pilot uses a fixed fictional example without the user’s text, records or chat history. In separate administrator testing, a fictional prompt and recent fictional context may go to Google Gemini after confirmation. The free service may involve human review and product improvement. Never enter personal, confidential or real business data for AI testing. Saved conversations are private to their author in the workspace and can be deleted while access permits.</p>
      <p>A separately protected offline workspace keeps an encrypted copy and queued changes on the device. The offline access window is at most eight hours and may end sooner. Expiry locks access but does not erase the queue. Sync pending work before removing local storage. Keep downloads, exports, shared links and their recipients under your control.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-6">
      <h2 className="text-xl font-semibold">6. Access, providers and countries</h2>
      <p>Workspace roles and membership limit access. Permitted platform staff can see operational and billing summaries. Disclosures may also go to the customer’s authorised recipients, advisers or authorities where authorised or required by law.</p>
      <p>Supabase provides authentication, database and storage services. The current database region is Paris, France. Vercel hosts the application. Paystack processes payments. Email, SMS and push providers may handle contacts, device subscriptions and delivery data when enabled. Google and Meta receive the data described above only for the relevant functions.</p>
      <p>Processing may take place outside South Africa. For each overseas transfer the responsible party must establish an applicable section 72 ground, such as adequate binding protections, valid consent or qualifying contractual necessity. Hosting location alone does not establish safeguards. Onward destinations and provider terms require review before any new transfer.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-7">
      <h2 className="text-xl font-semibold">7. Retention, deletion and security</h2>
      <p>We keep records while needed for the stated purposes, statutory duties, disputes or lawful business instructions. Review targets are 90 days for routine security logs, 12 months after closure for support files and 24 months after closure for privacy or incident cases. These are review targets, not automatic deletion guarantees. Tax records follow applicable statutory periods and legal holds. When retention ends, delete, de-identify or restrict records as the law requires.</p>
      <p>Ending a subscription does not erase a workspace. Account deletion requires identity and authority checks. Shared invoices or work histories can remain where legally required. Restricted backup copies may persist until replacement or expiry. Reapply deletion decisions before returning a restored copy to users. Use the account deletion link below even if you cannot sign in.</p>
      <p>Safeguards include encrypted transport, role checks, workspace separation and restricted credentials. If there are reasonable grounds to believe an unauthorised person accessed or acquired personal information, the operator must tell the responsible party immediately. The responsible party must notify the Regulator and affected people as soon as reasonably possible, subject to lawful exceptions or delays.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-8">
      <h2 className="text-xl font-semibold">8. Your rights and complaints</h2>
      <p>You may request confirmation and access, ask for correction or deletion, object where permitted or withdraw consent. Describe the record and the action you need. We may verify your identity and authority securely. Do not include passwords, verification codes or full payment details. Report an incident promptly through the same contact.</p>
      <p>You can complain to the Information Regulator of South Africa. Use the complaints link below, email POPIAComplaints@inforegulator.org.za or call 010 023 5200. Its office is at Woodmead North Office Park, 54 Maxwell Drive, Woodmead, Johannesburg, 2191.</p>
    </section>
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">Official resources</h2>
      <ul className="space-y-2">
        <li><a className="underline" href="https://inforegulator.org.za/popia/">Privacy guidance</a></li>
        <li><a className="underline" href="https://inforegulator.org.za/complaints/">Complaints</a></li>
        <li><a className="underline" href="https://www.justice.gov.za/legislation/acts/2013-004.pdf">POPIA</a></li>
      </ul>
    </section>
    <nav className="flex flex-wrap gap-4 text-sm underline" aria-label="Related pages">
      <Link href="/terms">Terms of service</Link>
      <Link href="/paia">PAIA manual for a private body</Link>
      <Link href="/account-deletion">Request account deletion</Link>
      {!playMode && <Link href="/pricing">Pricing</Link>}
    </nav>
  </main>
}
