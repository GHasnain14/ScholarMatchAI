# ScholarMatch AI

Find real professors whose recent research matches your CV, then draft outreach emails and SOPs with AI.

Built for students applying to STEM Master's and PhD programs.

---

## What it does

| Feature | How it works | Needs a Gemini key? |
| :--- | :--- | :--- |
| **CV review** | Gemini reads your CV and lists strengths, gaps, a readiness score and 3–5 research topics. It is told to use only what is in your CV. | Yes (demo template without) |
| **Professor search** | Searches the last 3 years of papers in [OpenAlex](https://openalex.org) on your topics, in the country you pick. The **last author** of each paper is treated as the likely lab head. Researchers are grouped by how many matching papers they lead, and their h-index and current institution come from OpenAlex. | No – always real data |
| **AI fit ranking** | Gemini compares your CV with each researcher's actual papers, gives a 0–100 fit score and a one-line reason that names the overlap. | Yes (ordered by paper count without) |
| **Drafting** | Cold emails, follow-ups, SOPs, cover letters, 1-page proposals. Gemini is told never to invent grades, papers or results. | Yes (demo template without) |
| **Evidence check** | Each result shows which of 4 checks it passes: profile link, recent papers, overlap with your CV, funding. Funding is **never** marked as confirmed. | No |

Other tabs (Master's programs explorer, interview practice, LinkedIn formatter, paper tracker, deadline tracker) are still mostly template-based. See *Limitations*.

---

## Turning on AI

The live site runs on GitHub Pages, which can't run a server. So AI runs **in your browser with your own key**:

1. Get a free Gemini API key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. On the site, click **Turn on AI (free key)** in the yellow bar and paste it.
3. Optional: add a free [OpenAlex key](https://openalex.org/settings/api). Search works without one, but OpenAlex gives keyless users only a small daily allowance.

**Privacy:** keys are stored only in your browser (`localStorage`) and sent only to Google's Gemini API and OpenAlex. When AI is on, your CV text is sent to Gemini. Remove your key in *AI settings* when using a shared computer.

Without a key the app runs in **demo mode** and says so in a yellow bar at the top.

---

## Limitations (read before trusting results)

- **Funding, open positions and deadlines are not known.** OpenAlex has papers, not job adverts. Always check the lab website or email the professor.
- **Last author ≠ always the professor.** In some fields (and some countries) the PI is not last. Check the profile before emailing.
- **Name matching is imperfect.** OpenAlex sometimes merges or splits researchers with similar names.
- **AI scores are opinions,** based only on your CV and a few paper titles. Use them to shortlist, not to decide.
- **AI drafts need editing.** Read every sentence; make sure each claim is true for you.
- The Master's programs, interview, LinkedIn and "watermark" tabs still use built-in templates and a hand-written catalogue that may be out of date.

---

## Running locally

```bash
npm install
npm run dev        # Express + Vite on http://localhost:3000
npm test           # unit tests (Node test runner via tsx)
npm run build      # static site in dist/ + server bundle
```

Locally you can either paste a key in the UI (same as the live site) or put `GEMINI_API_KEY=...` in `.env.local` so the Express server in `server.ts` also powers the other tabs with Gemini. The key in `.env.local` is **only** read by the server; it is never put into the browser bundle.

## Code map

| File | Purpose |
| :--- | :--- |
| `services/aiClient.ts` | Browser Gemini client: key storage, model fallback, JSON replies |
| `services/openAlexMatcher.ts` | OpenAlex search, last-author grouping, author details |
| `services/aiFeatures.ts` | CV analysis, fit ranking, drafting prompts |
| `services/professorMatching.ts` | Pipeline: CV → topics → researchers → ranking |
| `services/qaqcService.ts` | Evidence check shown on each card |
| `components/AiStatusBar.tsx` | Demo/AI-on bar and the key dialog |
| `tests/core.test.ts` | Tests for the above, with mocked network |

## Tech

React 19, TypeScript, Vite, Tailwind, Gemini API, OpenAlex API, Firebase (optional sign-in and CV storage).
