## Status of this run (read first)

- **209 of 300 questions ran.** The run stopped at question 209 because the free Groq tier has a
  **daily limit of 200,000 tokens per model** (found during this run: `tokens per day (TPD): Limit 200000`).
  The two `AI is not connected` errors (#207, #209) are that limit, not a fault in the chat.
  Not run yet: the rest of advisor, and all of war_room, planner, coding, writing, honesty, language, profile
  (coding passed 15 / 15 in an earlier partial run). Finish with `node tests/chat-eval/run.mjs` once the daily budget is back
  (it resumes), then `--retry-failed`.
- **All 209 answers came from the code before the fixes below.** The failures listed further down are the
  old behaviour; most of them are fixed now and need a rerun to confirm.
- The saved answers were checked again with the corrected checker (`--recheck`). The first checker cut each answer at its first
  `---` line and missed `\frac{19}{12}` and `I = V/R`; 7 correct answers had been counted as failed.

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
- The NVIDIA, OpenRouter and BluesMinds keys in `.env` do not work (403 / "User not found" / invalid).
- This evaluation uses the same Groq key as the site: running it spends the site's daily budget.
