// The server's own calculator. Models make arithmetic slips; the server does not. Two uses:
//   1. the router lists the calculations an answer needs ("17*23", "emi(500000, 9, 60)"); the
//      server works them out and the model is given the exact results to use;
//   2. after the answer, every plain "a × b = c" in it is worked out again; a wrong one is sent back
//      for correction.
// A small parser of its own (no eval, no Function): numbers, + - * / ^ ( ), and the functions below.

type Fn = (...a: number[]) => number;

const fact = (n: number) => {
    if (!Number.isInteger(n) || n < 0 || n > 170) return NaN;
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
};
const gcd = (a: number, b: number): number => {
    a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
    while (b) [a, b] = [b, a % b];
    return a;
};
const rad = (deg: number) => (deg * Math.PI) / 180;

export const FUNCTIONS: Record<string, { fn: Fn; args: [number, number]; help: string }> = {
    sqrt: { fn: Math.sqrt, args: [1, 1], help: 'square root' },
    cbrt: { fn: Math.cbrt, args: [1, 1], help: 'cube root' },
    abs: { fn: Math.abs, args: [1, 1], help: 'absolute value' },
    round: { fn: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d, args: [1, 2], help: 'round(x, decimals)' },
    floor: { fn: Math.floor, args: [1, 1], help: 'floor' },
    ceil: { fn: Math.ceil, args: [1, 1], help: 'ceil' },
    ln: { fn: Math.log, args: [1, 1], help: 'natural log' },
    log: { fn: Math.log10, args: [1, 1], help: 'log base 10' },
    log2: { fn: Math.log2, args: [1, 1], help: 'log base 2' },
    exp: { fn: Math.exp, args: [1, 1], help: 'e^x' },
    sin: { fn: (d) => Math.sin(rad(d)), args: [1, 1], help: 'sine of degrees' },
    cos: { fn: (d) => Math.cos(rad(d)), args: [1, 1], help: 'cosine of degrees' },
    tan: { fn: (d) => Math.tan(rad(d)), args: [1, 1], help: 'tangent of degrees' },
    min: { fn: Math.min, args: [1, 20], help: 'smallest' },
    max: { fn: Math.max, args: [1, 20], help: 'largest' },
    fact: { fn: fact, args: [1, 1], help: 'n!' },
    ncr: { fn: (n, r) => fact(n) / (fact(r) * fact(n - r)), args: [2, 2], help: 'combinations' },
    npr: { fn: (n, r) => fact(n) / fact(n - r), args: [2, 2], help: 'permutations' },
    gcd: { fn: gcd, args: [2, 2], help: 'HCF' },
    lcm: { fn: (a, b) => Math.abs(a * b) / gcd(a, b), args: [2, 2], help: 'LCM' },
    pct: { fn: (p, x) => (p / 100) * x, args: [2, 2], help: 'pct(p, x) = p % of x' },
    // money (rates are yearly percentages)
    emi: {
        fn: (p, rate, months) => { const r = rate / 1200; return r === 0 ? p / months : (p * r * (1 + r) ** months) / ((1 + r) ** months - 1); },
        args: [3, 3], help: 'emi(principal, yearly rate %, months)',
    },
    si: { fn: (p, rate, years) => (p * rate * years) / 100, args: [3, 3], help: 'simple interest' },
    ci: { fn: (p, rate, years, n = 1) => p * (1 + rate / (100 * n)) ** (n * years) - p, args: [3, 4], help: 'compound interest (interest only)' },
    amount: { fn: (p, rate, years, n = 1) => p * (1 + rate / (100 * n)) ** (n * years), args: [3, 4], help: 'compound amount' },
    sip: {
        fn: (monthly, rate, years) => { const r = rate / 1200; const n = years * 12; return r === 0 ? monthly * n : monthly * (((1 + r) ** n - 1) / r) * (1 + r); },
        args: [3, 3], help: 'SIP future value (paid at the start of each month)',
    },
    gst: { fn: (amount, rate) => (amount * rate) / 100, args: [2, 2], help: 'GST on an amount before tax' },
    cagr: { fn: (start, end, years) => ((end / start) ** (1 / years) - 1) * 100, args: [3, 3], help: 'CAGR %' },
};
const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E };

export class CalcError extends Error { }

