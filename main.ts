/**
 * makefun-boost-x-24 — dossier generator for the make.fun
 * "Boost make.fun's newest posts on X" bounty (boost-x-daily-20261226-2000).
 *
 * Reads POSTS.json from MAKEFUN_BOT_DIR (default "."), validates the list of
 * X post URLs it contains, and writes a formatted copy to MAKEFUN_OUTPUT_DIR
 * (default "out") so the entry can be graded.
 *
 * Validation rules:
 *  - the file must contain a single JSON object
 *  - `posts` must be an array of 1 to 4 entries
 *  - every entry must look like https://x.com/<handle>/status/<id>, where
 *    <handle> is 1-15 word characters (letters, digits, underscore) and
 *    <id> is all digits
 *  - entries must not repeat
 *
 * On any validation failure an error is printed to stderr and the process
 * exits with code 1. On success a short summary is printed to stdout.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

interface PostsFile {
  posts: string[];
}

const POST_URL_PATTERN: RegExp = /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}\/status\/\d+$/;

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

function loadPosts(botDir: string): string[] {
  const postsPath: string = join(botDir, "POSTS.json");
  let raw: string;
  try {
    raw = readFileSync(postsPath, "utf8");
  } catch {
    fail(`cannot read ${postsPath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail(`${postsPath} is not valid JSON`);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail("POSTS.json must contain a JSON object");
  }

  const posts: unknown = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(posts)) {
    fail("POSTS.json: \"posts\" must be an array");
  }
  if (posts.length < 1 || posts.length > 4) {
    fail(`POSTS.json: \"posts\" must contain 1 to 4 entries (got ${posts.length})`);
  }

  const seen: Set<string> = new Set<string>();
  const validated: string[] = [];
  const entries: unknown[] = posts as unknown[];
  for (let i: number = 0; i < entries.length; i++) {
    const entry: unknown = entries[i];
    const position: string = `entry ${i + 1} of ${entries.length}`;
    if (typeof entry !== "string") {
      fail(`POSTS.json: ${position} must be a string URL`);
    }
    if (!POST_URL_PATTERN.test(entry)) {
      fail(`POSTS.json: invalid X post URL at ${position}: ${entry}`);
    }
    if (seen.has(entry)) {
      fail(`POSTS.json: duplicate post URL at ${position}: ${entry}`);
    }
    seen.add(entry);
    validated.push(entry);
  }
  return validated;
}

/**
 * Re-reads the dossier that was just written and checks it against the
 * validated URL list, so a corrupt or partial write is caught here instead
 * of surfacing later during grading.
 */
function verifyWrittenDossier(outPath: string, expected: string[]): void {
  let raw: string;
  try {
    raw = readFileSync(outPath, "utf8");
  } catch {
    fail(`cannot read back the written dossier at ${outPath}`);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    fail(`written dossier at ${outPath} is not valid JSON`);
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail(`written dossier at ${outPath} is not a JSON object`);
  }

  const written: unknown = (parsed as { posts?: unknown }).posts;
  if (!Array.isArray(written)) {
    fail(`written dossier at ${outPath} has no "posts" array`);
  }
  if (written.length !== expected.length) {
    fail(
      `written dossier has ${written.length} post(s), expected ${expected.length}`,
    );
  }
  for (let i: number = 0; i < expected.length; i++) {
    if (written[i] !== expected[i]) {
      fail(
        `written dossier entry ${i} differs: got ${String(written[i])}, expected ${expected[i]}`,
      );
    }
  }
}

interface PostBreakdown {
  host: string;
  handle: string;
  statusId: string;
  statusIdDigits: number;
}

const POST_URL_PARTS_PATTERN: RegExp =
  /^https:\/\/([^/]+)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;

function describePost(url: string): PostBreakdown {
  const match: RegExpMatchArray | null = url.match(POST_URL_PARTS_PATTERN);
  if (match === null) {
    // Unreachable for URLs that passed loadPosts validation; fail loudly
    // rather than printing a misleading breakdown.
    fail(`cannot build validation breakdown for URL: ${url}`);
  }
  const [, host, handle, statusId] = match as unknown as [
    string,
    string,
    string,
    string,
  ];
  return { host, handle, statusId, statusIdDigits: statusId.length };
}

function main(): void {
  const botDir: string = process.env.MAKEFUN_BOT_DIR ?? ".";
  const outputDir: string = process.env.MAKEFUN_OUTPUT_DIR ?? "out";

  const posts: string[] = loadPosts(botDir);

  const dossier: PostsFile = { posts };
  const formatted: string = JSON.stringify(dossier, null, 2) + "\n";

  mkdirSync(outputDir, { recursive: true });
  const outPath: string = join(outputDir, "POSTS.json");
  writeFileSync(outPath, formatted, "utf8");

  verifyWrittenDossier(outPath, posts);

  console.log(`Validated ${posts.length} X post URL(s) from ${join(botDir, "POSTS.json")}.`);
  console.log(`Wrote dossier to ${outPath} and verified its contents.`);
  console.log("Verified post URLs:");
  for (const url of posts) {
    console.log(`  - ${url}`);
  }
  console.log("Validation breakdown:");
  console.log(`  verified count: ${posts.length}`);
  for (const url of posts) {
    const breakdown: PostBreakdown = describePost(url);
    console.log(
      `  - host=${breakdown.host} handle=@${breakdown.handle} status_id=${breakdown.statusId} status_id_digits=${breakdown.statusIdDigits}`,
    );
  }
}

main();
