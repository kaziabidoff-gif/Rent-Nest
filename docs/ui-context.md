# UI Context — Rent & Nest

**Purpose:** Shared design direction for web and mobile interfaces.
**Status:** Figma is the single visual source of truth; official prototype brand colors and component libraries are confirmed.
**Updated:** 2026-12-07

## 1. Design Source of Truth
- Use the Rent & Nest Figma file as the canonical visual source for both web and mobile.
- Add its exact URL, page/frame and approved design-token values when available.
- Do not invent brand colors, logo variations, typography or spacing values.
- If Figma does not specify a detail, label any suggestion PROPOSED until approved.
- Screen-specific layouts and interactions belong in feature specifications.

## 2. Official Brand Colors

These are the official brand colors for the Rent & Nest prototype. Do not introduce additional colors without discussing them with the team first.

| Color | HEX | Usage |
|---|---|---|
| Forest Green | `#234B40` | Primary buttons, logo, active navigation, important icons |
| Sage Green | `#A8B9A0` | Secondary accents, highlights, badges |
| Warm Ivory | `#F6F4ED` | Main app background |
| Soft Sage | `#E5E9E0` | Secondary backgrounds, category sections, filters |
| Warm Sand | `#D9A66F` | Small highlights, special offers, occasional accents |
| Charcoal | `#252A27` | Main headings and body text |
| Muted Grey-Green | `#68736B` | Subtitles, descriptions, secondary text |
| White | `#FFFFFF` | Cards, input fields, modals |

### Design Consistency Guidelines
- Use Forest Green as the main brand color.
- Use Warm Ivory as the default page background.
- Use White for listing cards and content surfaces.
- Use Sage Green and Soft Sage for subtle accents and secondary sections.
- Use Warm Sand sparingly; do not make it dominant.
- Use Charcoal for readable text and Muted Grey-Green for less important text.
- Keep buttons, cards, icons and spacing consistent across all screens.
- Do not introduce additional colors without team discussion and approval.

## 3. Component Libraries
- **Web:** shadcn/ui.
- **Mobile:** React Native Paper.
- Follow Figma for visual consistency across both platforms.
- Adapt components to each platform rather than assuming web and native components behave identically.

## 4. Product Experience Goals
- Make property and venue discovery clear and trustworthy.
- Distinguish long-term rental and short-term booking journeys.
- Present price, location, facilities, availability and provider information clearly.
- Make booking/payment status and next actions understandable.
- Keep provider management and admin moderation efficient.

## 5. Shared Design Principles
- Maintain consistency across platforms while adapting layouts to web and native mobile.
- Use clear hierarchy and readable typography.
- Provide accessible contrast, focus states, touch targets and form labels.
- Use predictable navigation and familiar interactions.
- Include loading, empty, error, success and disabled states.
- Confirm consequential actions such as cancellation, payment and listing deletion.
- Avoid decorative motion that slows or obscures core tasks.

## 6. Main Experience Areas
- Public discovery: landing page, search, filters, listing cards and listing details.
- Location: map, selected listing marker and nearby facilities.
- Customer: favourites, inquiries, visit scheduling, booking, payment history and reviews.
- Provider: listing management, media, availability, booking/inquiry handling and analytics.
- Admin: provider verification, listing moderation, reports and content review.

## 7. Responsive and Platform Guidance
- Web layouts must work on mobile, tablet and desktop widths.
- Mobile screens should follow native navigation and interaction expectations.
- Do not copy hover-only web interactions into mobile.
- Maps, date/time selection, media upload and payment need platform-appropriate behaviour.
- Keep essential content and actions available on small screens.

## 8. Components and Interaction
- Prefer reusable buttons, inputs, cards, dialogs, status indicators and navigation.
- Use consistent labels for booking and payment states.
- Provide inline validation and actionable error messages.
- Confirm destructive or financially consequential actions.
- Use accessible semantics and keyboard support on web.

## 9. Screen and Flow Specifications
Detailed feature specifications should include:
- User role, purpose, entry point and navigation destination.
- Main content and information hierarchy.
- Actions and resulting states.
- Validation, loading, empty and error states.
- Responsive/mobile behaviour and accessibility notes.
- Reused components and any new design decisions.

## 10. Remaining Design Inputs
- Figma URL and approved page/frame.
- Approved typography, spacing, radius, elevation and icon rules.
- Logo and asset locations.
- Web/mobile navigation patterns.
- Motion guidance.

**Rule:** Follow approved Figma decisions and official brand colors. Do not fabricate missing design tokens; ask or label proposals.