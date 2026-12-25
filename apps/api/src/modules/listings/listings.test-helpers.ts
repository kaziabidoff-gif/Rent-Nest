import type { Request, Response, NextFunction, RequestHandler, Router } from "express";
import type { PrismaClient } from "@prisma/client";

process.env.DATABASE_URL ??= "postgresql://test:test@127.0.0.1:5432/rentnest_test";

export const provider = { id: "provider-1", verificationStatus: "VERIFIED" };
export function listing(overrides: Record<string, unknown> = {}) {
  return {
    id: "listing-1",
    providerId: provider.id,
    title: "Sunny apartment",
    description: "Near the park",
    listingType: "LONG_TERM",
    propertyType: "APARTMENT",
    status: "PUBLISHED",
    address: "12 Lake Road",
    city: "Dhaka",
    area: "Gulshan",
    latitude: 23.7925123,
    longitude: 90.4078123,
    publicLatitude: 23.7931,
    publicLongitude: 90.4069,
    price: { toString: () => "35000.00" },
    currency: "BDT",
    publishedAt: new Date("2026-12-01T00:00:00Z"),
    media: [{ id: "media-1", storageKey: "private-key", fileUrl: "https://cdn.test/image.jpg" }],
    longTermDetails: {
      bedrooms: 2,
      bathrooms: 1,
      floorAreaSqft: { toString: () => "950.00" },
      securityDeposit: null,
    },
    shortTermDetails: null,
    extraCharges: [],
    amenities: [],
    ...overrides,
  };
}

type CreateRouter = (database: PrismaClient, authenticate: RequestHandler) => Router;

export async function setup(createRouter: CreateRouter, overrides: Record<string, unknown> = {}) {
  let query: Record<string, unknown> | undefined;
  let findManyArgs: Record<string, unknown> | undefined;
  let createdData: Record<string, unknown> | undefined;
  let updatedData: Record<string, unknown> | undefined;
  let removedShortTermDetails = false;
  const defaultListing = listing();
  const transaction = async (callback: (tx: unknown) => Promise<unknown>) =>
    callback({
      listing: {
        create: async ({ data }: { data: Record<string, unknown> }) => {
          createdData = data;
          return listing({
            ...data,
            longTermDetails: {
              bedrooms: 2,
              bathrooms: 1,
              floorAreaSqft: "950.00",
              securityDeposit: null,
            },
            media: [],
            amenities: [],
          });
        },
        update: async ({ data }: { data: Record<string, unknown> }) => {
          updatedData = data;
          return {};
        },
        findUniqueOrThrow: async () => defaultListing,
      },
      longTermDetails: { upsert: async () => ({}) },
      listingChange: { deleteMany: async () => ({ count: 0 }) },
      listingMedia: {
        findMany: async () => [],
        deleteMany: async () => ({ count: 0 }),
      },
      shortTermDetails: {
        deleteMany: async () => {
          removedShortTermDetails = true;
          return { count: 0 };
        },
      },
    });
  const fakeDatabase = {
    user: {
      findUnique: async () => ({
        id: "user-1",
        isActive: true,
        roles: [{ role: "PROVIDER" }],
        providerProfile: provider,
      }),
    },
    review: { groupBy: async () => [] },
    experienceSession: { groupBy: async () => [] },
    listing: {
      findMany: async (args: { where: Record<string, unknown> }) => {
        query = args.where;
        findManyArgs = args;
        return [defaultListing];
      },
      count: async () => 41,
      findFirst: async () => defaultListing,
      findUnique: async () => ({ ...defaultListing, status: "DRAFT" }),
    },
    $transaction: transaction,
    ...overrides,
  } as unknown as PrismaClient;
  const authenticate: RequestHandler = (_req, res, next) => {
    res.locals.clerkUserId = "clerk-user-1";
    next();
  };
  return {
    router: createRouter(fakeDatabase, authenticate),
    getQuery: () => query,
    getFindManyArgs: () => findManyArgs,
    getCreatedData: () => createdData,
    getUpdatedData: () => updatedData,
    didRemoveShortTermDetails: () => removedShortTermDetails,
  };
}

export async function request(router: Router, method: string, url: string, body?: unknown) {
  return new Promise<{ status: number; body: unknown }>((resolve, reject) => {
    const req = {
      method,
      url,
      originalUrl: url,
      baseUrl: "",
      headers: {},
      body,
      query: Object.fromEntries(new URLSearchParams(url.split("?")[1] ?? "")),
      params: {},
      app: {},
    } as unknown as Request;
    let status = 200;
    const res = {
      locals: {} as Record<string, unknown>,
      status(code: number) {
        status = code;
        return this;
      },
      json(responseBody: unknown) {
        resolve({ status, body: responseBody });
        return this;
      },
      end() {
        resolve({ status, body: undefined });
        return this;
      },
    } as unknown as Response;
    const dispatch = router as unknown as (
      request: Request,
      response: Response,
      next: NextFunction,
    ) => void;
    dispatch(req, res, ((error?: unknown) =>
      error ? reject(error) : resolve({ status, body: undefined })) as NextFunction);
  });
}
