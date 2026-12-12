# 08. [AI] AI Property Description Generator (Module 1)

## 1. Feature Overview
The **AI Property Description Generator** helps landlords/providers create compelling, accurate rental property descriptions directly inside the Long-Term Listing creation and editing workflow. Providers can combine structured form inputs (rent, rooms, location, lease terms) with **Bangla (`bn-BD`) or English (`en-US`) voice-to-text highlights** and generate a polished description in **English** or **Bangla** using the **Google Gemini API (`gemini-2.5-flash`)**.

- **Module:** Module 1 — Property Listings & Discovery (Provider Workspace)
- **AI Provider:** Google Gemini API (`gemini-2.5-flash`, Free Tier via Google AI Studio)
- **Voice Input:** Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) supporting `bn-BD` and `en-US`
- **Voice Output (Optional Playback):** Browser Speech Synthesis API (`window.speechSynthesis`)
- **Target Branch:** `feature/labiba-ai-description` (branched from `feature/labiba-media-upload`)

---

## 2. System Architecture & Data Flow

```text
+-----------------------------------------------------------------------+
|  Browser (Next.js Web App - /dashboard/listings)                      |
|                                                                       |
|  1. Provider fills listing fields (title, rent, area, rooms, etc.)    |
|  2. Provider clicks [Speak (Bangla / English)] -> Web Speech API      |
|     transcribes voice live into "Highlights / Notes" input            |
|  3. Provider selects Tone (Professional / Family / Student) &         |
|     Output Language (English / Bangla)                                |
|  4. Clicks [Generate with AI]                                         |
+-----------------------------------+-----------------------------------+
                                    |
                                    | POST /listings/generate-description
                                    | (Authenticated Provider + Form JSON)
                                    v
+-----------------------------------------------------------------------+
|  Backend API (Node.js / Express - apps/api)                           |
|                                                                       |
|  - Verifies provider authentication                                   |
|  - Validates minimum listing context (e.g. title or city/area)        |
|  - Builds strict grounded prompt (prevents amenity hallucination)     |
|  - Reads GEMINI_API_KEY from server .env (never exposed to client)    |
+-----------------------------------+-----------------------------------+
                                    |
                                    | HTTPS POST (Server-to-Server)
                                    v
+-----------------------------------------------------------------------+
|  Google Gemini API (gemini-2.5-flash)                                 |
|  - Processes structured fields + Bangla/English voice highlights      |
|  - Returns 120–180 word property description                          |
+-----------------------------------+-----------------------------------+
                                    |
                                    v
+-----------------------------------------------------------------------+
|  Browser Description Textarea                                         |
|  - Auto-fills Description field for provider review/editing           |
|  - Optional [Listen] button reads the description aloud               |
+-----------------------------------------------------------------------+
```

---

## 3. Core Functional Decisions

### A. Bilingual Voice-to-Text Input (`bn-BD` & `en-US`)
- **Language Toggle:** Providers can switch microphone recognition between **বাংলা (`bn-BD`)** and **English (`en-US`)**.
- **Live Transcription:** Spoken words append directly into the **Highlights / Notes** input field so the user can see and edit what was recognized before generating.
- **Cross-Language Generation:** Even if a landlord speaks in Bangla (e.g., *"ধানমন্ডিতে ৩ বেডরুমের ফ্ল্যাট, ২৪ ঘণ্টা জেনারেটর ও লিফট আছে"*), Gemini can generate either a natural **English** description or a **Bangla** description based on the chosen Output Language.
- **Graceful Fallback:** On browsers without `SpeechRecognition` support (e.g., Firefox), the UI hides or disables the mic button with a clear hint rather than throwing runtime errors.

### B. Grounded AI Generation (Anti-Hallucination Rules)
- The backend constructs a system instruction that strictly forbids inventing amenities (such as parking, elevator, gas connection, or generator) unless explicitly provided in the form fields or voice/text highlights.
- Descriptions are tailored for the Dhaka / Bangladesh rental market using `BDT` formatting and neighborhood context.

### C. Tone & Language Customization
- **Tone Options:**
  - `professional` — Balanced, clear, suitable for all tenants
  - `family` — Emphasizes comfort, security, and neighborhood suitability
  - `student` — Highlights commute convenience, affordability, and practicality
- **Output Language Options:**
  - `en` — English (default)
  - `bn` — বাংলা (Bangla)

### D. Human-in-the-Loop Workflow
- Clicking **Generate with AI** populates the existing **Description** textarea without auto-submitting the listing.
- The provider retains full control to tweak wording before clicking **Save draft** or **Submit for review**.

---

## 4. API Specification

### Endpoint
`POST /listings/generate-description` (Protected — Authenticated Provider)

### Request Body (`application/json`)
```json
{
  "title": "Spacious 3-Bed Family Apartment",
  "propertyType": "APARTMENT",
  "city": "Dhaka",
  "area": "Dhanmondi",
  "streetAddress": "Road 7A",
  "monthlyRent": 35000,
  "bedrooms": 3,
  "bathrooms": 3,
  "floorAreaSqFt": 1650,
  "floorNumber": 5,
  "minimumLeaseMonths": 12,
  "securityDeposit": 70000,
  "furnished": false,
  "availableFrom": "2026-01-01",
  "tone": "family",
  "outputLanguage": "en",
  "highlights": "South-facing, 24/7 generator and lift, near Dhanmondi Lake"
}
```

