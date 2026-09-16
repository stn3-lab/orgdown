#!/usr/bin/env node
/**
 * Dependency-free secret scanner for the OrgDown monorepo.
 *
 * Verifies two rules from `docs/guides/secrets-management.md`:
 *   1. No `.env*` file other than a `.env.example` template is tracked by git.
 *   2. No tracked (or untracked-but-committable) file contains a credential.
 *
 * Run with `pnpm run check:secrets`. Exits non-zero when a violation is found.
 * Findings are reported by location and pattern name only; the matched value is
 * never printed.
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

/** Files larger than this are assumed to be binaries/generated and skipped. */
const MAX_SCAN_BYTES = 2 * 1024 * 1024;

/** `.env` files that are allowed to be tracked. */
const ALLOWED_ENV_FILE = /(^|\/)\.env\.example$/;

/** `.env` files that must stay local. */
const FORBIDDEN_ENV_FILE = /(^|\/)\.env(\.[^/]*)?$/;

/** Credential shapes worth failing a build over. */
const SECRET_PATTERNS = [
  { name: 'openai/deepseek-style key', pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { name: 'github token', pattern: /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})/ },
  { name: 'aws access key id', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'google api key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { name: 'private key block', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

/**
 * Secret-shaped assignments in source or config, e.g. `API_KEY=abcd1234...`.
 * Placeholders are filtered out separately.
 */
const SECRET_ASSIGNMENT_PATTERN =
  /(API_?KEY|SECRET|ACCESS_?TOKEN|AUTH_?TOKEN|PASSWORD)\s*[:=]\s*['"]?([A-Za-z0-9_\-./+]{16,})/gi;

/** Values that are obviously documentation placeholders. */
const PLACEHOLDER_PATTERN =
  /^(your_|my_|xxx|test|example|placeholder|changeme|replace|todo|<|\{\{|\$\{)/i;

/**
 * Lists files that git would commit: tracked files plus untracked files that
 * are not ignored.
 * @returns Absolute-free repository-relative paths.
 */
const listCandidateFiles = () => {
  const run = (args) =>
    execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0')
      .filter(Boolean);

  return [...new Set([...run(['ls-files', '-z']), ...run(['ls-files', '-z', '--others', '--exclude-standard'])])];
};

/**
 * Reads a file as UTF-8 text when it is a reasonably sized regular file.
 * @param file - Repository-relative path.
 * @returns File contents, or `null` when the file should be skipped.
 */
const readScannableFile = (file) => {
  try {
    const stats = statSync(file);
    if (!stats.isFile() || stats.size === 0 || stats.size > MAX_SCAN_BYTES) {
      return null;
    }
    const content = readFileSync(file, 'utf8');
    // Skip binary files: NUL bytes do not appear in text.
    return content.includes('\u0000') ? null : content;
  } catch {
    return null;
  }
};

const findings = [];
const files = listCandidateFiles();

for (const file of files) {
  if (FORBIDDEN_ENV_FILE.test(file) && !ALLOWED_ENV_FILE.test(file)) {
    findings.push(`${file}: committed .env file (only .env.example may be tracked)`);
    continue;
  }

  if (ALLOWED_ENV_FILE.test(file)) {
    continue;
  }

  const content = readScannableFile(file);
  if (content === null) {
    continue;
  }

  for (const { name, pattern } of SECRET_PATTERNS) {
    if (pattern.test(content)) {
      findings.push(`${file}: matched ${name}`);
    }
  }

  for (const match of content.matchAll(SECRET_ASSIGNMENT_PATTERN)) {
    const value = match[2] ?? '';
    if (!PLACEHOLDER_PATTERN.test(value) && !/^\$\{.*\}$/.test(value)) {
      findings.push(`${file}: secret-shaped assignment to ${match[1]}`);
    }
  }
}

if (findings.length > 0) {
  console.error('Secret check failed:\n');
  for (const finding of findings) {
    console.error(`  - ${finding}`);
  }
  console.error('\nSee docs/guides/secrets-management.md for the remediation policy.');
  process.exit(1);
}

console.log(`Secret check passed (${files.length} candidate files scanned).`);
