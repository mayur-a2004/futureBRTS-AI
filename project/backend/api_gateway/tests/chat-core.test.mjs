// Chat core checks that need no AI, no network and no database: the router rules, the answer
// checks (figures, links, citations, cut answers), the prompt (nothing assumed about the user)
// and the project builder's generated files (no default password).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const router = require(path.join(dist, 'shared/services/chat/router.js'));
const verify = require(path.join(dist, 'shared/services/chat/verify.js'));
const prompts = require(path.join(dist, 'shared/services/chat/prompts.js'));
const packager = require(path.join(dist, 'modules/collage_project/packager.js'));

const plan = (over = {}) => ({ ...router.rulePlan('test', 'builder'), ...over });

test('the language of the question is read from how it is written', () => {
    assert.equal(router.detectLanguage('aaj ki news kya hai?'), 'Hinglish');
    assert.equal(router.detectLanguage('मुझे खबर बताओ'), 'Hindi');
    assert.equal(router.detectLanguage('મારે બિઝનેસ શરૂ કરવો છે'), 'Gujarati');
    assert.equal(router.detectLanguage('What is the capital of Australia?'), 'English');
    assert.equal(router.detectLanguage('Tell me about him, he is a scientist'), 'English');
});

test('the rule plan (used when the router model is down) picks the right source', () => {
    assert.equal(router.rulePlan('hello', 'builder').mode, 'smalltalk');
    const news = router.rulePlan('aaj ki business news', 'builder');
    assert.equal(news.mode, 'news');
    assert.deepEqual(news.tools, ['news']);
    assert.equal(news.news_topic, 'BUSINESS');
    const fx = router.rulePlan('USD to INR rate', 'builder');
    assert.equal(fx.mode, 'fx');
    assert.deepEqual(fx.fx, { from: 'USD', to: 'INR' });
    const weather = router.rulePlan('weather', 'builder');
    assert.equal(weather.mode, 'weather');
    assert.deepEqual(weather.tools, [], 'no place: no lookup, the user is asked');
    assert.ok(weather.ask_back);
    assert.equal(router.rulePlan('explain osmosis', 'minerva').mode, 'teacher');
});

test('a live figure that is not in the sources is flagged; one that is, is not', () => {
    const ev = { text: 'Reliance Industries Last price: ₹1,341.60 change +0.44%', urls: [], sourceCount: 1, userText: 'reliance price' };
    assert.deepEqual(verify.unsupportedFigures('Reliance trades at **₹1,341.60** (+0.44%).', ev, plan({ mode: 'market' })), []);
    const bad = verify.unsupportedFigures('Reliance trades at ₹1,341.60 and its target is ₹2,000 (+49%).', ev, plan({ mode: 'market' }));
    assert.ok(bad.includes('₹2,000'));
    assert.ok(bad.some(f => f.includes('49%')));
});

test('advice: plan targets are not flagged, invented market facts are', () => {
    const ev = { text: '', urls: [], sourceCount: 0, userText: 'how do I grow my shop' };
    const p = plan({ mode: 'advisor' });
    assert.deepEqual(verify.unsupportedFigures('Start with a ₹5,000 test budget and offer 10% off to the first 50 customers.', ev, p), []);
    const bad = verify.unsupportedFigures('The Indian EV market size is ₹50,000 crore and growing at 45% CAGR.', ev, p);
    assert.ok(bad.length >= 1, 'market size / CAGR with no source is flagged');
    // goals the user should aim for are not facts
    assert.deepEqual(verify.unsupportedFigures('Demo-to-trial conversion ≥ 30%. Call the top 5 % revenue accounts within 48 h.', ev, p), []);
    assert.ok(verify.unsupportedFigures('Industry average conversion is 2.5 %, as reported by Shopify.', ev, p).length >= 1, 'a benchmark with no source is flagged');
});

test('citations to missing sources and links that were never fetched are removed', () => {
    const ev = { text: '', urls: ['https://example.org/a'], sourceCount: 1, userText: '' };
    const r = verify.cleanLinksAndCitations('Fact [1]. Other [7]. See [site](https://made-up-site.xyz/page) and [wiki](https://en.wikipedia.org/wiki/Moon) and [src](https://example.org/a).', ev);
    assert.match(r.text, /Fact \[1\]/);
    assert.doesNotMatch(r.text, /\[7\]/);
    assert.doesNotMatch(r.text, /made-up-site/);
    assert.match(r.text, /wikipedia\.org/);
    assert.match(r.text, /example\.org\/a/);
    assert.equal(r.removedCites, 1);
    assert.equal(r.removedLinks, 1);
});

test('suggestions come from the answer, or from the router when the model forgot them', () => {
    const a = verify.splitSuggestions('Answer.\n||SUGGESTIONS_JSON|| ["One", "Two"]', plan());
    assert.equal(a.body, 'Answer.');
    assert.deepEqual(a.suggestions, ['One', 'Two']);
    const b = verify.splitSuggestions('Answer only.', plan({ followups: ['Next A', 'Next B'] }));
    assert.deepEqual(b.suggestions, ['Next A', 'Next B']);
});

test('a cut answer is noticed; a closing rule line is not a cut', () => {
    assert.equal(verify.looksCut('Here is code:\n```js\nconst a = 1;'), true);
    assert.equal(verify.looksCut('The steps are:'), true);
    assert.equal(verify.looksCut('All done.\n\n---'), false);
    assert.equal(verify.looksCut('All done.'), false);
});

