/**
 * setell_define_service — the operator authors a service of their own.
 *
 * This is the platform tier: a roofing contractor adding snow removal for the
 * winter does not wait on a Setell release. They (or you, on their behalf)
 * describe the service — what moves its price, how a quote for it is
 * structured, when in the year they run it — and it becomes a first-class lane
 * in the same pricing engine that handles their roofs.
 *
 * Two things to hold onto when using this tool:
 *
 *   1. A definition NEVER contains prices. It cannot: the schema has no price
 *      field. Line quantities bind to declared drivers; the money comes from
 *      the operator's own history. Do not try to work around this — pricing a
 *      service for an operator from your own priors is exactly the failure the
 *      product refuses.
 *   2. `jobType` is the pricing lane, unique per operator. Leave it unset and
 *      it defaults to the slug. Two services can never share a lane.
 *
 * `service` is a PARTIAL patch keyed by `slug` — change one keyword without
 * restating the drivers. `dryRun: true` returns the identical report and
 * writes nothing. The report's `blockers` are what still stand between this
 * definition and publishing; relay them honestly rather than claiming success.
 *
 * Maps to POST /api/mcp/v1/services.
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

const DriverSchema = z.object({
  key: z.string().min(2).max(48).describe('snake_case identifier, e.g. "driveway_length_ft".'),
  label: z.string().min(2).max(80).describe('What to call it when asking the customer.'),
  type: z.enum(['NUMBER', 'TEXT', 'CHOICE', 'BOOLEAN']),
  unit: z.string().max(24).optional().describe('Unit of the value itself, e.g. "ft".'),
  choices: z
    .array(z.string().min(1).max(60))
    .min(2)
    .max(20)
    .optional()
    .describe('Required for CHOICE, invalid otherwise.'),
  required: z.boolean().optional().describe('Defaults to true.'),
  fillSource: z
    .enum(['CUSTOMER', 'OPERATOR', 'DERIVED'])
    .optional()
    .describe('Who supplies it. Defaults to CUSTOMER.'),
});

const LineSchema = z.object({
  description: z.string().min(2).max(200),
  unit: z.string().min(1).max(24).optional().describe('Defaults to "each".'),
  quantityDriverKey: z
    .string()
    .min(2)
    .max(48)
    .optional()
    .describe('Binds this line’s quantity to a declared driver key. No price field exists.'),
  note: z
    .string()
    .max(300)
    .optional()
    .describe('Scope/exclusions for the drafter, not the customer.'),
});

export function registerDefineServiceTool(server: McpServer, ctx: ToolRegistrationContext): void {
  server.registerTool(
    'setell_define_service',
    {
      title: 'Define an operator service',
      description:
        'Create or update one of THIS operator’s own services (e.g. a roofer ' +
        'adding snow removal for the winter). Partial patch keyed by slug. A ' +
        'definition declares price DRIVERS and a structure-only line skeleton — ' +
        'it cannot contain prices, by design; pricing comes from the operator’s ' +
        'own history. Use dryRun: true to preview. Relay the report’s `blockers` ' +
        'honestly — the service is not live until it is published.',
      inputSchema: {
        slug: z
          .string()
          .min(2)
          .max(48)
          .describe('kebab-case handle, e.g. "snow-removal". Addresses the service.'),
        name: z.string().min(2).max(80).optional(),
        summary: z.string().max(300).nullable().optional(),
        jobType: z
          .string()
          .min(2)
          .max(64)
          .optional()
          .describe('Pricing lane key, unique per operator. Defaults to the slug.'),
        unit: z.string().min(1).max(24).optional().describe('How the service is measured.'),
        keywords: z
          .array(z.string().min(2).max(40))
          .max(25)
          .optional()
          .describe('Words that identify this service in an inbound email.'),
        drivers: z.array(DriverSchema).max(25).optional(),
        lineTemplate: z.array(LineSchema).max(40).optional(),
        seasonStartMonth: z
          .number()
          .int()
          .min(1)
          .max(12)
          .nullable()
          .optional()
          .describe('1-12. Wraps the year end (11 with end 3 = Nov-Mar).'),
        seasonEndMonth: z.number().int().min(1).max(12).nullable().optional(),
        dryRun: z.boolean().optional().describe('Preview only — write nothing.'),
      },
      annotations: {
        title: 'Define an operator service',
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ dryRun, ...service }) => {
      try {
        const data = await ctx.api.post(
          '/api/mcp/v1/services',
          ServiceReportResponseSchema,
          // Undefined keys are dropped by JSON serialization, so this stays a
          // true partial patch — the server merges it over what's stored.
          { service, dryRun },
        );
        return successResultFromJson(data);
      } catch (err) {
        if (err instanceof ApiError) return errorResultFromApi(err, 'setell_define_service');
        throw err;
      }
    },
  );
}
