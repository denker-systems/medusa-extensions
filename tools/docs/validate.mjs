#!/usr/bin/env node
/**
 * Validates YAML frontmatter on markdown files for the docs pipeline.
 * Files without frontmatter: warning only (upstream / mdBook pages).
 * Files with frontmatter and audience=user: strict required keys.
 * Env: DOCS_PIPELINE_REPO (default: tes-repo)
 */
import fs from "node:fs";
import path from "node:path";
import { collectDocMarkdownFiles } from "./pipeline-roots.mjs";

const REPO = process.env.DOCS_PIPELINE_REPO || "tes-repo";

const REQUIRED_USER = ["title", "slug", "audience", "repo", "tags", "last_updated"];

function parseSimpleYaml(yaml) {
  const out = {};
  const lines = yaml.split(/\r?\n/);
  for (const line of lines) {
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

function main() {
  const root = process.cwd();
  const files = collectDocMarkdownFiles(root, REPO);

  if (files.length === 0) {
    console.warn(`No markdown files collected for ${REPO}`);
    process.exit(0);
  }

  let errors = 0;
  let warnings = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file, "utf8");
    const parsed = parseFrontmatter(raw);
    const rel = path.relative(root, file);
    if (!parsed) {
      console.warn(`${rel}: no YAML frontmatter — OK for pipeline (warning only)`);
      warnings++;
      continue;
    }

    const aud = parsed.meta.audience != null ? String(parsed.meta.audience) : "";
    if (aud === "user") {
      for (const k of REQUIRED_USER) {
        if (parsed.meta[k] === undefined || parsed.meta[k] === "") {
          console.error(`${rel}: missing frontmatter key "${k}" (required for audience=user)`);
          errors++;
        }
      }
    }

    if (parsed.meta.audience && !["internal", "user", "both"].includes(String(parsed.meta.audience))) {
      console.error(`${rel}: audience must be "internal", "user", or "both"`);
      errors++;
    }
    if (parsed.meta.repo && String(parsed.meta.repo) !== REPO) {
      console.error(`${rel}: repo field must be "${REPO}" (got ${parsed.meta.repo})`);
      errors++;
    }
    if (parsed.meta.tags && !Array.isArray(parsed.meta.tags)) {
      parsed.meta.tags = [parsed.meta.tags];
    }
  }

  if (warnings) {
    console.log(`Warnings: ${warnings} file(s) without frontmatter`);
  }
  if (errors) {
    console.error(`\n${errors} error(s)`);
    process.exit(1);
  }
  console.log(`OK: ${files.length} file(s) checked for ${REPO}`);
}

main();
