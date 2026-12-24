/** Drives the installed Chrome, headless with the GPU on, over its debugging port. No extra packages. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
export const BASE = process.env.BASE ?? 'http://localhost:5173';
export const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export interface Page {
  send: (method: string, params?: object) => Promise<any>;
  open: (path: string, width: number, height: number, mobile?: boolean) => Promise<void>;
  js: <T>(code: string) => Promise<T>;
  shot: () => Promise<Buffer>;
  errors: string[];
}

/** If one of several parallel jobs fails the script ends at once, so whatever is still open is closed on the way out. */
const open = new Set<ReturnType<typeof spawn>>();
process.on('exit', () => open.forEach((c) => c.kill()));

/** One Chrome with one page. Background tabs are paused by Chrome, so parallel jobs each need their own. */
export async function withChrome(use: (page: Page) => Promise<void>, limitSeconds = 60, flags: string[] = []): Promise<void> {
  const profile = mkdtempSync(join(tmpdir(), 'crumbwheel-chrome-'));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--enable-gpu', '--use-angle=metal', ...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  open.add(chrome);
  try {
    const endpoint = await new Promise<string>((ok, bad) => {
      let text = '';
      const timer = setTimeout(() => bad(new Error('Chrome did not start')), 15000);
      chrome.stderr.on('data', (d) => {
        text += d;
        const m = /DevTools listening on (ws:\S+)/.exec(text);
        if (m) {
          clearTimeout(timer);
          ok(m[1]!);
        }
      });
    });
    const port = new URL(endpoint).port;
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t: { type: string }) => t.type === 'page') as { webSocketDebuggerUrl: string };
    let timer: NodeJS.Timeout | undefined;
    const limit = new Promise<never>((_, bad) => (timer = setTimeout(() => bad(new Error(`gave up after ${limitSeconds} s`)), limitSeconds * 1000)));
    await Promise.race([use(await attach(target.webSocketDebuggerUrl)), limit]).finally(() => clearTimeout(timer));
  } finally {
    chrome.kill();
    await new Promise((r) => (chrome.exitCode === null && chrome.signalCode === null ? chrome.once('exit', r) : r(null)));
    open.delete(chrome);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function attach(url: string): Promise<Page> {
  const ws = new WebSocket(url);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const waiting = new Map<number, { ok: (v: any) => void; bad: (e: Error) => void }>();
  const errors: string[] = [];
  let thrown = 0;
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(String(e.data));
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w?.bad(new Error(m.error.message));
      else w?.ok(m.result);
    } else if (m.method === 'Runtime.exceptionThrown' && ++thrown) errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map((a: any) => a.value ?? a.description).join(' '));
  });
  const send: Page['send'] = (method, params = {}) =>
    new Promise((ok, bad) => {
      waiting.set(++id, { ok, bad });
      ws.send(JSON.stringify({ id, method, params }));
    });
  await send('Runtime.enable');
  await send('Page.enable');
  const js: Page['js'] = async (code) => {
    const r = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    send, js, errors,
    open: async (path, width, height, mobile = false) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
      await send('Page.navigate', { url: BASE + path });
      const before = thrown;
      for (let i = 0; i < 150 && thrown === before; i++) {
        await wait(100);
        if (await js<boolean>(`location.href === ${JSON.stringify(BASE + path)} && document.documentElement.dataset.ready === 'yes'`).catch(() => false)) return;
      }
      throw new Error(`${path} never became ready: ${errors.join('; ')}`);
    },
    shot: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 })).data, 'base64'),
  };
}
