# Play Data safety and release review — draft
The supplied Information Officer certificate establishes registration reference 2026-074552, not Play eligibility. Await D-U-N-S provider response; Google may require separate organisation documents and matching legal details. Never submit the certificate as a substitute for a D-U-N-S number.
## Candidate disclosures for Play Console (verify actual signed app)
Account identity/contact and authentication; customer/employee data entered by workspaces; precise location (optional attendance and foreground shift sharing); messages and documents (if features enabled); app activity and diagnostics; billing references (web billing only, verify what Play app actually receives); push token/device identifier if enabled. For each verify actual collection, sharing under Google's definitions, required/optional, purpose, processing and retention. Review SDKs, webview/TWA paths, redirects, offline storage, maps, recovery and notification providers. No real data to free-tier AI. Do not submit answers until network and permission tests, provider review and retention verification are complete.
## Release gates
- Website and Android pilot previous automated checks passed. Website build #363 passed; browser preview screenshots artifact generated (not final signed-app screenshots).
- Distinct Play host and Supabase redirects/CORS, verify no checkout or purchase steering in authenticated states; public privacy and deletion pages accessible.
- Generate private upload key locally, protected release secrets, signed AAB, app signing certificate and asset links; real Android device test.
- Confirm D-U-N-S/Google account, store listing, actual screenshots, content rating, permissions, target API requirement and reviewer access.
- Verify account deletion request AND completion on disposable account; retention and workspace ownership exceptions explained. No false deletion or data safety claims.
Sources: https://support.google.com/googleplay/android-developer/answer/10788890 ; https://support.google.com/googleplay/android-developer/answer/13327111 ; https://support.google.com/googleplay/android-developer/answer/10144311 .
