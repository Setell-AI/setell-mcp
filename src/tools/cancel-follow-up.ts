/**
 * setell_cancel_follow_up — cancel a follow-up email that is still a
 * Watch-mode draft or is scheduled for later, by the followUpId
 * setell_nudge_customer returned. A sent, already cancelled or unknown id
 * returns not_found.
 *
 * Maps to POST /api/mcp/v1/follow-ups/cancel.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  CancelFollowUpResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

const InputShape = {
  followUpId: z
    .string()
    .min(1)
    .max(64)
    .describe('The followUpId returned by setell_nudge_customer.'),
};

export function registerCancelFollowUpTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_cancel_follow_up',
    {
      title: 'Cancel a Setell follow-up email',
      description:
        'Cancel a follow-up email that is still a Watch-mode draft or is scheduled for later, by the followUpId setell_nudge_customer returned. A follow-up already sent or cancelled returns not_found.',
      annotations: {
        title: 'Cancel a Setell follow-up email',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: InputShape,
    },
    async (params) => {
      const { followUpId } = params as z.infer<z.ZodObject<typeof InputShape>>;
      try {
        const data = await ctx.api.post(
          '/api/mcp/v1/follow-ups/cancel',
          CancelFollowUpResponseSchema,
          { followUpId },
        );
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_cancel_follow_up');
        throw err;
      }
    },
  );
}
