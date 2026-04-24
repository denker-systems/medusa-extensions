#!/usr/bin/env node
/**
 * Shared file discovery for docs pipeline (validate + build-manifest + sync-ci).
 * Env: DOCS_PIPELINE_REPO
 */
import fs from "node:fs";
import path from "node:path";

export function walkDir(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const name of fs.readdirSync(dir)) {
    if (
      name === "node_modules" ||
      name === ".git" ||
      name === "target" ||
      name === "dist" ||
      name === "out" ||
      name === "build" ||
      name === ".vite"
    )
      continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) walkDir(p, acc);
    else if (/\.(md|mdx)$/i.test(name)) acc.push(p);
  }
  return acc;
}

const ROOT_MARKDOWN = [
  "README.md",
  "AGENTS.md",
  "CLAUDE.md",
  "CONTRIBUTING.md",
  "SUPABASE_SETUP.md",
  "ZED_CLIENT_SETUP.md",
];

/**
 * @param {string} cwd - repository root
 * @param {string} repo - DOCS_PIPELINE_REPO
 * @returns {string[]} absolute file paths
 */
export function collectDocMarkdownFiles(cwd, repo) {
  const files = [];

  switch (repo) {
    case "tes-repo": {
      walkDir(path.join(cwd, "docs"), files);
      for (const n of ROOT_MARKDOWN) {
        const p = path.join(cwd, n);
        if (fs.existsSync(p)) files.push(p);
      }
      break;
    }
    case "medusa-ide": {
      walkDir(path.join(cwd, "docs"), files);
      walkDir(path.join(cwd, "crates", "storybook", "docs"), files);
      for (const n of ROOT_MARKDOWN) {
        const p = path.join(cwd, n);
        if (fs.existsSync(p)) files.push(p);
      }
      break;
    }
    case "medusa-hub": {
      walkDir(path.join(cwd, "docs"), files);
      for (const n of ROOT_MARKDOWN) {
        const p = path.join(cwd, n);
        if (fs.existsSync(p)) files.push(p);
      }
      break;
    }
    case "medusa-extensions": {
      walkDir(cwd, files);
      break;
    }
    default:
      throw new Error(`Unknown DOCS_PIPELINE_REPO: ${repo}`);
  }

  const norm = [...new Set(files.map((p) => path.resolve(p)))].sort();
  return norm;
}
