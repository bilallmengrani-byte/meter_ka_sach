# Meter Ka Sach

**Live app:** [meter-ka-sach.vercel.app](https://meter-ka-sach.vercel.app)

Meter Ka Sach is a bilingual web app for Pakistani electricity bills. Take a photo of a bill, and the app reads the figures, checks the maths against six rules, shows any overcharge, and writes a polite complaint.

Urdu is the default language. English is one tap away.

| Opening | Verdict |
| --- | --- |
| ![Opening screen](screenshots/redesign-p2-live-intro-ur.png) | ![Verdict screen](screenshots/redesign-p1-live-verdict-ur.png) |

## What it does

1. **Take or choose a photo.** The photo is shrunk in the browser before upload. The app does not save it.
2. **Read the bill.** The server sends the photo to Gemini first. If Gemini fails, is unsure, or has no key, the server tries Groq. A schema check (zod) validates the result. If the read is still weak, the user can correct the figures by hand.
3. **Check the maths.** Six rules run in plain TypeScript, with no AI. Each failed rule shows the billed value, the correct value, and the difference in rupees.
4. **Show the verdict.** The verdict shows the overcharge and corrected total. The user can tap a rule to see the matching place on the bill.
5. **Write the complaint.** The app builds a polite complaint in Urdu or English. The user can copy it, share it on WhatsApp, or download a share card.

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
| `npm run test:audit` | Run the audit tests: six sample bills and edge cases. |

## Project structure

```text
app/
  api/read/route.ts   Bill reading endpoint: Gemini first, Groq fallback
  globals.css         Theme, paper sheet, opening keyframes, screen styles
  layout.tsx          Fonts, metadata, pre-paint intro script
  page.tsx            Screen flow: camera → reading → verdict / error → complaint
components/           Opening, Camera, Reading, Verdict, RuleRow, Complaint,
                      CouldNotRead, BillSheet, LanguageToggle
lib/
  audit.ts            The six rules and overcharge calculation
  schema.ts           zod bill schema and response types
  prompt.ts           Reader prompt and JSON schema
  image.ts            Browser image resize and JPEG encoding
  complaint.ts        Urdu and English complaint text
  i18n.ts             Urdu and English UI text
  format.ts           Number and rate formatting
test/
  audit.test.ts       Audit tests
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

- The palette is paper, ink navy, red, green, and grey.
- Motion uses only transform, opacity, and filter, and ends in 800ms or less, except the opening sequence.
- With reduced motion enabled, the opening skips straight to the camera.
- The opening plays once per tab. Later visits in the same tab show a short fade.
- No particle background, gradient blobs, or glassmorphism.

## Limitations

- This app checks bill maths. It is not a legal opinion.
- AI reading can make mistakes. The hand-correction screen lets the user fix figures before the check.
- The complaint text is a request for correction, not a formal legal notice.

## Deploy

The app is deployed on Vercel at [meter-ka-sach.vercel.app](https://meter-ka-sach.vercel.app). Set the environment variables from `.env.example` in the Vercel project before the first deploy.