### Success Response (`200 OK`)
```json
{
  "description": "Located on Road 7A in Dhanmondi, Dhaka, this spacious 1,650 sq ft 3-bedroom, 3-bathroom apartment on the 5th floor offers an ideal home for families..."
}
```

### Error Handling
- `400 Bad Request` — Missing basic property details (requires at least `title` or `city`/`area`) or invalid `tone`/`outputLanguage`.
- `503 Service Unavailable` — `GEMINI_API_KEY` is not configured on the server.
- `502 Bad Gateway` — Upstream Gemini API timeout, rate limit, or error (returns a user-friendly retry message).

---

## 5. Environment & Docker Configuration

### Server Environment (`apps/api/.env`)
Add your free key from [Google AI Studio](https://aistudio.google.com/apikey):
```env
GEMINI_API_KEY="your_google_ai_studio_api_key_here"
```

### Docker Compose Pass-Through (If running via Docker)
Ensure `apps/api` service in `docker-compose.yml` receives `GEMINI_API_KEY`:
```yaml
services:
  api:
    environment:
      - GEMINI_API_KEY=${GEMINI_API_KEY}
```

---

## 6. Implementation Steps & Claude Prompt

### Step 1: Save Previous Work & Create Feature Branch
```bash
git checkout feature/labiba-media-upload && git add . && git commit -m "feat(media): integrate private Tigris S3 storage with presigned upload and download URLs" && git push origin feature/labiba-media-upload
git checkout -b feature/labiba-ai-description
```

### Step 2: Run Implementation in Claude
```text
Implement Feature 08: **[AI] AI Property Description Generator** with bilingual (Bangla & English) voice-to-text highlights using `GEMINI_API_KEY` from `apps/api/.env`.

1. **Backend (`apps/api/src/listings/`):**
   - Add protected route `POST /listings/generate-description` for authenticated providers.
   - Accept listing form fields (`title`, `propertyType`, `city`, `area`, `streetAddress`, `monthlyRent`, `bedrooms`, `bathrooms`, `floorAreaSqFt`, `floorNumber`, `minimumLeaseMonths`, `securityDeposit`, `furnished`, `availableFrom`), plus `tone` (`"professional" | "family" | "student"`, default `"professional"`), `outputLanguage` (`"en" | "bn"`, default `"en"`), and `highlights` (string).
   - Validate that at least `title` or `area`/`city` is present; otherwise return `400` with a clear message.
   - Call Google Gemini API (`[https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent](https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent)`) using `process.env.GEMINI_API_KEY`.
   - Enforce strict grounding in the prompt: write 120–180 words tailored for Dhaka/Bangladesh rentals in the requested `outputLanguage` (`en` or `bn`) and `tone`, using BDT currency, and NEVER invent amenities not provided in the form or `highlights`.
   - Handle missing `GEMINI_API_KEY` (`503`) and Gemini API failures (`502`) cleanly.

2. **Frontend (`apps/web/app/dashboard/listings/`):**
   - Add an **AI Description Assistant** panel right above the **Description** textarea in the listing create/edit form:
     - **Voice Input Bar:** Language selector (`English (US)` / `বাংলা (BD)`) + **🎙️ Speak** / **⏹️ Stop** button using browser `SpeechRecognition` / `webkitSpeechRecognition` that appends transcribed speech into the **Highlights / Notes** input (with graceful fallback notice if browser unsupported).
     - **Tone Selector:** `Professional`, `Family-Friendly`, `Student / Bachelor`.
     - **Output Language Selector:** `English`, `বাংলা`.
     - **✨ Generate with AI** button (with loading spinner and inline error alert) that populates the **Description** textarea.
     - **🔊 Listen** button using `window.speechSynthesis` so providers can preview the generated text aloud.

3. **Tests & Verification:**
   - Add unit tests in `apps/api/src/listings/` mocking `fetch` to Gemini (valid English & Bangla generation, missing API key `503`, missing fields `400`, upstream failure `502`).
   - Add `GEMINI_API_KEY=""` to `apps/api/.env.example` and update `docs/progress-tracker.md`.
   - Run `pnpm --filter @rent-nest/api test`, `pnpm --filter @rent-nest/api build`, and `pnpm typecheck`.
```

---

## 7. Module 1 Demo Verification Checklist
- [ ] **Git Safety:** Confirm `git branch --show-current` outputs `feature/labiba-ai-description` (built on top of working Listings + Tigris S3 Media Upload).
- [ ] **Bangla Voice Demo:** Select `বাংলা (BD)`, click **Speak**, say *"ধানমন্ডিতে ৩ বেডরুমের বাসা, ২৪ ঘণ্টা জেনারেটর ও লিফট আছে"*, verify Bangla text appears in Highlights.
- [ ] **English AI Generation:** Click **Generate with AI** with Output Language `English` -> verify clean English description appears without hallucinated amenities.
- [ ] **Bangla AI Generation:** Switch Output Language to `বাংলা` and click **Generate with AI** -> verify natural Bangla property description.
- [ ] **Audio Playback & Save:** Click **Listen** to test TTS, edit a word manually, and click **Save draft** to verify persistence in PostgreSQL.