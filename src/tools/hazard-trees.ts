/**
 * Hazard trees: one market's properties with a hazard tree, and one property's hazard trees.
 *
 *   setell_territory_hazard_tree_search  GET /api/mcp/v1/territory/hazard-trees/search
 *   setell_territory_hazard_tree_record  GET /api/mcp/v1/territory/hazard-trees/record
 *
 * Twins of the Studio tools territory_hazard_tree_search / territory_hazard_tree_record and of
 * the remote MCP tools of the same names; the backend runs the same service for every surface.
 * The daily limit arrives as a 200 with `{ ok: false, status: 'daily_limit', message, resetsAt }`
 * and is relayed as a normal result. The response schemas PASS THROUGH every field, so each tree's
 * `species`, `leafType` and `scoreText` (the words the record's tree row prints) reach the model.
 *
 * Every length is in whole feet (`nearestHighCrownGapFt`, `heightFt`, `distanceToBuildingFt`,
 * `crownGapFt`), rounded as the web app prints it; only a tree's `position` is in metres (east and
 * north of the building, for the site plan). A backend on the previous release answers in metres
 * (`*M`); that answer parses too and passes through unconverted.
 */
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { ApiError } from '../api-client.js';
import type { ToolRegistrationContext } from './index.js';
import { errorResultFromApi, successResultFromJson } from './_shared.js';

/** Any tool result the backend answers with 200: a page, a record, a status, the daily limit. */
export const HazardTreeResultSchema = z
  .object({ ok: z.boolean(), status: z.string() })
  .passthrough();

/** A length in whole feet; null where the backend has none (no High tree). */
const Feet = z.number().int().min(0);
/** A length in metres, as a backend on the previous release still sends it. */
const Metres = z.number().min(0);

/*
 * Each row, tree and building parses in feet (this release) OR in the previous release's metres
 * (`nearestHighCrownGapM`, `heightM`, `distanceToBuildingM`, `crownGapM`): the package can be
 * published before the web deploy, or run after a rollback. A metres answer passes through as the
 * backend sent it, unconverted.
 */

/** A search row's fields read here; every other field passes through. */
const HazardTreeSearchRowSchema = z.union([
  z.object({ buildingId: z.string(), nearestHighCrownGapFt: Feet.nullable() }).passthrough(),
  z.object({ buildingId: z.string(), nearestHighCrownGapM: Metres.nullable() }).passthrough(),
]);

/** A record tree's lengths, in feet (or the previous release's metres); `position` is in metres. */
const TreePosition = z.object({ xM: z.number(), yM: z.number() }).passthrough();
const HazardTreeRecordTreeSchema = z.union([
  z
    .object({
      treeKey: z.string(),
      heightFt: Feet,
      distanceToBuildingFt: Feet,
      crownGapFt: Feet,
      position: TreePosition,
    })
    .passthrough(),
  z
    .object({
      treeKey: z.string(),
      heightM: Metres,
      distanceToBuildingM: Metres,
      crownGapM: Metres,
    })
    .passthrough(),
]);

/** A search answer: a page's rows when it has them. */
export const HazardTreeSearchResultSchema = HazardTreeResultSchema.extend({
  buildings: z.array(HazardTreeSearchRowSchema).optional(),
}).passthrough();

/** A record answer: the property's lengths and its trees' when it has them. */
export const HazardTreeRecordResultSchema = HazardTreeResultSchema.extend({
  building: z
    .union([
      z.object({ nearestHighCrownGapFt: Feet.nullable() }).passthrough(),
      z.object({ nearestHighCrownGapM: Metres.nullable() }).passthrough(),
    ])
    .optional(),
  trees: z.array(HazardTreeRecordTreeSchema).optional(),
}).passthrough();

/** The model reads this when an address is passed as the id. */
const BUILDING_ID_HINT =
  'buildingId must be the id from a search result, not an address. To find a property by its ' +
  'address, call setell_territory_search with the address first, then use its buildingId.';

const SearchInputShape = {
  msa: z
    .string()
    .regex(/^US-CBSA-\d{5}$/)
    .optional()
    .describe('CBSA code such as "US-CBSA-40900". Omit for the first market with hazard trees.'),
  alarmOnly: z.boolean().optional().describe('Only properties with an alarm tree. Default false.'),
  outreachOnly: z
    .boolean()
    .optional()
    .describe('Only properties with a private-yard high or alarm tree within 10 ft. Default true.'),
  limit: z.number().int().min(1).max(25).optional().describe('Default 10.'),
  cursor: z.string().max(1024).optional().describe('nextCursor from a previous call.'),
};

