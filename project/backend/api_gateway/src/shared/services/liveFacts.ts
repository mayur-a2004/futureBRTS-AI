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

/**
 * A plain "what is the date / day / time" question is answered from the server clock directly —
 * no model involved, so it cannot be wrong (a model once answered "Tuesday" on a Monday even with
 * the date in its prompt). Questions that need working out ("how many days are left…") return null.
 */
export const dateTimeAnswer = (msg: string, language: string, d: Date = new Date()): string | null => {
    const m = String(msg || '').trim();
    if (m.length > 90) return null;
    if (/\b(left|remaining|bache|baaki|until|till|tak|ago|since|between|birthday|exam|holiday|festival|diwali|holi|calendar|week number|leap|convert|timezone|time zone|usa|uk|london|dubai|new york|america)\b|बाकी|तक|બાકી/i.test(m)) return null;
    const asksDate = /\b(date|tarikh|tareekh|taarikh|day|din|vaar|vaaar|month|mahina|year|saal)\b|तारीख|दिन|वार|महीना|साल|તારીખ|વાર|દિવસ|મહિનો|વર્ષ/i.test(m);
    const asksTime = /\b(time|samay|baje|bajje|kitne baje|clock)\b|समय|बजे|સમય|વાગ્યા/i.test(m);
    const isQuestion = /\?|\b(what|which|whats|what's|tell|batao|bataiye|bolo|kya|kaun|kon|konsa|kaunsa|kitne|current|today|now|abhi|aaj|aj)\b|क्या|कौन|कितने|आज|अभी|શું|કયો|કેટલા|આજે|અત્યારે/i.test(m);
    if (!isQuestion || (!asksDate && !asksTime)) return null;
    // short, direct questions only (so "explain the time value of money" goes to the model)
    if (/\b(explain|samjhao|value of money|management|complexity|travel|zone|machine|period|table|series|speed)\b/i.test(m)) return null;

    const lang = /gujarati/i.test(language) ? 'gu-IN' : /hindi/i.test(language) && !/hinglish/i.test(language) ? 'hi-IN' : 'en-IN';
    const date = d.toLocaleDateString(lang, { timeZone: IST, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const time = d.toLocaleTimeString('en-IN', { timeZone: IST, hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase();
    if (lang === 'hi-IN') return `आज **${date}** है। भारत में अभी **${time}** (IST) हुए हैं।`;
    if (lang === 'gu-IN') return `આજે **${date}** છે. ભારતમાં અત્યારે **${time}** (IST) થયા છે.`;
    if (/hinglish/i.test(language)) return `Aaj **${date}** hai. India mein abhi **${time}** (IST) ho rahe hain.`;
    return `Today is **${date}**. The time in India now is **${time}** (IST).`;
};
