/**
 * setell_get_roof_condition — the measured roof record for a job's site
 * address: current state, observed condition, and change over time.
 *
 * CUSTOMER DOOR (founder rulings 2026-10-19): the record carries no source,
 * survey date or sensor detail — observations are opaque `obs-<n>` ids with
 * whole years before now, and this description advertises nothing else.
 *
 * Per market, per account. Without this building's market on the account the
 * API answers 402 with a teaser: whether a record exists and how many
 * observations, and NO measurements. The calling agent must relay that as it
 * stands, and never fill the gap with an estimate.
 *
 * CORPUS-ONLY: this never triggers an imagery fetch, so an agent cannot spend a
 * public GIS server's goodwill budget implicitly. `hasRecord: false` is an
 * honest data condition naming the one action that produces the record.
 *
 * THE AGE WALL: nothing here dates a ROOF. An observation's `yearsAgo` is a
 * fact about the survey, and a "dramatic change" dates the CHANGE between two
 * observations, never the roof. The one age statement is the property record's likely-age
 * band, in places where the age model was measured (docs/ROOF-AGE.md).
 * Read-only. Maps to GET /api/mcp/v1/roof?jobId=...
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import { RoofRecordResponseSchema, errorResultFromApi, successResultFromJson } from './_shared.js';

const InputShape = {
  jobId: z
    .string()
    .min(1)
    .max(64)
    .describe(
      'The job whose roof record to read. Find it via setell_find_jobs or the ' +
        'setell://jobs resource.',
    ),
};

export function registerGetRoofConditionTool(
  server: McpServer,
  ctx: ToolRegistrationContext,
): void {
  server.registerTool(
    'setell_get_roof_condition',
    {
      title: 'Setell roof record',
      description:
        "The measured roof record for a job's site address — its current state, " +
        'observed condition and change over time: roof area, slope, rooftop ' +
        'equipment count, the surface/defect `findings` with per-finding confidence ' +
        'and severity, the explicit `notAssessed` list of what could NOT be checked ' +
        'and why, the `observations` on file (opaque ids, oldest first, with whole ' +
        'years before now), and any visible dramatic change between consecutive ' +
        'observations (`yearsBetween`, colour shift `deltaE`). ALWAYS relay ' +
        '`notAssessed` alongside the findings and always relay the `disclosures` — ' +
        'they are measured limits, not boilerplate, and findings reported without ' +
        'them read as a completed inspection, which this is not. NEVER infer a ' +
        'roof’s AGE or remaining life from this data: it carries none. A likely-age ' +
        'band exists only on the property record (setell_get_property_record, ' +
        'condition.age), where the age model was measured. Roof Intelligence, in the ' +
        'markets on this account only: a 402 means it is not on for this market. Say that ' +
        'and state NO measurements. Read-only.',
      annotations: {
        title: 'Setell roof record',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: InputShape,
    },
    async (params) => {
      const { jobId } = params as z.infer<z.ZodObject<typeof InputShape>>;
      try {
        const data = await ctx.api.get('/api/mcp/v1/roof', RoofRecordResponseSchema, { jobId });
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_get_roof_condition');
        throw err;
      }
    },
  );
}