const RecordInputShape = {
  buildingId: z
    .string()
    .uuid({ message: BUILDING_ID_HINT })
    .describe(
      'The property id (a UUID) from a search result, not an address. For an address, call ' +
        'setell_territory_search first and use its buildingId.',
    ),
};

/** How an agent names the structure: the same rule as the backend's tool text. */
const CLASS_WORDS =
  'buildingClass is commercial (say "building") or residential (a home: say "house").';

/** How an agent says a tree's species and score: the same rule as the backend's tool text. */
const SPECIES_SCORE_WORDS =
  'Say the score as scoreText gives it ("7.8 of 10"). Say the species as species gives it; when ' +
  'it is "Unknown species" (or "Unknown deciduous", "Unknown evergreen", "Unknown conifer"), ' +
  'never guess a species.';

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export function registerHazardTreeTools(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_territory_hazard_tree_search',
    {
      title: 'Setell hazard tree properties',
      description:
        'Properties in one market with a hazard tree: a tree tall enough and close enough to reach ' +
        'the building or house if it fails. Most alarm trees first, then the nearest high-tier ' +
        'crown. Each row has buildingId, address (null when none is on file), dataCredit (the ' +
        'credit line its address needs, or null), buildingClass, ' +
        'footprintSqft (the measured footprint in square feet, null when none is on file; it tells ' +
        'apart two buildings at one address), alarmCount, highTreeCount, mediumTreeCount and ' +
        'nearestHighCrownGapFt (whole feet from the crown edge to the wall; 0 means over the roof). ' +
        `${CLASS_WORDS} msa is a CBSA code such as "US-CBSA-40900"; omit it for the first market on ` +
        'this account with hazard trees. outreachOnly (default true) keeps the properties where a ' +
        'private-yard high or alarm tree is within 10 ft; alarmOnly keeps properties with an alarm ' +
        "tree. Properties whose address is on the operator's do-not-mail list are left out. " +
        'disclosures holds the data credit lines the addresses require: show each one with the ' +
        'list. Pass nextCursor as cursor for the next page. Read-only.',
      annotations: { title: 'Setell hazard tree properties', ...READ_ONLY },
      inputSchema: SearchInputShape,
    },
    async (params) => {
      const p = params as z.infer<z.ZodObject<typeof SearchInputShape>>;
      try {
        const data = await ctx.api.get(
          '/api/mcp/v1/territory/hazard-trees/search',
          HazardTreeSearchResultSchema,
          {
            msa: p.msa,
            alarmOnly: p.alarmOnly === undefined ? undefined : String(p.alarmOnly),
            outreachOnly: p.outreachOnly === undefined ? undefined : String(p.outreachOnly),
            limit: p.limit,
            cursor: p.cursor,
          },
        );
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) {
          return errorResultFromApi(err, 'setell_territory_hazard_tree_search');
        }
        throw err;
      }
    },
  );

  server.registerTool(
    'setell_territory_hazard_tree_record',
    {
      title: 'Setell hazard tree record',
      description:
        "One property's hazard trees: its buildingClass, the counts, then up to 10 trees worst " +
        'first, each with its species, leafType, tier, score and maximum, scoreText, alarm and ' +
        'alarm text, the score factors with their reasons, heightFt and where the height comes ' +
        'from, distanceToBuildingFt (to the building or house), crownGapFt, private yard or city ' +
        'tree, likely genus, and position (metres east and north of the building or house, for ' +
        'the site plan). Every length named Ft is in whole feet; say feet. ' +
        `${SPECIES_SCORE_WORDS} ${CLASS_WORDS} drought and sources are given once ` +
        'for the property. treesOmitted counts the trees not listed. status none = no hazard tree ' +
        "reaches this property; status daily_limit = today's limit is reached: relay the message " +
        'and resetsAt. Say "hazard tree", and say that an arborist checks decay, cracks and lean on ' +
        'site. Read-only.',
      annotations: { title: 'Setell hazard tree record', ...READ_ONLY },
      inputSchema: RecordInputShape,
    },
    async (params) => {
      const { buildingId } = params as z.infer<z.ZodObject<typeof RecordInputShape>>;
      try {
        const data = await ctx.api.get(
          '/api/mcp/v1/territory/hazard-trees/record',
          HazardTreeRecordResultSchema,
          { buildingId },
        );
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) {
          return errorResultFromApi(err, 'setell_territory_hazard_tree_record');
        }
        throw err;
      }
    },
  );
}
