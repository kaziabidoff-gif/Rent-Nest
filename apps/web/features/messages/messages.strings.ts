import type { Lang } from "@/shared/i18n";
import type { ListingType } from "./messages.types";

type Strings = {
  title: string;
  askAi: string;
  askAiHint: string;
  all: string;
  unread: string;
  search: string;
  empty: string;
  emptyUnread: string;
  pick: string;
  loading: string;
  loadFailed: string;
  retry: string;
  back: string;
  details: string;
  lockNotice: string;
  lockNoticeBooking: string;
  codeWarning: string;
  moneyWarning: string;
  hiddenNote: string;
  codeHiddenNote: string;
  placeholder: string;
  send: string;
  sending: string;
  sent: string;
  seen: string;
  notSent: string;
  photo: string;
  photoLabel: string;
  photoRule: string;
  cannotSend: string;
  you: string;
  confirmed: string;
  dayBefore: string;
  cancelled: string;
  requestVisit: string;
  seeVisit: string;
  book: string;
  pay: string;
  seeTicket: string;
  seeBooking: string;
  answer: string;
  seeGuests: string;
  freeFrom: string;
  perMonth: string;
  seats: string;
  swapTitle: string;
  swapBody: string;
  yourPhone: string;
  share: string;
  shareWaiting: string;
  wantsSwap: string;
  agree: string;
  notNow: string;
  contactCard: string;
  addPhone: string;
  save: string;
  report: string;
  reportLabel: string;
  reportSend: string;
  reported: string;
  block: string;
  unblock: string;
  blockHint: string;
  similar: string;
  savedReplies: string;
  saveThis: string;
  deleteReply: string;
  writeAi: string;
  writing: string;
  aiNote: string;
  messageHost: string;
  askQuestion: string;
  guestsTitle: string;
  guestsHint: string;
  guestsSent: string;
  inboxButton: string;
};

