/**
 * Tool registry for @setell/mcp.
 *
 * Each tool is a self-contained module exporting a `register()` function. The
 * registry pattern matches `src/types/boxx-tools.ts` (the in-app tool input
 * registry) so adding a new tool is one new file + one import here.
 *
 * Sprint 1 surface (read-only):
 *   - setell_get_health  — health probe + plan tier + integration status
 *   - setell_find_jobs   — filter jobs by status / customer email / limit
 *
 * Sprint 2+ will add the remaining read-only tools
 * (setell_find_customers, setell_get_revenue_summary, setell_list_templates,
 * setell_get_pricing_signal). Sprint 4 adds the two mutators.
 *
 * Every tool MUST be annotated with `readOnlyHint: true` (sprint 1 is read-only)
 * and `title` — per BET-3-SETELL-MCP-V0.md §9, missing annotations is the #1
 * directory-rejection reason. We bake them in from v0.
 */

import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { SetellApiClient } from '../api-client.js';
import { registerGetHealthTool } from './get-health.js';
import { registerFindJobsTool } from './find-jobs.js';
import { registerGetQuoteTool } from './get-quote.js';
import { registerFindCustomerTool } from './find-customer.js';
import { registerGetMorningBriefTool } from './get-morning-brief.js';
import { registerGetPricingSignalTool } from './get-pricing-signal.js';
import { registerProposePartsListTool } from './propose-parts-list.js';
import { registerGetAutonomyTool } from './get-autonomy.js';
import { registerSetAutonomyTool } from './set-autonomy.js';
import { registerGetShopProfileTool } from './get-shop-profile.js';
import { registerUpdateShopProfileTool } from './update-shop-profile.js';
import { registerGetCustomerBaselineTool } from './get-customer-baseline.js';
import { registerComposeQuoteTool } from './compose-quote.js';
import { registerSendQuoteTool } from './send-quote.js';
import { registerScheduleSendTool } from './schedule-send.js';
import { registerCancelScheduledSendTool } from './cancel-scheduled-send.js';
import { registerNudgeCustomerTool } from './nudge-customer.js';
import { registerCancelFollowUpTool } from './cancel-follow-up.js';
import { registerGetLearningCoverageTool } from './get-learning-coverage.js';
import { registerGetPricingCalibrationTool } from './get-pricing-calibration.js';
import { registerSaveCustomerMemoryTool } from './save-customer-memory.js';
import { registerGetCustomerMemoryTool } from './get-customer-memory.js';
import { registerGenerateQuoteTiersTool } from './generate-quote-tiers.js';
import { registerSelectQuoteTierTool } from './select-quote-tier.js';
import { registerGetQuoteTiersTool } from './get-quote-tiers.js';
import { registerGetJobMarginTool } from './get-job-margin.js';
import { registerGetRoofConditionTool } from './get-roof-condition.js';
import { registerScanRoofAreaTool } from './scan-roof-area.js';
import { registerGetPropertyRecordTool } from './get-property-record.js';
import { registerGetMarginSummaryTool } from './get-margin-summary.js';
import { registerGetActivationResultsTool } from './get-activation-results.js';
import { registerListPlaybooksTool } from './list-playbooks.js';
import { registerApplyPlaybookTool } from './apply-playbook.js';
import { registerCoreLoopTools } from './core-loop.js';
import { registerAddJobContextTool } from './add-job-context.js';
import { registerCreateJobTool } from './create-job.js';
import { registerDraftQuoteTool } from './draft-quote.js';
import { registerListCapabilitiesTool } from './list-capabilities.js';
import { registerConfigureCapabilityTool } from './configure-capability.js';
import { registerComposeServiceTool } from './compose-service.js';
import { registerListServicesTool } from './list-services.js';
import { registerDefineServiceTool } from './define-service.js';
import { registerServiceLifecycleTool } from './service-lifecycle.js';
import { registerTerritoryTools } from './territory.js';
import { registerFlagRoofScoreTool } from './flag-roof-score.js';
import { registerPortfolioTools } from './portfolio.js';
import { registerXeroContactTools } from './xero-contacts.js';
import { registerDataActivationTools } from './data-activation.js';
import { registerMailCampaignTools } from './mail-campaigns.js';
import { registerHazardTreeTools } from './hazard-trees.js';

export interface ToolRegistrationContext {
  /** HTTP client to the Setell backend. */
  api: SetellApiClient;
}

