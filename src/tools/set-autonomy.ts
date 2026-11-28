/**
 * setell_set_autonomy — change one (actionClass, mode) pair.
 *
 * Mutating tool. Per CLAUDE.md *Product Surface Architecture* parity: every
 * capability is reachable from every surface. Setting autonomy in Settings
 * UI and setting it via this MCP tool both write to the same
 * `UserAutonomyPolicy` row.
 *
 * Modes:
 *   - WATCH: Setell pauses on every WARN/FLAG pricing-analyst verdict.
 *            Allowed for all plans (downgrade path).
 *   - TRUST: WARN auto-proceeds with a surfaced note; FLAG still asks.
 *            Requires a paid plan (Solo and up).
 *   - AUTO:  WARN auto-proceeds silently; FLAG still asks (load-bearing).
 *            Requires Business or Pro.
 *
 * The two paid modes sit on SEPARATE gates on the backend — `canUseTrustMode`
 * (any paid tier) and `canUseAutoMode` (Business/Pro only). Do not collapse
 * them back into one "non-WATCH needs Business or Pro" claim: that phrasing
 * tells a Solo operator to buy Business for a mode they already have.
 *
 * The atomic correctness guards on send_quote (QuoteSendConfirmation
 * token, single-use updateMany) stay in force regardless of mode.
 *
 * Maps to POST /api/mcp/v1/autonomy { actionClass, mode }.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import {
  AutonomyActionClassSchema,
  AutonomyModeSchema,
  AutonomyResponseSchema,
  errorResultFromApi,
  successResultFromJson,
} from './_shared.js';

const InputShape = {
  actionClass: AutonomyActionClassSchema.describe(
    'The action class to configure: `send_quote`, or `xero_write_approved` (needs Xero connected, otherwise not_connected): WATCH asks "Customer approved. Add to Xero?" before a customer-approved quote is written into Xero; TRUST or AUTO writes it automatically. Or `send_mail`: WATCH sends a previewed mail campaign only after the owner says yes; TRUST or AUTO sends a previewed campaign without asking again. The preview and the monthly card cap always apply.',
  ),
  mode: AutonomyModeSchema.describe(
    'WATCH (default — pause on every pushback), TRUST (auto-proceed on WARN with a note, ask on FLAG), or AUTO (auto-proceed on WARN silently, ask on FLAG). WATCH is any plan; TRUST requires a paid plan (Solo and up); AUTO requires Business or Pro.',
  ),
};

export function registerSetAutonomyTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_set_autonomy',
    {
      title: 'Set Setell autonomy mode',
      description:
        "Set the operator's autonomy mode for one action class. WATCH " +
        'pauses on every WARN/FLAG pricing-analyst verdict (maximum HITL); ' +
        'TRUST auto-proceeds on WARN with a surfaced note and asks on FLAG; ' +
        'AUTO auto-proceeds on WARN silently. FLAG always asks regardless ' +
        'of mode. Atomic correctness guards (preview-then-confirm tokens, ' +
        'single-use sends) stay in force in every mode. Confirm with the ' +
        'operator before flipping a mode on their behalf — this changes ' +
        'how Setell behaves on future sends. Action classes: send_quote, ' +
        'xero_write_approved (needs Xero connected), and send_mail (WATCH ' +
        'sends a previewed mail campaign only after the owner says yes; ' +
        'TRUST or AUTO sends it without asking again).',
      annotations: {
        title: 'Set Setell autonomy mode',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: InputShape,
    },
    async (params) => {
      const body = params as z.infer<z.ZodObject<typeof InputShape>>;
      try {
        const data = await ctx.api.post('/api/mcp/v1/autonomy', AutonomyResponseSchema, body);
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_set_autonomy');
        throw err;
      }
    },
  );
}
