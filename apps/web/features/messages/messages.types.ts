export type Side = "guest" | "host";

export type ConversationSummary = {
  id: string;
  side: Side;
  name: string;
  listing: { id: string; title: string; photoUrl: string | null };
  lastMessage: { text: string; type: MessageType; mine: boolean } | null;
  lastMessageAt: string;
  unread: boolean;
};

export type MessageType = "TEXT" | "PHOTO" | "AUTOMATIC";

export type ChatMessage = {
  id: string;
  from: "me" | "them" | "system";
  type: MessageType;
  text: string;
  createdAt: string;
  clientKey: string | null;
  event: "confirmed" | "dayBefore" | "cancelled" | null;
  eventAt: string | null;
  photoUrl: string | null;
  moneyWarning: boolean;
};

export type NextStep =
  | { kind: "REQUEST_VISIT" | "SEE_VISIT" | "BOOK" | "SEE_SESSION" }
  | { kind: "PAY" | "SEE_TICKET" | "SEE_BOOKING"; bookingId: string }
  | { kind: "ANSWER_REQUEST"; about: "booking" | "visit" }
  | null;

export type ListingType = "LONG_TERM" | "SHORT_TERM" | "EXPERIENCE";

export type ConversationDetail = {
  id: string;
  side: Side;
  other: { name: string; imageUrl: string | null };
  listing: {
    id: string;
    title: string;
    area: string | null;
    city: string;
    price: number;
    currency: string;
    listingType: ListingType;
    availableFrom: string | null;
    photoUrl: string | null;
  };
  booking: { status: string; startAt: string; guestCount: number; sessionId: string | null } | null;
  nextStep: NextStep;
  contacts: {
    open: boolean;
    byAgreement: boolean;
    myPhone: string | null;
    request: "waiting" | "asked" | null;
    card: { name: string; phone: string | null; email: string | null } | null;
  };
  blockedByMe: boolean;
  canSend: boolean;
  similarHomes: {
    id: string;
    title: string;
    area: string | null;
    price: number;
    photoUrl: string | null;
  }[];
};

export type HiddenKind = "PHONE" | "EMAIL" | "LINK" | "APP" | "CODE";
export type SentResult = { message: ChatMessage; hidden: HiddenKind[] };
export type SavedReply = { id: string; text: string };
