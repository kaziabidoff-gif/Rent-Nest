export type ApplicationUser = {
  id: string;
  clerkUserId: string;
  email: string;
  firstName: string;
  lastName: string | null;
  profileImageUrl: string | null;
  isActive: boolean;
  roles: string[];
};

/** Mirrors the public listing payload returned by `GET /api/v1/listings`. */
export type Listing = {
  id: string;
  title: string;
  description: string;
  listingType: 'LONG_TERM' | 'SHORT_TERM' | 'EXPERIENCE';
  propertyType: string;
  address: string;
  city: string;
  area: string | null;
  // The API serializes money as a JSON number (unified serializer, 2026-12-12).
  price: number;
  currency: string;
  media: Array<{ id: string; fileUrl: string | null; mediaType: 'IMAGE' | 'VIDEO'; isPrimary: boolean; displayOrder: number }>;
  shortTermDetails: { durationUnit: 'HOUR' | 'DAY' | 'NIGHT' } | null;
};
