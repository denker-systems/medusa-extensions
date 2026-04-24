#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { collectDocMarkdownFiles } from "./pipeline-roots.mjs";

const REPO = process.env.DOCS_PIPELINE_REPO || "tes-repo";

function parseSimpleYaml(yaml) {
  const out = {};
  for (const line of yaml.split(/\r?\n/)) {
    const m = /^(\w+):\s*(.*)$/.exec(line.trim());
    if (!m) continue;
    const key = m[1];
    let val = m[2].trim();
    if (val.startsWith("[") && val.endsWith("]")) {
      val = val
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""));
      out[key] = val;
    } else {
      val = val.replace(/^["']|["']$/g, "");
      out[key] = val;
    }
  }
  return out;
}

function parseFrontmatter(content) {
  if (!content.startsWith("---\n") && !content.startsWith("---\r\n")) return null;
  const rest = content.slice(4);
  const nl = rest.indexOf("\n---");
  if (nl === -1) return null;
  const yamlBlock = rest.slice(0, nl);
  const bodyStart = rest.indexOf("\n", nl + 1);
  const body = bodyStart === -1 ? "" : rest.slice(bodyStart + 1);
  return { meta: parseSimpleYaml(yamlBlock), body };
}

function sha256(s) {
  return crypto.createHash("sha256").update(s, "utf8").digest("hex");
}

function firstHeading(body) {
  const m = /^#{1,6}\s+(.+)$/m.exec(body.trim());
  return m ? m[1].trim() : null;
}

function humanizeBasename(filePath) {
  const base = path.basename(filePath).replace(/\.(mdx|md)$/i, "");
  return base
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function slugFromPath(relPath) {
  return relPath
    .replace(/\.(mdx|md)$/i, "")
    .replace(/\\/g, "/")
    .toLowerCase()
    .replace(/[^a-z0-9/]+/g, "-")
    .replace(/\/+/g, "/")
    .replace(/^\/|\/$/g, "");
}

function main() {
  const root = process.cwd();
  const absFiles = collectDocMarkdownFiles(root, REPO);

  const manifest = {
    repo: REPO,
    generated_at: new Date().toISOString(),
    files: [],
  };

  for (const file of absFiles) {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = parseFrontmatter(raw);
    let body;
    let meta = {};
    if (parsed) {
      body = parsed.body.trim();
      meta = parsed.meta;
    } else {
      body = raw.trim();
    }

    const rel = path.relative(root, file).replace(/\\/g, "/");
    const title =
      (meta.title && String(meta.title).trim()) ||
      firstHeading(body) ||
      humanizeBasename(file);
    const slug =
      (meta.slug && String(meta.slug).trim()) || slugFromPath(rel);
    const audience =
      meta.audience != null && String(meta.audience).trim() !== ""
        ? String(meta.audience).trim()
        : "internal";
    const tags = Array.isArray(meta.tags)
      ? meta.tags
      : meta.tags != null
        ? [meta.tags]
        : [];
    const last_updated =
      meta.last_updated != null ? String(meta.last_updated) : "";

    manifest.files.push({
      path: rel,
      title,
      slug,
      audience,
      tags,
      last_updated,
      body_sha256: sha256(body),
      body_markdown: body,
    });
  }

  const outPath = path.join(root, "docs", "pipeline-manifest.json");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2), "utf8");
  console.log(`Wrote ${manifest.files.length} entries to ${path.relative(root, outPath)}`);
}

main();
