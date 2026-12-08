// dajjal-cron: a tiny Worker whose only job is to start the "Fetch status"
// GitHub Action once a day. GitHub's own schedule is best-effort and sometimes
// skips a day; Cloudflare cron triggers are reliable. The workflow itself skips
// the run if today's data is already committed, so the two triggers never clash.

const OWNER = "Mohamed-AH";
const REPO = "Dajjal";
const WORKFLOW = "fetch-status.yml";
const REF = "main";

async function dispatch(env) {
  if (!env.GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN secret is not set (run: npx wrangler secret put GITHUB_TOKEN)");
  }
  const url = `https://api.github.com/repos/${OWNER}/${REPO}/actions/workflows/${WORKFLOW}/dispatches`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "dajjal-cron-worker",
    },
    body: JSON.stringify({ ref: REF, inputs: { source: "cron-worker" } }),
  });
  // GitHub answers 204 No Content on success.
  if (res.status !== 204) {
    const text = await res.text();
    throw new Error(`GitHub dispatch failed: ${res.status} ${text.slice(0, 500)}`);
  }
  console.log(`Dispatched ${WORKFLOW} on ${REF}`);
}

export default {
  async scheduled(controller, env, ctx) {
    // Throwing marks the cron run as failed in the Cloudflare dashboard.
    await dispatch(env);
  },

  // Visiting the Worker URL triggers nothing; it only says what this Worker does.
  async fetch() {
    return new Response(
      "dajjal-cron: starts the daily 'Fetch status' GitHub Action at 04:30 UTC.\n",
      { headers: { "Content-Type": "text/plain; charset=utf-8" } },
    );
  },
};
