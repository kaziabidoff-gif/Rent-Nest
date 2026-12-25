# Chat

One chat for the whole website: renters with home owners, and guests with hosts of stays, venues and experiences.

## How it fits together

- There is one conversation for each guest and listing. A question asked before booking continues there afterwards.
- A long-term home also gets an inquiry on the first message, because visits need one. The old `/api/v1/inquiries` addresses still work and show only their own inquiry's messages.
- Inbox: `/dashboard/inbox` for guests, `/host/inbox` for hosts. It refreshes every 30 seconds, an open chat every 5 seconds, and a hidden tab makes no requests.

## What we store

| Table | Holds |
|---|---|
| `conversations` | listing, guest, host, last message time, when each side read, what is unread and whether the reminder email went |
| `inquiry_messages` | every message: its text after cleaning, sender (empty for automatic ones), type, photo key |
| `contact_shares` | who asked to swap numbers, who answered, when, and each confirmed number |
| `conversation_reports` | who reported a chat and why |
| `user_blocks` | who blocked whom |
| `safety_flags` | who, where and what kind of thing was hidden or noticed. **Never the text.** |
| `saved_replies` | a host's saved replies |

The migration `20261225000000_chat` added these and attached every existing inquiry message to a conversation. It deletes nothing.

## Who can read a chat

- The two people in it. Anyone else is told it does not exist.
- An admin only while one of the two has an open report on it. Each reading is saved in the admin audit log before anything is shown. A person is not told who reported them.

## How hiding works

The check runs on the server before saving (`apps/api/src/core/contact-filter.ts`). The detail is replaced with `[hidden]`, the sender is told why, and only the cleaned text is stored.

**Hidden until contacts open:** phone numbers (+880 and 01, with spaces, dots or dashes, Bangla digits, English or Bangla words, or split over several messages), emails including "name at gmail dot com", links, and WhatsApp, imo, Telegram or Messenger names with a username or number.

**Always hidden:** 4 to 8 digit numbers that the message calls a code, OTP or PIN.

**Left alone:** prices, dates, times, house and road numbers, floor sizes and our ticket codes.

The same check covers the first inquiry, visit notes, cancellation reasons, reviews, display names, and listing titles and descriptions. Bookings have no note field.

**No filter catches everything.** Someone determined can get a number through, for example in a picture drawn with words or a language the rules do not know. When a number is split, only the part that completes it is hidden; the earlier pieces are already saved. Messages written before this feature are stored as they were and masked when shown.

## When contacts open

| Listing | Opens when |
|---|---|
| Stay, venue, experience | the booking is confirmed (paid, where payment is needed). Cancelling closes contacts again. |
| Long-term home | one person presses "Share numbers" and the other agrees. Each types or confirms their own number. The number is not checked by SMS. |

Photos can be sent only once contacts are open, because a photo can show a number. They are JPG, PNG or WebP up to 5 MB, and are re-saved without location or camera data. Links are never clickable, even after contacts open.

## Misconduct detection

Fixed rules, no AI (`apps/api/src/core/misconduct.ts`). Each sender's recent messages are read together for:

- a phone number split into pieces, or written out in words;
- asking to be paid outside the app;
- asking to talk outside the app.

Nothing extra is blocked. Asking "What is the advance?" or "Do you accept bKash?" is not flagged. Admin, "Chat safety", lists anyone with more than 5 hidden details in a day, or 3 or more attempts in a week. Rules can be wrong, so an admin should treat a listing as a reason to look, not as proof.

## Other safety

- A message from the other person that mentions bKash, Nagad, Rocket, advance or a bank transfer before a visit or booking carries a warning.
- Block stops new messages both ways. History and paid bookings stay. Automatic booking messages still arrive.
- Limits for each person: 10 new conversations a day and 30 messages in 5 minutes.
- If an owner has not answered in 24 hours, the renter is shown three similar homes.

## Automatic messages and email

The API server posts "confirmed", "within 24 hours" and "cancelled" messages once a minute. A booking cannot be rescheduled in this app, so there is no "changed" message.

If a message is unread for 10 minutes, one email is sent without the message text, and no more until that person opens the chat.

## Settings

All optional, in `apps/api/.env`:

| Setting | Used for |
|---|---|
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | the reminder email. The test sender reaches only the Resend account owner, so use a verified sender for real users. |
| `WEB_URL` | the link inside that email |
| `GEMINI_API_KEY` | "Write a reply with AI" |
| `R2_*` | chat photos |

## Checks

- Rules: `cd apps/api && node --import tsx --test src/core/contact-filter.test.ts src/core/misconduct.test.ts`
- Two people at once, on a local Postgres only: `DATABASE_URL=… pnpm exec tsx scripts/verify-messages.mts`
