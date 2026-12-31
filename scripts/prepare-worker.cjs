// Run only in the build checkout. A unique worker lets already-open tabs
// detect app-only fixes even when the offline pages themselves have not changed.
const fs = require("node:fs");

function stampWorker(source, release) {
  if (!/^[a-zA-Z0-9_-]{7,80}$/.test(release)) throw Error("Missing or invalid app release ID");
  const key = /^const CACHE="fieldhero-offline-[a-zA-Z0-9_-]+";/;
  if (!key.test(source)) throw Error("App worker cache key missing");
  const suffix = source.match(key)[0].endsWith('-pilot";') ? "-pilot" : "";
  return source.replace(key, 'const CACHE="fieldhero-offline-' + release + suffix + '";');
}

if (require.main === module && process.env.VERCEL === "1") {
  const id = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || "";
  const file = "public/sw.js";
  const next = stampWorker(fs.readFileSync(file, "utf8"), id);
  fs.writeFileSync(file, next);
  console.log("App worker prepared for release " + id);
}
module.exports = { stampWorker };
