// Validates data/student-stories.json (the public, approved stories).
import { readFileSync } from "node:fs";
const raw = JSON.parse(readFileSync(new URL("../data/student-stories.json", import.meta.url), "utf8"));
const list = Array.isArray(raw) ? raw : raw.stories;
if (!Array.isArray(list)) { console.error("student-stories.json must be an array or { survey, stories: [] }"); process.exit(1); }
const ids = new Set(); const errs = [];
list.forEach((s, i) => {
  const at = `#${i} (${s && s.id})`;
  if (!s || typeof s.id !== "string" || !s.id.trim()) errs.push(`${at}: missing id`);
  else if (ids.has(s.id)) errs.push(`${at}: duplicate id`); else ids.add(s.id);
  if (!["experience", "platform"].includes(s.kind)) errs.push(`${at}: kind must be "experience" or "platform"`);
  if (!s.quote && !(s.video && s.video.src)) errs.push(`${at}: needs a quote or a video`);
  if (s.video && !s.transcript && !s.quote) errs.push(`${at}: videos need a transcript`);
  if (typeof s.name !== "string" || !s.name.trim()) errs.push(`${at}: needs an approved display name (or "Anonymous")`);
  if (s.highlight && !(s.quote || "").includes(s.highlight)) errs.push(`${at}: highlight is not verbatim in the quote`);
  if (s.excerpt && !(s.quote || "").includes(s.excerpt)) errs.push(`${at}: excerpt is not a verbatim part of the quote`);
  if (/@/.test(JSON.stringify(s))) errs.push(`${at}: looks like it contains an email address`);
  if (/^fixture-|example student/i.test(`${s.id} ${s.name}`)) errs.push(`${at}: test fixture in the public file`);
});
if (errs.length) { console.error(errs.join("\n")); process.exit(1); }
console.log(`student-stories: ${list.filter((s) => !s.withdrawn).length} published stories OK`);
