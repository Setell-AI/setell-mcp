/**
 * setell_configure_capability — change ONE capability module.
 *
 * `config` is a PARTIAL patch: it is merged over the module's current
 * effective config and then validated in full, so a single field can be
 * changed without restating the rest. `enabled` is only honored for modules
 * the catalog marks `toggleable`; asking to disable a structural module
 * returns a clear error rather than silently doing nothing.
 *
 * `dryRun: true` returns the identical report and writes nothing — use it to
 * show the operator exactly what would move before it moves. The report's
 * `changes` (what moved) and `skipped` (asked for, deliberately not done)
 * are both meant to be narrated honestly.
 *
 * Maps to POST /api/mcp/v1/capabilities/configure.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  ConfigureCapabilityResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

export function registerConfigureCapabilityTool(
  server: McpServer,
  ctx: ToolRegistrationContext,
): void {
  server.registerTool(
    'setell_configure_capability',
    {
      title: 'Configure a Setell capability',
      description:
        'Change one Setell capability module (from setell_list_capabilities). ' +
        'config is a partial patch merged over the current settings and ' +
        'validated against that module’s schema; enabled only applies to ' +
        'toggleable modules. Pass dryRun: true to preview the diff without ' +
        'writing. Confirm changes with the operator — some modules move real ' +
        'settings (autonomy, payment terms, data-sharing opt-in).',
      inputSchema: {
        moduleKey: z
          .string()
          .min(1)
          .max(64)
          .describe('Module key from setell_list_capabilities, e.g. "followup.cadence".'),
        enabled: z
          .boolean()
          .optional()
          .describe('Switch the module on/off. Only valid for toggleable modules.'),
        config: z
          .record(z.string(), z.unknown())
          .optional()
          .describe(
            'Partial config patch. Fields must match the module’s configSchema; ' +
              'omitted fields keep their current values.',
          ),
        dryRun: z
          .boolean()
          .optional()
          .describe('Preview only — compute the diff and write nothing.'),
      },
      annotations: {
        title: 'Configure a Setell capability',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ moduleKey, enabled, config, dryRun }) => {
      try {
        const data = await ctx.api.post(
          '/api/mcp/v1/capabilities/configure',
          ConfigureCapabilityResponseSchema,
          { moduleKey, enabled, config, dryRun },
        );
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_configure_capability');
        throw err;
      }
    },
  );
}
