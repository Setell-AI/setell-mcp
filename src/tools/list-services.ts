/**
 * setell_list_services — the operator's OWN service catalog.
 *
 * These are not Setell's services. They are the ones this operator defined
 * for their business — what each one is, the variables that move its price,
 * how they structure a quote for it, and when in the year they offer it.
 *
 * Each entry carries `blockers`: what still stands between a draft definition
 * and being live. Relay those verbatim — they are the fix instructions.
 *
 * Read-only. Maps to GET /api/mcp/v1/services.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  ServicesListResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

export function registerListServicesTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_list_services',
    {
      title: 'Operator service catalog',
      description:
        'List the services THIS operator has defined for their own business — ' +
        'name, price drivers, quote structure, season, and status ' +
        '(DRAFT/ACTIVE/ARCHIVED). Each entry includes `blockers`: what still ' +
        'stands between a draft and going live. `inSeasonNow` answers "what ' +
        'can we sell right now". It shows which services already exist and ' +
        'which drafts are ready for setell_set_service_status. Read-only.',
      inputSchema: {
        status: z
          .enum(['DRAFT', 'ACTIVE', 'ARCHIVED'])
          .optional()
          .describe('Filter to one status. Omit for all.'),
      },
      annotations: {
        title: 'Operator service catalog',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ status }) => {
      try {
        const data = await ctx.api.get('/api/mcp/v1/services', ServicesListResponseSchema, {
          ...(status ? { status } : {}),
        });
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_list_services');
        throw err;
      }
    },
  );
}
