#!/usr/bin/env node
// The release check for @setell/mcp. CI runs it on every PR and on main
// (ci.yml, static lane) after `pnpm --filter @setell/mcp build`.
//
//   node packages/mcp-server/scripts/release-check.mjs
//
// Why: npm served 0.7.1 from July to November 2026 while main moved to 0.12.0
// and 75 tools. Every publish was a hand step, so nothing failed when it was
// skipped. Publishing is now automatic (.github/workflows/public-mirrors.yml
// syncs Setell-AI/setell-mcp and cuts a Release; that repo's release.yml
// publishes npm and the MCP Registry). This check makes the two things the
// automation can't decide fail here instead:
//
// 1. README.md matches the built server (scripts/readme-tools.mjs --check).
// 2. server.json and its npm package entry carry package.json's version, and
//    CHANGELOG.md has a "## <version>" heading for it. package.json's
//    repository.url matches server.json's exactly (npm provenance needs it).
// 3. A change to what the server serves (tools, resources, prompts, including
//    descriptions and schemas) needs a new version. When package.json's version
//    equals npm's latest, the built surface must equal the published one.
//    When it's ahead, the release workflow publishes it on merge.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listSurface } from './surface.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const read = (f) => readFileSync(join(ROOT, f), 'utf8');

// 1. README
try {
  execFileSync(process.execPath, [join(ROOT, 'scripts/readme-tools.mjs'), '--check'], {
    stdio: 'inherit',
  });
} catch {
  errors.push(
    'README.md is out of date. Run: pnpm --filter @setell/mcp build && pnpm --filter @setell/mcp readme',
  );
}

// 2. Versions
const pkg = JSON.parse(read('package.json'));
const server = JSON.parse(read('server.json'));
const v = pkg.version;
if (server.version !== v)
  errors.push(`server.json version is ${server.version}, package.json is ${v}.`);
for (const p of server.packages ?? []) {
  if (p.registryType === 'npm' && p.version !== v)
    errors.push(`server.json npm package version is ${p.version}, package.json is ${v}.`);
}
const srcVersion = read('src/version.ts').match(/PACKAGE_VERSION\s*=\s*'([^']+)'/)?.[1];
if (srcVersion !== v)
  errors.push(`src/version.ts PACKAGE_VERSION is ${srcVersion}, package.json is ${v}.`);
if (server.name !== pkg.mcpName)
  errors.push(`server.json name ${server.name} must equal package.json mcpName ${pkg.mcpName}.`);
// npm's provenance check compares package.json repository.url with the repo
// that built the package, case included. 0.12.0's first publish failed with
// E422 because package.json said setell-ai and the repo is Setell-AI.
const repoUrl = (pkg.repository?.url ?? '').replace(/^git\+/, '').replace(/\.git$/, '');
if (repoUrl !== server.repository?.url)
  errors.push(
    `package.json repository.url (${pkg.repository?.url}) must be server.json repository.url ` +
      `(${server.repository?.url}) exactly, case included, or npm rejects the provenance.`,
  );
const escaped = v.replace(/\./g, '\\.');
if (!new RegExp(`^## ${escaped}(\\s|$)`, 'm').test(read('CHANGELOG.md'))) {
  errors.push(`CHANGELOG.md has no "## ${v}" heading. Name the release you are shipping.`);
}

// 3. Surface vs npm latest
const hash = (s) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        s['tools/list'],
        s['resources/list'],
        s['resources/templates/list'],
        s['prompts/list'],
      ]),
    )
    .digest('hex');

function cmp(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

let latest;
try {
  latest = execFileSync('npm', ['view', '@setell/mcp', 'version'], { encoding: 'utf8' }).trim();
} catch (e) {
  errors.push(
    `Could not read the published version from npm (${e.message.split('\n')[0]}). Re-run the job.`,
  );
}

if (latest) {
  const order = cmp(v, latest);
  if (order < 0) {
    errors.push(`package.json version ${v} is behind npm latest ${latest}.`);
  } else if (order > 0) {
    console.log(
      `@setell/mcp ${v} is ahead of npm ${latest}: the release workflow publishes it when this reaches main.`,
    );
  } else {
    // Unpack the published tarball inside this package so its imports resolve
    // to the workspace's installed dependencies, then list what it serves.
    const dir = join(ROOT, '.published');
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const tgz = execFileSync(
      'npm',
      ['pack', `@setell/mcp@${latest}`, '--silent', '--pack-destination', dir],
      {
        encoding: 'utf8',
      },
    ).trim();
    execFileSync('tar', ['-xzf', join(dir, tgz.split('\n').pop()), '-C', dir]);
    const publishedEntry = join(dir, 'package/dist/index.js');
    try {
      if (!existsSync(publishedEntry)) {
        errors.push(`npm @setell/mcp@${latest} has no dist/index.js.`);
      } else {
        let mine;
        let theirs;
        try {
          [mine, theirs] = await Promise.all([
            listSurface(join(ROOT, 'dist/index.js')),
            listSurface(publishedEntry),
          ]);
        } catch (e) {
          errors.push(`Could not list what a server serves: ${e.message}`);
        }
        if (!mine || !theirs) {
          // reported above
        } else if (hash(mine) !== hash(theirs)) {
          const names = (s) => new Set(s['tools/list'].tools.map((t) => t.name));
          const a = names(mine);
          const b = names(theirs);
          const added = [...a].filter((n) => !b.has(n));
          const removed = [...b].filter((n) => !a.has(n));
          errors.push(
            `This change alters what @setell/mcp serves, but the version is still ${v}, which npm already has. ` +
              `Bump "version" in packages/mcp-server/package.json and src/version.ts, set server.json to match, ` +
              `and add a "## <new version>" CHANGELOG heading. Merging then publishes it.` +
              (added.length ? ` Added tools: ${added.join(', ')}.` : '') +
              (removed.length ? ` Removed tools: ${removed.join(', ')}.` : '') +
              (!added.length && !removed.length
                ? ' (Same tool names; a description, schema, resource or prompt changed.)'
                : ''),
          );
        } else {
          console.log(`@setell/mcp ${v} matches what npm serves.`);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

if (errors.length) {
  for (const e of errors) console.error(`FAIL: ${e}`);
  process.exit(1);
}
console.log('@setell/mcp release check passed.');
