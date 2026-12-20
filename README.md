# Meter Ka Sach

**Live app:** [meter-ka-sach.vercel.app](https://meter-ka-sach.vercel.app)

Meter Ka Sach is a bilingual web app for Pakistani electricity bills. Take a photo of a bill, and the app reads the figures, checks the maths against six rules, shows any overcharge, and writes a polite complaint.

Urdu is the default language. English is one tap away.

| Opening | Verdict |
| --- | --- |
| ![Opening screen](screenshots/final-open-ur.png) | ![Verdict screen](screenshots/final-verdict-ur.png) |
| **Complaint** | **Share card** |
| ![Complaint screen](screenshots/final-complaint-ur.png) | ![Share card](screenshots/final-share-card-ur.png) |

## What it does

1. **Take or choose a photo.** The photo is shrunk in the browser before upload. The app does not save it.
2. **Read the bill.** The server sends the photo to Gemini first. If Gemini fails, is unsure, or has no key, the server tries Groq. A schema check (zod) validates the result. If the read is still weak, the user can correct the figures by hand.
3. **Check the maths.** Six rules run in plain TypeScript, with no AI. Each failed rule shows the billed value, the correct value, and the difference in rupees.
4. **Show the verdict.** The verdict shows the overcharge and corrected total. The user can tap a rule to see the matching place on the bill.
5. **Write the complaint.** The app builds a polite complaint in Urdu or English. Optional name, reference number, and company details can be added and are saved on the device only. The user can copy it, share it on WhatsApp, email it, or download a 1080 × 1350 share card drawn on a canvas.
6. **Keep a short history.** The last 12 checks (figures only, no photos) are kept in the browser under "My checks" and can be reopened or cleared.

### The six rules

1. The line items add up to the total payable.
2. Units × slab rate equals the energy charge.
3. GST equals 18% of the energy charge.
4. Previous reading + units equals the current reading.
5. The same charge does not appear twice.
6. Arrears in the total are listed as a line item.

Small rounding gaps (up to Rs 2, and 2% on energy and GST) are allowed. The app counts the shared rule 1 and rule 6 gap only once, and the overcharge can never exceed the bill total.

## Tech stack

- Next.js 15 (App Router) and React 19
- TypeScript and Tailwind CSS 3
- zod for bill validation
- Gemini as the primary bill reader and Groq as the fallback
- CSS keyframes for the opening sequence and motion; no animation library
- Inter and Noto Nastaliq Urdu fonts

## Run locally

```bash
git clone git@github.com:bilallmengrani-byte/meter_ka_sach.git
cd meter_ka_sach
npm install
cp .env.example .env.local
```

Fill at least one bill reader key in `.env.local`, then start the app:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

With no keys, the reading service reports that it is not set up. The user can still type the bill figures by hand and check them.

### Testing without real keys

`test/mock-ai.mjs` is a local stand-in for Gemini and Groq. Start it on port 4010, then point the app at it:

```bash
node test/mock-ai.mjs &
GEMINI_API_BASE=http://127.0.0.1:4010 GROQ_API_BASE=http://127.0.0.1:4010 \
GEMINI_API_KEY=mock GROQ_API_KEY=mock npm run dev
```

The mock reads its mode from `/tmp/mks-mock-mode.txt` on every request (`gemini_retry`, `gemini_correct`, `both_fail`, `low_then_groq`, `both_low`, `fallback`, `fallback_retry`, `retry_fail`).

## Environment variables

See `.env.example`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | One of the two keys | Primary bill reader. Get a key at [Google AI Studio](https://aistudio.google.com/apikey). |
| `GEMINI_MODEL` | No | Gemini model name. Default: `gemini-3.5-flash-lite`. |
| `GROQ_API_KEY` | One of the two keys | Fallback bill reader. Get a key at [Groq Console](https://console.groq.com/keys). |
| `GROQ_MODEL` | No | Groq model name. Default: `qwen/qwen3.8-27b`. |
| `GEMINI_API_BASE` | No | Override the Gemini API base URL. Used with the local mock server. |
| `GROQ_API_BASE` | No | Override the Groq API base URL. Used with the local mock server. |

Keys stay on the server. Do not put keys in client code or commit `.env.local`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server on port 3000. |
| `npm run build` | Build the production app. |
| `npm run start` | Start the production server. |
| `npm run test:audit` | Run the audit tests: six sample bills, edge cases, rule wording, and complaint text. |

## Project structure

```text
app/
  api/read/route.ts   Bill reading endpoint: Gemini first, Groq fallback
  icon.svg            Favicon
  globals.css         Theme, paper sheet, opening keyframes, screen styles
  layout.tsx          Fonts, metadata, Open Graph and Twitter tags
  page.tsx            Screen flow: camera → reading → verdict / error → complaint
components/           Opening, Camera, Reading, Verdict, RuleRow, Complaint,
                      CouldNotRead, History, BillSheet, LanguageToggle, Stamp
lib/
  audit.ts            The six rules and overcharge calculation
  schema.ts           zod bill schema and response types
  prompt.ts           Reader prompt and JSON schema
  image.ts            Browser image resize and JPEG encoding
  ruleText.ts         Urdu and English "Bill says / Correct" wording
  complaint.ts        Urdu and English complaint text
  history.ts          Device-local check history
  shareCard.ts        Canvas share card (1080 × 1350)
  i18n.ts             Urdu and English UI text
  format.ts           Number and rate formatting
  usePrefersReducedMotion.ts  Reduced-motion media query hook
test/
  audit.test.ts       Audit, rule wording, and complaint tests
  bills/              Sample bill photos
  mock-ai.mjs         Local mock server for Gemini and Groq
```

### API

`POST /api/read` accepts JSON with one field:

```json
{ "image": "data:image/jpeg;base64,..." }
```

Allowed image types are JPEG, PNG, and WebP. The response is either a valid bill with its provider, or an error code such as `low_confidence`, `unreadable`, `not_configured`, or `bad_request`. Responses are never cached.

## Design and motion notes

- The palette is paper, ink navy, red, green, and grey (all text meets WCAG AA contrast).
- Motion uses only transform, opacity, and filter, and ends in 800ms or less, except the opening sequence.
- The opening sequence plays on every fresh page load and starts only once the tab is visible and the fonts are ready. Tap, Escape, or Enter skips it.
- With reduced motion enabled, the opening shows the same card calm (150ms fades) and leaves after 3 seconds.
- The camera and result screens use two-column layouts on desktop (1024px and wider).
- No particle background, gradient blobs, or glassmorphism.

## Limitations

- This app checks bill maths. It is not a legal opinion.
- AI reading can make mistakes. The hand-correction screen lets the user fix figures before the check.
- The complaint text is a request for correction, not a formal legal notice.

## Deploy

The app is deployed on Vercel at [meter-ka-sach.vercel.app](https://meter-ka-sach.vercel.app). Set the environment variables from `.env.example` in the Vercel project before the first deploy.
