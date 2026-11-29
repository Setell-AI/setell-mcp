/**
 * setell_nudge_customer — an operator-asked follow-up email to a job's
 * customer, under the operator's `send_follow_up` autonomy mode.
 *
 *   - Watch (the default): the first call sends NOTHING. It returns
 *     status needs_confirmation, a preview (recipient, text, send time) and a
 *     confirmationToken. The calling agent shows the operator the preview and,
 *     after a clear yes, calls again with jobId + confirmationToken only.
 *   - Trust / Auto: the first call sends at once, or schedules when sendAt is
 *     given.
 *
 * A scheduled follow-up is cancelled instead of sent when the customer replies
 * first. Every send carries a per-follow-up idempotency key on the backend.
 *
 * Maps to POST /api/mcp/v1/follow-ups.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  NudgeCustomerResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

// Shared word for word with src/lib/mcp-remote/manifest.ts.
const DESCRIPTION =
  "Email the job's customer a follow-up, under the operator's send_follow_up autonomy " +
  'mode. In Watch mode (the default) the first call sends nothing: it returns ' +
  'status needs_confirmation, a preview and a confirmationToken. Show the operator the ' +
  'recipient, the text and the send time, and wait for a clear yes; then call again ' +
  'with only jobId and confirmationToken. In Trust or Auto the first call sends at ' +
  'once, or schedules when sendAt is given. When the operator names a day or time, ' +
  'pass sendAt and never send now. A scheduled follow-up is not sent if the customer ' +
  'replies first; setell_cancel_follow_up cancels one.';

const InputShape = {
  jobId: z.string().min(1).max(64).describe('The job whose customer gets the follow-up.'),
  message: z
    .string()
    .min(1)
    .max(2000)
    .optional()
    .describe(
      'The follow-up text. Omitted: a short check-in on the quote. Leave out on the confirming call.',
    ),
  sendAt: z
    .string()
    .datetime()
    .optional()
    .describe(
      "ISO 8601 datetime (e.g. '2026-06-23T13:00:00Z'), 1 minute to 30 days ahead. Pass it whenever the operator names a day or time. Leave out on the confirming call.",
    ),
  confirmationToken: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe(
      'The confirmationToken from a Watch-mode draft, passed verbatim after the operator says yes. Single-use, 15-minute TTL.',
    ),
};

export function registerNudgeCustomerTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_nudge_customer',
    {
      title: 'Send a Setell follow-up email',
      description: DESCRIPTION,
      annotations: {
        title: 'Send a Setell follow-up email',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: false,
        openWorldHint: true,
      },
      inputSchema: InputShape,
    },
    async (params) => {
      const body = params as z.infer<z.ZodObject<typeof InputShape>>;
      try {
        // noRetry: an email send is never retried by the client. A retry after
        // the email left but before the answer arrived would draft or send a
        // second follow-up.
        const data = await ctx.api.post(
          '/api/mcp/v1/follow-ups',
          NudgeCustomerResponseSchema,
          body,
          { noRetry: true },
        );
        const result = successResultFromJson(data);
        if (data.status === 'needs_confirmation') {
          // Say in words, before the JSON, that nothing went out.
          result.content.unshift({
            type: 'text',
            text:
              `No email was sent. Draft to ${data.preview.to}` +
              (data.preview.sendAt ? `, to go out at ${data.preview.sendAt}` : '') +
              '. Show the operator the recipient, text and send time, and call again with ' +
              'jobId and confirmationToken only after a clear yes.',
          });
        }
        return result;
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_nudge_customer');
        throw err;
      }
    },
  );
}