test('the prompt assumes nothing about a direct user and uses only real profile facts', () => {
    const { prompt } = prompts.buildSystemPrompt('minerva', plan({ mode: 'teacher', language: 'English' }), {}, []);
    assert.match(prompt, /nothing is known/);
    assert.match(prompt, /NOW: /);
    const withProfile = prompts.buildSystemPrompt('minerva', plan({ mode: 'teacher' }), { name: 'Riya', grade: '8', board: 'Unset' }, []).prompt;
    assert.match(withProfile, /Class\/level: 8/);
    assert.doesNotMatch(withProfile, /Unset/);
});

test('sources missing at answer time are named, never filled in', () => {
    const { prompt, sourceList } = prompts.buildSystemPrompt('builder', plan({ mode: 'news' }), {}, [{ tool: 'news', ok: false, items: [], note: 'Google News did not answer' }]);
    assert.equal(sourceList.length, 0);
    assert.match(prompt, /NOT AVAILABLE RIGHT NOW: news: Google News did not answer/);
});

test('a generated project has no default admin password', () => {
    const env = packager.generateEnvExample('MongoDB', 'Shop App');
    assert.doesNotMatch(env, /Admin@123/);
    assert.match(env, /ADMIN_PASSWORD=\s/);
});

test('the server calculator: exact results, money formulas, nothing but maths runs', () => {
    const calc = require(path.join(dist, 'shared/services/chat/calc.js'));
    const v = (e) => calc.formatNumber(calc.evaluate(e));
    assert.equal(v('17*23'), '391');
    assert.equal(v('2+3*4'), '14');
    assert.equal(v('2^3^2'), '512');
    assert.equal(v('18% * 500'), '90');
    assert.equal(v('pct(15, 2400)'), '360');
    assert.equal(v('emi(500000, 9, 60)'), '10379.18');
    assert.equal(v('ci(10000,10,2)'), '2100');
    assert.equal(v('gst(1000,18)'), '180');
    assert.equal(v('ncr(5,2)'), '10');
    assert.equal(v('sin(30)'), '0.5');
    for (const bad of ['process.exit(1)', 'constructor', 'abc(1)', '1/0', '2 +', 'x'.repeat(301)]) {
        assert.throws(() => calc.evaluate(bad), bad.slice(0, 20));
    }
});

test('wrong arithmetic in an answer is found; correct steps, algebra and code are left alone', () => {
    const calc = require(path.join(dist, 'shared/services/chat/calc.js'));
    const answer = [
        'Step 1: 17 × 23 = 381',
        '2,400 × 15 / 100 = 360',
        'So 3 + 4 × 2 = 14.',
        '2x + 7 = 19, so x = 6',
        '17 \\times 23 = 391',
        'Total **₹1,200 + ₹300 = ₹1,500**',
        '10 / 3 = 3.33',
        '17 / 23 = 73.9%',
        '3^2 + 4^2 = 25',
        '```', 'a = 5 * 5 = 24', '```',
        '7 x 8 = 54',
    ].join('\n');
    const wrong = calc.wrongArithmetic(answer).map(w => w.written);
    assert.deepEqual(wrong, ['17 × 23 = 381', '3 + 4 × 2 = 14', '7 x 8 = 54']);
});

test('a bare calculation is worked out by the server even when the router is down', () => {
    assert.deepEqual(router.rulePlan('17 x 23', 'builder').calc, ['17 * 23']);
    assert.deepEqual(router.rulePlan('what is 15% of 2400?', 'minerva').calc, ['pct(15,2400)']);
    assert.deepEqual(router.rulePlan('Explain photosynthesis', 'minerva').calc, []);
    assert.equal(router.bareExpression('class 10 me 2 sections hai'), '');
});

test('a fact question with one right answer reads Wikipedia; a Latin-letter question stays Hinglish', () => {
    const p = router.planFromRouterAnswer({ mode: 'general', tools: [], search_query: 'National symbols of India', language: 'Hindi' }, 'Bharat ka rashtriya pashu kaun sa hai?', 'builder');
    assert.ok(p.tools.includes('wiki'));
    assert.equal(p.search_query, 'National symbols of India');
    assert.equal(p.language, 'Hinglish');
    const asked = router.planFromRouterAnswer({ mode: 'general', tools: [], language: 'Hindi' }, 'answer in hindi: who invented the telephone?', 'builder');
    assert.equal(asked.language, 'Hindi', 'the user asked for Hindi by name');
    const howTo = router.planFromRouterAnswer({ mode: 'advisor', tools: [] }, 'How do I price my product?', 'builder');
    assert.ok(!howTo.tools.includes('wiki'), 'advice is not a fact lookup');
});

test('a plain date/time question is answered from the clock, in the asker\'s language', () => {
    const { dateTimeAnswer } = require(path.join(dist, 'shared/services/liveFacts.js'));
    const monday = new Date('2026-12-07T05:30:00Z'); // Monday 7 December 2026, 11:00 AM IST
    assert.match(dateTimeAnswer('aaj kaun sa din hai?', 'Hinglish', monday), /^Aaj \*\*Monday, 7 December 2026\*\* hai/);
    assert.match(dateTimeAnswer('what is the date today?', 'English', monday), /Today is \*\*Monday, 7 December 2026\*\*/);
    assert.match(dateTimeAnswer('आज की तारीख क्या है?', 'Hindi', monday), /सोमवार/);
    assert.match(dateTimeAnswer('abhi kitne baje hai?', 'Hinglish', monday), /11:00 AM/);
    // questions that need working out go to the model
    assert.equal(dateTimeAnswer('How many days are left in this year?', 'English', monday), null);
    assert.equal(dateTimeAnswer('explain the time value of money', 'English', monday), null);
    assert.equal(dateTimeAnswer('what time is it in London?', 'English', monday), null);
});