/** Kept with the feature instead of the shared dictionaries, so teammates' files stay untouched. */
export const MESSAGE_STRINGS: Record<Lang, Strings> = {
  en: {
    title: "Inbox",
    askAi: "Ask AI",
    askAiHint: "Finds places and answers questions",
    all: "All",
    unread: "Unread",
    search: "Search messages",
    empty: "No messages yet.",
    emptyUnread: "Nothing unread.",
    pick: "Pick a conversation to read it.",
    loading: "Loading…",
    loadFailed: "Messages could not be loaded.",
    retry: "Try again",
    back: "Back to inbox",
    details: "Details and safety",
    lockNotice:
      "Numbers, emails and links stay hidden until you both agree to share. Visit before you pay anyone.",
    lockNoticeBooking:
      "Numbers, emails and links stay hidden until the booking is confirmed (paid, when payment is needed). After that you both see a contact card.",
    codeWarning: "Never share a one-time code or password.",
    moneyWarning:
      "Never send money before you have visited. Rent & Nest never asks for payment in chat.",
    hiddenNote: "Contact details stay hidden for now, so that part was not sent.",
    codeHiddenNote: "One-time codes are always hidden. Never share one.",
    placeholder: "Write a message",
    send: "Send",
    sending: "Sending…",
    sent: "Sent",
    seen: "Seen",
    notSent: "Not sent, try again",
    photo: "Send a photo",
    photoLabel: "Photo",
    photoRule: "Use a JPG, PNG or WebP photo up to 5 MB.",
    cannotSend: "You can't send messages in this chat.",
    you: "You",
    confirmed: "Your booking is confirmed.",
    dayBefore: "Reminder: your booking is within the next 24 hours.",
    cancelled: "This booking was cancelled.",
    requestVisit: "Request a visit",
    seeVisit: "See your visit",
    book: "Book this place",
    pay: "Pay",
    seeTicket: "See the ticket",
    seeBooking: "See the booking",
    answer: "Answer the request",
    seeGuests: "See today's guests",
    freeFrom: "Free from",
    perMonth: "per month",
    seats: "seats",
    swapTitle: "Swap phone numbers?",
    swapBody: "If you both agree, you see each other's number here. No one else does.",
    yourPhone: "Your phone number",
    share: "Share numbers",
    shareWaiting: "Waiting for them to agree.",
    wantsSwap: "wants to swap phone numbers",
    agree: "Agree",
    notNow: "Not now",
    contactCard: "Contact details",
    addPhone: "Add your number to the card",
    save: "Save",
    report: "Report this chat",
    reportLabel: "What is wrong?",
    reportSend: "Send report",
    reported: "Thank you. An admin will read this chat.",
    block: "Block",
    unblock: "Unblock",
    blockHint: "Blocking stops new messages both ways. History and paid bookings stay.",
    similar: "No answer for a day. Similar homes:",
    savedReplies: "Saved replies",
    saveThis: "Save this as a reply",
    deleteReply: "Delete saved reply",
    writeAi: "Write a reply with AI",
    writing: "Writing…",
    aiNote: "The reply only fills the box. Read it, then press Send.",
    messageHost: "Message the host",
    askQuestion: "Ask a question",
    guestsTitle: "Message all guests",
    guestsHint: "Each guest gets it in their own chat with you. They never see each other.",
    guestsSent: "Sent to guests:",
    inboxButton: "Inbox",
  },
  bn: {
    title: "ইনবক্স",
    askAi: "AI-কে জিজ্ঞাসা করুন",
    askAiHint: "জায়গা খোঁজে এবং প্রশ্নের উত্তর দেয়",
    all: "সব",
    unread: "অপঠিত",
    search: "বার্তা খুঁজুন",
    empty: "এখনও কোনো বার্তা নেই।",
    emptyUnread: "অপঠিত কিছু নেই।",
    pick: "পড়তে একটি কথোপকথন বেছে নিন।",
    loading: "লোড হচ্ছে…",
    loadFailed: "বার্তা লোড করা যায়নি।",
    retry: "আবার চেষ্টা করুন",
    back: "ইনবক্সে ফিরুন",
    details: "বিস্তারিত ও নিরাপত্তা",
    lockNotice:
      "দুজনে রাজি না হওয়া পর্যন্ত নম্বর, ইমেইল ও লিংক লুকানো থাকে। টাকা দেওয়ার আগে নিজে দেখে আসুন।",
    lockNoticeBooking:
      "বুকিং নিশ্চিত না হওয়া পর্যন্ত (পেমেন্ট লাগলে, পরিশোধের পর) নম্বর, ইমেইল ও লিংক লুকানো থাকে। এরপর দুজনেই যোগাযোগ কার্ড দেখবেন।",
    codeWarning: "কখনও ওটিপি বা পাসওয়ার্ড শেয়ার করবেন না।",
    moneyWarning: "না দেখে কখনও টাকা পাঠাবেন না। Rent & Nest চ্যাটে কখনও টাকা চায় না।",
    hiddenNote: "যোগাযোগের তথ্য আপাতত লুকানো থাকে, তাই সেই অংশটি পাঠানো হয়নি।",
    codeHiddenNote: "ওটিপি সবসময় লুকানো থাকে। কখনও কাউকে দেবেন না।",
    placeholder: "একটি বার্তা লিখুন",
    send: "পাঠান",
    sending: "পাঠানো হচ্ছে…",
    sent: "পাঠানো হয়েছে",
    seen: "দেখেছেন",
    notSent: "পাঠানো যায়নি, আবার চেষ্টা করুন",
    photo: "ছবি পাঠান",
    photoLabel: "ছবি",
    photoRule: "৫ MB পর্যন্ত JPG, PNG বা WebP ছবি দিন।",
    cannotSend: "এই চ্যাটে আপনি বার্তা পাঠাতে পারবেন না।",
    you: "আপনি",
    confirmed: "আপনার বুকিং নিশ্চিত হয়েছে।",
    dayBefore: "মনে করিয়ে দিচ্ছি: ২৪ ঘণ্টার মধ্যে আপনার বুকিং।",
    cancelled: "এই বুকিংটি বাতিল হয়েছে।",
    requestVisit: "ভিজিটের অনুরোধ করুন",
    seeVisit: "আপনার ভিজিট দেখুন",
    book: "বুক করুন",
    pay: "পেমেন্ট করুন",
    seeTicket: "টিকিট দেখুন",
    seeBooking: "বুকিং দেখুন",
    answer: "অনুরোধের উত্তর দিন",
    seeGuests: "আজকের অতিথিদের দেখুন",
    freeFrom: "খালি হবে",
    perMonth: "প্রতি মাসে",
    seats: "আসন",
    swapTitle: "ফোন নম্বর বিনিময় করবেন?",
    swapBody: "দুজনে রাজি হলে এখানে একে অপরের নম্বর দেখবেন। আর কেউ দেখবে না।",
    yourPhone: "আপনার ফোন নম্বর",
    share: "নম্বর শেয়ার করুন",
    shareWaiting: "অপর পক্ষের সম্মতির অপেক্ষা।",
    wantsSwap: "ফোন নম্বর বিনিময় করতে চান",
    agree: "রাজি",
    notNow: "এখন না",
    contactCard: "যোগাযোগের তথ্য",
    addPhone: "কার্ডে আপনার নম্বর যোগ করুন",
    save: "সেভ করুন",
    report: "এই চ্যাট রিপোর্ট করুন",
    reportLabel: "সমস্যা কী?",
    reportSend: "রিপোর্ট পাঠান",
    reported: "ধন্যবাদ। একজন অ্যাডমিন এই চ্যাটটি পড়বেন।",
    block: "ব্লক করুন",
    unblock: "আনব্লক করুন",
    blockHint: "ব্লক করলে দুই দিক থেকেই নতুন বার্তা বন্ধ হয়। আগের বার্তা ও পরিশোধিত বুকিং থাকে।",
    similar: "এক দিন ধরে উত্তর নেই। একই রকম বাসা:",
    savedReplies: "সংরক্ষিত উত্তর",
    saveThis: "এটি উত্তর হিসেবে রাখুন",
    deleteReply: "সংরক্ষিত উত্তর মুছুন",
    writeAi: "AI দিয়ে উত্তর লিখুন",
    writing: "লেখা হচ্ছে…",
    aiNote: "উত্তরটি শুধু বক্সে বসে। পড়ে তারপর পাঠান।",
    messageHost: "হোস্টকে বার্তা দিন",
    askQuestion: "প্রশ্ন করুন",
    guestsTitle: "সব অতিথিকে বার্তা দিন",
    guestsHint: "প্রত্যেক অতিথি আপনার সাথে নিজের চ্যাটে এটি পাবেন। তাঁরা একে অপরকে দেখেন না।",
    guestsSent: "অতিথিদের পাঠানো হয়েছে:",
    inboxButton: "ইনবক্স",
  },
};

/** Three questions a guest can tap, by kind of listing. */
export const READY_QUESTIONS: Record<Lang, Record<ListingType, string[]>> = {
  en: {
    LONG_TERM: ["Is it still free?", "What is the advance?", "Is there a lift?"],
    SHORT_TERM: ["Is it free on my date?", "What is included?", "What time can we arrive?"],
    EXPERIENCE: ["What should I bring?", "Where do we meet?", "Is it suitable for children?"],
  },
  bn: {
    LONG_TERM: ["এটি কি এখনও খালি?", "অগ্রিম কত?", "লিফট আছে কি?"],
    SHORT_TERM: ["আমার তারিখে কি খালি আছে?", "কী কী থাকছে?", "কখন আসতে পারব?"],
    EXPERIENCE: ["কী কী সাথে আনব?", "কোথায় দেখা হবে?", "বাচ্চাদের জন্য উপযুক্ত?"],
  },
};
