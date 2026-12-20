# Student stories

`student-stories.json` feeds the "What was the UCAT actually like?" wall on the landing page.
While the file is an empty list (`[]`), the wall, its header link and the "What students told us" link are hidden, and a short founder note shows instead.

**Only add approved, public material.** Keep raw survey exports, email addresses, consent records and drafts out of this repo.

Each story:

```json
{
  "id": "2026-survey-014",
  "kind": "experience",
  "topic": "Decision Making",
  "quote": "The student's exact words, unedited.",
  "name": "Priya S.",
  "status": "Medical student",
  "year": 2025,
  "highlight": "exact words",
  "excerpt": "A contiguous part of the quote, for long responses."
}
```

- Required: `id` (stable, unique), `kind`, `quote` (or a `video`), `name` (the approved byline, or `"Anonymous"`).
- `kind`: `"experience"` for what the exam was like, `"platform"` only when the student explicitly reviews UCAT Mentor (shown as "Using UCAT Mentor · Platform review").
- `topic`: e.g. Test day, Verbal Reasoning, Decision Making, Quantitative Reasoning, Time pressure, Preparation.
- Optional: `status`, `year`, `initials`, `portrait`, `highlight` and `excerpt` (both must appear word for word in the quote), `video: { src, poster, captions }` plus `transcript`.
- To remove a story, delete it or set `"withdrawn": true`.
- Survey details for "About the survey" (only real figures): wrap as `{ "survey": { "question": "...", "period": "...", "respondents": 42 }, "stories": [ ... ] }`.

Run `npm run check` after editing; it validates this file.
