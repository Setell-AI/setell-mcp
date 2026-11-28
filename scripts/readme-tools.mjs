#!/usr/bin/env node
// Writes the README's status line and tool tables from the BUILT server, so the
// README on npm, on GitHub (Setell-AI/setell-mcp) and on Glama can't fall
// behind the tools the package actually serves. It fell 39 tools behind
// between July and November 2026 because the tables were written by hand.
//
//   node scripts/readme-tools.mjs           rewrite README.md (run after build)
//   node scripts/readme-tools.mjs --check   exit 1 when README.md is out of date
//
// It starts dist/index.js with a placeholder key (the server always boots and
// registers its surface without a real key) and asks it for tools/list,
// resources/list, resources/templates/list and prompts/list over stdio.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listSurface } from './surface.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const README = join(ROOT, 'README.md');
const check = process.argv.includes('--check');

function firstSentence(text) {
  const flat = String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = flat.match(/^(.+?[.!?])(\s|$)/);
  let s = m ? m[1] : flat;
  if (s.length > 220) s = s.slice(0, 217).replace(/\s+\S*$/, '') + '...';
  return s.replace(/\|/g, '\\|');
}

function table(tools) {
  const rows = tools.map(
    (t) =>
      `| \`${t.name}\` | ${(t.title ?? t.annotations?.title ?? '').replace(/\|/g, '\\|')} | ${firstSentence(t.description)} |`,
  );
  return ['| Tool | Title | What it does |', '| --- | --- | --- |', ...rows].join('\n');
}

function between(text, name, body) {
  const start = `<!-- generated:${name}:start -->`;
  const end = `<!-- generated:${name}:end -->`;
  const a = text.indexOf(start);
  const b = text.indexOf(end);
  if (a < 0 || b < a) throw new Error(`README.md is missing the ${start} ... ${end} markers`);
  return text.slice(0, a + start.length) + '\n' + body + '\n' + text.slice(b);
}

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
const surface = await listSurface(join(ROOT, 'dist/index.js'));
const tools = surface['tools/list'].tools;
const readOnly = tools.filter((t) => t.annotations?.readOnlyHint === true);
const changing = tools.filter((t) => t.annotations?.readOnlyHint !== true);
const destructive = changing.filter((t) => t.annotations?.destructiveHint === true);
const resources =
  surface['resources/list'].resources.length +
  surface['resources/templates/list'].resourceTemplates.length;
const prompts = surface['prompts/list'].prompts.length;

const status = `> **Status:** version \`${pkg.version}\`, ${tools.length} tools (${readOnly.length} read-only), ${resources} resources and ${prompts} prompts. The agent channel works on every plan, including Free; plan limits apply. Two transports: the hosted remote connector (\`https://go.setell.ai/api/mcp\`) and local stdio (\`npx -y @setell/mcp\`). The counts and tables below are generated from the server itself at each release.`;

const toolsSection = `Every tool declares \`readOnlyHint\`, \`destructiveHint\`, \`idempotentHint\` and \`openWorldHint\` per the MCP spec. ${tools.length} tools: ${readOnly.length} read-only and ${changing.length} that change something. ${destructive.length} are marked destructive: any tool that sends email, writes to QuickBooks or Xero, or records a customer or payment decision. The consequential tools also require \`confirmed: true\` (the calling agent's statement that the operator said yes), and the server enforces it. Sending a quote is two steps: \`setell_compose_quote\` returns a preview and a single-use confirmation token, and \`setell_send_quote\` uses it.

#### Read-only (${readOnly.length})

${table(readOnly)}

#### Changes something (${changing.length})

${table(changing)}`;

const before = readFileSync(README, 'utf8');
const after = between(between(before, 'status', status), 'tools', toolsSection);

if (check) {
  if (after !== before) {
    console.error(
      'README.md is out of date. Run: pnpm --filter @setell/mcp build && node packages/mcp-server/scripts/readme-tools.mjs',
    );
    process.exit(1);
  }
  console.log(
    `README.md matches the server: ${tools.length} tools, ${resources} resources, ${prompts} prompts.`,
  );
} else {
  writeFileSync(README, after);
  console.log(
    `README.md written: ${tools.length} tools, ${resources} resources, ${prompts} prompts.`,
  );
}
