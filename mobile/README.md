# Native FieldHero security foundation

The biometric vault is an integration module, not a runnable mobile app. Install compatible expo-local-authentication and expo-secure-store versions using expo install in the future Expo project. Configure NSFaceIDUsageDescription through the Expo plugin and use a development build on physical devices.

Do not persist plaintext sessions elsewhere. Bind credentials to the current user and workspace, clear on logout, and handle invalidated keys by requiring online sign-in. Require strong biometrics; never collect biometric templates. Local unlocking is not server MFA. Enforce server authorization and bounded offline leases, encrypt local records, and lock on background/inactivity. Test enrollment changes, cancellation, lost devices, account revocation, expiry, tenant isolation and failed synchronization before release.

Outstanding: native app shell, dependency installation, session integration, encrypted database, sync engine, passkeys, MFA, audit logs, monitoring, payment verification, backup restoration, POPIA review, automated tests and independent penetration testing. Do not deploy unverified changes to production.
