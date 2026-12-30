import Link from "next/link";
import {playMode} from "@/lib/play-mode";
import LegalContact from "@/components/LegalContact";

export const metadata={title:"FieldHero | Terms of service",alternates:{canonical:"/terms"}};

export default function Page(){
  return <main className="max-w-3xl mx-auto p-5 sm:p-10 space-y-6 [overflow-wrap:anywhere] leading-relaxed">
    <Link href="/" className="text-blue-600 underline">← FieldHero</Link>
    <header className="space-y-3">
      <h1 className="text-3xl font-bold">Terms of service</h1>
      <p className="text-sm font-semibold">VEYLON (Pty) Ltd · 2026/377501/07 · Draft 4.0 · 21 December 2026</p>
      <p>These draft documents describe VEYLON (Pty) Ltd as the proposed supplier of FieldHero. They do not transfer an existing contract, payment instruction or personal record. Until a change takes effect, use the supplier named on your agreement or receipt. You can still contact FieldHero about your records, payments or account.</p>
      <p className="text-sm">VEYLON’s service and postal addresses, company Information Officer details and VAT status await confirmation. No effective date has been set. The existing FieldHero registration below applies only to the sole proprietorship.</p>
    </header>
    <LegalContact />
    <div className="flex flex-wrap gap-4">
      <a className="underline" href="mailto:fieldherosa@gmail.com?subject=FieldHero%20billing%20query">Contact billing support</a>
    </div>
    <nav className="space-y-1 print:hidden" aria-label="On this page">
      <h2 className="text-xl font-semibold">On this page</h2>
      <ol className="list-decimal pl-6">
        <li><a className="inline-block underline py-1.5" href="#part-1">The agreement</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-2">Trial and monthly prices</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-3">Payment and access</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-4">Stop renewal or switch plans</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-5">Refunds, mistakes and consumer rights</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-6">Workspace responsibilities</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-7">Records, privacy and exit</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-8">Service limits and changes</a></li>
        <li><a className="inline-block underline py-1.5" href="#part-9">Suspension, responsibility and disputes</a></li>
      </ol>
    </nav>
    <section className="space-y-3 scroll-mt-20" id="part-1">
      <h2 className="text-xl font-semibold">1. The agreement</h2>
      <p>These terms describe subscriptions for FieldHero, business management software for service businesses. The proposed contracting company is VEYLON (Pty) Ltd, a South African private company registered under 2026/377501/07. The agreement would cover the web service and any enabled applications. Existing customers retain their current agreement until a lawful change takes effect.</p>
      <p>Before ordering, review the supplier, plan, monthly total, billing frequency, renewal date, cancellation route and terms. Correct errors or leave checkout before confirming. Only a person with authority to bind the business may accept these terms and approve recurring charges. Keep a copy of the terms and your confirmation. A staff login alone does not authorise a purchase.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-2">
      <h2 className="text-xl font-semibold">2. Trial and monthly prices</h2>
      <p>A new business workspace has a seven-day trial of available modules for up to 15 staff. No payment card or automatic charge is required for the trial. Continued paid use requires a separate monthly subscription.</p>
      <p>Starter costs R199 for up to 5 employees. Pro costs R499 for up to 15. Enterprise costs R999 and has no plan-imposed employee cap. Prices are in South African rand per business per month. The pricing page lists the features of each plan. Check the total and applicable tax before authorising payment. The business’s own invoice tax settings do not determine subscription tax.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-3">
      <h2 className="text-xl font-semibold">3. Payment and access</h2>
      <p>An authorised owner or administrator selects a plan and approves recurring payment through Paystack. Card details are entered on Paystack’s checkout. An approved recurring subscription renews monthly until stopped. Access requires a matching verified payment or another valid entitlement. A pending or failed transaction does not extend the paid period. If verification is delayed, keep the payment reference and contact support before trying again.</p>
      <p>Subscription expiry restricts operational use. It does not automatically delete records. The recorded end of the paid period determines access, subject to rights under applicable law. The service makes no promise of a further grace period after that date.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-4">
      <h2 className="text-xl font-semibold">4. Stop renewal or switch plans</h2>
      <p>To stop renewal, open Subscriptions, use the Paystack management option and keep the confirmation. If you cannot access it, contact FieldHero promptly with your workspace and payment reference. Ask for cancellation before the next collection. We will investigate and reconcile a pending request with Paystack. A delay in confirmation does not remove any cancellation right you have already exercised.</p>
      <p>After cancellation, access generally continues until the paid period ends. To switch plans, stop the existing renewal, verify the cancellation and wait for the current period to expire before authorising the replacement. Do not start a second subscription while the first is unresolved. Deleting the app, account deletion and stopping renewal are separate actions.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-5">
      <h2 className="text-xl font-semibold">5. Refunds, mistakes and consumer rights</h2>
      <p>Report a duplicate, unauthorised or incorrect charge or a service fault to the support contact below. Include the workspace, date, amount, payment reference and requested remedy. Never send a card number, PIN or login code. We will check the provider record, explain the outcome and confirm the timing and route of any refund. Approved refunds normally use the original payment method where possible.</p>
      <p>Where section 44 of the Electronic Communications and Transactions Act applies, a consumer can cancel an agreement for services within seven days of concluding it without penalty or reason. A qualifying payment must be refunded in full within 30 days of cancellation. Exceptions include services begun with the consumer’s consent during that cooling-off period. This statutory right is separate from the trial.</p>
      <p>The Consumer Protection Act may also provide cancellation, direct marketing and service-quality remedies. Coverage depends on the transaction and customer. Nothing in these terms excludes mandatory rights, including rights to correction, cancellation or refund.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-6">
      <h2 className="text-xl font-semibold">6. Workspace responsibilities</h2>
      <p>The business controls staff roles and must revoke access when no longer needed. Each user must protect credentials and recovery channels. An authorised manager may assist with a time-limited recovery code. Never ask for someone else’s password or verification code, impersonate another person or access another business’s records.</p>
      <p>Use FieldHero only for lawful, authorised work. Do not upload unlawful material, interfere with the service, send unsolicited messages or collect location covertly or off duty. Employers must give appropriate notices, justify data use and check reports with people before making decisions. Location estimates are not conclusive proof of attendance.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-7">
      <h2 className="text-xl font-semibold">7. Records, privacy and exit</h2>
      <p>The business retains its rights in its content. It authorises processing needed to deliver, secure and support the service, carry out lawful instructions and meet legal duties. Both parties must protect confidential records and restrict disclosure to authorised recipients. An appropriate written operator agreement must cover processing on behalf of the business. The privacy notice describes responsibilities and rights.</p>
      <p>Owners can export selected records. Arrange exports before access ends and contact support about records you still need. Protect downloaded copies and sync pending drafts before clearing device storage. An export is not a complete database backup. Closure requests are verified, and legal retention or another person’s rights may limit deletion.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-8">
      <h2 className="text-xl font-semibold">8. Service limits and changes</h2>
      <p>A subscription gives authorised users a limited, non-exclusive right to use the service during valid access. Software rights remain with the relevant owners. Features depend on the plan, device and enabled providers. Offline synchronisation can require conflict resolution. Test software and the Android pilot are for fictional data. Review drafts and calculations before relying on them. Never submit real or confidential data for AI testing.</p>
      <p>The supplier must exercise reasonable care. No uninterrupted availability or guaranteed recovery time is promised. Material changes to terms or prices must be communicated before they apply, with an opportunity to stop renewal. A changed charge requires valid authorisation. Urgent legal or protective measures may take effect sooner where necessary.</p>
    </section>
    <section className="space-y-3 scroll-mt-20" id="part-9">
      <h2 className="text-xl font-semibold">9. Suspension, responsibility and disputes</h2>
      <p>Access may be restricted proportionately for unpaid service, serious misuse or an immediate security risk. Where practicable, the supplier will explain the reason and allow the problem to be corrected. Necessary restrictions must be reviewed once the risk is addressed.</p>
      <p>Each party remains responsible under applicable law for its conduct. These terms do not excuse fraud, gross negligence or liability that cannot lawfully be excluded. South African law governs. Send complaints to the support contact with a short account of the problem and the remedy sought. You may also use an appropriate consumer body, regulator, tribunal or court without losing any mandatory remedy.</p>
    </section>
    <section className="space-y-2">
      <h2 className="text-xl font-semibold">Official resources</h2>
      <ul className="space-y-2">
        <li><a className="underline" href="https://www.gov.za/sites/default/files/32186_467.pdf">Consumer Protection Act</a></li>
        <li><a className="underline" href="https://www.gov.za/sites/default/files/gcis_document/201409/a25-02.pdf">Electronic Communications and Transactions Act</a></li>
      </ul>
    </section>
    <nav className="flex flex-wrap gap-4 text-sm underline" aria-label="Related pages">
      <Link href="/privacy">Privacy notice</Link>
      <Link href="/paia">PAIA manual for a private body</Link>
      <Link href="/account-deletion">Request account deletion</Link>
      {!playMode && <Link href="/pricing">Pricing</Link>}
    </nav>
  </main>
}
