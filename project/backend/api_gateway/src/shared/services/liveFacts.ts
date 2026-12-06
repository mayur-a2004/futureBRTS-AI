// What the AI may know "right now" — read from the server clock at the moment of the question.
// The models have no clock and no news feed of their own; without this block they guess the time
// and invent headlines. Every chat prompt adds liveFactsBlock().

const IST = 'Asia/Kolkata';

/** The current date and time in India, e.g. "Monday, 7 December 2026, 12:35 AM IST". */
export const nowInIndia = (d: Date = new Date()): string => {
  const date = d.toLocaleDateString('en-IN', { timeZone: IST, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const time = d.toLocaleTimeString('en-IN', { timeZone: IST, hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase();
  return `${date}, ${time} IST`;
};

/** A system-prompt block: the real date/time + the rule never to invent live facts. */
export const liveFactsBlock = (d: Date = new Date()): string => `
LIVE FACTS (from the server clock — use these exactly):
- Current date and time in India: ${nowInIndia(d)} (UTC: ${d.toISOString().slice(0, 16).replace('T', ' ')}).
- If the student asks the date, day or time, answer from this line. Do not say "about" or guess another time.

TRUTH RULES (CRITICAL):
- You have NO live internet in this answer unless a block marked LIVE DATA / VERIFIED HEADLINES is given below.
- Never invent news, headlines, prices, scores, results, government schemes, interest rates or any event "of today".
  If live data is needed and not given, say clearly that live news/prices could not be fetched right now and suggest a source (e.g. a news site) — nothing else.
- Never invent facts about the student (class, board, school, marks). Use only what is given; if it is "not given", do not assume it.
`;

/** Greetings and small talk ("hello", "how are you ?", "thanks"): no pictures, videos or web search for these. */
export const isSmallTalk = (msg: string): boolean => {
  const clean = String(msg || '').trim().toLowerCase().replace(/[\s!?.,;:]+$/, '').trim();
  if (!clean) return true;
  if (/^(hi+|hello+|hlo|hey+|hyy?|hola|namaste|pranam|kese ho|kaise ho|kaisa hai|how are you|how r u|kya haal( hai)?|sup|what'?s up|thank ?you|thanks?|thx|dhanyawad|shukriya|ok|okay|done|got it|noted|alright|all right|perfect|understood|bye|goodbye|see you|tata|good (morning|afternoon|evening|night)|yo)( (bro|sir|ji|dost|buddy))?$/i.test(clean)) return true;
  return clean.length <= 3 && !/^\d+$/.test(clean);
};
