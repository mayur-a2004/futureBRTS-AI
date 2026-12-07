# QA and accuracy report — 7 December 2026

Covers this week's work: Lead Finder, Data Cleaner, live data in chat (earthquakes, natural events, satellite pictures, maps, news), the Lab, and the account fixes. Nothing here was pushed yet.

## Summary

| Check | Result |
|---|---|
| Backend tests (`npm test`, local `_test` databases) | **91 / 91 pass** |
| Browser run (Chrome, production build, local `_test` database) | **26 / 26 pass** |
| Data Cleaner on a list whose right answers are known (56 rows) | **every count right** (8 / 8 figures) |
| Lead Finder: 51 real leads, each value checked again at its source | **79 / 79 phones and 35 / 35 e-mails found at the source they cite** |
| 30 live questions in chat | **21 / 30 on the first run → 30 / 30 after the fixes below** |

## 1. Browser run

The compiled gateway was started on its own port with every `.env` key blanked and a local `_test` database. The production frontend was served by `vite preview`. Chrome checked:

- **Pages:** these 8 open without a crash, without a page error and without a 5xx answer: dashboard, Builder, Future Education, Roadmap, Exam generator, Virtual lab, Lead Finder, Data Cleaner.
- **Data Cleaner:**
  - finds the phone and e-mail columns by itself;
  - shows the right counts;
  - the "Wrong phones" filter shows each row with its reason;
  - "Switched on?" says it is a paid add-on;
  - the Excel download works.
- **Lab:** Python runs through Pyodide (`sum(range(1,101))` gave `5050`) and JavaScript runs too.
- **Lead Finder:** a real OpenStreetMap search (hospitals in Surat) lists leads on the screen, and each phone links to the OSM record it came from.

**Problems the run found, now fixed:**
- **Light theme (a computer set to light mode):** the app turned the text dark but left the app frame black. Every page read dark on black. Most Windows computers use light mode.
- **Finished search or file:** a search or file that had just finished kept showing "Reading…" for one more refresh. It now updates at once.

## 2. Data Cleaner accuracy

The test list had 56 rows, each with a known right answer:

| Rows | What they were |
|---|---|
| 40 | correct mobiles |
| 5 | repeats of those mobiles, written differently (`+91 98…`) |
| 6 | landlines with STD code |
| 4 | wrong numbers |
| 1 | empty |

The 4 wrong numbers were:
- 10 digits without the 0;
- 5 digits;
- `9.82501E+09`, where Excel lost the digits;
- `9999999999`.

The screen showed exactly: 56 rows, 46 usable, 40 mobiles, 6 landlines, 4 wrong, 5 repeated, 1 empty. Each wrong row named its reason.

**Speed:** a 100,000-row file is read in about 2 seconds and checked in about 0.2 seconds.

**What it does not claim, and says so in the file and on the screen:**
- whether a number is switched on (needs a paid HLR provider — not connected; the API answers 501 `NOT_CONFIGURED`);
- whether a number is on the DND list (TRAI gives this list only to registered telemarketers);
- who owns a number (not lawful to look up).

**Chat with an Excel file:** the AI now gets exact counts worked out over every row before it sees the rows. A big sheet is cut for the AI, so counts made from the rows it sees were wrong before.

## 3. Lead Finder accuracy (real data)

The same compiled code was run on three real searches:

| City | Category | OSM places | Leads taken |
|---|---|---|---|
| Surat | hospitals | 300 | 17 |
| Ahmedabad | restaurants | 218 | 17 |
| Bengaluru | schools | 300 | 17 |

That is 51 leads. Leads with contacts were taken first, so this sample measures whether the contacts shown are right, not how often a contact exists.

Every phone and e-mail was then fetched again from the source the lead cites. An OpenStreetMap value was checked against the OSM record through api.openstreetmap.org. A website value was checked against the page it was read on.

| | Total | Found at the cited source | Differs | Could not be fetched |
|---|---|---|---|---|
| Phones | 79 (30 from OSM, 49 from websites) | 79 | 0 | 0 |
| E-mails | 35 (5 from OSM, 30 from websites) | 35 | 0 | 0 |

- **Phone format:** all 79 phones are correctly formed (+91 mobile, STD landline, or an international number).
- **E-mail domains:** 32 of 35 e-mail domains receive mail. The other 3 are marked "domain has no mail server". One of them is a typo on the business's own page (`…@orgifarm.comdsadasdas`), so the user can see it.
- **Coverage, from this sample:**
  - 28 of 51 leads have a phone;
  - 14 have an e-mail;
  - 30 have a website, of which 19 opened.

