import express from 'express';
import { issueToken, register, verifyToken } from '../../plugins/live-viewer/index.js';
import { getControl, resetTabControl, setHuman } from '../../lib/tab-control.js';

const SECRET = 'test-secret-key';
const TAB = 't1';
const USER = 'u1';

function sessionsWithTab() {
  const page = { isClosed: () => false };
  return new Map([[USER, { tabGroups: new Map([['g', new Map([[TAB, { page }]])]]) }]]);
}

async function startServer(sessions) {
  const app = express();
  app.use(express.json());
  await register(app, {
    auth: () => (_req, _res, next) => next(),
    sessions,
    config: { accessKey: SECRET },
    log: () => {},
    events: { on: () => {}, emit: () => {}, emitAsync: async () => {} },
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const { port } = server.address();
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

const viewOnlyToken = () => issueToken(SECRET, { userId: USER, tabId: TAB, ttlSeconds: 60 });
const controlToken = (since) =>
  issueToken(SECRET, { userId: USER, tabId: TAB, ttlSeconds: 60, control: true, handoffSince: since });

describe('live viewer takeover (route)', () => {
  let server;
  beforeEach(() => resetTabControl());
  afterEach(async () => {
    if (server) await server.close();
    server = null;
  });

  test('a view-only link cannot take control and the agent keeps the tab', async () => {
    server = await startServer(sessionsWithTab());
    const res = await fetch(`${server.base}/live-viewer/takeover?t=${viewOnlyToken()}`, { method: 'POST' });
    expect(res.status).toBe(403);
    expect(getControl(TAB).mode).toBe('agent');
  });

  test('a control link takes the tab when the agent has it, and returns a token for the new handoff', async () => {
    server = await startServer(sessionsWithTab());
    const res = await fetch(`${server.base}/live-viewer/takeover?t=${controlToken(0)}`, { method: 'POST' });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.handoff).toBe(true);
    expect(getControl(TAB).mode).toBe('human');

    const claims = verifyToken(SECRET, data.token);
    expect(claims).toMatchObject({ u: USER, t: TAB, c: 1, h: getControl(TAB).since });

    const status = await fetch(`${server.base}/live-viewer/control?t=${data.token}`);
    const body = await status.json();
    expect(body.canControl).toBe(true);
    expect(body.handoff).toBeTruthy();
  });

  test('taking control again with the new token refreshes it without starting a second hold', async () => {
    server = await startServer(sessionsWithTab());
    const first = await (await fetch(`${server.base}/live-viewer/takeover?t=${controlToken(0)}`, { method: 'POST' })).json();
    const since = getControl(TAB).since;
    const again = await fetch(`${server.base}/live-viewer/takeover?t=${first.token}`, { method: 'POST' });
    expect(again.status).toBe(200);
    expect(getControl(TAB).since).toBe(since);
  });

  test('a link for an old handoff cannot replace a hold someone else has', async () => {
    server = await startServer(sessionsWithTab());
    const holdStart = Date.now();
    setHuman(TAB, { reason: 'other handoff', now: holdStart });
    const res = await fetch(`${server.base}/live-viewer/takeover?t=${controlToken(1234)}`, { method: 'POST' });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('handoff_held');
    expect(getControl(TAB)).toMatchObject({ mode: 'human', since: holdStart });
  });

  test('takeover returns 404 for a tab that does not exist', async () => {
    server = await startServer(new Map());
    const res = await fetch(`${server.base}/live-viewer/takeover?t=${controlToken(0)}`, { method: 'POST' });
    expect(res.status).toBe(404);
    expect(getControl(TAB).mode).toBe('agent');
  });

  test('an invalid token is refused', async () => {
    server = await startServer(sessionsWithTab());
    const res = await fetch(`${server.base}/live-viewer/takeover?t=not-a-token`, { method: 'POST' });
    expect(res.status).toBe(401);
  });
});
