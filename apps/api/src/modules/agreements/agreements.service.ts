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
import { overallRisk, validateModelOutput, type AnalysisCore } from "./agreements.result";
import {
  parseAnalyzeRequest,
  type AgreementSource,
  type AnalyzeRequest,
} from "./agreements.validation";

export const DAILY_LIMIT = 20;
export const DISCLAIMER =
  "This is an automated reading aid, not legal advice. It can miss or misread clauses. Have important agreements checked by a qualified professional.";

type Db = Pick<PrismaClient, "aiActivityLog" | "listing">;
type Deps = { db: Db; env?: NodeJS.ProcessEnv; fetchImpl?: typeof fetch; now?: () => Date };
type LoadedListing = { id: string; facts: ListingFacts };

/** Sizes only: the activity log never holds document text. */
function describeInput(source: AgreementSource) {
  if (source.kind === "text") return `text ${source.text.length} chars`;
  const bytes = source.files.reduce((sum, file) => sum + file.bytes, 0);
  return `${source.files.length} file(s) ${bytes} bytes`;
}

function describeOutcome(core: AnalysisCore) {
  if (!core.isRentalAgreement) return "not a rental agreement";
  const count = (severity: string) =>
    core.risks.filter((item) => item.severity === severity).length;
  return `risks H${count("HIGH")} M${count("MEDIUM")} L${count("LOW")}`;
}

export function createAgreementService({
  db,
  env = process.env,
  fetchImpl,
  now = () => new Date(),
}: Deps) {
  async function loadListing(listingId: string): Promise<LoadedListing> {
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

  async function checkDailyLimit(userId: string) {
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
  }

  /** Asks Gemini and checks its answer. A failure is logged too, so it counts towards the daily limit. */
  async function readAgreement(
    userId: string,
    request: AnalyzeRequest,
    listing: LoadedListing | undefined,
  ) {
    try {
      const reply = await callGemini(request, listing?.facts, env, fetchImpl);
      const sourceText = request.source.kind === "text" ? request.source.text : undefined;
      return { core: validateModelOutput(reply.text, sourceText), model: reply.model };
    } catch (error) {
      await log(
        userId,
        listing?.id,
        describeInput(request.source),
        error instanceof AgreementError ? error.code : "unexpected error",
        AiActivityStatus.FAILED,
      );
      throw error;
    }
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
    await checkDailyLimit(userId);

    const { core, model } = await readAgreement(userId, request, listing);
    await log(
      userId,
      listing?.id,
      describeInput(request.source),
      describeOutcome(core),
      AiActivityStatus.SUCCESS,
    );

    return {
      ...core,
      overallRisk: overallRisk(core.risks),
      comparison:
        listing && core.isRentalAgreement ? compareWithListing(core.terms, listing.facts) : [],
      listing: listing ? { id: listing.id, title: listing.facts.title } : null,
      checks: core.isRentalAgreement ? runChecks(core.terms) : [],
      sourceKind: request.source.kind,
      disclaimer: DISCLAIMER,
      model,
    };
  }

  return { analyze };
}
