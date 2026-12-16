"use strict";
const fs = require("node:fs");
const allowed = new Set([
  "bug-fix","security","performance","reliability","accessibility","maintenance",
  "launch-readiness","documentation","incident-response","veylon-site-only"
]);
const fields = ["Freeze category","Problem / scope","Verification evidence","Rollback plan"];
function validate(body) {
  if (typeof body !== "string") return ["PR description is required."];
  // Strip template comments. PR text is only data, never a shell command.
  const lines = body.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/);
  const errors = [];
  for (const field of fields) {
    const prefix = field + ":";
    const matches = lines.filter(line => line.trimStart().startsWith(prefix));
    if (matches.length !== 1) { errors.push("Provide exactly one " + field + " line."); continue; }
    const value = matches[0].trimStart().slice(prefix.length).trim();
    if (field === "Freeze category") {
      if (!allowed.has(value)) errors.push("Category is not permitted during the FieldHero feature freeze. See docs/feature-freeze.md.");
    } else if (!value || /^(?:tbd|todo|pending|n\/?a|none|<[^>]*>)$/i.test(value)) {
      errors.push("Provide meaningful " + field + ".");
    }
  }
  return errors;
}
if(require.main === module) {
  try {
    const event = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH,"utf8"));
    const errors = validate(event.pull_request?.body);
    if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; }
    else console.log("Feature freeze metadata passed; maintainer review of scope and evidence is still required.");
  } catch (error) { console.error("Cannot validate feature freeze pull request metadata."); process.exitCode=1; }
}
module.exports = { validate };
