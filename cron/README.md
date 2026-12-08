# dajjal-cron

A small Cloudflare Worker that starts the **Fetch status** GitHub Action every day at 04:30 UTC.

GitHub's own `schedule:` trigger is best-effort and sometimes skips a day. Cloudflare cron triggers run reliably, so this Worker is the main trigger and the GitHub schedule stays as a backup. When either one runs and today's `data/status.json` is already committed, the workflow skips the fetch, so the two never produce duplicate commits. A manual "Run workflow" in GitHub always runs in full.

This Worker is separate from the site Worker. It has no routes and serves no pages.

## One-time setup

1. **Create a GitHub token.** Go to GitHub → Settings → Developer settings → Personal access tokens → Fine-grained tokens → *Generate new token*.
   - Repository access: *Only select repositories* → `Mohamed-AH/Dajjal`.
   - Repository permissions: **Actions: Read and write** (nothing else).
   - Pick an expiry and note the date; the Worker stops working when the token expires.
2. **Deploy the Worker** from this folder:
   ```sh
   cd cron
   npx wrangler login        # once per machine
   npx wrangler deploy
   ```
3. **Store the token as a secret:**
   ```sh
   npx wrangler secret put GITHUB_TOKEN
   ```
   Paste the token when prompted. It is encrypted in Cloudflare and never stored in the repo.

## Checking it works

- The cron schedule shows in the Cloudflare dashboard under Workers & Pages → `dajjal-cron` → Settings → Trigger events, and each run appears in the Worker's logs.
- To test a run by hand, start `npx wrangler dev --test-scheduled` in this folder and then `curl "http://localhost:8787/__scheduled?cron=30+4+*+*+*"` (needs the token in `cron/.dev.vars` as `GITHUB_TOKEN=...`; that file is git-ignored).
- In GitHub → Actions → *Fetch status*, the run started by the Worker shows "workflow_dispatch" and the step **Check whether today's data exists** prints `source=cron-worker`.
- Failed dispatches (for example an expired token) show as errors in the Worker's logs.

## Renewing the token

Create a new token with the same settings, then run `npx wrangler secret put GITHUB_TOKEN` again. No redeploy is needed.
