# Native FieldHero security foundation

The biometric vault is an integration module, not a runnable mobile app. Install compatible expo-local-authentication and expo-secure-store versions using expo install in the future Expo project. Configure NSFaceIDUsageDescription through the Expo plugin and use a development build on physical devices.

Do not persist plaintext sessions elsewhere. Bind credentials to the current user and workspace, clear on logout, and handle invalidated keys by requiring online sign-in. Require strong biometrics; never collect biometric templates. Local unlocking is not server MFA. Enforce server authorization and bounded offline leases, encrypt local records, and lock on background/inactivity. Test enrollment changes, cancellation, lost devices, account revocation, expiry, tenant isolation and failed synchronization before release.

Outstanding: native app shell, dependency installation, session integration, encrypted database, sync engine, passkeys, MFA, audit logs, monitoring, payment verification, backup restoration, POPIA review, automated tests and independent penetration testing. Do not deploy unverified changes to production.

## Installable preview
This Expo SDK 54 WebView wrapper is not a full native rewrite. From the mobile directory run npm install, npx expo install --fix, npx expo-doctor, then npx expo start. Test on physical devices before distribution. For Android APK: npx eas-cli login; npx eas-cli build:configure; npx eas-cli build --platform android --profile preview. EAS requires an authorized Expo account and signing configuration. For iOS internal distribution use registered devices and Apple signing, or production build and TestFlight. The existing biometric vault is not integrated. WebView passkeys, payment redirects, downloads and offline service workers require platform testing. Store acceptance is not guaranteed for a web wrapper.

## Store build boundary
The store-preview and production EAS profiles use EXPO_PUBLIC_FIELDHERO_STORE_BUILD=1 and the existing consumption-only Play origin. External browser handoff is disabled in these builds, and navigation is restricted to the exact HTTPS origin. The unrestricted preview is for internal development only. iOS is still a WebView prototype, not an App Store-approved native experience; add native document sharing, secure authentication, accessibility and device testing before submission. No Apple credentials, paid build, signing or store submission in this change. Confirm that auth callbacks and all screens work on the restricted origin before any release.
