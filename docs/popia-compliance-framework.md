# FieldHero POPIA operating framework — version 1, 8 December 2026
Owner: Augustin Sthembisile Phiri, registered Information Officer, ref 2026-074552. Procedures prepared for adoption; technical evidence and approvals are tracked separately. Store actual requests, incidents, provider contracts, IDs, certificate and training attendance in restricted storage, not this public repository.

## Eight conditions
| Condition | FieldHero control | Evidence or next action |
|---|---|---|
| Accountability | Officer owns review and request process; business customers determine lawful workspace use | Certificate supplied; approve framework |
| Processing limitation | Minimum necessary account/operational data, role checks, optional GPS | Confirm legal basis for each purpose; no unnecessary special data |
| Purpose specification | Privacy notice, record-specific retention | Owner approved internal review targets 8 December 2026; test retention implementation and document statutory exceptions |
| Further processing limitation | No unrelated reuse; fictional-only free-tier AI | Review new features before activation |
| Information quality | Verified user and authorised correction | Document correction and notification procedure |
| Openness | Privacy notice, PAIA draft, officer contact | Approve complete section 18 notices, staff notices and PAIA manual |
| Security safeguards | Tenant isolation, access control, limited live GPS, incident response | Test recovery, revocation, access and backups |
| Data subject participation | Email request links, deletion request page | Test request handling and permanent deletion end-to-end |

## Processing inventory / preliminary impact assessment
| Processing | Role and purpose | Principal risk | Control / action |
|---|---|---|---|
| Authentication, account, recovery | Responsible party, account access and protection | Credential abuse | Verified identity, least privilege; validate session expiry, MFA and recovery |
| Customer, employee, jobs, quotes, invoices | Operator for customer business | Cross-tenant disclosure | Tenant RLS, role permissions; section 21 agreement and tests |
| Attendance and live GPS | Operator, work attendance and optional shift sharing | Intrusive monitoring | Foreground opt-in; stale after 2 min, cleanup every 5 min, stop removes point; assess employer lawful basis and proportionality; attendance records separate |
| Billing | Responsible party, service payment | Financial disclosure or false activation | Paystack hosted card entry, verified events, service-only settlement; actual provider test pending |
| Support, chat, exports, offline records | Mixed by purpose | Data copied beyond access boundary | Verify authority, limit exports, encryption/passphrase and access review; retention review |
| Notification and optional WhatsApp | Operator or responsible party depending purpose | Unwanted disclosure or marketing | Consent where required, minimum template data, delivery disabled until approved |
| AI drafting | Restricted fictional examples only | Provider reuse of personal information | Never send real data to free tier; separate approval for any production AI |
| Hosting, auth and messaging providers | Service providers | Cross-border and retention risk | Identify actual regions and subprocessors, written safeguards, section 72 grounds; not yet approved |

High risk residuals: employee tracking, deletion across shared records and backups, provider transfers. No commercial rollout of these processing activities without documented assessment, appropriate safeguards and owner approval. Reassess before material changes and at least annually. This is a preliminary PIIA, not a completed independent assessment.

## Request handling
Monitor business email on business days. Classify PAIA access, POPIA access/correction/deletion/objection, account deletion, complaint or ordinary support. Assign private case ID, record date, verify authority proportionately through secure means, acknowledge receipt (internal target two business days), track applicable statutory time limits and prescribed forms. PAIA ordinary decision deadline 30 days, lawful extensions only. Do not apply PAIA time limit indiscriminately to POPIA requests. Route customer workspace data to the responsible business; assist promptly. No disclosure to unverified parties; document grounds, decision, remedies and closure. Reconcile PAIA register at year end. Verify email links and rehearse with fictional requests before launch.

## Incident response
Notify Information Officer immediately; isolate affected access, preserve evidence, identify scope, avoid unnecessary data copies. On reasonable grounds of unauthorised acquisition/access: as operator notify responsible party immediately; as responsible party notify Regulator and affected people as soon as reasonably possible, subject to lawful exceptions. Do not wait for complete investigation or use low risk as a reason to skip notification. Report via eServices, include what happened, affected categories, mitigation, protective actions and unauthorised recipient if known; update later as facts emerge. Record detection, decision, notification times, reasons for delay, reference and remediation. Rehearse a fictional incident; do not submit fictitious notifications.

## Operational cadence (proposed internal controls)
Business days: review requests and incidents. Monthly: reconcile private case register, revoke obsolete access, review provider/backup and retention exceptions. Quarterly: test restore, tenant isolation, deletion on disposable accounts, security controls and staff awareness. Annually: review PAIA manual and PIIA; reconcile annual report after year end; check official assessment notices. Track owner, due date, actual evidence, status and sign-off. No invented test outcomes or completed training. Sources: https://inforegulator.org.za/portal-posts/ ; https://inforegulator.org.za/2025/08/19/fact-sheet-handling-of-security-compromises/ ; https://inforegulator.org.za/paia-annual-report/.
