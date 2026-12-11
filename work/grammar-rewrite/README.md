# Grammar rewrite (vocabulary scope) — work folder

- Grammar 1: done and applied to src/data (g1/ holds the subagent outputs).
- Grammar 2: rewritten by ChatGPT (browser) under supervision, unit by unit.
  - `node g2.cjs list` shows progress; `node g2.cjs payload 8 9 10` prints the text to send;
    save ChatGPT's reply `{"8":[...],...}` to a file and run `node g2.cjs save <file>`.
  - Questions still wrong are logged in g2/fix_later.json; send them to ChatGPT in one go at the end.
  - When all units are done: `node g2.cjs build`, then from the project root
    `node scripts/grammar-rewrite-tool.mjs apply work/grammar-rewrite/g2` and `... sync-db`.
- Grammar 3: not started (batches 12–20).

## Grammar 3 (ChatGPT, user pastes)
- Prompts: prompts-g3/prompt_NN.txt (3 units each). Save each ChatGPT reply to replies-g3/reply_NN.json.
- Check: `for f in replies-g3/*; do BOOK=grammar_3 node g2.cjs save $f; done` -> problems go to g3/fix_later.json.
- Fix replies: `BOOK=grammar_3 node g2.cjs merge replies-g3/fix_*.json`; then `BOOK=grammar_3 node g2.cjs build`
  and from the project root `node scripts/grammar-rewrite-tool.mjs apply work/grammar-rewrite/g3 --allow-scope` + `sync-db`.
