# Rent & Nest — Project Overview

## Overview

Rent & Nest is a rental and booking marketplace platform.

It connects customers with property owners and venue providers. Customers can discover long-term housing rentals and short-term venues or stays, communicate with providers, arrange visits, make bookings and complete payments.

The platform is one website that works on computers and phones, targeting the Bangladesh market.

## Goals

- Make property and venue discovery easier.
- Connect customers with property owners and venue providers.
- Simplify long-term rental inquiries and visit scheduling.
- Support short-term venue and stay bookings.
- Help providers manage listings, availability and customer requests.
- Support online payments and long-term cash payments.
- Improve trust through provider verification, reviews and moderation.
- Use AI to assist users and improve platform operations.

## User Roles

- **Customer / Tenant / Booker:** Discovers listings, saves favourites, sends inquiries, arranges visits, books, pays and reviews.
- **Property Owner / Venue Provider:** Registers and manages listings, media, pricing and availability; handles inquiries and bookings; views analytics.
- **Administrator:** Manages users and access, verifies providers, moderates listings and content, and oversees platform activity.

Authentication, profiles, provider verification and admin workflows are shared team responsibilities.

## Core User Flows

### Customer — Long-term Rental

Register → Browse Properties → View Property Details → Save Favourite or Send Inquiry → Arrange Visit → Review Rental Agreement → Pay Rent or Deposit → Manage Rental Payments.

### Customer — Short-term Booking

Register → Browse Venues or Stays → View Details and Availability → Select Date/Time → Submit Booking → Complete Online Payment → Track Booking → Review Experience.

### Property Owner / Venue Provider

Register → Complete Profile → Add Listing → Upload Media → Set Pricing and Availability → Manage Inquiries and Bookings → Track Performance.

### Administrator

Access Admin Dashboard → Review Provider Information → Verify Providers → Moderate Listings and Content → Manage Reports and Platform Activity.

## Main Features

### 1. Listing Management
- Create and manage long-term rental listings.
- Create and manage short-term venue and stay listings.
- Upload listing photos and videos.
- Manage listing information, pricing and availability.
- Generate property descriptions with AI assistance.

### 2. Discovery and Search
- Unified search for properties, venues and stays.
- Filter listings and save favourites.
- View interactive maps and listing coordinates.
- Discover nearby facilities and neighbourhood information.
- Ask the AI chatbot for assistance with discovery.

### 3. Booking and Availability
- Manage dates, time slots and availability.
- Support short-term booking requests and cancellations.
- Support instant confirmation for eligible bookings.
- Require provider approval for other bookings.
- Provide long-term rental inquiries and visit scheduling.

### 4. Payments
- Support online payments for short-term bookings.
- Support online payments for long-term rent, deposits and other agreed charges.
- Support cash payments for long-term rentals.
- Allow cash payments to be recorded with appropriate confirmation.
- Intended online payment methods include bKash and Nagad.
- Use Bangladeshi Taka (BDT).

### 5. Long-term Rental Management
- Manage rental inquiries and property visits.
- Support rental agreement review.
- Support online rent and deposit payments.
- Support periodic rent payments.
- Maintain payment records and history.

### 6. Provider Management and Analytics
- Manage listings, media, pricing and availability.
- Handle customer inquiries and booking requests.
- View provider analytics and listing performance.

### 7. Notifications and Communication
- Notify users about important activities.
- Send email notifications and rent reminders.
- Communicate relevant booking, inquiry and payment updates.

### 8. Reviews and Administration
- Allow eligible customers to review and rate experiences.
- Verify property owners and venue providers.
- Moderate listings and AI-flagged content.
- Manage reports and platform activity.

## AI Capabilities

- **AI Property Description Generator:** Helps providers create listing descriptions.
- **AI Rent Price Coach:** Helps verified hosts compare a draft price with similar published listings and understand a data-derived typical range.
- **AI Rental Agreement Analyzer:** Helps users understand and review rental agreement content.
- **AI Chatbot Assistant:** Helps customers discover properties, venues and platform information.
- **AI Content Audit:** Assists administrators in identifying potentially inappropriate or problematic listing content.

AI-generated information is assistive and must not replace user decisions, administrator judgment or professional legal advice.

## Scope

### In Scope
- Long-term housing rental listings.
- Short-term venue and stay listings.
- Listing media management.
- Search, filters, favourites and interactive maps.
- Nearby facilities and neighbourhood insights.
- Booking and availability management.
- Long-term rental inquiries and visit scheduling.
- Online payments for short-term and long-term transactions.
- Cash payment support for long-term rentals.
- Rental agreement analysis.
- Notifications, reminders and payment history.
- Provider analytics, reviews and administration.
- AI-assisted descriptions, discovery, agreement analysis and content moderation.
- AI price guidance for hosts, based on published asking prices rather than completed transactions.
- A website that works well on computers and phones.
- Google Calendar integration.

### Out of Scope
- Operating or owning rental properties or venues.
- Providing property rental services directly as a property owner.
- Guaranteeing the accuracy of AI-generated information or agreement analysis.
- Acting as a legal service or replacing professional legal advice.
- Other financial services beyond the approved payment and rental workflows.

## Success Criteria

- Customers can discover and compare long-term rentals and short-term venues or stays.
- Property owners and venue providers can create and manage listings.
- Customers can submit inquiries and arrange long-term property visits.
- Customers can complete short-term bookings with online payment.
- Long-term rental payments support online and cash methods.
- Providers can manage availability, inquiries and bookings.
- Administrators can verify providers and moderate platform content.
- AI features provide useful assistance while keeping final decisions with users.
- The website provides a responsive and usable experience on computers and phones.

## Team Responsibilities

| Member | Assigned Features | AI Feature |
|---|---|---|
| Labiba Rahman | Long-term listings; media uploads; provider analytics | AI property description generator |
| Kazi Abiduzzaman | Interactive map; nearby facilities; availability engine | AI rental agreement analyzer |
| Abdullah Al Kawsar | Short-term booking/cancellation; long-term inquiries/visits; reviews | AI content audit/moderation |
| Kazi Maisha Rahman | Short-term venue/stay listings; unified search/favourites; notifications/reminders | AI chatbot assistant |

**Allocation status:** Confirmed by all team members. Shared responsibilities include authentication, profiles, provider verification and admin workflows.

## Project Information

- **Course:** CSE471 — System Analysis and Design
- **Group:** 03
- **Section:** 04
- **Semester:** Fall 2026
- **Project stage:** Discovery and documentation
- **Target market:** Bangladesh
- **Currency:** BDT
- **Timezone:** Bangladesh Standard Time (UTC+6)
- **Repository:** https://github.com/kaziabidoff-gif/Rent-Nest

Detailed feature behaviour, workflows, validation rules and lower-level decisions will be documented by the assigned members in their respective files under `context/feature-specs/`.