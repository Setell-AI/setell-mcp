// Starts a built @setell/mcp server (dist/index.js) with a placeholder key and
// returns what it serves: tools/list, resources/list, resources/templates/list
// and prompts/list. The server always boots and registers its surface without a
// real key (the Glama invariant), so this works with no Setell account.
// Used by readme-tools.mjs and release-check.mjs.
import { spawn } from 'node:child_process';

export function listSurface(entry) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [entry], {
      env: { ...process.env, SETELL_EXTENSION_KEY: 'setell_ext_PLACEHOLDER_surface_check' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const want = new Map([
      [2, 'tools/list'],
      [3, 'resources/list'],
      [4, 'resources/templates/list'],
      [5, 'prompts/list'],
    ]);
    const got = {};
    let buf = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`server did not answer: still waiting on ${[...want.values()].join(', ')}`));
    }, 15000);
    child.stdout.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.error) {
          clearTimeout(timer);
          child.kill();
          reject(new Error(`${want.get(msg.id) ?? msg.id}: ${msg.error.message}`));
          return;
        }
        if (want.has(msg.id)) {
          got[want.get(msg.id)] = msg.result;
          want.delete(msg.id);
        }
        if (want.size === 0) {
          clearTimeout(timer);
          child.kill();
          resolve(got);
        }
      }
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk;
    });
    child.on('exit', (code) => {
      if (want.size === 0) return;
      clearTimeout(timer);
      reject(
        new Error(
          `${entry} exited (code ${code}) before answering: ${stderr.trim().slice(0, 500)}`,
        ),
      );
    });
    child.on('error', reject);
    const send = (m) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
    send({
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'surface-check', version: '0' },
      },
    });
    send({ method: 'notifications/initialized' });
    for (const [id, method] of want) send({ id, method });
  });
}
