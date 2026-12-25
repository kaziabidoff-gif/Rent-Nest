import {
  AiActivityStatus,
  AiFeatureType,
  ListingStatus,
  ListingType,
  type PrismaClient,
} from "@prisma/client";
import { runChecks } from "./agreements.checks";
import { compareWithListing, type ListingFacts } from "./agreements.compare";
import { AgreementError } from "./agreements.errors";
import { callGemini, isGeminiConfigured } from "./agreements.gemini";
import { overallRisk, validateModelOutput } from "./agreements.result";
import { parseAnalyzeRequest } from "./agreements.validation";

export const DAILY_LIMIT = 20;
export const DISCLAIMER =
  "This is an automated reading aid, not legal advice. It can miss or misread clauses. Have important agreements checked by a qualified professional.";

type Db = Pick<PrismaClient, "aiActivityLog" | "listing">;
type Deps = { db: Db; env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; now?: () => Date };

export function createAgreementService({
  db,
  env = process.env,
  fetchImpl,
  now = () => new Date(),
}: Deps) {
  async function loadListing(listingId: string): Promise<{ id: string; facts: ListingFacts }> {
    const listing = await db.listing.findFirst({
      where: { id: listingId, status: ListingStatus.PUBLISHED, listingType: ListingType.LONG_TERM },
      select: {
        id: true,
        title: true,
        price: true,
        longTermDetails: { select: { securityDeposit: true, minimumLeaseMonths: true } },
      },
    });
    if (!listing) throw new AgreementError(404, "LISTING_NOT_FOUND", "That listing was not found.");
    return {
      id: listing.id,
      facts: {
        title: listing.title,
        monthlyRent: Number(listing.price),
        securityDeposit:
          listing.longTermDetails?.securityDeposit == null
            ? null
            : Number(listing.longTermDetails.securityDeposit),
        minimumLeaseMonths: listing.longTermDetails?.minimumLeaseMonths ?? null,
      },
    };
  }

  /** Only metadata is stored: sizes and counts, never document text, quotes or model output. */
  async function log(
    userId: string,
    listingId: string | undefined,
    input: string,
    output: string,
    status: AiActivityStatus,
  ) {
    await db.aiActivityLog
      .create({
        data: {
          userId,
          listingId,
          featureType: AiFeatureType.AGREEMENT_ANALYSIS,
          inputReference: input,
          outputSummary: output,
          status,
        },
      })
      .catch(() => undefined);
  }

  async function analyze(userId: string, body: unknown) {
    const request = parseAnalyzeRequest(body);
    if (!isGeminiConfigured(env))
      throw new AgreementError(
        503,
        "AI_SERVICE_NOT_CONFIGURED",
        "Agreement analysis is unavailable because the AI service is not configured on the server.",
      );
    const listing = request.listingId ? await loadListing(request.listingId) : undefined;

    const since = new Date(now().getTime() - 24 * 60 * 60 * 1000);
    const used = await db.aiActivityLog.count({
      where: { userId, featureType: AiFeatureType.AGREEMENT_ANALYSIS, createdAt: { gte: since } },
    });
    if (used >= DAILY_LIMIT)
      throw new AgreementError(
        429,
        "AI_DAILY_LIMIT",
        `You have reached the limit of ${DAILY_LIMIT} analyses in 24 hours. Please try again tomorrow.`,
      );

    const inputMeta =
      request.source.kind === "text"
        ? `text ${request.source.text.length} chars`
        : `${request.source.files.length} file(s) ${request.source.files.reduce((sum, file) => sum + file.bytes, 0)} bytes`;
    let reply: { text: string; model: string };
    let core;
    try {
      reply = await callGemini(request, listing?.facts, env, fetchImpl);
      core = validateModelOutput(
        reply.text,
        request.source.kind === "text" ? request.source.text : undefined,
      );
    } catch (error) {
      await log(
        userId,
        listing?.id,
        inputMeta,
        error instanceof AgreementError ? error.code : "unexpected error",
        AiActivityStatus.FAILED,
      );
      throw error;
    }

    const risk = overallRisk(core.risks);
    const counts = (severity: string) =>
      core.risks.filter((item) => item.severity === severity).length;
    await log(
      userId,
      listing?.id,
      inputMeta,
      core.isRentalAgreement
        ? `risks H${counts("HIGH")} M${counts("MEDIUM")} L${counts("LOW")}`
        : "not a rental agreement",
      AiActivityStatus.SUCCESS,
    );

    return {
      ...core,
      overallRisk: risk,
      comparison:
        listing && core.isRentalAgreement ? compareWithListing(core.terms, listing.facts) : [],
      listing: listing ? { id: listing.id, title: listing.facts.title } : null,
      checks: core.isRentalAgreement ? runChecks(core.terms) : [],
      sourceKind: request.source.kind,
      disclaimer: DISCLAIMER,
      model: reply.model,
    };
  }

  return { analyze };
}
