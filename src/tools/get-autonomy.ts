/**
 * setell_get_autonomy — list the caller's per-action-class autonomy modes.
 *
 * Reflects whatever the operator currently has configured in
 * `UserAutonomyPolicy`. The backend lists send_quote, send_follow_up,
 * xero_write_approved and send_mail; a class added later passes through
 * (the listed actionClass is a string, not an enum), so a new class never
 * breaks this tool.
 *
 * `canConfigure` reports the TRUST gate only (`canUseTrustMode` on the
 * backend — any paid plan, Solo and up). It is false for free-tier users:
 * they can read their own modes (always WATCH absent a row), but
 * setell_set_autonomy with TRUST or AUTO will 402. AUTO sits one rung
 * higher (`canUseAutoMode` — Business or Pro), so `canConfigure: true`
 * does NOT imply AUTO is available.
 *
 * Read-only. Maps to GET /api/mcp/v1/autonomy.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import { AutonomyResponseSchema, errorResultFromApi, successResultFromJson } from './_shared.js';

export function registerGetAutonomyTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_get_autonomy',
    {
      title: 'Setell autonomy modes',
      description:
        "Show the operator's per-action-class autonomy modes. " +
        'For each action class (send_quote, send_follow_up, xero_write_approved, and send_mail for sending previewed mail campaigns), returns the mode: ' +
        'WATCH (Setell pauses on WARN+FLAG pricing verdicts), TRUST ' +
        '(auto-proceed on WARN with a surfaced note, ask on FLAG), or AUTO ' +
        '(auto-proceed on WARN silently, ask on FLAG). FLAG always asks ' +
        'regardless of mode — load-bearing safety floor. Also returns ' +
        '`canConfigure` (TRUST needs a paid plan, Solo and up; AUTO needs ' +
        'Business or Pro). Read-only.',
      annotations: {
        title: 'Setell autonomy modes',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async () => {
      try {
        const data = await ctx.api.get('/api/mcp/v1/autonomy', AutonomyResponseSchema);
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_get_autonomy');
        throw err;
      }
    },
  );
}
