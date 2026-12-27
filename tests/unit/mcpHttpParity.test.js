import { describe, test, expect } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { TOOL_NAMES, buildRequest } from '../../mcp/lib/tool-contracts.mjs';

/**
 * HTTP <-> MCP parity gate.
 *
 * Every browser action that an agent can reach over HTTP should also be
 * reachable as an MCP/OpenClaw tool, so the two hosts never drift. This test
 * forces that decision to be explicit: every route in openapi.json must be
 * either (a) covered by an MCP tool, or (b) listed below as intentionally
 * HTTP-only with a reason. A new route added without doing one of those two
 * things fails this test.
 *
 * INFRA_HTTP_ONLY  — operational/admin/debug endpoints that are not agent
 *   "tools" (health, metrics, server start/stop, session admin, traces,
 *   file streaming, deprecated legacy aliases). These are not expected to
 *   have MCP parity.
 *
 * TOOL_BACKLOG_HTTP_ONLY — browser-action endpoints that SHOULD reach MCP
 *   parity but predate the shared contract and are out of scope for this
 *   release. This list is the visible parity debt: shrink it, don't grow it.
 *   Anything new and tool-like must go to the MCP contract, not here.
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
const openapi = JSON.parse(readFileSync(join(__dirname, '../../openapi.json'), 'utf8'));
const plugin = JSON.parse(readFileSync(join(__dirname, '../../openclaw.plugin.json'), 'utf8'));

// Operational / non-tool endpoints — no MCP parity expected.
const INFRA_HTTP_ONLY = new Set([
  // AgentCard webhook receiver: called by AgentCard, authenticated by signature, not by an agent.
  'POST /agentcard/webhooks',
  // AgentCard commerce tool manifest: static schema for the platform, not an agent action.
  'GET /agentcard/commerce/tool',
  'GET /',
  'GET /health',
  // Describes plugin tools for MCP hosts; not itself a browser action.
  'GET /plugins/tools',
  'GET /metrics',
  'POST /start',
  'POST /stop',
  'POST /pressure/cleanup',
  'DELETE /sessions/{userId}',
  'PUT /sessions/{userId}/keepalive',
  'DELETE /sessions/{userId}/keepalive',
  'GET /sessions/{userId}/traces/{filename}',
  'DELETE /sessions/{userId}/traces/{filename}',
  // Public replay viewer, opened by the link's holder in a browser; not an agent action.
  'GET /replay/t/{token}',
  // Admin: sets a user's plan from the billing service, not an agent action.
  'POST /internal/users/{userId}/plan',
  'GET /tabs/{tabId}/downloads/{downloadId}/content',
  'HEAD /tabs/{tabId}/downloads/{downloadId}/content',
  'POST /tabs/{tabId}/fetch-current-resource',
  'GET /tabs/{tabId}/stats',
  'DELETE /tabs/group/{listItemId}',
  // Deprecated legacy aliases kept only for backward compatibility.
  'POST /act',
  'POST /navigate',
  'GET /snapshot',
  'POST /tabs/open',
]);

// Browser-action endpoints that predate the shared contract. Known parity
// debt: these should become MCP tools over time. Do not add to this list.
const TOOL_BACKLOG_HTTP_ONLY = new Set([
  // Handoff and page-state routes of the fork's live handoff feature. They need agent tools with
  // contracts before they can leave this list.
  'GET /tabs/{tabId}/control',
  // Vault login creation stays in the vault UI for now; listing, filling and deleting are MCP tools.
  'POST /vault/logins',
  // AgentCard purchase, vault, processor and preset routes the agent should reach as tools later.
  'GET /agentcard/commerce/messages',
  // Customer uploads (REST staging of files for the agent); an MCP tool can come later.
  'POST /uploads',
  'POST /agentcard/purchases',
  'GET /agentcard/purchases',
  'GET /agentcard/purchases/{purchaseId}',
  'POST /agentcard/purchases/{purchaseId}/cancel',
  'POST /agentcard/purchases/{purchaseId}/refresh',
  'POST /agentcard/purchases/prepare',
  'POST /agentcard/purchases/{purchaseId}/outcome',
  'GET /agentcard/processors',
  'GET /agentcard/vault/sessions/{sessionId}',
  'POST /agentcard/vault/send-link',
  'DELETE /agentcard/vault/connection',
  'DELETE /agentcard/users',
  'GET /agentcard/presets/{label}',
  'DELETE /agentcard/presets/{label}',
  // Empty: every tool-like browser action now has MCP parity. If you add a
  // new browser action to HTTP, give it an MCP tool rather than listing it
  // here.
]);

// Sentinels that survive encodeURIComponent/URLSearchParams unchanged, so the
// path templates come back out of buildRequest intact.
// Plugin routes that an MCP tool calls but openapi does not document (the plugin lists them in HTTP_ONLY_ROUTES).
const PLUGIN_ROUTES = new Set(['POST /live-viewer/links']);

const ARGS = {
  tabId: 'TABID',
  tableId: 'TABLEID',
  url: 'https://x.com',
  direction: 'down',
  expression: '1',
  script: 's',
  text: 'hi',
  path: '/u/a.pdf',
  start: { x: 1, y: 2 },
  end: { x: 3, y: 4 },
  origins: [{ origin: 'https://x.com', localStorage: [{ name: 'a', value: 'b' }] }],
  attachmentId: 'ATT1',
  label: 'LBL',
  loginId: 'LOGIN1',
  filename: 'FILE1',
};
const CTX = { userId: 'USERID', sessionKey: 'default' };

function templatize(path) {
  return path
    .split('?')[0]
    .replace(/TABLEID/g, '{tableId}')
    .replace(/USERID/g, '{userId}')
    .replace(/TABID/g, '{tabId}')
    .replace(/ATT1/g, '{attachmentId}')
    .replace(/LOGIN1/g, '{loginId}')
    .replace(/FILE1/g, '{filename}')
    .replace(/LBL/g, '{label}');
}

// Paths MCP can reach, as "METHOD /templated/path".
function mcpReachable() {
  const out = new Set();
  for (const name of TOOL_NAMES) {
    let spec;
    if (name === 'chusky_import_cookies') {
      // Async cookie builder — its route is fixed and known.
      spec = { method: 'POST', path: `/sessions/${CTX.userId}/cookies` };
    } else {
      spec = buildRequest(name, ARGS, CTX);
    }
    out.add(`${spec.method} ${templatize(spec.path)}`);
  }
  return out;
}

const OPENAPI_OPS = (() => {
  const ops = new Set();
  for (const [p, methods] of Object.entries(openapi.paths)) {
    for (const m of Object.keys(methods)) ops.add(`${m.toUpperCase()} ${p}`);
  }
  return ops;
})();

describe('HTTP <-> MCP parity gate', () => {
  const mcp = mcpReachable();

  test('every MCP tool points at a real documented route', () => {
    const dangling = [...mcp].filter((op) => !OPENAPI_OPS.has(op) && !PLUGIN_ROUTES.has(op));
    expect(dangling).toEqual([]);
  });

  test('every HTTP route is classified: MCP-exposed, infra, or known backlog', () => {
    const unclassified = [...OPENAPI_OPS].filter(
      (op) => !mcp.has(op) && !INFRA_HTTP_ONLY.has(op) && !TOOL_BACKLOG_HTTP_ONLY.has(op)
    );
    // A new route must either get an MCP tool or be added to an allowlist
    // with a reason. If this fails, make the parity decision explicitly.
    expect(unclassified).toEqual([]);
  });

  test('allowlists do not shadow routes that are already MCP-exposed', () => {
    const overlap = [...mcp].filter(
      (op) => INFRA_HTTP_ONLY.has(op) || TOOL_BACKLOG_HTTP_ONLY.has(op)
    );
    expect(overlap).toEqual([]);
  });

  test('allowlisted routes still exist in the API (no stale entries)', () => {
    const stale = [...INFRA_HTTP_ONLY, ...TOOL_BACKLOG_HTTP_ONLY].filter((op) => !OPENAPI_OPS.has(op));
    expect(stale).toEqual([]);
  });

  test('OpenClaw plugin manifest lists exactly the shared tool set', () => {
    expect([...plugin.contracts.tools].sort()).toEqual([...TOOL_NAMES].sort());
  });
});
