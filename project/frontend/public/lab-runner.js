/* The code runner of the Lab. It runs in its own Web Worker, in the student's browser: the code
 * never reaches our server, and it cannot read the page (no access to the login, the cookies or the
 * screen). Python is the real CPython of Pyodide (WebAssembly); JavaScript is the browser's own engine.
 * The page stops this worker when a run takes too long. */
const PYODIDE_VERSION = '0.26.4';
let pyodideReady = null;

const loadPython = () => {
  if (!pyodideReady) {
    importScripts(`https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.js`);
    // eslint-disable-next-line no-undef
    pyodideReady = loadPyodide({ indexURL: `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/` });
  }
  return pyodideReady;
};

const show = (v) => {
  if (typeof v === 'string') return v;
  try { return JSON.stringify(v); } catch { return String(v); }
};

self.onmessage = async (event) => {
  const { id, language, code } = event.data || {};
  const out = [];
  const started = Date.now();
  try {
    if (language === 'python') {
      self.postMessage({ id, status: 'loading' });
      const py = await loadPython();
      py.setStdout({ batched: (s) => out.push(s) });
      py.setStderr({ batched: (s) => out.push(s) });
      // packages the code imports (numpy, pandas …) are fetched from the Pyodide CDN when needed
      await py.loadPackagesFromImports(String(code || ''));
      const result = await py.runPythonAsync(String(code || ''));
      if (result !== undefined && result !== null) out.push(`=> ${String(result)}`);
      self.postMessage({ id, status: 'done', ok: true, output: out.join('\n'), ms: Date.now() - started });
      return;
    }
    if (language === 'javascript') {
      const log = (...args) => out.push(args.map(show).join(' '));
      const fakeConsole = { log, info: log, warn: log, error: log, table: log };
      // eslint-disable-next-line no-new-func
      const result = new Function('console', String(code || ''))(fakeConsole);
      if (result !== undefined) out.push(`=> ${show(result)}`);
      self.postMessage({ id, status: 'done', ok: true, output: out.join('\n'), ms: Date.now() - started });
      return;
    }
    self.postMessage({ id, status: 'done', ok: false, output: '', error: `${language} cannot run in the browser.` });
  } catch (err) {
    self.postMessage({ id, status: 'done', ok: false, output: out.join('\n'), error: String((err && err.message) || err) });
  }
};
