## Status of this run (read first)

- **All 312 questions are answered** (runs of 2026-12-06 to 2026-12-08). The run stops by itself when the
  free AI budget is used up and resumes from where it stopped, so the answers were given over three days.
- **The answers come from the code of the day they were given.** The first 209 answers are from the code
  before the fixes below; the later ones (from #210, and every answer after 2026-12-07) are from the fixed
  code. A fresh full run needs about two days of the free budget.
- After the free Groq budget ran out, the answers came from NVIDIA with the key saved in the admin panel
  (`nvidia/nemotron-3-ultra-550b-a55b`, `minimaxai/minimax-m3.1-flash`): the switch to NVIDIA works.
- The saved answers were checked again with the corrected checker (`--recheck`). The first checker cut each answer at its first
  `---` line and missed `rac{19}{12}` and `I = V/R`; 7 correct answers had been counted as failed.

## Fixed after this run (rerun needed to confirm)

| Failure seen | Fix |
|---|---|
| Date/day questions: empty answer, or the wrong weekday from the model | Plain date/time questions are answered from the server clock (English, Hinglish, Hindi, Gujarati) |
| Hinglish question answered in Hindi script (#161, #184, #186) or news in English (#26) | A question in Latin letters is answered in Hinglish unless the user asks for Hindi; the prompt ends with the reply language |
| Router named news / fx / weather but fetched nothing (#37, #42, #74, #83) | Each live mode always runs its source; "entertainment news aaj ki" is news |
| AED → INR missing (#71) | The ECB has no AED: Yahoo Finance rate as the fallback |
| "What is the weather like?" with no city (#85) | The user is asked which city |
| Plan targets flagged as unverified facts (#191, #196) | Targets (≥ 30 %, top 5 %, within 48 h) are not checked as facts; market sizes, benchmarks, ratings still are |
| Advice to give a discount for Google reviews (#200) | Not allowed by Google, Zomato and others: the prompt now forbids incentives for reviews |
| qwen refused long answers (free limit: 1,000 output tokens a minute) | qwen answers are capped at 900 tokens and continued |
| A model at its daily limit was retried for 60 s | The "try again in …" time of the daily limit is read; that model is skipped until then |
| Wrong fact from qwen (#161: national animal "elephant"; it is the tiger) | Mostly the Hindi-script language error above; qwen is the last answer model and only used when both gpt-oss models are out of budget |

## What the owner needs to decide (capacity)

- Free Groq: 200,000 tokens/day per model × 3 models. One answer uses about 2,000–5,000 tokens (router + answer),
  so the **free tier carries roughly 150–250 answers a day for the whole site**. Beyond that users see
  "AI is not connected right now".
- Free ways to add capacity: a Google AI Studio (Gemini) free key — also gives image understanding; a free
  Brave Search API key or a SearXNG URL for full web search. Paid later: Groq Dev tier.
- The NVIDIA key saved in the admin panel works (it answers when Groq is used up). The NVIDIA, OpenRouter and
  BluesMinds keys in `.env` do not work (403 / "User not found" / invalid). NVIDIA's free tier has a limit per
  minute and some models are slow (up to a minute for one answer).
- This evaluation uses the same Groq key as the site: running it spends the site's daily budget.
