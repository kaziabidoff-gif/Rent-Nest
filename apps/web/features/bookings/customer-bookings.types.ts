import type { ListingMediaItem } from "../listings/listings.types";

export type CustomerBooking = {
  id: string;
  bookingReference: string;
  startAt: string;
  endAt: string;
  guestCount: number;
  totalPrice: string;
  currency: string;
  status: string;
  expiresAt: string | null;
  checkedInAt: string | null;
  listing: {
    id: string;
    title: string;
    city: string;
    area: string | null;
    listingType: string;
    price?: string;
    shortTermDetails?: {
      pricingUnit: "HOUR" | "SESSION" | "DAY";
      durationUnit: "HOUR" | "DAY" | "NIGHT";
    } | null;
    media?: ListingMediaItem[];
  };
  payment: { paid: string; refund: string | null } | null;
};

export type CustomerVisitEvent = {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  scheduledAt: string;
  proposedAt: string | null;
  message: string | null;
  createdAt: string;
};

export type CustomerVisit = {
  id: string;
  status: string;
  scheduledAt: string;
  proposedAt: string | null;
  notes: string | null;
  inquiry: {
    id: string;
    listing: {
      id: string;
      title: string;
      city: string;
      area: string | null;
      address?: string | null;
      media?: ListingMediaItem[];
    };
  };
  provider?: { firstName: string; lastName: string | null };
  events: CustomerVisitEvent[];
};
