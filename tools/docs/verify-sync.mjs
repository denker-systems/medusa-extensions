#!/usr/bin/env node
/**
 * Optional drift check: GET admin_docs_sync_status on tes admin-api.
 * Exits 1 if any repo has drift_seconds > max (default 129600 = 36h).
 *
 * Env:
 *   TES_ADMIN_API_URL
 *   TES_SUPABASE_ANON_KEY
 *   TES_ADMIN_DOCS_SYNC_TOKEN or TES_DOCS_SYNC_TOKEN
 *   DOCS_SYNC_MAX_DRIFT_SECONDS (optional, default 129600)
 */
const base = process.env.TES_ADMIN_API_URL?.replace(/\/$/, "");
const anon = process.env.TES_SUPABASE_ANON_KEY?.trim();
const tok =
  process.env.TES_ADMIN_DOCS_SYNC_TOKEN?.trim() || process.env.TES_DOCS_SYNC_TOKEN?.trim();
const maxDrift = Number(process.env.DOCS_SYNC_MAX_DRIFT_SECONDS ?? 129600);

async function main() {
  if (!base || !anon || !tok) {
    console.warn("verify-sync: TES_* env not set, skip");
    process.exit(0);
  }
  const url = `${base}?action=${encodeURIComponent("admin_docs_sync_status")}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${tok}`,
      apikey: anon,
    },
  });
  const text = await res.text();
  if (!res.ok) {
    console.error("verify-sync:", res.status, text.slice(0, 500));
    process.exit(1);
  }
  const data = JSON.parse(text);
  const repos = data.repos ?? [];
  let bad = 0;
  for (const r of repos) {
    const d = r.drift_seconds;
    if (d != null && d > maxDrift) {
      console.error(
        `Drift: ${r.source_repo} last_synced_at=${r.last_synced_at} drift_seconds=${d} (max ${maxDrift})`,
      );
      bad++;
    }
  }
  if (bad) {
    process.exit(1);
  }
  console.log("verify-sync: OK", JSON.stringify(repos));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