/**
 * Register every tool in the v0 surface. Order doesn't matter — clients
 * receive the full list and pick by name.
 *
 * Sprint 1 (shipped):
 *   - setell_get_health
 *   - setell_find_jobs
 *
 * Sprint 2 (shipped):
 *   - setell_get_quote
 *   - setell_find_customer
 *   - setell_get_morning_brief
 *
 * Sprint 3 — capability expansion (this PR, post-PR-219 strategic moat):
 *   - setell_get_pricing_signal    → expose pricing-analyst to external
 *                                    agents (the frontier capability)
 *   - setell_get_autonomy / setell_set_autonomy → configure Trust mode
 *                                    from the agent surface
 *   - setell_get_customer_baseline → read learned-baseline data per
 *                                    customer (Vertical Moat read path)
 *
 * Sprint 4 — the mutators:
 *   - setell_compose_quote — draft + email + mint confirmation token
 *   - setell_send_quote    — irreversible send with pricing-analyst
 *                            pre-check + atomic QuoteSendConfirmation
 *                            guard (same safety stack as in-app)
 *
 * Sprint 5 — scheduled send:
 *   - setell_schedule_send         — stamp Quote.scheduledSendAt; cron
 *                                    picks it up on the next 5-min tick
 *   - setell_cancel_scheduled_send — clear pending schedule
 *
 * Operator follow-ups (send_follow_up autonomy mode):
 *   - setell_nudge_customer   — Watch: draft + confirmationToken, sends
 *                               nothing; confirm to send. Trust/Auto: sends
 *                               now, or schedules with sendAt.
 *   - setell_cancel_follow_up — cancel a draft or scheduled follow-up
 *
 * Sprint 6 — moat-visibility:
 *   - setell_get_learning_coverage — surfaces the operator's vertical-
 *                                    moat metrics (sample-size depth +
 *                                    maturityTier voice anchor)
 *   - setell_get_pricing_calibration — the pricing report card: every
 *                                      draft-time prediction joined to
 *                                      its real outcome (calibration,
 *                                      win curve, verdict×outcome)
 *
 * Sprint 7 — customer-memory write path:
 *   - setell_save_customer_memory — persist a single operator-confirmed
 *                                   pattern about a customer mid-
 *                                   conversation (PRICING / PREFERENCE
 *                                   / COMMUNICATION). Closes the write
 *                                   half of BOXX-GAP §3.3.
 *
 * Sprint 8 (this PR) — customer-memory read path:
 *   - setell_get_customer_memory  — list every CustomerMemory row for
 *                                   a (operator, customer) pair so the
 *                                   calling agent can audit / decide
 *                                   what to overwrite before calling
 *                                   setell_save_customer_memory.
 *                                   Closes the read half of BOXX-GAP
 *                                   §3.3 on the MCP surface (the in-
 *                                   app surface gets the symmetric
 *                                   `get_customer_memory` Boxx tool
 *                                   in the same PR).
 *
 * Sprint 9 — good/better/best tiers ("three ways to win the work"):
 *   - setell_generate_quote_tiers — GOOD/BEST generated around the job's
 *                                   current quote; BETTER mirrors it
 *                                   verbatim. Stores options only.
 *   - setell_select_quote_tier    — materialize the chosen tier into the
 *                                   active quote via the revision engine
 *                                   (BETTER = no-op).
 *   - setell_get_quote_tiers      — list option groups + baseIsCurrent.
 *
 * Sprint 10 — realized margin (the retrospective half of unit economics):
 *   - setell_get_job_margin       — what the operator ACTUALLY made on a
 *                                   job; marginPct withheld below the
 *                                   honesty floor. Operator-only data.
 *   - setell_get_margin_summary   — margin across recent WON jobs vs the
 *                                   operator's target; worst jobs/types.
 *   - setell_get_activation_results — which lead sources (mailers, website
 *                                   form, email) became quotes + won revenue;
 *                                   tooFewToCall rows have null rates.
 *
 * Sprint 11 — playbooks (trade starter-configs; Playbooks v1):
 *   - setell_list_playbooks  — curated catalog + applied state. Behavior
 *                              only — a playbook never carries a price.
 *   - setell_apply_playbook  — apply/switch; non-destructive by
 *                              construction (untouched-surfaces rule),
 *                              returns the honest {applied, skipped,
 *                              nextSteps} report.
 *
 * Sprint 12 — field capture (on-site estimator write path):
 *   - setell_add_job_context — walkthrough / site-visit / call notes →
 *                              SCOPING_INPUT text artifact that feeds the
 *                              next quote draft. The agent-surface peer of
 *                              the in-app add_job_context Boxx tool.
 *
 * Sprint 13 — composable capabilities (the config graph):
 *   - setell_list_capabilities     — catalog + this operator's wiring, with
 *                                    each module's JSON config schema.
 *   - setell_configure_capability  — change one module (partial config
 *                                    patch; dryRun previews the diff).
 *   - setell_compose_service       — wire several at once, all-or-nothing.
 *
 * Sprint 14 — the platform tier (operator-authored services):
 *   - setell_list_services         — the operator's OWN service catalog,
 *                                    with per-service publish blockers.
 *   - setell_define_service        — author/patch a definition. Declares
 *                                    price drivers + a structure-only line
 *                                    skeleton; cannot express a price.
 *   - setell_set_service_status    — publish (gated on blockers) or archive
 *                                    (keeps the lane and its learning).
 *
 * Sprint 15 — Territory to work (roof prospecting → a job):
 *   - setell_territory_search       — the Territory list (same query as the page).
 *   - setell_territory_roof_record  — one roof + record summary + provenance.
 *   - setell_preview_roof_quote     — what "Start a quote" would create for one
 *                                     scope (lines, prices, sources); read-only.
 *   - setell_create_job_from_roof   — preview, then create with the token.
 *
 * Roof score feedback (docs/ROOF-SCORE-FEEDBACK.md §2):
 *   - setell_flag_roof_score        — the operator's disagreement with a served
 *                                     score, to review; the score is unchanged.
 *
 * Portfolios (the operator's own list of buildings, read as a group; per market):
 *   - setell_portfolio_summary      — the portfolio list, or one portfolio's
 *                                     roll-up plus its unmatched rows; read-only.
 *   - setell_portfolio_import       — add addresses (rows or text) by
 *                                     portfolioId or name; re-import updates.
 *   - setell_portfolio_plan         — planning spend by start time; format csv
 *                                     returns the export as text; read-only.
 *
 * Job intake from the agent:
 *   - setell_create_job             — start a NEW job for an operator-named
 *                                     customer (found by email or created);
 *                                     optional scoping notes; deduped for 10
 *                                     minutes. Sends nothing, creates no quote.
 *   - setell_draft_quote            — start the AI first draft for a job with
 *                                     no quote (async; read with get_quote).
 *
 * Data activation (per property, buildings and homes alike; no token previews and returns one, the token confirms once):
 *   - setell_activation_email_match      — an email per property, from the identity vendor.
 *   - setell_activation_household_income — an income band per property, from the vendor.
 *
 * Mail campaigns (postcards to roofs from the prospect list; only send mails):
 *   - setell_mail_list_campaigns / setell_mail_campaign_status — read-only.
 *   - setell_mail_create_campaign    — a draft plus its audience, in one call.
 *   - setell_mail_set_copy_brief     — the brief, name, design or schedule.
 *   - setell_mail_write_copy_samples — AI copy for the first 5 cards.
 *   - setell_mail_write_all_copy     — the AI copy batch for every card.
 *   - setell_mail_edit_piece_copy    — the operator's own words on one card.
 *   - setell_mail_preview_campaign   — card count, cost and a single-use token.
 *   - setell_mail_send_campaign      — send with the token (confirmed in Watch).
 *   - setell_mail_cancel_campaign    — cancel; vendor cancels finish via cron.
 *   - setell_mail_suppress_address   — list, add or remove do-not-mail addresses.
 *
 * Hazard trees (trees that can reach a building; per market):
 *   - setell_territory_hazard_tree_search — properties with a hazard tree, worst
 *                                           first, with addresses; read-only.
 *   - setell_territory_hazard_tree_record — one property's hazard trees, up to
 *                                           10 worst first; read-only.
 */
