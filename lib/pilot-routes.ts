// One list for both the edge guard and navigation. Keep all real provisioning,
// account recovery, checkout, provider APIs and administration out of the pilot.
export const pilotPages = new Set([
  "/dashboard", "/home", "/customers", "/jobs", "/schedule", "/search",
  "/employees", "/employee-performance", "/timesheets", "/leave", "/checklists",
  "/quotes", "/signatures", "/invoices", "/reports", "/finance", "/analytics",
  "/inventory", "/scanner", "/settings", "/onboarding", "/data-export",
  "/announcements", "/notifications", "/assistant", "/payments", "/subscriptions",
]);

export const pilotAssets = new Set([
  "/customer-import-template.csv", "/offline.html", "/offline-notebook.js",
  "/offline-workspace.html", "/offline-workspace.js", "/offline-stock.js",
  "/pilot-copy.json", "/offline-assistant.html", "/offline-assistant.js",
  "/manifest.webmanifest", "/sw.js", "/pwa-icons/180", "/pwa-icons/192",
  "/pwa-icons/512", "/pwa-icons/1024", "/pwa-icons/maskable",
]);

export function pilotPath(path:string) {
  return pilotPages.has(path) || pilotAssets.has(path) ||
    path==="/login" || path==="/pilot-pass" || path==="/api/offline";
}