/** Works out one expression; throws CalcError on anything it does not understand. */
export const evaluate = (input: string): number => {
    const src = String(input || '')
        .replace(/[×✕]/g, '*').replace(/[÷]/g, '/').replace(/[−–]/g, '-').replace(/\*\*/g, '^')
        // (a comma separates the values of a function: write 100000, not 1,00,000)
        .toLowerCase();
    if (src.length > 300) throw new CalcError('too long');
    let i = 0;
    const peek = () => { while (src[i] === ' ') i++; return src[i]; };
    const expect = (c: string) => { if (peek() !== c) throw new CalcError(`expected ${c}`); i++; };

    const primary = (): number => {
        const c = peek();
        if (c === '(') { i++; const v = expr(); expect(')'); return v; }
        if (c === '-') { i++; return -power(); }
        if (c === '+') { i++; return power(); }
        const num = /^(\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/.exec(src.slice(i));
        if (num) {
            i += num[0].length;
            let v = parseFloat(num[0]);
            if (peek() === '%') { i++; v /= 100; } // 18% → 0.18
            return v;
        }
        const id = /^[a-z][a-z0-9]*/.exec(src.slice(i));
        if (id) {
            i += id[0].length;
            const name = id[0];
            if (name in CONSTANTS) return CONSTANTS[name];
            const f = FUNCTIONS[name];
            if (!f) throw new CalcError(`unknown name ${name}`);
            expect('(');
            const args: number[] = [];
            if (peek() !== ')') { args.push(expr()); while (peek() === ',') { i++; args.push(expr()); } }
            expect(')');
            if (args.length < f.args[0] || args.length > f.args[1]) throw new CalcError(`${name} takes ${f.args[0]}–${f.args[1]} values`);
            return f.fn(...args);
        }
        throw new CalcError(`unexpected ${c ?? 'end'}`);
    };
    const power = (): number => {
        const base = primary();
        if (peek() === '^') { i++; return base ** unary(); } // right-associative
        return base;
    };
    const unary = (): number => (peek() === '-' ? (i++, -unary()) : power());
    const term = (): number => {
        let v = unary();
        for (;;) {
            const c = peek();
            if (c === '*') { i++; v *= unary(); } else if (c === '/') { i++; v /= unary(); } else return v;
        }
    };
    const expr = (): number => {
        let v = term();
        for (;;) {
            const c = peek();
            if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v;
        }
    };
    const v = expr();
    if (peek() !== undefined) throw new CalcError(`unexpected ${src[i]}`);
    if (!Number.isFinite(v)) throw new CalcError('not a finite number');
    return v;
};

/** A result as people write it: up to 6 significant decimals, no float noise. */
export const formatNumber = (v: number): string => {
    if (Number.isInteger(v)) return String(v);
    const abs = Math.abs(v);
    const d = abs >= 1000 ? 2 : abs >= 1 ? 4 : 6;
    return String(parseFloat(v.toFixed(d)));
};

export interface CalcLine { expr: string; ok: boolean; value?: number; text: string }

/** Works out the calculations the router listed. */
export const runCalculations = (exprs: string[]): CalcLine[] =>
    exprs.slice(0, 8).map((e) => {
        try {
            const v = evaluate(e);
            return { expr: e, ok: true, value: v, text: `${e} = ${formatNumber(v)}` };
        } catch (err: any) {
            return { expr: e, ok: false, text: `${e}: could not be worked out (${err?.message || 'error'})` };
        }
    });

// ── checking the arithmetic written in an answer ─────────────────────────────────────────────
// Only plain chains of numbers and operators right before "=" are checked ("17 × 23 = 391",
// "2,400 × 15 / 100 = 360"). Anything with a letter, a bracket or a fraction is left alone.
const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const OP = String.raw`\s*(?:[+×*/÷−–]|-(?!\d{2,}\b-)|\s[xX]\s)\s*`;
const CHAIN = new RegExp(String.raw`(?<![\w.,)^/}\\])(?:₹|Rs\.?\s?)?(${NUM}(?:${OP}(?:₹|Rs\.?\s?)?${NUM})+)\s*=\s*(?:₹|Rs\.?\s?)?(-?${NUM})(?![\w^(/%]|\.\d)`, 'g');

const decimals = (s: string) => (s.includes('.') ? s.split('.')[1].length : 0);

export interface WrongSum { written: string; correct: string }

export const wrongArithmetic = (answer: string): WrongSum[] => {
    const out: WrongSum[] = [];
    const seen = new Set<string>();
    let inCode = false;
    for (const raw of String(answer || '').split('\n')) {
        if (/^\s*```/.test(raw)) { inCode = !inCode; continue; }
        if (inCode) continue; // code is checked by running it, not here
        // LaTeX and bold marks read as plain text
        const line = raw.replace(/\\times|\\cdot/g, '×').replace(/\\div/g, '÷').replace(/\*\*/g, '');
        for (const m of line.matchAll(CHAIN)) {
            // written numbers may be grouped: 1,00,000 / 2,400
            const left = m[1].replace(/₹|Rs\.?\s?/g, '').replace(/\s[xX]\s/g, ' * ').replace(/(\d),(?=\d)/g, '$1');
            const right = m[2];
            let v: number;
            try { v = evaluate(left); } catch { continue; }
            const r = parseFloat(right.replace(/,/g, ''));
            const dp = decimals(right);
            // the written value may be rounded to the decimals it shows
            const tol = dp > 0 ? 0.5 * 10 ** -dp + 1e-9 : Number.isInteger(v) ? 1e-9 : 0.5;
            if (Math.abs(v - r) <= tol) continue;
            const written = `${m[1].trim()} = ${right}`;
            if (seen.has(written)) continue;
            seen.add(written);
            out.push({ written, correct: `${m[1].trim()} = ${formatNumber(v)}` });
        }
    }
    return out.slice(0, 6);
};
