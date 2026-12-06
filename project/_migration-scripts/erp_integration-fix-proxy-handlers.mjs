// Makes the BRTS ERP-integration controller compile:
//   - the handlers that were added to the controller after its declaration are allowed by its
//     type (the routes use them the same way);
//   - the request of a logged-in person carries the user on it (express types do not know it);
//   - the small response the proxy hands to Minerva is a response, as far as Minerva is concerned.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const p = path.join(HERE, 'erp_integration.controller.ts');
let s = fs.readFileSync(p, 'utf8');
const eol = s.includes('\r\n') ? '\r\n' : '\n';

const pairs = [
  [
    'export const erpIntegrationController = {',
    'export const erpIntegrationController: Record<string, (req: Request, res: Response) => Promise<any>> = {',
  ],
  [
    'user: req.user',
    'user: (req as any).user',
  ],
  [
    'const mockRes = {\n            json: (data: any) => res.json(data),\n            status: (code: number) => ({ json: (data: any) => res.status(code).json(data) })\n        };',
    'const mockRes: any = {\n            json: (data: any) => res.json(data),\n            status: (code: number) => ({ json: (data: any) => res.status(code).json(data) })\n        };',
  ],
];

let count = 0;
for (const [a, b] of pairs) {
  const a2 = a.split('\n').join(eol);
  const b2 = b.split('\n').join(eol);
  const n = s.split(a2).length - 1;
  if (n) { s = s.split(a2).join(b2); count += n; }
  else console.log('not found:', a.split('\n')[0].slice(0, 60));
}
fs.writeFileSync(p, s, 'utf8');
console.log(`erp_integration.controller.ts: ${count} spot(s)`);
