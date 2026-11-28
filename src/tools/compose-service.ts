/**
 * setell_compose_service — wire SEVERAL capability modules in one call.
 *
 * This is the "build me a service that works the way I work" call: an agent
 * reads the catalog, decides a wiring across stages (pricing, proposal,
 * delivery, follow-up), and submits it as one composition.
 *
 * VALIDATE-ALL-THEN-WRITE on the backend: if any module in the batch is
 * invalid, nothing is written. A half-applied composition would leave the
 * operator running a configuration neither they nor the agent described.
 *
 * Always run it once with `dryRun: true` and show the operator the combined
 * diff before applying — a composition can move several real settings at once.
 *
 * Maps to POST /api/mcp/v1/capabilities/compose.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  ComposeCapabilitiesResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

export function registerComposeServiceTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_compose_service',
    {
      title: 'Compose a Setell service',
      description:
        'Wire several Setell capability modules at once — the composition ' +
        'call. Each entry is {moduleKey, enabled?, config?} using keys and ' +
        'schemas from setell_list_capabilities; config patches are partial. ' +
        'All-or-nothing: an invalid entry rejects the whole composition. Run ' +
        'with dryRun: true first and confirm the combined diff with the ' +
        'operator before applying.',
      inputSchema: {
        modules: z
          .array(
            z.object({
              moduleKey: z.string().min(1).max(64),
              enabled: z.boolean().optional(),
              config: z.record(z.string(), z.unknown()).optional(),
            }),
          )
          .min(1)
          .max(25)
          .describe('The modules to wire. One entry per module key.'),
        dryRun: z
          .boolean()
          .optional()
          .describe('Preview only — compute the combined diff and write nothing.'),
      },
      annotations: {
        title: 'Compose a Setell service',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ modules, dryRun }) => {
      try {
        const data = await ctx.api.post(
          '/api/mcp/v1/capabilities/compose',
          ComposeCapabilitiesResponseSchema,
          { modules, dryRun },
        );
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_compose_service');
        throw err;
      }
    },
  );
}
