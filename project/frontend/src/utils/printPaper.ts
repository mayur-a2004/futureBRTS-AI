// An exam paper shown on the page, printed by the browser ("Save as PDF" in the print window makes
// the PDF). The browser draws the text, so Gujarati, Hindi and every other script come out right;
// a PDF made on the server with a Latin font printed them as boxes.
//   withAnswers=false: the question paper (every element marked data-answer or .answer-block removed)
//   withAnswers=true : the answer key
// Edit boxes and buttons (inputs, textareas, .no-print) are never printed.
export const printPaper = (source: HTMLElement | null, opts: { withAnswers: boolean; title: string }): string => {
    if (!source) return 'The paper is not on the screen.';
    const copy = source.cloneNode(true) as HTMLElement;
    if (!opts.withAnswers) copy.querySelectorAll('[data-answer], .answer-block').forEach(n => n.remove());
    copy.querySelectorAll('.no-print, button, input[type="file"]').forEach(n => n.remove());
    // a text box being edited prints as its text
    copy.querySelectorAll('input, textarea').forEach((n) => {
        const span = document.createElement('span');
        span.textContent = (n as HTMLInputElement).value || '';
        n.replaceWith(span);
    });
    const win = window.open('', '_blank', 'width=900,height=900');
    if (!win) return 'The print window was blocked by the browser. Allow pop-ups for this site and try again.';
    const doc = win.document;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"><title></title></head><body></body></html>');
    doc.close();
    doc.title = `${opts.title}${opts.withAnswers ? ' — answer key' : ' — question paper'}`;
    // the page's own styles (Tailwind) so the paper looks the same, plus print rules
    document.querySelectorAll('link[rel="stylesheet"], style').forEach(n => doc.head.appendChild(n.cloneNode(true)));
    const rules = doc.createElement('style');
    rules.textContent = `
        @page { size: A4; margin: 14mm; }
        html, body { background: #fff !important; color: #000 !important; margin: 0; }
        body { padding: 0 4mm; }
        #printable-exam, #printable-exam * { box-shadow: none !important; }
        #printable-exam { border: 0 !important; border-radius: 0 !important; padding: 0 !important; margin: 0 !important; background: #fff !important; }
        .q-block, [data-question] { break-inside: avoid; }
    `;
    doc.head.appendChild(rules);
    doc.body.appendChild(doc.importNode(copy, true));
    const go = () => { win.focus(); win.print(); };
    // wait for the copied styles and fonts before the print window opens
    if (doc.fonts?.ready) doc.fonts.ready.then(() => setTimeout(go, 300)); else setTimeout(go, 600);
    return '';
};
