import Link from "next/link";
import {playMode} from "@/lib/play-mode";
import LegalContact from "@/components/LegalContact";

export const metadata={title:"FieldHero | PAIA manual (draft)",description:"Access to information and personal information request procedures for FieldHero.",alternates:{canonical:"/paia"},robots:{index:false,follow:true}};

export default function Page(){
  return <main className="max-w-3xl mx-auto p-5 sm:p-10 space-y-6 [overflow-wrap:anywhere] leading-relaxed">
    <Link href="/" className="text-blue-600 underline">← FieldHero</Link>
    <header className="space-y-3">
      <h1 className="text-3xl font-bold">PAIA manual for a private body</h1>
      <p className="text-sm font-semibold">VEYLON (Pty) Ltd · 2026/377501/07 · Draft 4.0 · 21 December 2026</p>
      <p>These draft documents describe VEYLON (Pty) Ltd as the proposed supplier of FieldHero. They do not transfer an existing contract, payment instruction or personal record. Until a change takes effect, use the supplier named on your agreement or receipt. You can still contact FieldHero about your records, payments or account.</p>
      <p className="text-sm">VEYLON’s service and postal addresses, company Information Officer details and VAT status await confirmation. No effective date has been set. The existing FieldHero registration below applies only to the sole proprietorship.</p>
    </header>
    <LegalContact />
    <div className="flex flex-wrap gap-4">
      <a className="underline" href="mailto:fieldherosa@gmail.com?subject=FieldHero%20PAIA%20request">Contact the Information Officer about a PAIA request</a>
    </div>
    <nav className="space-y-1 print:hidden" aria-label="On this page">
      <h2 className="text-xl font-semibold">On this page</h2>
      <ol className="list-decimal pl-6">
        <li><a className="inline-block underline py-1.5" href="#part-1">Scope and where to send a request</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-2">The guide and forms</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-3">Records available without a formal request</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-4">Records held under other laws</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-5">Record categories for requests</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-6">How a request is assessed</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-7">Fees, time and outcome</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-8">If you disagree</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-9">Personal information and safeguards</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-10">Availability and updates</a></li>
      </ol>
    </nav>
    <section className="space-y-3 scroll-mt-20" id="part-1">
      <h2 className="text-xl font-semibold">1. Scope and where to send a request</h2>
      <p>This manual is prepared for VEYLON (Pty) Ltd under section 51 of the Promotion of Access to Information Act 2 of 2000 (PAIA). It describes the company’s corporate records and the FieldHero records it would hold or control. The company’s head or duly authorised Information Officer handles requests for company records. The prior proprietor remains the contact for records still under that proprietor’s control.</p>
      <p>If a request concerns FieldHero, use the contact on this page and identify the period and business involved. Ask for routing assistance if you are unsure which body holds the record. No company appointment or transfer of records is inferred from the earlier Information Officer certificate.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-2">
      <h2 className="text-xl font-semibold">2. The guide and forms</h2>
      <p>The Information Regulator’s section 10 guide explains the right of access, assistance, forms, fees and remedies. It is available in several languages through the PAIA guides link below. You may ask the Regulator or Information Officer for a copy using Form 1. For assistance, call 010 023 5200 or email enquiries@inforegulator.org.za.</p>
      <p>Use the current Form 2 to request access to an existing record. Form 3 provides the outcome and any fees. Form 5 is used for a complaint. Follow the official forms and fee links below.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-3">
      <h2 className="text-xl font-semibold">3. Records available without a formal request</h2>
      <p>The public company and product websites provide published company information, feature descriptions, plan prices, the demonstration, installation instructions, privacy notice, service terms and this manual. These online materials are free to view. No separate section 52 notice is relied upon here. Public access does not extend to private workspace content, security credentials or internal logs.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-4">
      <h2 className="text-xl font-semibold">4. Records held under other laws</h2>
      <p>Corporate and accounting records can include incorporation documents, registers, resolutions and financial statements under the Companies Act 71 of 2008. Tax and transaction records may be kept under the Income Tax Act 58 of 1962 and Tax Administration Act 28 of 2011. Where applicable, employment records include contracts, payment records, hours and leave under the Basic Conditions of Employment Act 75 of 1997.</p>
      <p>Other records may include online transaction and customer communications under the Electronic Communications and Transactions Act 25 of 2002 and Consumer Protection Act 68 of 2008, and access, privacy and incident records under PAIA and the Protection of Personal Information Act 4 of 2013 (POPIA). Access under each law depends on its conditions. A category does not establish that a particular record exists or must be released.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-5">
      <h2 className="text-xl font-semibold">5. Record categories for requests</h2>
      <p>Company governance and operations include statutory filings, director and shareholder records, supplier agreements, service policies, accounts, tax documents and correspondence. Personnel records may include recruitment, contracts, payroll, leave and training.</p>
      <p>Product and administration records include registrations, roles, recovery events, subscription mandates, payment references, disputes, support tickets, feature settings, audit events, security incidents and access requests.</p>
      <p>Workspace records can include business contacts, employees and customers, jobs, schedules, photos, checklists, location points, timesheets, inventory, quotations, signatures, invoices, payments, expenses, reports, announcements, messages and saved drafts. Specify the relevant category, workspace, time range and reference if known.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-6">
      <h2 className="text-xl font-semibold">6. How a request is assessed</h2>
      <p>Send a completed Form 2 to the appropriate head or Information Officer. Identify yourself, the record, the right you wish to exercise or protect and why the record is needed, where required. State your preferred access format, contact details and any assistance needed. Provide proof of identity and representative authority through a secure channel. Do not send passwords or unrelated records.</p>
      <p>We assess whether the record is held or controlled, whether the statutory conditions are met and whether third parties must be consulted. Protected personal information, commercial confidentiality, privilege and safety may justify withholding material. We consider legally required public-interest disclosure and release reasonably separable portions where possible. If a record cannot be located, the required account of the search will be supplied.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-7">
      <h2 className="text-xl font-semibold">7. Fees, time and outcome</h2>
      <p>The Regulator’s private-body schedule lists a request fee of R140 where payable. Exemptions, personal information access rules and prescribed reproduction, search and delivery costs may affect the amount. Where a search exceeds six hours, the prescribed deposit rules may apply. Wait for written fee details before paying. You may challenge a fee or deposit.</p>
      <p>Ordinarily, a decision is due within 30 days of receipt. PAIA permits one extension of up to 30 further days for specified reasons, with notice. Fee and third-party procedures can affect timing. We explain the decision, any refusal, applicable charges and available remedies. Failure to decide within the applicable period can constitute a deemed refusal.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-8">
      <h2 className="text-xl font-semibold">8. If you disagree</h2>
      <p>There is no PAIA internal appeal for a private body. You may complain to the Information Regulator using Form 5, including for a refusal or failure to respond. A complaint is generally due within 180 days. Court relief may also be available. Different time limits and starting dates can apply, so act promptly.</p>
      <p>Use the complaints link below or email PAIAComplaints@inforegulator.org.za. The Regulator’s office is at Woodmead North Office Park, 54 Maxwell Drive, Woodmead, Johannesburg, 2191.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-9">
      <h2 className="text-xl font-semibold">9. Personal information and safeguards</h2>
      <p>Directors, staff and suppliers are associated with identification, governance, contract and payment records. Users, employees, customers and contacts are associated with identity, contact, work, billing, communication and optional location information. The purposes are corporate administration, service delivery, access control, billing, customer assistance, security and compliance.</p>
      <p>Recipients can include authorised workspace members, support personnel, hosting and authentication providers, payment processors, communication services, advisers and authorities where lawful. The database is in Paris, France. Hosting, support, billing, messaging and optional provider services may involve other countries. Review onward transfers and establish a lawful POPIA section 72 ground before any new transfer.</p>
      <p>Controls include role and workspace restrictions, encrypted transport, restricted credentials, encrypted offline storage, audit records and access reviews. See the privacy notice for provider details, retention, access, correction, deletion, objections and security incidents.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-10">
      <h2 className="text-xl font-semibold">10. Availability and updates</h2>
      <p>The head of the private body must keep this manual up to date. The approved manual must be available on the website, at the principal place of business for public inspection during ordinary business hours, on request subject to permitted copying charges, and to the Information Regulator on request. Keep request and outcome records for applicable reporting obligations.</p>
    </section>
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">Official resources</h2>
      <ul className="space-y-2">
        <li><a className="underline" href="https://inforegulator.org.za/paia/">PAIA guide and forms</a></li>
        <li><a className="underline" href="https://inforegulator.org.za/paia-fees-structure-2/">Prescribed fees</a></li>
        <li><a className="underline" href="https://inforegulator.org.za/complaints/">Complaints</a></li>
        <li><a className="underline" href="https://www.justice.gov.za/legislation/acts/2000-002.pdf">PAIA</a></li>
      </ul>
    </section>
    <nav className="flex flex-wrap gap-4 text-sm underline" aria-label="Related pages">
      <Link href="/terms">Terms of service</Link>
      <Link href="/privacy">Privacy notice</Link>
      <Link href="/account-deletion">Request account deletion</Link>
      {!playMode && <Link href="/pricing">Pricing</Link>}
    </nav>
  </main>
}
