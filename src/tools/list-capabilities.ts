/**
 * setell_list_capabilities — the composable-capability catalog + the
 * operator's current wiring.
 *
 * Setell's pipeline is a set of independently composable modules (intake,
 * pricing, proposal, delivery, follow-up). This tool is the discovery call:
 * it returns every module with its JSON Schema, whether it can be switched
 * off, where its state actually lives, and how this operator has it wired —
 * so a calling agent can construct a valid change without guessing our
 * shapes or hardcoding a copy of them.
 *
 * setell_configure_capability and setell_compose_service take its module ids.
 * Read-only. Maps to GET /api/mcp/v1/capabilities.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  CapabilitiesListResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

export function registerListCapabilitiesTool(
  server: McpServer,
  ctx: ToolRegistrationContext,
): void {
  server.registerTool(
    'setell_list_capabilities',
    {
      title: 'Setell composable capabilities',
      description:
        "List Setell's composable capability modules — the pipeline stages " +
        '(pricing, proposal, delivery, follow-up) an operator can wire to ' +
        'their own preferences — with each module’s JSON config schema, ' +
        'defaults, whether it can be switched off, where its state is stored, ' +
        'and how this operator currently has it set. Also returns recent ' +
        'changes. setell_configure_capability and setell_compose_service ' +
        'take the module ids it returns. Read-only.',
      annotations: {
        title: 'Setell composable capabilities',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const data = await ctx.api.get('/api/mcp/v1/capabilities', CapabilitiesListResponseSchema);
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_list_capabilities');
        throw err;
      }
    },
  );
}
