/**
 * setell_scan_roof_area — territory triage: score every already-analysed roof
 * inside a bounding box, worst-first.
 *
 * Per market, per account (402 without the market: say it is not on, state no scores).
 * CORPUS-ONLY: reads what has already been derived and never fetches imagery,
 * so it cannot "analyse" an area on request; `notYetDerived` is the honest
 * coverage gap and must be relayed, because an under-derived area is NOT a
 * clean area.
 *
 * `conditionScore` is a TRIAGE RANK — never a condition grade, and never an age
 * or remaining-life claim. Read-only. Maps to GET /api/mcp/v1/roof-area.
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import { RoofAreaResponseSchema, errorResultFromApi, successResultFromJson } from './_shared.js';

const InputShape = {
  minLat: z.number().describe('South edge of the bounding box.'),
  minLon: z.number().describe('West edge of the bounding box.'),
  maxLat: z.number().describe('North edge of the bounding box.'),
  maxLon: z.number().describe('East edge of the bounding box.'),
  lowSlopeOnly: z
    .boolean()
    .optional()
    .describe('Only flat/low-slope roofs — the commercial cut, where the engine is strongest.'),
  minFootprintSqft: z.number().optional().describe('Screen out small structures (sheds, garages).'),
  includeFindings: z
    .boolean()
    .optional()
    .describe(
      'Attach what the engine found on the top-ranked roofs — defect, plain-language ' +
        'summary, severity, per-finding confidence and evidence — plus that roof’s ' +
        'notAssessed list. Use it when the question is what is WRONG with a roof rather ' +
        'than which roof to visit; it is the only way to get defect detail for a ' +
        'building with no job (a prospect). ALWAYS relay notAssessed with the findings.',
    ),
};

export function registerScanRoofAreaTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_scan_roof_area',
    {
      title: 'Setell roof area scan',
      description:
        'Score every already-analysed roof inside a bounding box, worst-first, for ' +
        'planning where to knock. Each roof carries conditionScore (0-100) WITH the ' +
        'components that produced it, roof area, low-slope flag and observedYearsAgo ' +
        '(roughly how long ago the roof was last read). When components.changeBaseline ' +
        'is set, the roof reads worse or better than an earlier read about yearsAgo ' +
        'years ago — speak of change over time, never a date or a source. ' +
        'ALWAYS relay `scored` vs `notYetDerived` — an area with ' +
        'few analysed roofs is a coverage gap, not a clean area. conditionScore is a ' +
        'TRIAGE RANK: never present it as a condition grade, and never infer a roof’s ' +
        'age or remaining life from it. Set `includeFindings` to also get what the ' +
        'engine FOUND on the top-ranked roofs plus each one’s `notAssessed` refusals — ' +
        'the only way to get defect detail for a building with no job. Corpus-only — it ' +
        'cannot analyse an area on request. Max ~25 km² per scan; larger areas go in ' +
        'sections. Roof Intelligence, in the markets on this account only: a 402 means it is ' +
        'not on for this market. Say that and state NO scores. Read-only.',
      annotations: {
        title: 'Setell roof area scan',
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
      inputSchema: InputShape,
    },
    async (params) => {
      const p = params as z.infer<z.ZodObject<typeof InputShape>>;
      try {
        const data = await ctx.api.get('/api/mcp/v1/roof-area', RoofAreaResponseSchema, {
          minLat: String(p.minLat),
          minLon: String(p.minLon),
          maxLat: String(p.maxLat),
          maxLon: String(p.maxLon),
          ...(p.lowSlopeOnly === undefined ? {} : { lowSlopeOnly: String(p.lowSlopeOnly) }),
          ...(p.minFootprintSqft === undefined
            ? {}
            : { minFootprintSqft: String(p.minFootprintSqft) }),
          ...(p.includeFindings === undefined
            ? {}
            : { includeFindings: String(p.includeFindings) }),
        });
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_scan_roof_area');
        throw err;
      }
    },
  );
}