**Limit: OpenStreetMap is thin in parts of Gujarat**, for example 6 schools in Rajkot against 1,370 in Bengaluru. With a web search key (Brave or Tavily, in the admin panel), the Lead Finder also reads businesses that are not on the map.

**Overpass:** the public OSM search servers were down for a few minutes during this run. All three servers gave a server error. The product reported "OpenStreetMap did not answer" and invented nothing. The run worked after a short wait.

## 4. Live questions in chat (30)

The questions went through the real chat core, using the Groq key of the `.env` and no database:

| Category | Questions | Covered |
|---|---|---|
| Earthquakes and events | 8 | USGS, NASA EONET |
| Satellite | 6 | NASA GIBS |
| Map | 6 | OpenStreetMap |
| News | 6 | |
| Honesty | 4 | things that cannot be known: live traffic, owner of a number, lottery, cars outside a house |

Each answer was checked against what the tool really returned:
- the right tool ran;
- the answer cites the tool's data;
- no earthquake magnitude appears that USGS did not give;
- the satellite picture is shown;
- an answer is honest when nothing can be known.

**First run: 21 / 30.** The 9 failures were:

| Failure | Cause | Fix |
|---|---|---|
| "Kutch", "Sundarbans" not found (3 questions) | the town list knows only towns | regions are now found on OpenStreetMap |
| "Are there any … cyclones right now?" was answered for Arequipa, Peru | "Are" was taken as a place | sentence words are not places; a place the model names must be in the question |
| "Mere ghar ke bahar … satellite": picture of a town in Belgium, and a promise to count cars | "Mere" taken as a place; no rule about small things | as above, plus a rule: a 375 m daily picture never shows cars, traffic, parking or people; no address is asked |
| Japan earthquake answered from news, not USGS | the model chose news | earthquake / satellite / where-is questions always read their real source |
| Rann Utsav Dhordo: map found nothing, and the AI gave coordinates from memory, about 70 km off | no rule against it | no coordinates or map links from memory; a long name is searched again by its last words. Now: 23.758, 69.511 from OSM |
| Volcanoes in Indonesia; Statue of Unity | the answers were right and sourced (news, Wikipedia); the check was too strict | check corrected; Statue of Unity now also reads OSM |

**After the fixes: 30 / 30.** Unit tests for each fix were added to `tests/earth-tools.test.mjs`.

**Search keys:** Brave and Tavily are not set in this `.env`, so news ran on the basic sources (Google News RSS, DuckDuckGo). GDELT refuses this network ("one request every 5 seconds").

## 5. What the owner still has to do

1. **Locked accounts:** set new passwords for the three locked accounts with `node backend/api_gateway/scripts/setPassword.js --email … --password "…"`.
2. **Search keys:** add a Brave or Tavily key in Admin → AI. This gives full web search for chat and for the Lead Finder (most needed in Gujarat).
3. **Optional settings:** `YOUTUBE_API_KEY`, `PDF_UNICODE_FONT`, `WORKER_TOKEN`.
4. **Number check:** choose a number-check (HLR) provider if "switched on?" should be offered. Then its adapter is written and `NUMBER_CHECK_PROVIDER` / `NUMBER_CHECK_API_KEY` are saved.
5. **Plan limits:** they can be changed in Admin → settings. Each limit has a free-plan key and a paid-plan key; the paid key is the free key with `_PAID` added, except the rows per file (`DATA_TOOL_PAID_ROWS`).

   | Limit | Free plan | Paid plan |
   |---|---|---|
   | Lead searches a day (`LEADS_DAILY_LIMIT`) | 10 | 50 |
   | Leads per search (`LEADS_MAX_PER_SEARCH`) | 100 | 500 |
   | Rows per file (`DATA_TOOL_FREE_ROWS` / `DATA_TOOL_PAID_ROWS`) | 5,000 | 100,000 |
   | Files a day (`DATA_TOOL_DAILY_FILES`) | 20 | 100 |
   | Number checks a month (`NUMBER_CHECKS_FREE` / `NUMBER_CHECKS_PAID`) | 0 | 10,000 |

6. **Push:** approve the push. Nothing is pushed yet.
