// Feature: AI Chatbot Assistant (Maisha)
import type { Lang } from "../../shared/i18n";

type Strings = {
  title: string;
  subtitle: string;
  open: string;
  close: string;
  greeting: string;
  placeholder: string;
  inputLabel: string;
  send: string;
  typing: string;
  retry: string;
  viewListing: string;
  you: string;
  suggestions: string;
  note: string;
  errorGeneric: string;
  errorUnavailable: string;
  errorRateLimited: string;
  errorNetwork: string;
  starters: string[];
};

/** Kept with the feature instead of the shared dictionaries, so teammates' files stay untouched. */
export const CHATBOT_STRINGS: Record<Lang, Strings> = {
  en: {
    title: "AI Assistant",
    subtitle: "Rentals, venues and leases",
    open: "Open AI assistant",
    close: "Close AI assistant",
    greeting:
      "Hi! I can find places on Rent & Nest and answer questions about booking, leases and moving in. What do you need?",
    placeholder: "Ask about a place or a lease…",
    inputLabel: "Your message",
    send: "Send message",
    typing: "The assistant is typing…",
    retry: "Try again",
    viewListing: "View listing",
    you: "You",
    suggestions: "Suggested questions",
    note: "AI can make mistakes. Confirm details with the host.",
    errorGeneric: "Something went wrong. Please try again.",
    errorUnavailable: "The AI assistant is not available right now.",
    errorRateLimited: "Too many messages. Please wait a little and try again.",
    errorNetwork: "Could not reach Rent & Nest. Check your connection and try again.",
    starters: [
      "Find a bachelor flat under 20k BDT",
      "Explain move-in checklist",
      "How does booking a venue work?",
      "What should a lease include?",
    ],
  },
  bn: {
    title: "এআই সহকারী",
    subtitle: "ভাড়া, ভেন্যু ও চুক্তি",
    open: "এআই সহকারী খুলুন",
    close: "এআই সহকারী বন্ধ করুন",
    greeting:
      "হ্যালো! আমি Rent & Nest-এ জায়গা খুঁজে দিতে এবং বুকিং, ভাড়ার চুক্তি ও নতুন বাসায় ওঠা নিয়ে প্রশ্নের উত্তর দিতে পারি। কী দরকার?",
    placeholder: "বাসা বা চুক্তি নিয়ে জিজ্ঞাসা করুন…",
    inputLabel: "আপনার বার্তা",
    send: "বার্তা পাঠান",
    typing: "সহকারী লিখছে…",
    retry: "আবার চেষ্টা করুন",
    viewListing: "লিস্টিং দেখুন",
    you: "আপনি",
    suggestions: "প্রস্তাবিত প্রশ্ন",
    note: "এআই ভুল করতে পারে। হোস্টের সঙ্গে তথ্য যাচাই করুন।",
    errorGeneric: "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।",
    errorUnavailable: "এআই সহকারী এখন পাওয়া যাচ্ছে না।",
    errorRateLimited: "অনেক বেশি বার্তা পাঠানো হয়েছে। একটু পরে আবার চেষ্টা করুন।",
    errorNetwork: "Rent & Nest-এ সংযোগ করা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।",
    starters: [
      "২০ হাজার টাকার মধ্যে ব্যাচেলর ফ্ল্যাট খুঁজে দাও",
      "নতুন বাসায় ওঠার চেকলিস্ট বুঝিয়ে দাও",
      "ভেন্যু বুকিং কীভাবে কাজ করে?",
      "ভাড়ার চুক্তিতে কী কী থাকা উচিত?",
    ],
  },
};
