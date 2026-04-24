#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const repo = process.env.DOCS_PIPELINE_REPO || "tes-repo";

async function postJson(url, headers, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${url} → ${res.status}: ${text.slice(0, 500)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

async function main() {
  const root = process.cwd();
  const manifestPath = path.join(root, "docs", "pipeline-manifest.json");
  if (!fs.existsSync(manifestPath)) {
    console.warn("No docs/pipeline-manifest.json — run build-manifest first");
    process.exit(0);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const files = Array.isArray(manifest.files) ? manifest.files : [];

  const hubBase = process.env.MEDUSA_HUB_ADMIN_API_URL?.replace(/\/$/, "");
  const hubAnon = process.env.MEDUSA_HUB_SUPABASE_ANON_KEY?.trim();
  const hubTok = process.env.MEDUSA_HUB_DOCS_SYNC_TOKEN?.trim();

  if (hubBase && hubAnon && hubTok) {
    const userFiles = files
      .filter((f) => String(f.audience) === "user")
      .map((f) => ({
        repo,
        path: f.path,
        title: f.title,
        slug: f.slug,
        audience: f.audience,
        body_sha256: f.body_sha256,
        body_markdown: f.body_markdown,
      }));
    if (userFiles.length) {
      const url = `${hubBase}?action=${encodeURIComponent("doc_pages_upsert")}`;
      const out = await postJson(
        url,
        {
          Authorization: `Bearer ${hubTok}`,
          apikey: hubAnon,
        },
        { files: userFiles },
      );
      console.log("hub doc_pages_upsert:", JSON.stringify(out));
    } else {
      console.log("hub: no audience=user files in manifest, skip");
    }
  } else {
    console.log("hub: MEDUSA_HUB_* env not set, skip publish");
  }

  const tesBase = process.env.TES_ADMIN_API_URL?.replace(/\/$/, "");
  const tesAnon = process.env.TES_SUPABASE_ANON_KEY?.trim();
  const tesTok = process.env.TES_DOCS_SYNC_TOKEN?.trim();

  if (tesBase && tesAnon && tesTok) {
    const payloadFiles = files.map((f) => ({
      path: f.path,
      body_sha256: f.body_sha256,
      body_markdown: f.body_markdown,
    }));
    if (payloadFiles.length) {
      const url = `${tesBase}?action=${encodeURIComponent("repo_docs_bulk_upsert")}`;
      const out = await postJson(
        url,
        {
          Authorization: `Bearer ${tesTok}`,
          apikey: tesAnon,
        },
        { repo, files: payloadFiles },
      );
      console.log("tes repo_docs_bulk_upsert:", JSON.stringify(out));
    }

    const reindexUrl = `${tesBase}?action=${encodeURIComponent("drive_docs_reindex_all")}`;
    const reOut = await postJson(
      reindexUrl,
      {
        Authorization: `Bearer ${tesTok}`,
        apikey: tesAnon,
      },
      {},
    );
    console.log("tes drive_docs_reindex_all:", JSON.stringify(reOut));
  } else {
    console.log("tes: TES_* env not set, skip RAG + Drive reindex");
  }

  const adminDocsTok =
    process.env.TES_ADMIN_DOCS_SYNC_TOKEN?.trim() || process.env.TES_DOCS_SYNC_TOKEN?.trim();
  if (tesBase && tesAnon && adminDocsTok && manifest.files?.length) {
    const syncFiles = manifest.files.map((f) => ({
      source_path: f.path,
      title: f.title ?? null,
      audience: f.audience ?? null,
      body_markdown: f.body_markdown,
      body_sha256: f.body_sha256,
      last_updated: f.last_updated ?? null,
    }));
    const url = `${tesBase}?action=${encodeURIComponent("admin_docs_sync_from_repo")}`;
    const out = await postJson(
      url,
      {
        Authorization: `Bearer ${adminDocsTok}`,
        apikey: tesAnon,
      },
      {
        source_repo: repo,
        delete_missing: true,
        files: syncFiles,
      },
    );
    console.log("tes admin_docs_sync_from_repo:", JSON.stringify(out));
  } else if (!tesBase || !tesAnon) {
    console.log("tes admin_docs: TES_ADMIN_API_URL / TES_SUPABASE_ANON_KEY not set, skip");
  } else if (!adminDocsTok) {
    console.log("tes admin_docs: TES_ADMIN_DOCS_SYNC_TOKEN / TES_DOCS_SYNC_TOKEN not set, skip");
  } else {
    console.log("tes admin_docs: no files in manifest, skip");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
