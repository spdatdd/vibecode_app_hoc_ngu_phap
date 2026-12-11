# Rewriting grammar exercises to stay inside the vocabulary scope

Project: `C:\Users\dat\Documents\Vibe code\app learning english` (an English-learning app for Vietnamese learners).
Work folder: `C:\Users\dat\AppData\Local\Temp\claude\s\420353445518\scratchpad\grammar-rewrite`

## Goal
Every grammar exercise may only use words that the vocabulary section teaches. Your batch file
`batch_XX.json` lists exercises that currently contain out-of-scope words (field `out_of_scope`).
Rewrite each one so that **every English word is in scope**, while it still practises **the same
grammar point** of its unit.

## Input: `batch_XX.json`
`[{ book, unit_number, title, focus, other_questions_in_unit, items: [{ id, type, question, options?, answer, explanation, out_of_scope }] }]`
- `book` is `grammar_1`, `grammar_2` or `grammar_3`. Short code for the checker: g1, g2, g3.
- `focus` summarises the unit's grammar point (in Vietnamese). `other_questions_in_unit` are the questions
  that stay unchanged; do not duplicate them.

## Output: `out_XX.json` (same folder, same XX)
`[{ "book": ..., "unit_number": ..., "items": [{ "id", "type", "question", "options"?, "answer", "explanation" }] }]`
- One entry per input item, same `id`, same `type`. Do not include `out_of_scope`.
- Write valid JSON (UTF-8). Write it with a script or the Write tool, never by hand-escaping in a shell.

## How to rewrite
- Prefer the smallest change: swap the out-of-scope words for in-scope ones (e.g. "coastal town" → "small town
  by the sea", "finish" → "complete"/"end" if in scope, "midnight" → "twelve o'clock at night"). Rewrite the whole
  sentence only when needed. Keep sentences natural, everyday, and at a level similar to the original.
- The tested grammar (the answer pattern) must stay the same kind as before, and the answer must still be the only
  correct option. Update the Vietnamese `explanation` so it matches the new sentence (quote the new words).
- Proper names (Minh, Lan, Hanoi, Da Nang, Monday, July...) are always allowed. Grammar/function words,
  pronouns, auxiliaries, numbers and inflected forms of in-scope words are allowed.
- Check words before using them:
  `node scripts/grammar-vocab-scope.mjs --has g2 beach midnight coastal`  (run from the project folder)
  Many very common words are NOT in scope (finish, decide, boy, expensive, project, guest, schedule...), so check.

## Format rules (the checker enforces them)
- `fill_in_blank`: question has `______` blanks; no `options`. With several blanks, the answer has the same number of
  parts separated by " / " (e.g. "has / been"). With one blank, " / " separates accepted alternatives
  (e.g. "aren't / are not"). Keep any "(verb)" hint in brackets after the blank if the original had one.
- `multiple_choice`: exactly 4 options written "A. ...", "B. ...", "C. ...", "D. ..."; `answer` equals one option exactly;
  options must differ.
- `find_error`: the question contains (A) (B) (C) (D) once each, in order; options "A. x" ... "D. x" where each x is
  words taken from the sentence next to its marker; exactly one is wrong; answer looks like "B. wrong -> right".

## Validate before finishing (from the project folder)
`node scripts/grammar-rewrite-tool.mjs check "C:\Users\dat\AppData\Local\Temp\claude\s\420353445518\scratchpad\grammar-rewrite\out_XX.json"`
Fix every reported item and re-run until it prints `0 invalid, 0 missing`. Do NOT edit any project file
(src/, scripts/ ...): only write `out_XX.json`. Work through the batch unit by unit; for big batches it is fine to
write the output in several passes (e.g. build it up in a JSON file and re-check).

Finish with a one-line report: valid / invalid / missing counts from the checker.
