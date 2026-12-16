# Internal owner testing entitlement

This is a private, explicitly granted user/workspace entitlement. It requires current owner membership and platform operator membership. It grants Enterprise access only for the authenticated account in the entitled workspace; it is not a paid subscription or an extension of the customer's trial. Other members and workspaces use normal billing. No provider, ledger or subscription row is altered. Checkout reservation rejects an entitled owner. Removing the private entitlement or owner/operator membership revokes testing access. Never grant it to unverified emails or via a client API.

Grant through an authorized database operator after verifying the user UUID, workspace membership, confirmed email, no pending checkout or paid provider link. Do not put real account IDs or addresses in source. The schema migration does not grant access by itself.

This enables plan-gated owner UI/RPC use, not an exemption from authorization or an external integration activation. Anonymous customer portal access, employees, background WhatsApp delivery, offline synchronization and payment paths must be tested under separate appropriate fixtures or a staging workspace. Never send real customer data to external test providers.

Current limits: no production charges or destructive tests, separate physical-device validation and real provider readiness checks remain required.
