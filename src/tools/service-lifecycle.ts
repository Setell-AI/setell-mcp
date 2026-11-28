/**
 * setell_set_service_status — publish or archive an operator's own service.
 *
 * PUBLISH takes a definition live: from that point the service is matched
 * against inbound work, its drivers steer what the drafter asks for, and its
 * lane accumulates pricing history. It REFUSES on blockers rather than
 * shipping a definition that will misbehave — relay the blocker list, fix the
 * definition with setell_define_service, and publish again.
 *
 * ARCHIVE is not a delete. The service keeps its pricing lane and everything
 * it taught the engine, so the roofer who archives snow removal in April
 * re-publishes in November onto a warm baseline instead of starting cold.
 * Say that when you archive — an operator who thinks they are deleting their
 * winter pricing history will hesitate, and they would be wrong to.
 *
 * Confirm with the operator before either action. Maps to
 * POST /api/mcp/v1/services/lifecycle.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  ServiceReportResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

export function registerServiceLifecycleTool(
  server: McpServer,
  ctx: ToolRegistrationContext,
): void {
  server.registerTool(
    'setell_set_service_status',
    {
      title: 'Publish or archive an operator service',
      description:
        'Take one of the operator’s own services live (publish) or stop ' +
        'offering it (archive). Publish refuses while `blockers` remain and ' +
        'returns them as the fix list. Archive is NOT a delete — the service ' +
        'keeps its pricing lane and its learned history, so re-publishing next ' +
        'season resumes warm. Confirm with the operator first; use dryRun to ' +
        'preview.',
      inputSchema: {
        slug: z.string().min(2).max(48).describe('The service handle, e.g. "snow-removal".'),
        action: z.enum(['publish', 'archive']),
        dryRun: z.boolean().optional().describe('Preview only — write nothing.'),
      },
      annotations: {
        title: 'Publish or archive an operator service',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ slug, action, dryRun }) => {
      try {
        const data = await ctx.api.post(
          '/api/mcp/v1/services/lifecycle',
          ServiceReportResponseSchema,
          { slug, action, dryRun },
        );
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_set_service_status');
        throw err;
      }
    },
  );
}