export function registerAllTools(server: McpServer, ctx: ToolRegistrationContext): void {
  registerGetHealthTool(server, ctx);
  registerFindJobsTool(server, ctx);
  registerGetQuoteTool(server, ctx);
  registerFindCustomerTool(server, ctx);
  registerGetMorningBriefTool(server, ctx);
  registerGetPricingSignalTool(server, ctx);
  registerProposePartsListTool(server, ctx);
  registerGetAutonomyTool(server, ctx);
  registerSetAutonomyTool(server, ctx);
  registerGetShopProfileTool(server, ctx);
  registerUpdateShopProfileTool(server, ctx);
  registerGetCustomerBaselineTool(server, ctx);
  registerComposeQuoteTool(server, ctx);
  registerSendQuoteTool(server, ctx);
  registerScheduleSendTool(server, ctx);
  registerCancelScheduledSendTool(server, ctx);
  registerNudgeCustomerTool(server, ctx);
  registerCancelFollowUpTool(server, ctx);
  registerGetLearningCoverageTool(server, ctx);
  registerGetPricingCalibrationTool(server, ctx);
  registerSaveCustomerMemoryTool(server, ctx);
  registerGetCustomerMemoryTool(server, ctx);
  registerGenerateQuoteTiersTool(server, ctx);
  registerSelectQuoteTierTool(server, ctx);
  registerGetQuoteTiersTool(server, ctx);
  registerGetJobMarginTool(server, ctx);
  registerGetRoofConditionTool(server, ctx);
  registerScanRoofAreaTool(server, ctx);
  registerGetPropertyRecordTool(server, ctx);
  registerGetMarginSummaryTool(server, ctx);
  registerGetActivationResultsTool(server, ctx);
  registerListPlaybooksTool(server, ctx);
  registerApplyPlaybookTool(server, ctx);
  registerAddJobContextTool(server, ctx);
  registerCreateJobTool(server, ctx);
  registerDraftQuoteTool(server, ctx);
  registerListCapabilitiesTool(server, ctx);
  registerConfigureCapabilityTool(server, ctx);
  registerComposeServiceTool(server, ctx);
  registerListServicesTool(server, ctx);
  registerDefineServiceTool(server, ctx);
  registerServiceLifecycleTool(server, ctx);
  registerCoreLoopTools(server, ctx);
  registerTerritoryTools(server, ctx);
  registerXeroContactTools(server, ctx);
  registerFlagRoofScoreTool(server, ctx);
  registerPortfolioTools(server, ctx);
  registerDataActivationTools(server, ctx);
  registerMailCampaignTools(server, ctx);
  registerHazardTreeTools(server, ctx);
}
