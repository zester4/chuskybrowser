import { Camoufox, launchOptions, VirtualDisplay } from 'camoufox';
import { log } from './lib/log.js';
import { serpResultBlock, serpSnippet } from './lib/google-serp.js';
import { createPluginEvents, loadPlugins, typeEventPayload, createToolRegistry, pluginToolsHandler } from './lib/plugins.js';
import { TOOL_NAMES } from './lib/mcp-tool-contracts.mjs';
import { createStorageStateExportHandler } from './lib/storage-state.js';
import { newContextRestoringStorage } from './lib/storage-restore.js';
import { MIN_USABLE_POPUP, POPUP_RESIZE_TARGET, shouldResizePopup } from './lib/popup-sizing.js';
import { extractPageStructure, extractTableRows, attachStructureRefs } from './lib/page-structure.js';
import { firefox } from 'playwright-core';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import { expandMacro } from './lib/macros.js';
import { getSearchFallbacks } from './lib/search-fallbacks.js';
import { hasGoogleOrganicResults } from './lib/google-serp.js';
import { loadConfig } from './lib/config.js';
import { startVaultBackups } from './lib/vault-backup.js';
import { createAgentCardService } from './agentcard/src/index.js';
import { createUsageReporter } from './lib/usage-events.js';
import { createVault, parseMasterKey } from './lib/vault.js';
import { sendAgentCardError } from './agentcard/src/http.js';
import { randomUUID as agentcardRandomUUID } from 'node:crypto';
import { contextIdentityOptions, launchLocale } from './lib/browser-identity.js';
import { normalizePlaywrightProxy, createProxyPool, buildProxyUrl, pickProxyGeo } from './lib/proxy.js';
import { createProxyUsageStore } from './lib/proxy-usage.js';
import { createPlanLimits, resolvePlans } from './lib/plan-limits.js';
import { join as pathJoin } from 'node:path';
import { createFlyHelpers } from './lib/fly.js';
import { requireAuth, accessKeyMiddleware, timingSafeCompare as _timingSafeCompare, isLoopbackAddress as _isLoopbackAddress } from './lib/auth.js';
import { windowSnapshot } from './lib/snapshot.js';
import { classifyPageState, HANDOFF_REASON_BY_STATE } from './lib/page-state.js';
import { refsToCandidates, selectOverlayTargets } from './lib/overlays.js';
import { agentActionBlock, getControl, setAgent, setHuman } from './lib/tab-control.js';
import {
  MAX_DOWNLOAD_INLINE_BYTES,
  clearTabDownloads,
  clearSessionDownloads,
  attachDownloadListener,
  attachNavigationResponseTracker,
  readInlinePdfResponse,
  clickWithDownloadGuard,
  captureFetchedResource,
  MAX_FETCHED_RESOURCE_BYTES,
  getDownloadsList,
  openDownloadContent,
  sendDownloadContent,
} from './lib/downloads.js';
import { extractPageImages } from './lib/images.js';
import {
  EXTRACT_KINDS,
  buildExtraction,
  collectPageData,
  extractDeterministic,
  validateSchema as validateExtractSchema,
} from './lib/extract.js';
import {
  ensureTracesDir, resolveTracePath, tracePathFor, makeTraceFilename,
  listUserTraces, statTrace, deleteTrace, sweepOldTraces,
} from './lib/tracing.js';
import {
  makeReplaySecret, signReplayToken, verifyReplayToken, replayTtlMs, traceViewerDir,
} from './lib/replay.js';

import {
  initMetrics, getRegister, isMetricsEnabled, createMetric,
  startMemoryReporter, stopMemoryReporter,
} from './lib/metrics.js';
import { actionFromReq, classifyError } from './lib/request-utils.js';
import { cleanupOrphanedTempFiles, cleanupStaleFirefoxProfiles, removeXvfbDisplayFiles } from './lib/tmp-cleanup.js';
import { coalesceInflight } from './lib/inflight.js';
import { INTERACTIVE_ROLES } from './lib/interactive-roles.js';
import { SKIP_PATTERNS, normalizedAccessibleName, annotateAriaSnapshotRefs, annotateLegacySnapshotRefs } from './lib/aria-annotate.js';
import { selectOption } from './lib/select-option.js';
import { visibleSelectorCandidate } from './lib/visible-selector.js';
import { normalizeBrowserKey } from './lib/browser-key.js';
import { createPageWithSessionRecovery } from './lib/new-page-recovery.js';
import { resolveUploadPaths } from './lib/upload-paths.js';
import { runTrustedDrag, trustedDragTimeoutMs, validateTrustedDragRequest } from './lib/trusted-drag.js';
import { parseWheelParams, resolveViewportCenter } from './lib/interaction-params.js';
import { scrollPage } from './lib/scroll.js';
import { acquirePageLease, hasActivePageLeases, isPageLeased, releasePageLease, setLeasedPage } from './lib/page-lease.js';
import { createReporter, createTabHealthTracker, collectResourceSnapshot, classifyProxyError, browserProcessTreeRssMb, browserProcessNameRssMb } from './lib/reporter.js';
import { mountDocs } from './lib/openapi.js';
import { createGatewayApp } from './gateway/http.js';
import { createGatewayStore } from './gateway/index.js';
import { initSentry, captureException as sentryCaptureException, setupExpressErrorHandler as setupSentryErrorHandler, flush as sentryFlush } from './lib/sentry.js';
import { prepareExternalCamoufoxExecutable } from './lib/camoufox-executable.js';
import { resolveHostOs } from './lib/fingerprint-os.js';
import { installViewportTransportShim } from './lib/viewport-transport-shim.js';
import { createVirtualDisplayRegistry, virtualDisplayServerEnv, virtualDisplayScreen } from './lib/plugin-capabilities.js';
import { killProcessIds } from './lib/browser-processes.js';
import { createHealthProbe } from './lib/health-probe.js';
import { cgroupMemory } from './lib/cgroup-memory.js';
import { createKeepAlive, validKeepaliveMinutes, KEEPALIVE_DEFAULT_MINUTES, KEEPALIVE_MAX_MINUTES } from './lib/keepalive.js';
import { evaluateWorldError, sourceForWorld } from './lib/evaluate-world.js';
import { snapshotOwnedBrowserProcesses, survivingOwnedBrowserProcesses, completedBrowserProfilePaths } from './lib/process-ownership.js';
import { killWindowsProcessTree, refreshWindowsProcesses } from './lib/windows-processes.js';
import { createOpenTabLedger } from './lib/open-tabs.js';
import { findOrphanTabs } from './lib/tab-reaper.js';
import { customerUploadDir, safeFileName, isInsideDir, sweepOldUploads, MAX_UPLOAD_BYTES } from './lib/customer-uploads.js';
import { createNavigationCheck, createClickNavigated } from './lib/click-navigation.js';
import { createClickFallbacks } from './lib/click-fallbacks.js';
import {
  safePageUrl, urlDomain, hashIdentifier,
  isDeadContextError, isPageCrashedError, isTimeoutError,
  isTabLockQueueTimeout, isTabDestroyedError,
  browserErrorStatus, browserErrorCode, browserErrorRecovery, isRetryableBrowserError,
} from './lib/browser-errors.js';

const CONFIG = loadConfig();

// --- Crash reporter (opt-in, anonymized GitHub issues) ---
import { readFileSync } from 'fs';
const _pkgVersion = (() => { try { return JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version; } catch { return 'unknown'; } })();

// --- Sentry error tracking ---
initSentry({ ...CONFIG, version: _pkgVersion });
const reporter = createReporter({ ...CONFIG, version: _pkgVersion });
function _countTabs() {
  let total = 0;
  for (const session of sessions.values()) {
    for (const group of session.tabGroups.values()) total += group.size;
  }
  return total;
}
function _browserPid() {
  try { return browser?.process?.()?.pid ?? null; } catch { return null; }
}
function _resourceOpts() {
  return { sessionCount: sessions.size, tabCount: _countTabs(), browserPid: _browserPid() };
}
reporter.startWatchdog(30_000, () => {
  const summary = [];
  for (const [sid, session] of sessions) {
    const tabUrls = [];
    for (const group of session.tabGroups.values()) {
      for (const tab of group.values()) {
        try {
          const url = tab.page?.url?.() || 'unknown';
          tabUrls.push(url);
        } catch { tabUrls.push('error'); }
      }
    }
    if (tabUrls.length > 0) summary.push({ session: sid, tabs: tabUrls.length, urls: tabUrls });
  }
  return { resourceOpts: _resourceOpts(), sessions: summary.length, summary };
});

// --- Plugin event bus ---
const pluginEvents = createPluginEvents();

// --- Shared auth middleware ---
const authMiddleware = () => requireAuth(CONFIG);

const {
  requestsTotal, requestDuration, pageLoadDuration, snapshotBytes,
  activeTabsGauge, tabLockQueueDepth,
  tabLockTimeoutsTotal,
  failuresTotal, browserRestartsTotal, tabsDestroyedTotal,
  sessionsExpiredTotal, tabsReapedTotal, tabsRecycledTotal,
} = await initMetrics({ enabled: CONFIG.prometheusEnabled });



const app = express();

// AgentCard, state and service. Boot never fails when AgentCard is not configured:
// the routes answer 503 until credentials are set.
const agentcard = createAgentCardService({ config: CONFIG.agentcard, stateFile: CONFIG.agentcard.stateFile, environment: CONFIG.agentcard.environment, log });

// Tab close times, sent to the frontend so minutes are recorded exactly. Retried; never blocks a request.
const usageReporter = createUsageReporter({ frontendUrl: process.env.CHUSKY_FRONTEND_URL, secret: process.env.CHUSKY_INTERNAL_SECRET, queueFile: process.env.CHUSKY_USAGE_QUEUE_FILE || null, log });
usageReporter.resume(); // send anything saved before a restart

// Customer tabs open when the server last stopped never got a close event, so close them in billing once.
const openTabs = createOpenTabLedger({ filePath: pathJoin(CONFIG.profileDir, 'open-tabs.json'), log });
for (const left of openTabs.takeLeftovers()) {
  const leftAccount = typeof left.userId === 'string' && left.userId.includes(':') ? left.userId.split(':')[0] : null;
  if (leftAccount) usageReporter.report({ type: 'tab_close', accountId: leftAccount, tabId: left.tabId, closedAt: new Date().toISOString(), reason: 'server_restart' });
}

// Billing is for customer tabs only. Their userId is "accountId:endUserId".
function billingAccountId(userId) {
  return typeof userId === 'string' && userId.includes(':') ? userId.split(':')[0] : null;
}

// Bills the end of one customer tab. The frontend keeps the first close it receives for a tab,
// so a repeat report is harmless.
function reportTabClosed(userId, tabId, reason) {
  openTabs.close(tabId);
  const accountId = billingAccountId(String(userId || ''));
  if (accountId) usageReporter.report({ type: 'tab_close', accountId, tabId, closedAt: new Date().toISOString(), reason });
}

// Login vault. Off until both CHUSKY_VAULT_KEY (32 random bytes, base64) and CHUSKY_VAULT_FILE are set.
let vault = null;
let vaultError = null;
if (process.env.CHUSKY_VAULT_KEY && process.env.CHUSKY_VAULT_FILE) {
  try {
    vault = createVault({ masterKey: parseMasterKey(process.env.CHUSKY_VAULT_KEY), filePath: process.env.CHUSKY_VAULT_FILE });
  } catch (err) {
    vaultError = err.message;
    log('error', 'login vault not started', { error: err.message });
  }
}
// Daily encrypted copy of the vault file to R2, when the R2_* settings are present.
if (vault && process.env.CHUSKY_VAULT_FILE) {
  startVaultBackups({ config: CONFIG.vaultBackup, filePath: process.env.CHUSKY_VAULT_FILE, log });
}
const vaultReady = (res) => {
  if (vault) return true;
  res.status(503).json({ error: 'vault_not_configured', detail: vaultError || 'Set CHUSKY_VAULT_KEY and CHUSKY_VAULT_FILE on the server.' });
  return false;
};

/**
 * @openapi
 * /agentcard/webhooks:
 *   post:
 *     tags: [System]
 *     summary: AgentCard webhook receiver
 *     description: >
 *       Called by AgentCard, not by users. The request is authenticated by its
 *       AgentCard-Signature header (HMAC-SHA256 over the raw body). Deliveries are
 *       de-duplicated by event id. Not behind the access key.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *     responses:
 *       200:
 *         description: Accepted (or already processed).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       401:
 *         description: Signature missing, wrong or stale.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Handler failed. AgentCard retries the delivery.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       503:
 *         description: Webhook secret not configured.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/webhooks', express.raw({ type: '*/*', limit: '256kb' }), agentcard.handlers.webhook);

const globalJsonParser = express.json({ limit: '100kb' });
app.use((req, res, next) => {
  if (req.method === 'POST' && (/^\/tabs\/[^/]+\/(evaluate|evaluate-async)$/.test(req.path) || req.path === '/uploads')) {
    return next();
  }
  return globalJsonParser(req, res, next);
});

// Request logging + metrics middleware
app.use((req, res, next) => {
  const reqId = crypto.randomUUID().slice(0, 8);
  req.reqId = reqId;
  req.startTime = Date.now();

  const userId = req.body?.userId || req.query?.userId || '-';
  if (req.path !== '/health') {
    log('info', 'req', { reqId, method: req.method, path: req.path, userId });
  }

  const action = actionFromReq(req);
  reporter.trackRoute(`${req.method} ${req.route?.path || '[unmatched]'}`);
  const done = requestDuration.startTimer({ action });

  const origEnd = res.end.bind(res);
  res.end = function (...args) {
    const ms = Date.now() - req.startTime;
    const isErrorStatus = res.statusCode >= 400;
    // Monitoring calls are not usage: a metrics scrape or a health check must not move the count.
    if (req.path !== '/metrics' && req.path !== '/health') {
      requestsTotal.labels(action, isErrorStatus ? 'error' : 'success').inc();
    }
    done();

    if (req.path !== '/health') {
      log('info', 'res', { reqId, status: res.statusCode, ms });
    }

    return origEnd(...args);
  };

  next();
});

// --- Horizontal scaling (Fly.io multi-machine) ---
const fly = createFlyHelpers(CONFIG);
const FLY_MACHINE_ID = fly.machineId;

// Route tab requests to the owning machine via fly-replay header.
app.use('/tabs/:tabId', fly.replayMiddleware(log));

// Customer gateway: /v1/* is served with customer keys (cb_live_...) and forwarded
// to this same server on loopback with the master key. It must mount before the
// access-key middleware below, which only accepts the master key.
// Only /v1 is mounted here. The gateway's own catch-all 404 would otherwise swallow
// every other route. Live-view routes are already served by this server.
// Keys and tab records use CHUSKY_GATEWAY_STORE: memory (default) or file (local keys in a JSON file).
const gatewayStore = createGatewayStore(CONFIG);
log('info', `gateway key store: ${CONFIG.gatewayStore}${CONFIG.gatewayStore === 'file' ? ` (${CONFIG.gatewayKeyFile})` : ''}`);
if (CONFIG.nodeEnv === 'production' && CONFIG.gatewayStore === 'memory') {
  log('warn', 'gateway running with the memory store: customer keys and tab records are lost on restart');
}
const gatewayApp = createGatewayApp({
  store: gatewayStore,
  chuskyUrl: `http://127.0.0.1:${CONFIG.port}`,
  masterKey: CONFIG.accessKey,
  cookieKey: CONFIG.apiKey,
  // The developer account's plan, from the frontend's key check. Sets the limits for its end users.
  onAccountPlan: (accountId, plan) => planLimits.setAccountPlan(accountId, plan),
});
app.use((req, res, next) => (req.path === '/v1' || req.path.startsWith('/v1/')
  ? gatewayApp(req, res, next)
  : next()));

// Access-key middleware: gates every route when CHUSKY_ACCESS_KEY is set.
// Exempts /health (Docker healthcheck) and routes that have their own
// dedicated keys (cookie import -> CHUSKY_API_KEY, /stop -> CHUSKY_ADMIN_KEY)
// so each key gates a distinct surface. When unset, behavior is unchanged.
app.use(accessKeyMiddleware(CONFIG));

/**
 * @openapi
 * /agentcard/vault/enrol:
 *   post:
 *     tags: [Sessions]
 *     summary: Store a card, or add another card, for a user
 *     description: >
 *       If the user already has a card on file, returns has_card and sends no link.
 *       Otherwise returns a vault link for the backend to deliver to the user
 *       unchanged. The card is entered on AgentCard's page, never in this app.
 *       One pending link per user. With addAnother, a new link is minted for a
 *       second card under the same user.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *                 description: This app's stable id for the user.
 *               addAnother:
 *                 type: boolean
 *                 default: false
 *     responses:
 *       200:
 *         description: has_card (cards on file), or the pending link for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardVaultResult'
 *       201:
 *         description: A new vault link was created.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardVaultResult'
 *       400:
 *         description: userId missing or invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       502:
 *         description: AgentCard is unavailable.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       503:
 *         description: AgentCard is not configured.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/vault/enrol', agentcard.handlers.enrol);

/**
 * @openapi
 * /agentcard/vault/sessions/{sessionId}:
 *   get:
 *     tags: [Sessions]
 *     summary: Check a vault link (pending, linked, expired or conflict)
 *     description: Owner only. Reads are rate-limited to the AgentCard budget; a too-early read returns retryAfterMs.
 *     parameters:
 *       - name: sessionId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Current status.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardSessionStatus'
 *       404:
 *         description: No such session for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/agentcard/vault/sessions/:sessionId', agentcard.handlers.pollSession);

/**
 * @openapi
 * /agentcard/vault/cards:
 *   get:
 *     tags: [Sessions]
 *     summary: List a user's stored cards (display fields only)
 *     parameters:
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Cards on file. Never includes card numbers.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 enrolled:
 *                   type: boolean
 *                 cards:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AgentCardCard'
 *       400:
 *         description: userId missing.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
/**
 * @openapi
 * /agentcard/cards/placeholder:
 *   get:
 *     tags: [Sessions]
 *     summary: The placeholder card the agent types into a checkout for one stored card
 *     description: >
 *       A documented test number of the card's network, a placeholder security code and the stored
 *       card's real expiry. The page's card facts must match the card that pays. The card number
 *       itself never leaves the vault.
 *     parameters:
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *       - name: cardId
 *         in: query
 *         required: false
 *         description: A stored card's id. Omit for the first card on file.
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The placeholder to type.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 cardId: { type: string }
 *                 brand: { type: string }
 *                 number: { type: string }
 *                 securityCode: { type: string }
 *                 expiryMonth: { type: string }
 *                 expiryYear: { type: string }
 *       400:
 *         description: userId or cardId invalid.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: No such card for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: This user has no card on file.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       422:
 *         description: AgentCard has no placeholder for this card's network, or its expiry is unknown.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/agentcard/cards/placeholder', agentcard.handlers.placeholder);

app.get('/agentcard/vault/cards', agentcard.handlers.listCards);

/**
 * @openapi
 * /agentcard/purchases:
 *   post:
 *     tags: [Interaction]
 *     summary: Request a purchase paid with the user's card, approved by the user
 *     description: >
 *       Nothing is charged until the user approves the returned approvalUrl on their
 *       own device with their passkey. Deliver approvalUrl to the user untouched.
 *       Outcomes arrive by webhook. A declined or expired purchase may be retried;
 *       an approved one is never retried.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/AgentCardPurchaseRequest'
 *     responses:
 *       201:
 *         description: Awaiting the user's approval.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPurchase'
 *       400:
 *         description: Invalid request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: No card on file (not_enrolled or no_card).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       422:
 *         description: Above the configured amount limit.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/purchases', agentcard.handlers.createPurchase);

/**
 * @openapi
 * /agentcard/purchases:
 *   get:
 *     tags: [Interaction]
 *     summary: List a user's purchases
 *     parameters:
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The user's purchases, newest activity first.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 purchases:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AgentCardPurchase'
 */
app.get('/agentcard/purchases', agentcard.handlers.listPurchases);

/**
 * @openapi
 * /agentcard/purchases/{purchaseId}:
 *   get:
 *     tags: [Interaction]
 *     summary: One purchase, with its event log and whether a retry is safe
 *     parameters:
 *       - name: purchaseId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: The purchase.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPurchase'
 *       404:
 *         description: Not found for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/agentcard/purchases/:purchaseId', agentcard.handlers.getPurchase);

/**
 * @openapi
 * /agentcard/purchases/{purchaseId}/cancel:
 *   post:
 *     tags: [Interaction]
 *     summary: Cancel a purchase that is still awaiting approval
 *     parameters:
 *       - name: purchaseId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: The purchase after cancellation (or unchanged if it already moved on).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPurchase'
 *       404:
 *         description: Not found for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/purchases/:purchaseId/cancel', agentcard.handlers.cancelPurchase);

/**
 * @openapi
 * /agentcard/purchases/{purchaseId}/refresh:
 *   post:
 *     tags: [Interaction]
 *     summary: Read a purchase's authoritative status from AgentCard (use when a webhook is late)
 *     parameters:
 *       - name: purchaseId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: The purchase with the latest status.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPurchase'
 *       404:
 *         description: Not found for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/purchases/:purchaseId/refresh', agentcard.handlers.refreshPurchase);

/**
 * @openapi
 * /agentcard/purchases/prepare:
 *   post:
 *     tags: [Interaction]
 *     summary: Approve a purchase before the browser pays (recommended)
 *     description: >
 *       The user approves the merchant and amount on their own device first. Then the
 *       browser clicks Pay once. Poll GET /agentcard/purchases/{purchaseId}/refresh until
 *       status is "ready", and start Pay before readyExpiresAt (about 30 seconds).
 *       Deliver approvalUrl to the user untouched.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, merchant, amount, currency, psp, merchantOrigin]
 *             properties:
 *               userId: { type: string }
 *               merchant: { type: string, maxLength: 120 }
 *               amount: { type: integer, minimum: 1, description: Minor units. }
 *               currency: { type: string, example: usd }
 *               psp: { type: string, example: stripe }
 *               merchantOrigin: { type: string, format: uri, description: https origin of the merchant checkout }
 *               cardId: { type: string }
 *               checkoutKey: { type: string, minLength: 16, maxLength: 128, description: Repeating the same key returns the same preparation. }
 *     responses:
 *       201:
 *         description: Awaiting the user's approval.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPurchase'
 *       400:
 *         description: Invalid request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: No card on file.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/purchases/prepare', agentcard.handlers.preparePurchase);

/**
 * @openapi
 * /agentcard/purchases/{purchaseId}/outcome:
 *   post:
 *     tags: [Interaction]
 *     summary: Report what a merchant did with an auto-approved purchase AgentCard did not charge
 *     description: Only for purchases with chargedKind "none". Other purchases get 409 outcome_not_reportable. AgentCard keeps every report and does not verify it.
 *     parameters:
 *       - { name: purchaseId, in: path, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, outcome]
 *             properties:
 *               userId: { type: string }
 *               outcome: { type: string, enum: [charged, declined, refunded] }
 *               amount: { type: integer, description: Required for charged and refunded. }
 *               currency: { type: string, description: Required for charged. }
 *               processorReference: { type: string, maxLength: 255 }
 *               partnerReference: { type: string, maxLength: 255, description: Refunds only. }
 *               reason: { type: string, maxLength: 255, description: Declined only. }
 *     responses:
 *       200:
 *         description: Recorded.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPurchase'
 *       409:
 *         description: Not reportable.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/purchases/:purchaseId/outcome', agentcard.handlers.reportOutcome);

/**
 * @openapi
 * /agentcard/processors:
 *   get:
 *     tags: [Interaction]
 *     summary: Which processors this company can pay on
 *     description: Lists processors AgentCard can complete for token checkout. "needsPreparation" lists those that require POST /agentcard/purchases/prepare first.
 *     parameters:
 *       - { name: capabilities, in: query, required: false, schema: { type: string } }
 *     responses:
 *       200:
 *         description: The processor lists.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 processors: { type: array, items: { type: string } }
 *                 needsPreparation: { type: array, items: { type: string } }
 */
app.get('/agentcard/processors', agentcard.handlers.processors);

/**
 * @openapi
 * /agentcard/vault/send-link:
 *   post:
 *     tags: [Sessions]
 *     summary: Have AgentCard text or email the user their vault link
 *     description: For a user already connected to AgentCard. Returns the url only when AgentCard did not send it (a branded Vault), which the backend must then deliver untouched.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId: { type: string }
 *     responses:
 *       200:
 *         description: Result. sent is true when AgentCard delivered it.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 sent: { type: boolean }
 *                 url: { type: string, format: uri, nullable: true }
 *       409:
 *         description: No card on file.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       422:
 *         description: AgentCard has no phone or email for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/vault/send-link', agentcard.handlers.sendVaultLink);

/**
 * @openapi
 * /agentcard/vault/connection:
 *   delete:
 *     tags: [Sessions]
 *     summary: Disconnect a user from AgentCard
 *     description: Stops their tokens, pending links and sessions. Their cards stay in their vault and their purchase history stays here. Returns 202 when AgentCard asks us to call again.
 *     parameters:
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: Disconnected.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 connected: { type: boolean }
 *                 pending: { type: boolean }
 *       202:
 *         description: Pending on AgentCard. Call again.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 connected: { type: boolean }
 *                 pending: { type: boolean }
 */
app.delete('/agentcard/vault/connection', agentcard.handlers.disconnect);

/**
 * @openapi
 * /agentcard/users:
 *   delete:
 *     tags: [Sessions]
 *     summary: Erase a user's AgentCard data here and disconnect them
 *     description: Removes the mapping, sessions and purchase history we hold. Cards stay in the user's vault; the user can remove them there.
 *     parameters:
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: Erased.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       202:
 *         description: Disconnect pending on AgentCard. Call again.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 */
app.delete('/agentcard/users', agentcard.handlers.eraseUser);

/**
 * @openapi
 * /agentcard/presets/{label}:
 *   put:
 *     tags: [Sessions]
 *     summary: Set one of the user's spending rules (preset)
 *     description: Enforced by AgentCard before any approval. Re-saving replaces the rules and keeps attachments. Amounts are in cents here.
 *     parameters:
 *       - { name: label, in: path, required: true, schema: { type: string, pattern: '^[a-z0-9][a-z0-9-]{0,39}$' } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId: { type: string }
 *               perDayCents: { type: integer, minimum: 1 }
 *               perWeekCents: { type: integer, minimum: 1 }
 *               perMonthCents: { type: integer, minimum: 1 }
 *               totalCents: { type: integer, minimum: 1, description: All-time cap per attached card. }
 *               onlyMerchants: { type: array, items: { type: string } }
 *               categories: { type: array, items: { type: string, enum: [meals, groceries, travel, software, ai, wellness, retail] } }
 *               currencies: { type: array, items: { type: string } }
 *               onlyDays: { type: string, example: weekdays }
 *               onlyHours: { type: string, example: "9-17" }
 *               timezone: { type: string, example: Europe/London }
 *               mode: { type: string, enum: [strict, watch] }
 *     responses:
 *       200:
 *         description: The saved preset.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPreset'
 *       400:
 *         description: Invalid rules.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *   get:
 *     tags: [Sessions]
 *     summary: One of the user's presets
 *     parameters:
 *       - { name: label, in: path, required: true, schema: { type: string } }
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: The preset.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPreset'
 *   delete:
 *     tags: [Sessions]
 *     summary: Delete one of the user's presets
 *     parameters:
 *       - { name: label, in: path, required: true, schema: { type: string } }
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: Deleted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 */
app.put('/agentcard/presets/:label', agentcard.handlers.setPreset);
app.get('/agentcard/presets/:label', agentcard.handlers.getPreset);
app.delete('/agentcard/presets/:label', agentcard.handlers.deletePreset);

/**
 * @openapi
 * /agentcard/presets:
 *   get:
 *     tags: [Sessions]
 *     summary: The user's presets
 *     parameters:
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: The user's presets only.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 presets:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/AgentCardPreset'
 */
app.get('/agentcard/presets', agentcard.handlers.listPresets);

/**
 * @openapi
 * /agentcard/presets/{label}/attach:
 *   post:
 *     tags: [Sessions]
 *     summary: Attach one of the user's presets to one of their cards
 *     parameters:
 *       - { name: label, in: path, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId: { type: string }
 *               cardId: { type: string, description: Default is the first card on file. }
 *     responses:
 *       200:
 *         description: The preset with its attachments.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AgentCardPreset'
 *       404:
 *         description: Card not on this user's vault.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/presets/:label/attach', agentcard.handlers.attachPreset);

/**
 * @openapi
 * /agentcard/commerce/buy:
 *   post:
 *     tags: [Sessions]
 *     summary: Run one buy call (products, food, tables, flights) for a user
 *     description: >-
 *       The backend calls this from its trusted tool layer. The model's input is
 *       ask, confirm, new_order, product_id and store_id only. The user is bound
 *       by userId here, never by the model. Links are returned for the backend
 *       to deliver untouched. A card-less user gets a vault link on the first call.
 *       Calls can take up to 130 seconds.
 *       `status` is one of: needs_input (the shopper is asked something or shown a cart),
 *       needs_card (a card must be added from a link first), approval_sent (the approval
 *       link was sent), placing (approved, order going through), order_placed, declined
 *       (`decline_code` and `reply` say why). A confirm over the per-purchase cap ($100)
 *       is refused before AgentCard sees it, with decline_code `over_limit`. If
 *       `total_changed` is true, the shopper must be asked again before anything is bought.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, ask]
 *             properties:
 *               userId: { type: string }
 *               threadId: { type: string, maxLength: 128 }
 *               ask: { type: string, maxLength: 2000 }
 *               confirm: { type: boolean }
 *               new_order: { type: boolean }
 *               product_id: { type: string, nullable: true }
 *               store_id: { type: string, nullable: true }
 *     responses:
 *       200:
 *         description: The buy result. `model` is what the model may read (no links). `links` and `products` are for the backend to deliver.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 status: { type: string }
 *                 reply: { type: string }
 *                 messages: { type: array, items: { type: string } }
 *                 links: { type: array, items: { type: object } }
 *                 products: { type: array, items: { type: object } }
 *                 link_sent: { type: boolean }
 *                 approval_expires_at: { type: string, nullable: true }
 *                 shopper_need_not_reply: { type: boolean }
 *                 model: { type: object }
 *       400:
 *         description: Invalid input, or an unknown field.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       502:
 *         description: AgentCard did not answer.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/commerce/buy', agentcard.handlers.buy);

/**
 * @openapi
 * /agentcard/commerce/messages:
 *   get:
 *     tags: [Sessions]
 *     summary: Shopper messages for a user (purchase.message, order.confirmed, order.updated)
 *     description: >-
 *       Messages AgentCard wrote for this user's purchases, oldest first, newest 200 kept. `text` is
 *       ready to post into the user's chat. `advances: true` means the shopper's next step is a turn
 *       of its own (card added, store signed in, approval declined). Re-register the webhook endpoint
 *       after an update to the subscribed event list.
 *     parameters:
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: The user's messages.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 messages: { type: array, items: { type: object } }
 */
app.get('/agentcard/commerce/messages', agentcard.handlers.shopperMessages);

/**
 * @openapi
 * /agentcard/commerce/tool:
 *   get:
 *     tags: [Sessions]
 *     summary: The buy tool's definition (name, description, input schema)
 *     responses:
 *       200:
 *         description: The definition from @agent-cards/commerce-sdk.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 */
app.get('/agentcard/commerce/tool', agentcard.handlers.buyDefinition);

/**
 * @openapi
 * /agentcard/merchants:
 *   get:
 *     tags: [Sessions]
 *     summary: Can AgentCard pay at a store (merchant check)
 *     description: >-
 *       Passes through AgentCard's GET /buy/merchants. `supported` is true when a real purchase
 *       went through, false when AgentCard cannot pay there, and null when no recent purchase or
 *       conversation settles it. With userId, direct merchants carry `link_status` for that user.
 *     parameters:
 *       - { name: userId, in: query, required: false, schema: { type: string } }
 *       - { name: kind, in: query, required: false, schema: { type: string, example: catalog } }
 *       - { name: q, in: query, required: false, schema: { type: string, maxLength: 100 } }
 *       - { name: limit, in: query, required: false, schema: { type: integer, minimum: 1, maximum: 100 } }
 *       - { name: cursor, in: query, required: false, schema: { type: string } }
 *     responses:
 *       200:
 *         description: Merchants and the next page cursor.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 merchants:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       kind: { type: string }
 *                       slug: { type: string }
 *                       name: { type: string }
 *                       domain: { type: string, nullable: true }
 *                       supported: { type: boolean, nullable: true }
 *                       supported_reason: { type: string, nullable: true }
 *                       link_status: { type: string }
 *                 next_cursor: { type: string, nullable: true }
 *                 counts: { type: object, nullable: true }
 *       400:
 *         description: Invalid query.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/agentcard/merchants', agentcard.handlers.merchants);

// One payment attachment per tab. The browser pauses the card request; the user approves on their device.
const agentcardAttachments = new Map(); // attachmentId -> record

/**
 * @openapi
 * /agentcard/tabs/{tabId}/payment:
 *   post:
 *     tags: [Interaction]
 *     summary: Arm payment on a tab
 *     description: >
 *       Call before the agent clicks Pay in this tab. The next card request to a supported
 *       processor is paused, the user is asked to approve on their device, and AgentCard's
 *       response is replayed. Read the outcome with GET .../payment/{attachmentId}. The
 *       merchant's own confirmation still has to be read from the page. Works on Chusky
 *       (Firefox) and does not need Chromium.
 *     parameters:
 *       - { name: tabId, in: path, required: true, schema: { type: string } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, merchant, amount, currency]
 *             properties:
 *               userId: { type: string }
 *               merchant: { type: string, maxLength: 120 }
 *               amount: { type: integer, minimum: 1, description: Minor units. }
 *               currency: { type: string, example: usd }
 *               checkoutOrigin: { type: string, format: uri, description: https origin of the merchant checkout page }
 *               cardId: { type: string }
 *     responses:
 *       201:
 *         description: Armed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 attachmentId: { type: string }
 *       404:
 *         description: Tab not found for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/agentcard/tabs/:tabId/payment', async (req, res) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId.trim() : '';
    if (!userId) return res.status(400).json({ error: 'invalid_request', message: 'userId is required' });
    const { merchant, amount, currency, checkoutOrigin, cardId, psp } = req.body;
    if (psp !== undefined && (typeof psp !== 'string' || !/^[a-z_]{2,40}$/.test(psp))) return res.status(400).json({ error: 'invalid_request', message: 'psp must be a processor name, e.g. braintree' });
    if (typeof merchant !== 'string' || !merchant.trim() || merchant.length > 120) return res.status(400).json({ error: 'invalid_request', message: 'merchant is required (max 120 characters)' });
    if (!Number.isInteger(amount) || amount <= 0) return res.status(400).json({ error: 'invalid_request', message: 'amount must be a positive integer in minor units' });
    if (typeof currency !== 'string' || !/^[a-z]{3}$/.test(currency)) return res.status(400).json({ error: 'invalid_request', message: 'currency must be a lowercase ISO code, e.g. usd' });
    if (checkoutOrigin !== undefined) {
      let o;
      try { o = new URL(checkoutOrigin); } catch { o = null; }
      if (!o || o.protocol !== 'https:' || o.pathname !== '/' || o.search || o.hash) return res.status(400).json({ error: 'invalid_request', message: 'checkoutOrigin must be an https origin with no path' });
    }

    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);

    // Re-arming a tab replaces its earlier attachment.
    for (const [id, rec] of agentcardAttachments) {
      if (rec.tabId === req.params.tabId && rec.userId === userId) {
        await rec.handle.detach().catch(() => {});
        agentcardAttachments.delete(id);
      }
    }

    const attachmentId = agentcardRandomUUID();
    const record = { id: attachmentId, userId, tabId: req.params.tabId, approvalUrl: null, purchaseId: null, handle: null, createdAt: new Date().toISOString() };

    // Approve first (a processor that needs it, such as Braintree or Square): create the preparation now,
    // so the cardholder approves before Pay. The card request then binds to that approval. The checkout key
    // stays on the server and is never returned.
    let preparation = null;
    if (psp) {
      const checkoutKey = agentcardRandomUUID();
      const prep = await agentcard.preparePayment(userId, {
        merchant: merchant.trim(), amount, currency, psp, cardId, merchantOrigin: checkoutOrigin, checkoutKey,
      });
      preparation = { id: prep.purchaseId, checkoutKey, merchantOrigin: checkoutOrigin, psp };
      record.approvalUrl = prep.approvalUrl;
      record.purchaseId = prep.purchaseId;
    }

    record.handle = await agentcard.attachPayment(found.tabState.page, {
      userId,
      merchant: merchant.trim(),
      amount,
      currency,
      checkoutOrigin,
      cardId,
      preparation,
      onApprovalUrl: (url, purchaseId) => { record.approvalUrl = url; record.purchaseId = purchaseId; },
    });
    agentcardAttachments.set(attachmentId, record);
    res.status(201).json({ attachmentId, tabId: record.tabId, ...(preparation ? { preparationId: preparation.id, approvalUrl: record.approvalUrl } : {}) });
  } catch (err) {
    sendAgentCardError(res, err, log);
  }
});

/**
 * @openapi
 * /agentcard/tabs/{tabId}/payment/{attachmentId}:
 *   get:
 *     tags: [Interaction]
 *     summary: "Status of a payment attachment: approval link, the purchase, and each card request result"
 *     parameters:
 *       - { name: tabId, in: path, required: true, schema: { type: string } }
 *       - { name: attachmentId, in: path, required: true, schema: { type: string } }
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: Status. approvalUrl appears once a card request has been paused.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 attachmentId: { type: string }
 *                 phase: { type: string, enum: [idle, pending, completed] }
 *                 approvalUrl: { type: string, format: uri, nullable: true }
 *                 purchaseId: { type: string, nullable: true }
 *                 results: { type: array, items: { type: object } }
 *       404:
 *         description: Not found for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *   delete:
 *     tags: [Interaction]
 *     summary: Disarm payment on a tab
 *     parameters:
 *       - { name: tabId, in: path, required: true, schema: { type: string } }
 *       - { name: attachmentId, in: path, required: true, schema: { type: string } }
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200:
 *         description: Disarmed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         description: Not found for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
function agentcardAttachmentFor(req, res) {
  const userId = typeof req.query?.userId === 'string' ? req.query.userId.trim() : '';
  const rec = agentcardAttachments.get(req.params.attachmentId);
  if (!userId || !rec || rec.userId !== userId || rec.tabId !== req.params.tabId) {
    res.status(404).json({ error: 'not_found', message: 'No payment attachment for this user and tab' });
    return null;
  }
  return rec;
}
app.get('/agentcard/tabs/:tabId/payment/:attachmentId', (req, res) => {
  const rec = agentcardAttachmentFor(req, res);
  if (!rec) return;
  res.json({
    attachmentId: rec.id,
    phase: rec.handle.state().phase,
    approvalUrl: rec.approvalUrl,
    purchaseId: rec.purchaseId,
    results: rec.handle.results(),
    // Approval is not a completed purchase: the order is complete only once the merchant confirms it.
    merchantOrder: latestPurchaseIdFor(rec) ? agentcard.checkout.merchantOrderFor(latestPurchaseIdFor(rec)) : null,
  });
});

/** The purchase this payment last paused and got approved, or null. */
function latestPurchaseIdFor(rec) {
  const ids = rec.handle.results().map((r) => r.purchaseId).filter(Boolean);
  return ids.length ? ids[ids.length - 1] : null;
}

/**
 * @openapi
 * /agentcard/tabs/{tabId}/payment/{attachmentId}/order:
 *   post:
 *     tags: [Payments]
 *     summary: Record the merchant's order confirmation
 *     description: >
 *       Send the order number the merchant showed (or confirmedWithoutOrderId: true when it shows none),
 *       after reading the merchant's own confirmation page. Only an approved purchase can be confirmed.
 *     parameters:
 *       - { name: tabId, in: path, required: true, schema: { type: string } }
 *       - { name: attachmentId, in: path, required: true, schema: { type: string } }
 *       - { name: userId, in: query, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: The recorded merchant confirmation }
 *       404: { description: No payment attachment for this user and tab }
 *       409: { description: No approved purchase on this payment yet }
 */
app.post('/agentcard/tabs/:tabId/payment/:attachmentId/order', express.json({ limit: '4kb' }), async (req, res) => {
  const rec = agentcardAttachmentFor(req, res);
  if (!rec) return;
  try {
    const purchaseId = latestPurchaseIdFor(rec);
    if (!purchaseId) return res.status(409).json({ error: 'no_approved_purchase', message: 'No approved purchase on this payment yet' });
    res.json(await agentcard.checkout.confirmOrder(rec.userId, purchaseId, req.body ?? {}));
  } catch (err) {
    sendAgentCardError(res, err, log);
  }
});
app.delete('/agentcard/tabs/:tabId/payment/:attachmentId', async (req, res) => {
  const rec = agentcardAttachmentFor(req, res);
  if (!rec) return;
  await rec.handle.detach();
  agentcardAttachments.delete(rec.id);
  res.json({ attachmentId: rec.id, detached: true });
});

const ALLOWED_URL_SCHEMES = ['http:', 'https:'];

// Accessible control roles are defined in lib/interactive-roles.js.

// SKIP_PATTERNS (date pickers / calendar widgets) now live in lib/aria-annotate.js.

// Iframe support: URL patterns to SKIP (tracking, analytics, pixels)
const IFRAME_SKIP_PATTERNS = [
  /web-pixel/i, /analytics/i, /tracking/i, /gtm/i, /facebook/i,
  /doubleclick/i, /google.*tag/i, /hotjar/i, /segment/i, /sentry/i,
  /recaptcha/i, /gstatic/i, /app-bridge/i, /extensions\.shopifycdn/i,
  // Bot-detection / anti-automation frames. These are short-lived and frequently
  // DETACH mid-ariaSnapshot, which hangs buildRefs until the handler timeout (30s)
  // and surfaces as a spurious 500 on the click/snapshot that triggered the rebuild.
  // e.g. LinkedIn injects PerimeterX (px-iframe-*/px-captcha) on authenticated
  // actions such as the connection-invite modal, so skipping these is required for
  // those write flows to work.
  /px-iframe/i, /px-captcha/i, /perimeterx/i, /\bcaptcha\b/i, /hcaptcha/i,
  /arkose/i, /funcaptcha/i, /datadome/i,
];
const MAX_IFRAMES_TO_PROCESS = 8;
const IFRAME_SNAPSHOT_TIMEOUT_MS = 3000;

// timingSafeCompare and isLoopbackAddress imported from lib/auth.js
const timingSafeCompare = _timingSafeCompare;
const isLoopbackAddress = _isLoopbackAddress;

// Custom error for stale/unknown element refs -- returned as 422 instead of 500
class StaleRefsError extends Error {
  constructor(ref, maxRef, totalRefs) {
    super(`Unknown ref: ${ref} (valid refs: e1-${maxRef}, ${totalRefs} total). Refs reset after navigation - call snapshot first.`);
    this.name = 'StaleRefsError';
    this.code = 'stale_refs';
    this.ref = ref;
  }
}

function selectorValidationError(selector) {
  if (selector === undefined || selector === null) return null;
  if (typeof selector !== 'string' || selector.trim() === '') return 'selector must be a non-empty string';
  if (/^text\s*\(/i.test(selector)) return 'Invalid text selector syntax. Use text=... or a valid CSS selector.';
  const stack = [];
  let quote = null;
  let escaped = false;
  const pairs = { ')': '(', ']': '[', '}': '{' };
  for (const ch of selector) {
    if (escaped) { escaped = false; continue; }
    if (ch === '\\') { escaped = true; continue; }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);
    if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.pop() !== pairs[ch]) return `Invalid selector syntax: ${selector}`;
    }
  }
  if (quote || stack.length) return `Invalid selector syntax: ${selector}`;
  return null;
}

function invalidSelectorError(message) {
  return Object.assign(new Error(message), { code: 'invalid_selector', statusCode: 400 });
}

const NON_FILLABLE_INPUT_TYPES = new Set(['button', 'checkbox', 'color', 'file', 'hidden', 'image', 'radio', 'range', 'reset', 'submit']);

async function assertLocatorFillable(locator) {
  const info = await locator.evaluate((el) => {
    const tagName = el.tagName?.toLowerCase?.() || '';
    const type = tagName === 'input' ? (el.getAttribute('type') || 'text').toLowerCase() : '';
    const role = el.getAttribute?.('role') || '';
    const contentEditable = el.isContentEditable;
    return { tagName, type, role, contentEditable };
  });
  if (info.contentEditable || info.tagName === 'textarea') return;
  if (info.tagName === 'input' && !NON_FILLABLE_INPUT_TYPES.has(info.type)) return;
  if (info.role === 'textbox' || info.role === 'searchbox') return;
  const target = info.type ? `${info.tagName}[type=${info.type}]` : (info.role ? `${info.tagName}[role=${info.role}]` : info.tagName || 'element');
  throw Object.assign(new Error(`Element ${target} is not fillable. Use click for buttons and other controls.`), {
    code: 'element_not_actionable',
    statusCode: 422,
  });
}

async function fillLocator(locator, text) {
  await assertLocatorFillable(locator);
  await locator.fill(text, { timeout: 10000 });
}

function safeError(err) {
  if (CONFIG.nodeEnv === 'production') {
    log('error', 'internal error', { error: err.message, stack: err.stack });
    return 'Internal server error';
  }
  return err.message;
}

function sendError(res, err, extraFields = {}) {
  const status = browserErrorStatus(err) || 500;
  const code = browserErrorCode(err);
  const recovery = browserErrorRecovery(err);
  const body = {
    error: safeError(err),
    retryable: isRetryableBrowserError(err),
    ...extraFields,
  };
  if (code) body.code = code;
  if (recovery) body.recovery = recovery;
  if (err instanceof StaleRefsError) body.ref = err.ref;
  if (status >= 500 && !err.statusCode && !recovery) {
    const req = res.req;
    const userId = req?.query?.userId || req?.body?.userId;
    sentryCaptureException(err, {
      path: req?.originalUrl,
      route: req?.route?.path,
      method: req?.method,
      action: req ? actionFromReq(req) : undefined,
      userIdHash: hashIdentifier(userId),
      reqId: req?.reqId,
    });
  }
  res.status(status).json(body);
}

function validateUrl(url) {
  try {
    const parsed = new URL(url);
    if (!ALLOWED_URL_SCHEMES.includes(parsed.protocol)) {
      return `Blocked URL scheme: ${parsed.protocol} (only http/https allowed)`;
    }
    return null;
  } catch {
    return `Invalid URL: ${url}`;
  }
}

// isLoopbackAddress -- now imported from lib/auth.js (see top of file)

// Import cookies into a user's browser context (Playwright cookies format)
// POST /sessions/:userId/cookies { cookies: Cookie[] }
//
// SECURITY:
// Cookie injection moves this from "anonymous browsing" to "authenticated browsing".
/**
 * @openapi
 * /sessions/{userId}/cookies:
 *   post:
 *     tags: [Sessions]
 *     summary: Import cookies into a user session
 *     description: Import cookies for authenticated browsing. Requires BearerAuth in production.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: Session owner identifier.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [cookies]
 *             properties:
 *               cookies:
 *                 type: array
 *                 maxItems: 500
 *                 items:
 *                   type: object
 *                   required: [name, value, domain]
 *                   properties:
 *                     name:
 *                       type: string
 *                     value:
 *                       type: string
 *                     domain:
 *                       type: string
 *                     path:
 *                       type: string
 *                     expires:
 *                       type: number
 *                     httpOnly:
 *                       type: boolean
 *                     secure:
 *                       type: boolean
 *                     sameSite:
 *                       type: string
 *                       enum: [Strict, Lax, None]
 *     responses:
 *       200:
 *         description: Cookies imported.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 userId:
 *                   type: string
 *                 count:
 *                   type: integer
 *       400:
 *         description: Invalid cookie data.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// Firefox drops cookies set to expire more than 400 days ahead instead of capping them.
const COOKIE_MAX_LIFETIME_SECONDS = 400 * 24 * 60 * 60;

app.post('/sessions/:userId/cookies', express.json({ limit: '512kb' }), async (req, res) => {
  try {
    if (CONFIG.apiKey) {
      const apiKey = CONFIG.apiKey;
      const auth = String(req.headers['authorization'] || '');
      const match = auth.match(/^Bearer\s+(.+)$/i);
      if (!match || !timingSafeCompare(match[1], apiKey)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
    } else {
      const remoteAddress = req.socket?.remoteAddress || '';
      const allowUnauthedLocal = CONFIG.nodeEnv !== 'production' && isLoopbackAddress(remoteAddress);
      if (!allowUnauthedLocal) {
        return res.status(403).json({
          error:
            'Cookie import is disabled without CHUSKY_API_KEY except for loopback requests in non-production environments.',
        });
      }
    }

    const userId = req.params.userId;
    if (!req.body || !('cookies' in req.body)) {
      return res.status(400).json({ error: 'Missing "cookies" field in request body' });
    }
    const cookies = req.body.cookies;
    if (!Array.isArray(cookies)) {
      return res.status(400).json({ error: 'cookies must be an array' });
    }

    if (cookies.length > 500) {
      return res.status(400).json({ error: 'Too many cookies. Maximum 500 per request.' });
    }

    const invalid = [];
    for (let i = 0; i < cookies.length; i++) {
      const c = cookies[i];
      const missing = [];
      if (!c || typeof c !== 'object') {
        invalid.push({ index: i, error: 'cookie must be an object' });
        continue;
      }
      if (typeof c.name !== 'string' || !c.name) missing.push('name');
      if (typeof c.value !== 'string') missing.push('value');
      if (typeof c.domain !== 'string' || !c.domain) missing.push('domain');
      if (missing.length) invalid.push({ index: i, missing });
    }
    if (invalid.length) {
      return res.status(400).json({
        error: 'Invalid cookie objects: each cookie must include name, value, and domain',
        invalid,
      });
    }

    const allowedFields = ['name', 'value', 'domain', 'path', 'expires', 'httpOnly', 'secure', 'sameSite'];
    const maxExpires = Math.floor(Date.now() / 1000) + COOKIE_MAX_LIFETIME_SECONDS;
    const sanitized = cookies.map(c => {
      const clean = {};
      for (const k of allowedFields) {
        if (c[k] !== undefined) clean[k] = c[k];
      }
      if (typeof clean.expires === 'number' && clean.expires > maxExpires) clean.expires = maxExpires;
      return clean;
    });

    const session = await getSession(userId);
    await session.context.addCookies(sanitized);
    const result = { ok: true, userId: String(userId), count: sanitized.length };
    log('info', 'cookies imported', { reqId: req.reqId, userId: String(userId), count: sanitized.length });
    pluginEvents.emit('session:cookies:import', { userId: String(userId), count: sanitized.length });
    res.json(result);
  } catch (err) {
    failuresTotal.labels(classifyError(err), 'set_cookies').inc();
    log('error', 'cookie import failed', { reqId: req.reqId, error: err.message });
    res.status(500).json({ error: safeError(err) });
  }
});

/**
 * @openapi
 * /sessions/{userId}/storage_state:
 *   get:
 *     tags: [Sessions]
 *     summary: Export a session's storage state
 *     description: Return the live Playwright storage state (cookies + per-origin localStorage) for an active session. Contains authenticated material; requires auth and must not be logged by callers.
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Storage state (cookies and origins).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         description: No active session for the user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/sessions/:userId/storage_state', authMiddleware(), (req, res) => createStorageStateExportHandler({
  sessions,
  normalizeUserId,
  events: pluginEvents,
  log,
})(req, res));

/**
 * @openapi
 * /sessions/{userId}/local-storage:
 *   post:
 *     tags: [Sessions]
 *     summary: Import localStorage into a session
 *     description: Seed per-origin localStorage for a session by visiting each declared origin and writing the entries. Origins must be unique HTTP/HTTPS origins without credentials (max 20); each origin may carry up to 500 entries.
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [origins]
 *             properties:
 *               origins:
 *                 type: array
 *                 items:
 *                   type: object
 *                   required: [origin, localStorage]
 *                   properties:
 *                     origin:
 *                       type: string
 *                     localStorage:
 *                       type: array
 *                       items:
 *                         type: object
 *                         required: [name, value]
 *                         properties:
 *                           name:
 *                             type: string
 *                           value:
 *                             type: string
 *     responses:
 *       200:
 *         description: Import result.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Invalid request body.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Import failed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/sessions/:userId/local-storage', authMiddleware(), express.json({ limit: '512kb' }), async (req, res) => {
  try {
    const origins = req.body?.origins;
    if (!Array.isArray(origins) || origins.length === 0 || origins.length > 20) {
      return res.status(400).json({ error: 'origins must be a nonempty array with at most 20 entries' });
    }
    const seenOrigins = new Set();
    let entries = 0;
    for (const item of origins) {
      if (!item || typeof item !== 'object' || typeof item.origin !== 'string' || !Array.isArray(item.localStorage)) {
        return res.status(400).json({ error: 'Each origin must include origin and localStorage' });
      }
      let parsed;
      try { parsed = new URL(item.origin); } catch { return res.status(400).json({ error: 'Invalid local-storage origin' }); }
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== item.origin || parsed.username || parsed.password || seenOrigins.has(item.origin)) {
        return res.status(400).json({ error: 'Each local-storage origin must be a unique HTTP or HTTPS origin without credentials' });
      }
      seenOrigins.add(item.origin);
      if (item.localStorage.length > 500 || item.localStorage.some(entry => !entry || typeof entry !== 'object' || typeof entry.name !== 'string' || !entry.name || typeof entry.value !== 'string')) {
        return res.status(400).json({ error: 'Each localStorage entry must include a nonempty name and a string value; maximum 500 per origin' });
      }
      entries += item.localStorage.length;
    }

    const session = await getSession(req.params.userId);
    for (const item of origins) {
      const lease = acquirePageLease(session);
      const page = setLeasedPage(lease, await session.context.newPage());
      try {
        await page.goto(item.origin, { waitUntil: 'domcontentloaded', timeout: 30_000 });
        if (new URL(page.url()).origin !== item.origin) {
          return res.status(400).json({ error: 'Local-storage origin redirected outside its declared origin' });
        }
        const imported = await page.evaluate((localStorageEntries) => {
          localStorage.clear();
          for (const { name, value } of localStorageEntries) localStorage.setItem(name, value);
          return localStorageEntries.every(({ name, value }) => localStorage.getItem(name) === value)
            && localStorage.length === localStorageEntries.length;
        }, item.localStorage);
        if (!imported) throw new Error('Browser did not retain imported local storage');
      } finally {
        await safePageClose(page);
        releasePageLease(session, lease);
      }
    }
    const result = { ok: true, userId: String(req.params.userId), origins: origins.length, entries };
    log('info', 'local storage imported', { reqId: req.reqId, userId: result.userId, origins: result.origins, entries });
    res.json(result);
  } catch (err) {
    failuresTotal.labels(classifyError(err), 'set_local_storage').inc();
    log('error', 'local-storage import failed', { reqId: req.reqId, error: err.message });
    res.status(500).json({ error: safeError(err) });
  }
});

let browser = null;
// True only when the viewport transport shim (lib/viewport-transport-shim.js)
// successfully wrapped the live Juggler transport at launch. viewport /
// deviceScaleFactor features are only safe to advertise & accept while this is
// true; otherwise Camoufox rejects the protocol calls with a raw error.
let viewportShimInstalled = false;
// True only when the browser was launched HEADED (virtual display / VNC, or a
// real desktop window). Used to decide whether a window.open() popup that came
// up with a tiny native window should be nudged to a usable size. Headless
// popups are never resized -- they have no native chrome to be cramped by, and
// resizing them would only add a fingerprint tell. Set in the launch path right
// next to viewportShimInstalled.
let browserLaunchedHeaded = false;
// Popup sizing policy (constants + pure predicate) lives in lib/popup-sizing.js
// so it can be unit-tested in isolation: MIN_USABLE_POPUP, POPUP_RESIZE_TARGET,
// shouldResizePopup.
let _lastBrowserPid = null; // Track PID independently for force-kill after close
let _browserClosePromise = null; // Shared promise for concurrent close serialization
let _lastBrowserRestartAt = 0; // Timestamp of last browser relaunch (for stale tab detection)
// userId -> { context, tabGroups: Map<sessionKey, Map<tabId, TabState>>, lastAccess }
// TabState = { page, refs: Map<refId, {role, name, nth}>, visitedUrls: Set, downloads: Array, toolCalls: number }
// Note: sessionKey was previously called listItemId - both are accepted for backward compatibility
const sessions = new Map();

const SESSION_TIMEOUT_MS = CONFIG.sessionTimeoutMs;
const MAX_SNAPSHOT_NODES = 500;
const TAB_INACTIVITY_MS = CONFIG.tabInactivityMs;
const keepAlive = createKeepAlive(CONFIG.keepaliveUsers);
const MAX_SESSIONS = CONFIG.maxSessions;
const MAX_TABS_PER_SESSION = CONFIG.maxTabsPerSession;
const MAX_TABS_GLOBAL = CONFIG.maxTabsGlobal;
const HANDLER_TIMEOUT_MS = CONFIG.handlerTimeoutMs;
const SCROLL_WHEEL_TIMEOUT_MS = CONFIG.scrollWheelTimeoutMs;
const NEW_PAGE_TIMEOUT_MS = CONFIG.newPageTimeoutMs;
const MAX_CONCURRENT_PER_USER = CONFIG.maxConcurrentPerUser;
// Limits per plan. The standard plan takes MAX_CONCURRENT_PER_USER and MAX_TABS_PER_SESSION,
// so existing installs keep their current limits.
const planLimits = createPlanLimits({
  plans: resolvePlans(CONFIG.planLimitsOverrides, {
    standardOverride: { maxConcurrentPerUser: CONFIG.maxConcurrentPerUser, maxTabsPerSession: CONFIG.maxTabsPerSession },
  }),
  defaultPlan: CONFIG.defaultPlan,
  filePath: pathJoin(CONFIG.profileDir, 'plans.json'),
});
const PAGE_CLOSE_TIMEOUT_MS = 5000;
const PAGE_FORCE_CLOSE_TIMEOUT_MS = 1000;
// Upper bound on BrowserContext.close() during session teardown. getSession()
// awaits any in-flight teardown for a user, so an unbounded close could wedge
// every future request for that user. 10s comfortably exceeds a healthy close.
const CONTEXT_CLOSE_TIMEOUT_MS = 10000;
const SESSION_DESTROYING_TIMEOUT_MS = 35000;
const NAVIGATE_TIMEOUT_MS = CONFIG.navigateTimeoutMs;
const BUILDREFS_TIMEOUT_MS = CONFIG.buildrefsTimeoutMs;
const NATIVE_MEM_RESTART_THRESHOLD_MB = CONFIG.nativeMemRestartThresholdMb;
let _nativeMemBaseline = null; // RSS - heapUsed at first idle measurement
const FAILURE_THRESHOLD = 3;
const MAX_CONSECUTIVE_TIMEOUTS = 3;
const TAB_LOCK_TIMEOUT_MS = 35000; // Must be > HANDLER_TIMEOUT_MS so active op times out first
const EVALUATE_MAX_TIMEOUT_MS = 15 * 60 * 1000; // ceiling for a caller's evaluate timeoutMs



// Proper mutex for tab serialization. The old Promise-chain lock on timeout proceeded
// WITHOUT the lock, allowing concurrent Playwright operations that corrupt CDP state.
class TabLock {
  constructor() {
    this.queue = [];
    this.active = false;
  }

  acquire(timeoutMs) {
    return new Promise((resolve, reject) => {
      const entry = { resolve, reject, timer: null };
      entry.timer = setTimeout(() => {
        const idx = this.queue.indexOf(entry);
        if (idx !== -1) this.queue.splice(idx, 1);
        tabLockTimeoutsTotal.inc();
        refreshTabLockQueueDepth();
        reject(new Error('Tab lock queue timeout'));
      }, timeoutMs);
      this.queue.push(entry);
      refreshTabLockQueueDepth();
      this._tryNext();
    });
  }

  release() {
    this.active = false;
    this._tryNext();
    refreshTabLockQueueDepth();
  }

  _tryNext() {
    if (this.active || this.queue.length === 0) return;
    this.active = true;
    const entry = this.queue.shift();
    clearTimeout(entry.timer);
    refreshTabLockQueueDepth();
    entry.resolve();
  }

  drain() {
    this.active = true;
    for (const entry of this.queue) {
      clearTimeout(entry.timer);
      entry.reject(new Error('Tab destroyed'));
    }
    this.queue = [];
    refreshTabLockQueueDepth();
  }
}

// Per-tab locks to serialize operations on the same tab
const tabLocks = new Map(); // tabId -> TabLock

function getTabLock(tabId) {
  if (!tabLocks.has(tabId)) tabLocks.set(tabId, new TabLock());
  return tabLocks.get(tabId);
}

// Timeout is INSIDE the lock so each operation gets its full budget
// regardless of how long it waited in the queue. When an operation times out we
// keep its lock held until the underlying promise actually settles, so later
// queued work cannot overlap with a still-running (zombie) Playwright operation
// and corrupt CDP state.
async function withTabLock(tabId, operation, timeoutMs = HANDLER_TIMEOUT_MS, onTimeout) {
  const lock = getTabLock(tabId);
  await lock.acquire(TAB_LOCK_TIMEOUT_MS);
  const operationPromise = Promise.resolve().then(operation);
  let releaseOnSettlement = false;
  try {
    return await withTimeout(operationPromise, timeoutMs, 'action');
  } catch (err) {
    if (isTimeoutError(err)) {
      // Do not release until the real operation finishes; let it drain the lock.
      releaseOnSettlement = true;
      operationPromise.finally(() => lock.release()).catch(() => {});
    }
    if (onTimeout && isTimeoutError(err)) {
      await onTimeout();
      throw Object.assign(err, { code: 'tab_timeout', statusCode: 410 });
    }
    throw err;
  } finally {
    if (!releaseOnSettlement) lock.release();
  }
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    timer.unref?.();
  });
  // Suppress late rejections if the timeout wins the race.
  Promise.resolve(promise).catch(() => {});
  return Promise.race([promise, timeoutPromise]).finally(() => {
    clearTimeout(timer);
  });
}

function requestTimeoutMs(baseMs = HANDLER_TIMEOUT_MS) {
  return proxyPool?.canRotateSessions ? Math.max(baseMs, 180000) : baseMs;
}

function navigationRequestTimeoutMs() {
  return Math.max(requestTimeoutMs(), NAVIGATE_TIMEOUT_MS + 5000);
}

// A tab creation can make one bounded new-page attempt, rebuild the browser
// session, then make one more. Keep the route deadline outside that recovery
// budget so a healthy replacement session can return its tab, and outside the
// initial navigation's own NAVIGATE_TIMEOUT_MS so heavy pages can be given more
// time with that one setting.
function tabCreateRequestTimeoutMs() {
  return Math.max(requestTimeoutMs(), (NEW_PAGE_TIMEOUT_MS * 2) + 5000, NAVIGATE_TIMEOUT_MS + 5000);
}

// One-time extra budget granted to the first POST /tabs after an idle shutdown
// when a cold context build is still coalescing for this user. The base budget
// (~30s by default) covers a quiet-host cold start (~8.2s) and a single heavy
// storage-state restore, but two concurrent first-hits that coalesce onto one
// build can push the restore to ~25-30s and overshoot the base deadline by a
// hair even though the build finishes microseconds later. We grant one extra
// budget on the order of the base (another ~30s) so that heavier restore lands
// instead of returning a lying 500/503. Worst case the route waits ~60s total;
// if even that is exceeded (a true pile-up) we fall back to a retriable 503.
const TAB_CREATE_BUILD_EXTENSION_MS = 30000;

// True only for the outer `withTimeout(..., 'tab create')` deadline firing — the
// message shape produced by withTimeout() with the 'tab create' label. Inner
// operation timeouts (new_page_timeout, 'context close', etc.) carry other
// labels/codes and must NOT be treated as the route deadline.
function isTabCreateDeadlineTimeout(err) {
  return isTimeoutError(err) &&
    typeof err?.message === 'string' &&
    err.message.startsWith('tab create timed out after') &&
    err.code !== 'new_page_timeout';
}

function memoryCapResponse(res, mem) {
  return res.status(503).json({
    error: `The browser service is at its memory cap (${mem.usedMb} of ${mem.capMb} MB, ${mem.stalledPct}% stalled); close tabs or raise MemoryHigh`,
    code: 'memory_cap_reached', retryable: false, memory: mem,
  });
}

const userConcurrency = new Map();

async function withUserLimit(userId, operation) {
  const key = normalizeUserId(userId);
  let state = userConcurrency.get(key);
  if (!state) {
    state = { active: 0, queue: [] };
    userConcurrency.set(key, state);
  }
  if (state.active >= planLimits.limitsFor(key).maxConcurrentPerUser) {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('User concurrency limit reached, try again')), 30000);
      state.queue.push(() => { clearTimeout(timer); resolve(); });
    });
  }
  state.active++;
  healthState.activeOps++;
  try {
    const result = await operation();
    healthState.lastSuccessfulNav = Date.now();
    return result;
  } finally {
    healthState.activeOps--;
    state.active--;
    if (state.queue.length > 0) {
      const next = state.queue.shift();
      next();
    }
    if (state.active === 0 && state.queue.length === 0) {
      userConcurrency.delete(key);
    }
  }
}

async function safePageClose(page) {
  if (!page || page.isClosed()) return;
  try {
    await Promise.race([
      page.close({ runBeforeUnload: false }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('page close timed out')), PAGE_CLOSE_TIMEOUT_MS)),
    ]);
  } catch (e) {
    log('warn', 'page close timed out or failed, force-closing', { error: e.message });
    try {
      await Promise.race([
        page.close({ runBeforeUnload: false }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('page force-close timed out')), PAGE_FORCE_CLOSE_TIMEOUT_MS)),
      ]);
    } catch (_) {}
    page.removeAllListeners();
  }
}

// Detect host OS for fingerprint generation (CHUSKY_OS overrides it)
function getHostOS() {
  return resolveHostOs(CONFIG.fingerprintOs, os.platform());
}

// Proxy strategy for outbound browsing.
const proxyPool = CONFIG.proxyEnabled ? createProxyPool(CONFIG.proxy) : null;
// Per-user proxy location and byte totals. Saved beside the profiles, on the same volume.
const proxyUsage = createProxyUsageStore({ filePath: pathJoin(CONFIG.profileDir, 'proxy-usage.json') });

if (proxyPool) {
  log('info', 'proxy pool created', {
    mode: proxyPool.mode,
    host: proxyPool.canRotateSessions ? CONFIG.proxy.backconnectHost : CONFIG.proxy.host,
    ports: proxyPool.canRotateSessions ? [CONFIG.proxy.backconnectPort] : CONFIG.proxy.ports,
    poolSize: proxyPool.size,
    country: CONFIG.proxy.country || null,
    state: CONFIG.proxy.state || null,
    city: CONFIG.proxy.city || null,
  });
} else {
  log('info', 'no proxy configured');
}

const BROWSER_IDLE_TIMEOUT_MS = CONFIG.browserIdleTimeoutMs;
let browserIdleTimer = null;
let browserLaunchPromise = null;
let browserWarmRetryTimer = null;

// Tracks why the browser was last stopped. Intentional reasons (idle_shutdown, admin_stop)
// keep /health returning 200. Unexpected reasons trigger 503 + warm retry.
let _lastBrowserStopReason = null;
const INTENTIONAL_STOP_REASONS = new Set(['idle_shutdown', 'admin_stop']);

function scheduleBrowserIdleShutdown() {
  if (browserIdleTimer || sessions.size > 0 || !browser || BROWSER_IDLE_TIMEOUT_MS <= 0) return;
  browserIdleTimer = setTimeout(async () => {
    browserIdleTimer = null;
    if (sessions.size === 0 && browser) {
      log('info', 'browser idle shutdown (no sessions)');
      await closeBrowserFully('idle_shutdown');
    }
  }, BROWSER_IDLE_TIMEOUT_MS);
}

function clearBrowserIdleTimer() {
  if (browserIdleTimer) {
    clearTimeout(browserIdleTimer);
    browserIdleTimer = null;
  }
}

// Detects errors that retrying cannot recover from (e.g., Camoufox binary
// missing because postinstall was skipped). The user must run
// `npx chuskybrowser fetch-engine` and restart; looping on this wastes resources
// and buries the actionable error under noise.
//
// Sentinel: matches the human-readable message thrown by camoufox's
// FileNotFoundError in dist/pkgman.js (Version.fromPath). FileNotFoundError
// is not exported from the public API, so substring matching is the only
// available hook. If the upstream message changes, this regex needs an
// update; the dependency range in package.json controls exposure.
function isFatalInstallError(err) {
  return /Version information not found/i.test(err?.message || '');
}

function camoufoxInstallRemediation() {
  if (CONFIG.camoufoxExecutablePath) {
    return 'verify CAMOUFOX_EXECUTABLE points to a Camoufox bundle with properties.json, version.json, and fontconfig/';
  }
  return 'run `npx chuskybrowser fetch-engine` then restart the server';
}

function scheduleBrowserWarmRetry(delayMs = 5000) {
  if (browserWarmRetryTimer || browser || browserLaunchPromise) return;
  browserWarmRetryTimer = setTimeout(async () => {
    browserWarmRetryTimer = null;
    try {
      const start = Date.now();
      await ensureBrowser();
      log('info', 'background browser warm retry succeeded', { ms: Date.now() - start });
    } catch (err) {
      if (isFatalInstallError(err)) {
        log('error', 'browser unavailable: browser binaries are not installed; aborting retry loop', {
          error: err.message,
          remediation: camoufoxInstallRemediation(),
        });
        return;
      }
      log('warn', 'background browser warm retry failed', { error: err.message, nextDelayMs: delayMs });
      scheduleBrowserWarmRetry(Math.min(delayMs * 2, 30000));
    }
  }, delayMs);
}

// --- Browser health tracking ---
// Per-user navigation health. Each user gets an independent failure counter so
// interleaved failures from different users don't corrupt each other's
// recovery state. Process-global fields (activeOps, isRecovering,
// lastSuccessfulNav) remain on the shared object for the health probe and
// /health endpoint.
const userNavHealth = new Map();
const healthState = {
  isRecovering: false,
  activeOps: 0,
  lastSuccessfulNav: Date.now(),
};

// One long-lived probe context. `newContext` is a thunk, not a bound value:
// `browser` is reassigned by restartBrowser(), and the probe must follow it.
const healthProbe = createHealthProbe({
  newContext: () => browser.newContext({ viewport: null }),
});

function getUserNavHealth(userId) {
  const key = normalizeUserId(userId);
  let h = userNavHealth.get(key);
  if (!h) {
    h = { consecutiveNavFailures: 0 };
    userNavHealth.set(key, h);
  }
  return h;
}

function deleteUserNavHealth(userId) {
  userNavHealth.delete(normalizeUserId(userId));
}

function recordNavSuccess(userId) {
  if (userId) {
    const h = getUserNavHealth(userId);
    h.consecutiveNavFailures = 0;
  }
  healthState.lastSuccessfulNav = Date.now();
}

function recordNavFailure(userId) {
  if (!userId) return false;
  const h = getUserNavHealth(userId);
  h.consecutiveNavFailures++;
  return h.consecutiveNavFailures >= FAILURE_THRESHOLD;
}

async function recoverUserSession(userId, reason) {
  const key = normalizeUserId(userId);
  log('warn', 'recovering user session after nav failure threshold', {
    userId: key, reason, failures: getUserNavHealth(key).consecutiveNavFailures,
  });
  browserRestartsTotal.labels('nav_failure_recovery').inc();
  await destroySession(key, { reason: `nav_failure_recovery:${reason}` });
  deleteUserNavHealth(key);
}

async function restartBrowser(reason) {
  if (healthState.isRecovering) return;
  healthState.isRecovering = true;
  browserRestartsTotal.labels(reason).inc();
  const totalFailures = Array.from(userNavHealth.values())
    .reduce((sum, h) => sum + h.consecutiveNavFailures, 0);
  log('error', 'restarting browser', { reason, totalFailures });
  pluginEvents.emit('browser:restart', { reason });
  try {
    await closeAllSessions(`browser_restart:${reason}`, { clearDownloads: true, clearLocks: true });
    userNavHealth.clear();
    await closeBrowserFully(`browser_restart:${reason}`);
    pluginEvents.emit('browser:closed', { reason });
    // Do NOT clear browserLaunchPromise here — ensureBrowser() owns the
    // single-flight primitive. Clearing it manually opens a window where a
    // concurrent request can start a second launch. See #8554.
    await ensureBrowser();
    healthState.lastSuccessfulNav = Date.now();
    log('info', 'browser restarted successfully');
  } catch (err) {
    log('error', 'browser restart failed', { error: err.message });
  } finally {
    healthState.isRecovering = false;
  }
}

function getTotalTabCount() {
  let total = 0;
  for (const session of sessions.values()) {
    try {
      // Use real Playwright page count so leaked pages exert backpressure
      // on MAX_TABS_GLOBAL, surfacing leaks before Firefox starves.
      total += session.context.pages().length;
    } catch (_) {
      // Context is dead — fall back to bookkeeping count for this session.
      for (const group of session.tabGroups.values()) total += group.size;
    }
  }
  return total;
}

// Virtual display for WebGL support and anti-detection.
// Xvfb gives Firefox a real X display with GLX, enabling software-rendered WebGL
// via Mesa llvmpipe. Without this, WebGL returns "no context" -- a massive bot signal.
// The fingerprint screen is capped at this size; the Linux fingerprint pool has no screen within 1280x720.
const DEFAULT_VIRTUAL_DISPLAY_RESOLUTION = '1920x1080x24';

class DefaultVirtualDisplay extends VirtualDisplay {
  serverEnv() {
    return virtualDisplayServerEnv();
  }

  get xvfbArgs() {
    const args = super.xvfbArgs;
    const idx = args.indexOf('0');
    if (idx > 0 && args[idx - 1] === '-screen') {
      const patched = [...args];
      patched[idx + 1] = DEFAULT_VIRTUAL_DISPLAY_RESOLUTION;
      return patched;
    }
    return args;
  }

  kill() {
    const proc = this.proc;
    if (!proc || this.xvfbDisplayFilesCleanupRegistered) return super.kill();

    this.xvfbDisplayFilesCleanupRegistered = true;
    const cleanup = () => removeXvfbDisplayFiles(this._display);
    if (proc.exitCode === null) proc.once('exit', cleanup);
    else cleanup();
    return super.kill();
  }
}

let virtualDisplay = null;
let browserLaunchProxy = null;
let externalCamoufoxLaunch = null;

function getExternalCamoufoxLaunch() {
  if (!CONFIG.camoufoxExecutablePath) return null;
  if (!externalCamoufoxLaunch) {
    externalCamoufoxLaunch = prepareExternalCamoufoxExecutable(CONFIG.camoufoxExecutablePath);
    log('info', 'using external camoufox executable', {
      executablePath: externalCamoufoxLaunch.executablePath,
      resourceDir: externalCamoufoxLaunch.resourceDir,
    });
  }
  return externalCamoufoxLaunch;
}

function attachBrowserCleanup(candidateBrowser, localVirtualDisplay) {
  const origClose = candidateBrowser.close.bind(candidateBrowser);
  candidateBrowser.close = async (...args) => {
    await origClose(...args);
    browserLaunchProxy = null;
    if (localVirtualDisplay) {
      localVirtualDisplay.kill();
      if (virtualDisplay === localVirtualDisplay) virtualDisplay = null;
    }
  };
}

/**
 * Close browser with full process-tree cleanup. Handles the race where
 * browser.close() fails/hangs but process tree survives.
 *
 * Serialized: concurrent callers await the same promise (no double-close).
 *
 * Order: capture PID -> close browser -> force-kill survivors ->
 * clean temp profiles -> verify FD/handle drop.
 */
async function closeBrowserFully(reason) {
  if (_browserClosePromise) return _browserClosePromise;
  _browserClosePromise = _closeBrowserFullyImpl(reason);
  try {
    return await _browserClosePromise;
  } finally {
    _browserClosePromise = null;
  }
}

async function _closeBrowserFullyImpl(reason) {
  const b = browser;
  if (!b) return;
  clearBrowserIdleTimer();

  // Capture PID/process snapshot before nulling browser ref.
  const pid = _lastBrowserPid;
  // Capture ownership before Playwright closes and reparents its children.
  // Multiple scoped servers may share a host, so a later /proc name scan must
  // never treat another server's browser as one of our survivors.
  const ownedBrowserProcesses = snapshotOwnedBrowserProcesses(process.pid);
  const preCloseFds = _countOpenFds();
  const preCloseHandles = _countActiveHandles();

  // Track stop reason for health semantics
  _lastBrowserStopReason = reason;

  // Null the ref so new requests don't use a dying browser
  browser = null;
  _lastBrowserPid = null;

  // Close through Playwright (sends CDP Browser.close, then SIGKILL process group)
  let closeTimer;
  let closed = false;
  try {
    await Promise.race([
      b.close(),
      new Promise((_, reject) => { closeTimer = setTimeout(() => reject(new Error('browser.close() timeout')), 10000); }),
    ]);
    closed = true;
  } catch (err) {
    log('warn', 'browser.close() failed or timed out', { reason, error: err.message, pid });
  } finally {
    clearTimeout(closeTimer);
  }

  // Force-kill only survivors captured before this close began.
  if (pid) {
    await _forceKillProcessTree(pid, reason, ownedBrowserProcesses);
  }
  await _forceKillBrowserProcesses(reason, ownedBrowserProcesses);

  // Clean up stale Firefox temp profiles (enable_cache: true accumulates data)
  try {
    const ownedPaths = completedBrowserProfilePaths(ownedBrowserProcesses, closed);
    const cleaned = cleanupStaleFirefoxProfiles({ ownedPaths });
    if (cleaned.removed > 0) {
      log('info', 'cleaned stale firefox profiles after browser close', cleaned);
    }
  } catch { /* best effort */ }

  // Reset native memory baseline so next browser measures from fresh
  reporter.resetNativeMemBaseline();
  _nativeMemBaseline = null;

  // Verify cleanup: check FD/handle counts dropped (after force-kill completes)
  const postCloseFds = _countOpenFds();
  const postCloseHandles = _countActiveHandles();
  if (postCloseFds !== null && preCloseFds !== null) {
    const fdDelta = postCloseFds - preCloseFds;
    // After close we expect fewer FDs. If more leaked, warn.
    if (fdDelta > 10) {
      log('warn', 'FD leak detected after browser close', {
        reason, preCloseFds, postCloseFds, delta: fdDelta,
        preCloseHandles, postCloseHandles,
      });
    }
  }
  log('info', 'browser closed fully', {
    reason, pid, preCloseFds, postCloseFds, preCloseHandles, postCloseHandles,
  });
}

/**
 * Force-kill a browser process tree by PID. On Linux, kills the process group
 * (SIGKILL -pid). Orphan cleanup is deliberately left to the ownership
 * snapshot captured before browser.close(), below.
 */
async function _forceKillProcessTree(pid, reason, ownedBrowserProcesses = []) {
  if (!pid || pid <= 1) return;

  if (process.platform === 'win32') {
    const rootSnapshot = ownedBrowserProcesses.find((proc) => proc.pid === pid);
    if (rootSnapshot && killWindowsProcessTree(pid, { expectedStartTime: rootSnapshot.startTime })) {
      log('info', 'killed browser process tree', { pid, reason });
    }
    await new Promise(r => setTimeout(r, 500));
    return;
  }

  // Kill the specific browser process first (positive PID = single process)
  try {
    process.kill(pid, 'SIGKILL');
    log('info', 'sent SIGKILL to browser process', { pid, reason });
  } catch (err) {
    if (err.code !== 'ESRCH') {
      log('warn', 'failed to kill browser process', { pid, error: err.message });
    }
  }

  // Then try the process group (Playwright launches with detached:true on Linux,
  // making the browser a process group leader)
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    // ESRCH = group doesn't exist (browser wasn't a group leader), which is fine
  }

  // Give the group kill time to complete. Any descendants that escaped it are
  // selected later only from the pre-close, starttime-safe ownership snapshot.
  await new Promise(r => setTimeout(r, 200));

  // Give the OS a moment to reclaim resources
  await new Promise(r => setTimeout(r, 300));
}

async function _forceKillBrowserProcesses(reason, ownedBrowserProcesses = []) {
  try {
    const survivors = survivingOwnedBrowserProcesses(ownedBrowserProcesses);
    const victims = survivors.map(proc => proc.pid);
    if (victims.length > 0) {
      log('warn', 'killing browser survivor processes', { reason, victims });
      await killProcessIds(victims, { signal: 'SIGKILL', delayMs: 300, processSnapshots: survivors });
    }
  } catch (err) {
    log('warn', 'failed to scan for browser survivor processes', { reason, error: err.message });
  }
}

function _countOpenFds() {
  try {
    if (process.platform === 'linux') return fs.readdirSync('/proc/self/fd').length;
  } catch { /* unavailable */ }
  return null;
}

function _countActiveHandles() {
  try { return process._getActiveHandles().length; } catch { return null; }
}

const GEOIP_SETUP_TIMEOUT_MS = 10000;

function isCamoufoxGeoipError(err) {
  return /Invalid locale:|GeoLite|MaxMind|geolocation|public proxy IP address|GeoIP setup timed out/i.test(err?.message || String(err || ''));
}

const virtualDisplayRegistry = createVirtualDisplayRegistry(() => new DefaultVirtualDisplay());

async function buildLaunchOptionsWithGeoipFallback(baseOptions, attemptMeta) {
  // The timeout bounds the GeoIP lookup, which has a fallback. Without GeoIP
  // there is nothing to fall back to, and the first call also loads the
  // fingerprint model, which can take several seconds on a slow host.
  if (!baseOptions.geoip) return await launchOptions(baseOptions);
  try {
    return await withTimeout(launchOptions(baseOptions), GEOIP_SETUP_TIMEOUT_MS, 'GeoIP setup');
  } catch (err) {
    if (!baseOptions.geoip || !isCamoufoxGeoipError(err)) {
      throw err;
    }
    log('warn', 'browser location setup failed; retrying launch without location matching', {
      ...attemptMeta,
      error: err.message,
    });
    return await launchOptions({ ...baseOptions, geoip: false });
  }
}

async function launchBrowserInstance() {
  const hostOS = getHostOS();
  const maxAttempts = proxyPool?.launchRetries ?? 1;
  let lastError = null;
  const externalCamoufox = getExternalCamoufoxLaunch();

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const launchProxy = proxyPool
      ? proxyPool.getLaunchProxy(proxyPool.canRotateSessions ? `browser-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}` : undefined)
      : null;

    let localVirtualDisplay = null;
    let vdDisplay = undefined;
    const useDesktopWindow = CONFIG.interactiveMode === 'desktop';
    let candidateBrowser = null;
    try {
      if (os.platform() === 'linux' && !useDesktopWindow) {
        localVirtualDisplay = virtualDisplayRegistry.create();
        vdDisplay = await localVirtualDisplay.get();
        log('info', 'virtual display started', { display: vdDisplay, attempt });
      }
    } catch (err) {
      log('warn', 'virtual display not available, falling back to headless', { error: err.message, attempt });
      localVirtualDisplay = null;
    }

    const useVirtualDisplay = !!vdDisplay;
    log('info', 'launching browser', {
      hostOS,
      attempt,
      maxAttempts,
      geoip: !!launchProxy,
      proxyMode: proxyPool?.mode || null,
      proxyServer: launchProxy?.server || null,
      proxySession: launchProxy?.sessionId || null,
      proxyPoolSize: proxyPool?.size || 0,
      virtualDisplay: useVirtualDisplay,
      interactiveMode: CONFIG.interactiveMode,
    });

    try {
      if (CONFIG.disableDefaultAddons) {
        log('info', 'excluding default UBO addon from launch', {
          excludeAddons: ['UBO'],
        });
      }
      const options = await buildLaunchOptionsWithGeoipFallback({
        executable_path: externalCamoufox?.executablePath,
        headless: useVirtualDisplay ? false : !useDesktopWindow,
        os: hostOS,
        humanize: true,
        enable_cache: true,
        proxy: launchProxy,
        geoip: !!launchProxy,
        locale: launchLocale({ hasProxy: !!proxyPool, directIdentity: CONFIG.directIdentity }),
        virtual_display: vdDisplay,
        main_world_eval: true,
        screen: localVirtualDisplay ? virtualDisplayScreen(localVirtualDisplay) : undefined,
        exclude_addons: CONFIG.disableDefaultAddons ? ['UBO'] : undefined,
        // Popups become managed tabs (see the page 'popup' handler), so a
        // scripted target=_blank click must open one. Camoufox builds up to
        // 152 shipped this pref off; 158 restores Firefox's default (on),
        // which silently drops those popups.
        firefox_user_prefs: { 'dom.disable_open_during_load': false },
      }, {
        attempt,
        proxyServer: launchProxy?.server || null,
        proxySession: launchProxy?.sessionId || null,
      });
      options.proxy = normalizePlaywrightProxy(options.proxy);
      // Playwright's launcher defaults handleSIGTERM/SIGINT/SIGHUP to true,
      // registering its own process signal handlers that send Browser.close
      // straight to Firefox over its debug transport the instant a signal
      // arrives -- independent of and racing ahead of our own gracefulShutdown()
      // sequencing (including the persistence plugin's shutdown checkpoint).
      // Disable them so gracefulShutdown() is the sole authority over shutdown.
      options.handleSIGTERM = false;
      options.handleSIGINT = false;
      options.handleSIGHUP = false;
      await pluginEvents.emitAsync('browser:launching', { options });

      candidateBrowser = await firefox.launch(options);

      // Browser startup must remain site-agnostic. Google-specific blocking is
      // handled by the Google navigation/snapshot rotation paths below; gating
      // every cold start on a Google probe makes unrelated sites unavailable
      // whenever the proxy provider's current Google reputation is poor.
      virtualDisplay = localVirtualDisplay;
      browserLaunchProxy = launchProxy;
      _lastBrowserPid = candidateBrowser.process?.()?.pid ?? null;
      browser = candidateBrowser; // publish AFTER PID is captured
      // Wrap the live Juggler transport exactly once so Playwright 1.62's extra
      // isMobile/screenSize fields are stripped before Camoufox 152 sees them.
      // Only when this succeeds do we advertise/accept viewport features.
      viewportShimInstalled = installViewportTransportShim(browser, log);
      // Record whether this launch is headed. headless was set above to
      // (useVirtualDisplay ? false : !useDesktopWindow), so the browser is
      // headed exactly when a virtual display (Xvfb/VNC) or a desktop window is
      // in use. attachPopupHandler consults this to decide if a cramped popup
      // should be nudged to a usable size.
      browserLaunchedHeaded = useVirtualDisplay || useDesktopWindow;
      _lastBrowserStopReason = null; // clear — browser is healthy
      _lastBrowserRestartAt = Date.now();
      attachBrowserCleanup(browser, localVirtualDisplay);
      pluginEvents.emit('browser:launched', { browser, display: vdDisplay });

      log('info', 'browser launched', {
        attempt,
        maxAttempts,
        virtualDisplay: useVirtualDisplay,
        interactiveMode: CONFIG.interactiveMode,
        proxyMode: proxyPool?.mode || null,
        proxyServer: launchProxy?.server || null,
        proxySession: launchProxy?.sessionId || null,
      });
      return browser;
    } catch (err) {
      lastError = err;
      log('warn', 'browser launch attempt failed', {
        attempt,
        maxAttempts,
        error: err.message,
        proxySession: launchProxy?.sessionId || null,
      });
      await candidateBrowser?.close().catch(() => {});
      if (localVirtualDisplay) localVirtualDisplay.kill();
    }
  }

  throw lastError || new Error('Failed to launch a usable browser');
}

async function ensureBrowser() {
  clearBrowserIdleTimer();
  if (_browserClosePromise) {
    await _browserClosePromise;
  }
  if (browser && !browser.isConnected()) {
    failuresTotal.labels('browser_disconnected', 'internal').inc();
    log('warn', 'browser disconnected, clearing dead sessions and relaunching', {
      deadSessions: sessions.size,
    });
    await closeAllSessions('browser_disconnected', { clearDownloads: true, clearLocks: true });
    await closeBrowserFully('browser_disconnected');
  }
  if (browser) return browser;
  if (browserLaunchPromise) return browserLaunchPromise;
  const launchTimeoutMs = proxyPool?.launchTimeoutMs ?? 60000;
  browserLaunchPromise = Promise.race([
    launchBrowserInstance(),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Browser launch timeout (${Math.round(launchTimeoutMs / 1000)}s)`)), launchTimeoutMs)),
  ]).finally(() => { browserLaunchPromise = null; });
  return browserLaunchPromise;
}

// Helper to normalize userId to string (JSON body may parse as number)
function normalizeUserId(userId) {
  return String(userId);
}

const sessionCreations = new Map();
const sessionTeardowns = new Map();

function clearSessionLocks(session) {
  if (!session?.tabGroups) return;
  for (const [, group] of session.tabGroups) {
    for (const tabId of group.keys()) {
      const lock = tabLocks.get(tabId);
      if (lock) {
        lock.drain();
        tabLocks.delete(tabId);
      }
    }
  }
  refreshTabLockQueueDepth();
}

// Per-user coalescing wrapper: a session can be torn down from several places
// at once (API delete, idle timeout, dead-context sweep, and — since the
// memory-pressure watchdog became async — overlapping 30s ticks). Running two
// teardowns on the same session races the session:destroying checkpoint and
// double-counts metrics. Serialize per userId so each session closes exactly
// once; concurrent callers await the same promise.
async function closeSession(userId, session, options = {}) {
  if (!session) return;
  const key = normalizeUserId(userId);
  const existing = sessionTeardowns.get(key);
  if (existing) {
    if (existing.session === session) return existing.promise;
    await existing.promise.catch(() => {});
  }
  session._closing = true;
  const entry = { session, promise: null };
  entry.promise = closeSessionImpl(key, session, options);
  sessionTeardowns.set(key, entry);
  try {
    return await entry.promise;
  } finally {
    if (sessionTeardowns.get(key) === entry) sessionTeardowns.delete(key);
  }
}

async function closeSessionImpl(userId, session, {
  reason = 'session_closed',
  clearDownloads = true,
  clearLocks = true,
} = {}) {
  const key = normalizeUserId(userId);

  // A page made ahead of time is closed with its session.
  if (session.sparePage) {
    const spare = session.sparePage;
    session.sparePage = null;
    spare.then((s) => { if (s) { releasePageLease(session, s.lease); return safePageClose(s.page); } }).catch(() => {});
  }

  // Billing: every tab still open is closed now, and unsent proxy bytes are sent once.
  // Without this, tabs closed by session end, idle expiry or a browser restart would be billed forever.
  if (!session._billed) {
    session._billed = true;
    const accountId = billingAccountId(key);
    if (accountId) {
      for (const group of session.tabGroups.values()) {
        for (const tabId of group.keys()) {
          openTabs.close(tabId);
          usageReporter.report({ type: 'tab_close', accountId, tabId, closedAt: new Date().toISOString(), reason });
        }
      }
      if (session.bytesUnreported > 0) {
        usageReporter.report({ type: 'proxy_bytes', accountId, endUserId: key.slice(accountId.length + 1), bytes: session.bytesUnreported, reason });
      }
    }
    session.bytesUnreported = 0;
  }

  // Drain locks BEFORE closing context — queued operations get clean "Tab destroyed"
  // (410) instead of messy "Target page closed" (500) errors.
  if (clearLocks) {
    clearSessionLocks(session);
  }

  if (clearDownloads) {
    await clearSessionDownloads(session).catch(() => {});
  }

  await withTimeout(
    pluginEvents.emitAsync('session:destroying', { userId: key, reason }),
    SESSION_DESTROYING_TIMEOUT_MS,
    'session destroying'
  ).catch((err) => {
    log('warn', 'session:destroying hooks did not settle', { userId: key, reason, error: err.message });
  });
  if (session.tracePath) {
    try {
      await withTimeout(
        session.context.tracing.stop({ path: session.tracePath }),
        CONTEXT_CLOSE_TIMEOUT_MS,
        'tracing stop'
      );
      log('info', 'tracing saved', { userId: key, path: session.tracePath });
    } catch (err) {
      log('warn', 'tracing.stop failed', { userId: key, error: err.message });
    }
  }

  // Bound the close: a hung context.close() would otherwise leave this teardown
  // promise unresolved forever, and because getSession() awaits any in-flight
  // teardown for a user, every future request for that user would block behind
  // it. On timeout we abandon the close (the context is being discarded anyway)
  // and let teardown finish so a fresh session can be built.
  await withTimeout(session.context.close(), CONTEXT_CLOSE_TIMEOUT_MS, 'context close')
    .catch((err) => { log('warn', 'context close did not settle', { userId: key, error: err.message }); });
  sessions.delete(key);
  await withTimeout(
    pluginEvents.emitAsync('session:destroyed', { userId: key, reason }),
    SESSION_DESTROYING_TIMEOUT_MS,
    'session destroyed'
  ).catch((err) => {
    log('warn', 'session:destroyed hooks did not settle', { userId: key, reason, error: err.message });
  });

  refreshActiveTabsGauge();
}

async function closeAllSessions(reason, { clearDownloads = true, clearLocks = true } = {}) {
  const openSessions = Array.from(sessions.entries());
  for (const [userId, session] of openSessions) {
    await closeSession(userId, session, { reason, clearDownloads, clearLocks });
  }
}

async function getSession(userId, { trace = false } = {}) {
  const key = normalizeUserId(userId);
  // If a teardown for this user is in flight, wait for it so we never hand back
  // or rebuild on top of a session that is mid-close.
  const pendingTeardown = sessionTeardowns.get(key);
  if (pendingTeardown) await pendingTeardown.promise.catch(() => {});
  let session = sessions.get(key);
  
  // Check if existing session's context is still alive
  if (session) {
    if (session._closing) {
      // Session is being torn down by reaper/expiry -- treat as dead
      session = null;
    } else {
      try {
        // Lightweight probe: pages() is synchronous-ish and throws if context is dead
        session.context.pages();
      } catch (err) {
        log('warn', 'session context dead, recreating', { userId: key, error: err.message });
        await closeSession(key, session, { reason: 'dead_context', clearDownloads: true, clearLocks: true });
        session = null;
      }
    }
  }
  
  if (!session) {
    session = await coalesceInflight(sessionCreations, key, async () => {
      // A teardown may have started between the check above and here; wait it
      // out and reuse a live replacement if one appeared.
      const inflightTeardown = sessionTeardowns.get(key);
      if (inflightTeardown) await inflightTeardown.promise.catch(() => {});
      const replacement = sessions.get(key);
      if (replacement && !replacement._closing) return replacement;
      if (sessions.size >= MAX_SESSIONS) {
        throw Object.assign(
          new Error('Maximum concurrent sessions reached'),
          { statusCode: 503, code: 'admission_rejected' }
        );
      }
      // Memory admission control (Fly.io only) — reject new sessions when
      // system memory is critically low. 503 tells Fly Proxy to try another machine.
      if (FLY_MACHINE_ID) {
        const freeMem = os.freemem();
        const totalMem = os.totalmem();
        if ((1 - freeMem / totalMem) >= 0.90) {
          log('warn', 'memory admission rejected', {
            usedPct: ((1 - freeMem / totalMem) * 100).toFixed(1),
            freeMb: Math.round(freeMem / 1048576),
            sessions: sessions.size,
          });
          throw Object.assign(
            new Error('Server memory pressure — try again shortly'),
            { statusCode: 503, code: 'admission_rejected' }
          );
        }
      }
      const b = await ensureBrowser();
      const contextOptions = {
        viewport: null,
        ...contextIdentityOptions({
          hasProxy: !!proxyPool,
          directIdentity: CONFIG.directIdentity,
        }),
      };
      let sessionProxy = null;
      if (proxyPool?.canRotateSessions) {
        sessionProxy = proxyPool.getNext(`ctx-${key}-${crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`, proxyUsage.getGeo(key));
        contextOptions.proxy = normalizePlaywrightProxy(sessionProxy);
        log('info', 'session proxy assigned', { userId: key, sessionId: sessionProxy.sessionId });
      } else if (proxyPool) {
        sessionProxy = proxyPool.getNext();
        contextOptions.proxy = normalizePlaywrightProxy(sessionProxy);
        log('info', 'session proxy assigned', { userId: key, proxy: sessionProxy.server });
      }
      await pluginEvents.emitAsync('session:creating', { userId: key, contextOptions });
      const context = await newContextRestoringStorage(b, contextOptions, { userId: key, log });

      let tracePath = null;
      if (trace) {
        const traceDir = ensureTracesDir(CONFIG.tracesDir, key);
        tracePath = tracePathFor(CONFIG.tracesDir, key, makeTraceFilename());
        try {
          await context.tracing.start({ screenshots: true, snapshots: true, sources: false });
          log('info', 'tracing enabled for session', { userId: key, traceDir, tracePath });
        } catch (err) {
          log('warn', 'tracing.start failed; session will not be traced', { userId: key, error: err.message });
          tracePath = null;
        }
      }

      const created = { context, tabGroups: new Map(), pageLeases: new Set(), lastAccess: Date.now(), proxySessionId: sessionProxy?.sessionId || null, tracePath, bytesUnreported: 0, _billed: false };
      if (sessionProxy) {
        // Meter bytes per user. Playwright reports sizes for each finished request.
        context.on('requestfinished', (request) => {
          request.sizes().then((s) => {
            const total = (s.requestBodySize || 0) + (s.requestHeadersSize || 0) + (s.responseBodySize || 0) + (s.responseHeadersSize || 0);
            proxyUsage.recordBytes(key, total);
            if (created._billed) {
              // The session already closed and sent its bytes. Send this late request on its own.
              const accountId = billingAccountId(key);
              if (accountId && total > 0) usageReporter.report({ type: 'proxy_bytes', accountId, endUserId: key.slice(accountId.length + 1), bytes: total, reason: 'late_request' });
            } else {
              created.bytesUnreported += total;
            }
          }).catch(() => {});
        });
      }
      sessions.set(key, created);
      await pluginEvents.emitAsync('session:created', { userId: key, context });
      log('info', 'session created', {
        userId: key,
        proxyMode: proxyPool?.mode || null,
        proxyServer: sessionProxy?.server || browserLaunchProxy?.server || null,
        proxySession: sessionProxy?.sessionId || browserLaunchProxy?.sessionId || null,
      });
      return created;
    });
  }
  session.lastAccess = Date.now();
  return session;
}

async function createLeasedPage(session) {
  const lease = acquirePageLease(session);
  try {
    const page = setLeasedPage(lease, await session.context.newPage());
    return { page, lease };
  } catch (err) {
    releasePageLease(session, lease);
    throw err;
  }
}

async function closeLeasedPage(session, page, lease) {
  try {
    await safePageClose(page);
  } finally {
    releasePageLease(session, lease);
  }
}

// Makes one blank page ahead of the next tab, so the next tab does not wait for Firefox to open one.
function warmSparePage(session) {
  if (!session || session.sparePage || !session.context) return;
  session.sparePage = createLeasedPage(session).catch(() => null);
}

async function createPageWithRecoveryForUser(userId, session, { trace = false } = {}) {
  const pending = session?.sparePage;
  if (pending) {
    session.sparePage = null;
    const spare = await pending;
    if (spare && !spare.page.isClosed()) {
      warmSparePage(session);
      return { session, page: spare.page, lease: spare.lease };
    }
  }
  const made = await createFreshPageForUser(userId, session, { trace });
  warmSparePage(made.session);
  return made;
}

async function createFreshPageForUser(userId, session, { trace = false } = {}) {
  const key = normalizeUserId(userId);
  return createPageWithSessionRecovery({
    userId: key,
    session,
    trace,
    timeoutMs: NEW_PAGE_TIMEOUT_MS,
    withTimeout,
    isTimeoutError,
    isDeadContextError,
    currentSession: () => sessions.get(key),
    destroySession,
    getSession,
    log,
  });
}

function getTabGroup(session, listItemId) {
  let group = session.tabGroups.get(listItemId);
  if (!group) {
    group = new Map();
    session.tabGroups.set(listItemId, group);
  }
  return group;
}

// Drop an emptied group only while its key still maps to it. A cleanup that
// awaited page close can resume after another cleanup dropped the group and a
// new tab registered a replacement group under the same key.
function dropEmptyTabGroup(session, listItemId, group) {
  if (group.size === 0 && session.tabGroups.get(listItemId) === group) {
    session.tabGroups.delete(listItemId);
  }
}

// Centralized error handler for route catch blocks.
// Auto-destroys dead browser sessions and returns appropriate status codes.
function isProxyError(err) {
  if (!err) return false;
  const msg = err.message || '';
  return msg.includes('NS_ERROR_PROXY') || msg.includes('proxy connection') || msg.includes('Proxy connection') ||
    msg.includes('NS_ERROR_CONNECTION_REFUSED') || msg.includes('NS_ERROR_NET_RESET') ||
    msg.includes('NS_ERROR_NET_TIMEOUT') || msg.includes('NS_ERROR_UNKNOWN_HOST');
}

function handleRouteError(err, req, res, extraFields = {}) {
  const failureType = classifyError(err);
  const action = actionFromReq(req);
  failuresTotal.labels(failureType, action).inc();

  const userId = req.body?.userId || req.query?.userId;
  const tabId = req.body?.tabId || req.query?.tabId || req.params?.tabId;
  let foundForContext = null;
  if (userId && tabId) {
    const session = sessions.get(normalizeUserId(userId));
    foundForContext = session && findTab(session, tabId);
  }
  const pageUrl = safePageUrl(foundForContext?.tabState?.page);
  const sentryContext = {
    route: req.route?.path,
    path: req.originalUrl,
    method: req.method,
    action,
    reqId: req.reqId,
    tabId,
    userIdHash: hashIdentifier(userId),
    urlDomain: urlDomain(pageUrl),
    browserHealth: {
      sessions: sessions.size,
      tabs: _countTabs(),
      browserPid: _browserPid(),
      pageClosed: Boolean(foundForContext?.tabState?.page?.isClosed?.()),
      pageCrashed: Boolean(foundForContext?.tabState?.crashed),
    },
    tabHealth: foundForContext?.tabState?.healthTracker?.snapshot?.(),
  };
  if (tabId) {
    pluginEvents.emit('tab:error', { userId, tabId, error: err, ...sentryContext });
  }
  if (isPageCrashedError(err)) {
    if (foundForContext) destroyTab(sessions.get(normalizeUserId(userId)), tabId, 'page_crashed', userId);
    return res.status(410).json({ error: 'Page crashed. Open a new tab.', code: 'page_crashed', retryable: true, recovery: 'create_new_tab', ...extraFields });
  }
  if (userId && isDeadContextError(err)) {
    // "Target page, context or browser has been closed" is raised both when the
    // whole BrowserContext dies AND when a single page closed itself (an OAuth
    // popup calling window.close(), a site-initiated close). Destroying the
    // session on the second case wipes every tab across ALL sessionKey groups
    // for this user. Before tearing anything down, probe the context: if it is
    // still alive, this is a closed-page error, so drop only the offending tab
    // (if the self-close handler has not already deregistered it) and return a
    // recoverable per-tab error.
    const key = normalizeUserId(userId);
    const session = sessions.get(key);
    let contextAlive = false;
    if (session && !session._closing) {
      try { session.context.pages(); contextAlive = true; } catch { contextAlive = false; }
    }
    const found = contextAlive && tabId ? findTab(session, tabId) : null;
    // Attribute to a closed page when the tab is gone (already deregistered) or
    // its page reports closed. If the tab's page is somehow still open on a live
    // context, we do not know what happened — leave the session intact and let
    // the generic error response below handle it rather than destroy everything.
    const pageOnlyClosed = contextAlive && Boolean(tabId) &&
      (!found || Boolean(found.tabState.page?.isClosed?.()));
    if (contextAlive) {
      if (found && found.tabState.page?.isClosed?.()) {
        destroyTab(session, tabId, 'page_self_closed', userId);
      }
      if (pageOnlyClosed) {
        return res.status(404).json({
          error: 'Tab not found (its page was closed). Open a new tab.',
          code: 'tab_closed', retryable: true, recovery: 'create_new_tab', ...extraFields,
        });
      }
      // Live context but not attributable to a tab close: do not destroy the
      // session. Fall through to the generic error response.
    } else {
      destroySession(userId).catch(() => {});
    }
  }
  // Proxy errors mean the session is dead -- rotate at context level.
  // Destroy the user's session so the next request gets a fresh context with a new proxy.
  if (isProxyError(err) && proxyPool?.canRotateSessions && userId) {
    log('warn', 'proxy error detected, destroying user session for fresh proxy on next request', {
      action, userId, error: err.message,
    });
    browserRestartsTotal.labels('proxy_error').inc();
    destroySession(userId).catch(() => {});
  }
  // Navigation-related timeouts can poison the proxy session (e.g., Cloudflare holding
  // the connection open for 30s). The browser context shares a single proxy session, so
  // one poisoned page kills all subsequent navigations in that context. Destroy the
  // entire session so the next request gets a fresh BrowserContext + proxy.
  //
  // Guarded on proxyPool?.canRotateSessions, exactly as the proxy-error branch above
  // is. Proxy poisoning is the whole justification for destroying a session here, so
  // when no proxy is configured there is nothing to rotate and the teardown costs
  // every tab under that userId for no benefit -- subsequent calls get 404 "Tab not
  // found". #8559 reported that blast radius: one caller's timeout killing every
  // concurrent tab, because parallel callers share a userId. v1.14.0 fixed the
  // trigger described there (bare image URLs now complete at commit) but left the
  // radius, so any other timeout -- a slow page, a hung connection -- still takes the
  // whole session.
  //
  // Without a proxy, the per-tab consecutive-timeout reaper below is the right
  // granularity and still collects a genuinely stuck tab. recordNavFailure is kept on
  // both paths so session health tracking is unchanged either way.
  const NAVIGATION_TIMEOUT_ACTIONS = new Set(['click', 'navigate', 'open_url']);
  // A responsive new-page timeout is not a navigation failure and must keep
  // the existing session (and its tabs) available for the retry.
  const isNavigationTimeout =
    isTimeoutError(err) && err.code !== 'tab_timeout' && err.code !== 'new_page_timeout' && userId && NAVIGATION_TIMEOUT_ACTIONS.has(action);
  if (isNavigationTimeout && proxyPool?.canRotateSessions) {
    log('warn', 'navigation timeout — destroying session for fresh proxy', {
      action, userId, error: err.message,
    });
    browserRestartsTotal.labels('navigation_timeout').inc();
    recordNavFailure(userId);
    destroySession(userId).catch(() => {});
  } else if (isNavigationTimeout) {
    log('warn', 'navigation timeout — no proxy to rotate, leaving the session up', {
      action, userId, error: err.message,
    });
    recordNavFailure(userId);
  }
  // Track consecutive timeouts per tab and auto-destroy stuck tabs
  // (for non-navigation timeouts like type, scroll that don't poison the proxy)
  if (userId && isTimeoutError(err) && !NAVIGATION_TIMEOUT_ACTIONS.has(action)) {
    const tabId = req.body?.tabId || req.query?.tabId || req.params?.tabId;
    const session = sessions.get(normalizeUserId(userId));
    if (session && tabId) {
      const found = findTab(session, tabId);
      if (found) {
        found.tabState.consecutiveTimeouts++;
        if (found.tabState.consecutiveTimeouts >= MAX_CONSECUTIVE_TIMEOUTS) {
          log('warn', 'auto-destroying tab after consecutive timeouts', { tabId, count: found.tabState.consecutiveTimeouts });
          destroyTab(session, tabId, 'consecutive_timeouts', userId);
        }
      }
    }
  }
  // Lock queue timeout = tab is stuck. Destroy immediately.
  if (userId && isTabLockQueueTimeout(err)) {
    const session = sessions.get(normalizeUserId(userId));
    if (session && tabId) {
      destroyTab(session, tabId, 'lock_queue', userId);
    }
    return res.status(503).json({ error: 'Tab unresponsive and has been destroyed. Open a new tab.', code: 'tab_unresponsive', retryable: true, recovery: 'create_new_tab', ...extraFields });
  }
  // Tab was destroyed while this request was queued in the lock
  if (isTabDestroyedError(err)) {
    return res.status(410).json({ error: 'Tab was destroyed. Open a new tab.', code: 'tab_destroyed', retryable: true, recovery: 'create_new_tab', ...extraFields });
  }
  // Dead context = session torn down (by proxy error, timeout, or reaper) while this op
  // was in flight. The ROOT CAUSE was already reported — this is a cascade error.
  // Return 503 (retriable) so the client retries with a fresh session.
  if (isDeadContextError(err)) {
    return res.status(503).json({ error: 'Browser session expired. Retry to get a fresh session.', code: 'session_expired', retryable: true, recovery: 'retry', ...extraFields });
  }
  // --- Frustration detection: report when a tab hits a streak of failures ---
  // Individual failures are noise. 3+ consecutive = the site is persistently broken.
  const FRUSTRATION_TYPES = new Set(['timeout', 'dead_context', 'nav_aborted']);
  if (FRUSTRATION_TYPES.has(failureType) && userId && tabId) {
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (found) {
      const ts = found.tabState;
      ts.consecutiveFailures = (ts.consecutiveFailures || 0) + 1;
      if (!ts.failureJournal) ts.failureJournal = [];
      ts.failureJournal.push({ type: failureType, action, at: Date.now() });
      if (ts.failureJournal.length > 20) ts.failureJournal = ts.failureJournal.slice(-20);

      if (ts.consecutiveFailures === 3) {
        const _proxyErr = classifyProxyError(err?.message);
        reporter.reportHang(action, req.startTime ? Date.now() - req.startTime : 0, {
          error: err,
          healthSnapshot: ts.healthTracker ? ts.healthTracker.snapshot() : undefined,
          healthTracker: ts.healthTracker || null,
          resourceOpts: _resourceOpts(),
          proxy: proxyPool ? {
            configured: true,
            type: proxyPool.mode || null,
            authConfigured: !!CONFIG.proxy?.username,
            error: _proxyErr.proxyError,
            tlsError: _proxyErr.proxyTlsError,
          } : { configured: false },
          context: {
            failureType,
            consecutiveFailures: ts.consecutiveFailures,
            toolCalls: ts.toolCalls,
            journal: ts.failureJournal.map(j => `${j.type}:${j.action}`),
          },
        });
      }
    }
  }
  sendError(res, err, extraFields);
}

function destroyTab(session, tabId, reason, userId) {
  const lock = tabLocks.get(tabId);
  if (lock) {
    lock.drain();
    tabLocks.delete(tabId);
    refreshTabLockQueueDepth();
  }
  for (const [listItemId, group] of session.tabGroups) {
    if (group.has(tabId)) {
      const tabState = group.get(tabId);
      log('warn', 'destroying stuck tab', { tabId, listItemId, toolCalls: tabState.toolCalls, reason: reason || 'unknown' });
      safePageClose(tabState.page);
      group.delete(tabId);
      if (group.size === 0) session.tabGroups.delete(listItemId);
      refreshActiveTabsGauge();
      if (reason) tabsDestroyedTotal.labels(reason).inc();
      // userId is "accountId:endUserId" for customer tabs. Report the real close time for billing.
      const accountId = typeof userId === 'string' && userId.includes(':') ? userId.split(':')[0] : null;
      openTabs.close(tabId);
      if (accountId) usageReporter.report({ type: 'tab_close', accountId, tabId, closedAt: new Date().toISOString(), reason: reason || 'unknown' });
      pluginEvents.emit('tab:destroyed', { userId: userId || null, tabId, reason: reason || 'unknown' });
      return true;
    }
  }
  return false;
}

async function destroyTimedOutTab(session, tabId, reason, userId) {
  const found = session && findTab(session, tabId);
  if (!found) return;
  const { tabState, group, listItemId } = found;
  log('warn', 'destroying timed-out tab', { tabId, listItemId, toolCalls: tabState.toolCalls, reason });
  try {
    await safePageClose(tabState.page);
    await clearTabDownloads(tabState);
  } catch (err) {
    log('warn', 'timed-out tab cleanup failed', { tabId, error: err.message });
  } finally {
    group.delete(tabId);
    dropEmptyTabGroup(session, listItemId, group);
    const lock = tabLocks.get(tabId);
    if (lock) {
      lock.drain();
      tabLocks.delete(tabId);
      refreshTabLockQueueDepth();
    }
    refreshActiveTabsGauge();
    tabsDestroyedTotal.labels(reason).inc();
    pluginEvents.emit('tab:destroyed', { userId: userId || null, tabId, reason });
  }
}

async function recycleOldestTab(session, reqId, userId, sessionKey) {
  let oldestTab = null;
  let oldestGroup = null;
  let oldestGroupKey = null;
  let oldestTabId = null;
  const group = session.tabGroups.get(sessionKey);
  if (!group) return null;
  for (const [tid, ts] of group) {
    if (!oldestTab || ts.toolCalls < oldestTab.toolCalls) {
      oldestTab = ts;
      oldestGroup = group;
      oldestGroupKey = sessionKey;
      oldestTabId = tid;
    }
  }
  if (!oldestTab) return null;

  await safePageClose(oldestTab.page);
  oldestGroup.delete(oldestTabId);
  dropEmptyTabGroup(session, oldestGroupKey, oldestGroup);
  const lock = tabLocks.get(oldestTabId);
  if (lock) { lock.drain(); tabLocks.delete(oldestTabId); }
  refreshTabLockQueueDepth();
  tabsRecycledTotal.inc();
  pluginEvents.emit('tab:recycled', { userId: userId || null, tabId: oldestTabId });
  log('info', 'tab recycled (limit reached)', { reqId, recycledTabId: oldestTabId, recycledFromGroup: oldestGroupKey });
  return { recycledTabId: oldestTabId, recycledFromGroup: oldestGroupKey };
}

async function destroySession(userId, { reason = 'destroy_session' } = {}) {
  const key = normalizeUserId(userId);
  const session = sessions.get(key);
  if (!session) return false;
  log('warn', 'destroying session', { userId: key, reason });
  sessions.delete(key);
  deleteUserNavHealth(key);
  await closeSession(key, session, { reason, clearDownloads: true, clearLocks: true });
  return true;
}

function findTab(session, tabId) {
  for (const [listItemId, group] of session.tabGroups) {
    if (group.has(tabId)) {
      const tabState = group.get(tabId);
      return { tabState, listItemId, group };
    }
  }
  return null;
}

// Return 404 or 410 depending on whether the browser restarted recently.
// 410 Gone tells clients the tab existed but the browser crashed — create a new one.
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// How long after a browser launch we treat an unknown-but-plausible tab ID as
// "lost in a restart" (→ 410 browser_restarted) instead of a plain 404.
// Must exceed the longest expected gap between the client's last successful
// call and its next call after a restart: the health probe probes at most 60s
// apart, closeBrowserFully + relaunch can take a few minutes on slow disks,
// and clients (agents) routinely pause for minutes between tool calls. 30
// minutes covers all of that without leaving stale tabs masquerading as
// "restarted" forever.
const BROWSER_RESTARTED_WINDOW_MS = 30 * 60_000;

function tabNotFoundResponse(res, tabId) {
  // Only return 410 for tabs that look like valid UUIDs (plausibly created by this server),
  // belonged to this machine, and were lost in a recent browser restart.
  // Random/invalid strings like 'non-existent-tab' always get 404.
  // Tab IDs may be Fly-prefixed: "{machineId}_{uuid}" — extract UUID portion for validation.
  const uuidPart = tabId && tabId.includes('_') && !tabId.slice(0, tabId.indexOf('_')).includes('-')
    ? tabId.slice(tabId.indexOf('_') + 1)
    : tabId;
  if (_lastBrowserRestartAt && (Date.now() - _lastBrowserRestartAt < BROWSER_RESTARTED_WINDOW_MS) && UUID_RE.test(uuidPart) && fly.isLocalTab(tabId)) {
    return res.status(410).json({
      error: 'Tab no longer exists (browser was restarted). Create a new tab.',
      code: 'browser_restarted',
    });
  }
  return res.status(404).json({ error: 'Tab not found' });
}

// Deregister a tab whose page closed itself (e.g. an OAuth popup calling
// window.close()). Without this, a self-closed popup stays in tabGroups and
// GET /tabs keeps returning its tabId, and a later op on it raises the generic
// "Target page, context or browser has been closed" error that handleRouteError
// used to misread as a dead BrowserContext.
//
// We locate the tab by tabState identity rather than a captured tabId/userId so
// a single chokepoint in createTabState covers every registration path (initial
// create, proxy retry, dead-page replacement, google rotate, popups). The
// `ts.page !== page` guard is the important part: the dead-page recovery path
// swaps a live replacement page into the same tabId under a NEW tabState, so a
// late close event from the old page must not wipe the replacement tab.
function deregisterClosedTab(tabState, page) {
  for (const [userId, session] of sessions) {
    if (session._closing) continue;
    for (const [listItemId, group] of session.tabGroups) {
      for (const [tabId, entry] of group) {
        if (entry !== tabState) continue;
        if (entry.page !== page) return; // replaced by a live page under same id
        group.delete(tabId);
        dropEmptyTabGroup(session, listItemId, group);
        const lock = tabLocks.get(tabId);
        if (lock) { lock.drain(); tabLocks.delete(tabId); refreshTabLockQueueDepth(); }
        refreshActiveTabsGauge();
        tabsDestroyedTotal.labels('page_self_closed').inc();
        pluginEvents.emit('tab:destroyed', { userId, tabId, reason: 'page_self_closed' });
        log('info', 'tab deregistered on page self-close', { userId, tabId });
        return;
      }
    }
  }
}

function createTabState(page) {
  const healthTracker = createTabHealthTracker(page);
  const tabState = {
    page,
    refs: new Map(),
    visitedUrls: new Set(),
    downloads: [],
    downloadEventSequence: 0,
    toolCalls: 0,
    consecutiveTimeouts: 0,
    consecutiveFailures: 0,
    failureJournal: [],
    healthTracker,
    lastSnapshot: null,
    lastStructure: null,
    lastRequestedUrl: null,
    lastNavigationHttpStatus: null,
    googleRetryCount: 0,
    navigateAbort: null,
    pressureObservedAt: Date.now(),
    pressureObservedToolCalls: 0,
    crashed: false,
    lastMainFrameResponse: null,
  };
  page?.on?.('crash', () => { tabState.crashed = true; });
  // A page that closes itself (popup window.close(), site-initiated close)
  // deregisters its own tab so GET /tabs stops advertising a dead tabId.
  page?.on?.('close', () => { deregisterClosedTab(tabState, page); });
  attachNavigationResponseTracker(tabState);
  return tabState;
}

/**
 * Best-effort: measure a popup's current size and, if it came up implausibly
 * small in headed mode, nudge it to a usable size so Google popup OAuth works.
 *
 * Stealth note: main browser contexts stay viewport:null (an anti-detection
 * choice -- a fixed round viewport is a fingerprint tell). This only touches
 * popups that are both headed AND measurably too small; usable-size popups are
 * left on their natural size. Fully wrapped so any failure is swallowed and
 * never disrupts popup registration or the parent flow.
 */
async function maybeResizeSmallPopup(popupPage) {
  try {
    // With viewport:null, viewportSize() may return the real window size or
    // null. Fall back to the in-page innerWidth/innerHeight when it's null.
    let size = null;
    try { size = popupPage.viewportSize(); } catch { size = null; }
    if (!size || !Number.isFinite(size.width) || !Number.isFinite(size.height)) {
      try {
        size = await popupPage.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
      } catch { size = null; }
    }
    const width = size && Number.isFinite(size.width) ? size.width : NaN;
    const height = size && Number.isFinite(size.height) ? size.height : NaN;
    if (!shouldResizePopup({ headed: browserLaunchedHeaded, shimInstalled: viewportShimInstalled, width, height })) {
      return;
    }
    log('info', 'nudging implausibly-small popup to usable size', {
      fromWidth: width, fromHeight: height,
      toWidth: POPUP_RESIZE_TARGET.width, toHeight: POPUP_RESIZE_TARGET.height,
    });
    await popupPage.setViewportSize({ width: POPUP_RESIZE_TARGET.width, height: POPUP_RESIZE_TARGET.height });
  } catch (err) {
    // Never let a resize failure break popup tracking.
    log('debug', 'popup resize skipped (best-effort)', { error: err?.message });
  }
}

/**
 * Attach a popup handler to a managed page so that popups (target=_blank,
 * window.open) become tracked tabs rather than orphaned pages. (JO-2456)
 *
 * The handler registers the popup in the same session's '__popups__' tab group
 * and recursively attaches itself to the new page.
 */
function attachPopupHandler(page, userId, sessionKey) {
  page.on('popup', (popupPage) => {
    const key = normalizeUserId(userId);
    const currentSession = sessions.get(key);
    if (!currentSession || currentSession._closing) return;

    const popupTabId = fly.makeTabId();
    const popupTabState = createTabState(popupPage);
    attachDownloadListener(popupTabState, popupTabId, log, pluginEvents, key);
    const popupGroup = getTabGroup(currentSession, sessionKey || '__popups__');
    popupGroup.set(popupTabId, popupTabState);
    currentSession.lastAccess = Date.now();
    refreshActiveTabsGauge();
    log('info', 'popup registered as managed tab', { userId: key, tabId: popupTabId, url: safePageUrl(popupPage) });
    pluginEvents.emit('tab:created', { userId: key, tabId: popupTabId, page: popupPage, url: safePageUrl(popupPage) });
    // Best-effort, post-registration: nudge an implausibly-small headed popup to
    // a usable size so Google ux_mode=popup OAuth is operable. Fire-and-forget so
    // it never delays tab readiness; failures are swallowed inside the helper.
    maybeResizeSmallPopup(popupPage);
    // Recursively handle popups from the popup
    attachPopupHandler(popupPage, userId, sessionKey);
  });
}

function pressureHash(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 12);
}

function pressureLockState(tabId) {
  const lock = tabLocks.get(tabId);
  return {
    active: Boolean(lock?.active),
    queued: Number(lock?.queue?.length || 0),
  };
}

async function chuskyPressureCleanup(options = {}) {
  const now = Date.now();
  const minIdleMs = Math.max(0, Number(options.minIdleMs ?? 10 * 60 * 1000));
  const maxTabsToClose = Math.max(0, Number(options.maxTabsToClose ?? 4));
  const minTabsPerSession = Math.max(0, Number(options.minTabsPerSession ?? 1));
  const dryRun = options.dryRun !== false;
  const closeEmptySessions = options.closeEmptySessions !== false;
  const before = { sessions: sessions.size, tabs: getTotalTabCount() };
  const sessionTabCounts = new Map();
  for (const [userId, session] of sessions) {
    let count = 0;
    for (const group of session.tabGroups.values()) count += group.size;
    sessionTabCounts.set(userId, count);
  }
  const preserved = {
    locked: 0,
    session_minimum: 0,
    first_observation: 0,
    recently_active: 0,
    below_min_idle: 0,
  };
  const candidates = [];

  for (const [userId, session] of sessions) {
    for (const [listItemId, group] of session.tabGroups) {
      for (const [tabId, tabState] of group) {
        const lockState = pressureLockState(tabId);
        if (lockState.active || lockState.queued > 0) {
          preserved.locked += 1;
          continue;
        }

        if ((sessionTabCounts.get(userId) || 0) <= minTabsPerSession) {
          preserved.session_minimum += 1;
          continue;
        }

        if (!Number.isFinite(tabState.pressureObservedAt)) {
          tabState.pressureObservedAt = now;
          tabState.pressureObservedToolCalls = tabState.toolCalls;
          preserved.first_observation += 1;
          continue;
        }

        if (tabState.pressureObservedToolCalls !== tabState.toolCalls) {
          tabState.pressureObservedAt = now;
          tabState.pressureObservedToolCalls = tabState.toolCalls;
          preserved.recently_active += 1;
          continue;
        }

        const idleMs = now - tabState.pressureObservedAt;
        if (idleMs < minIdleMs) {
          preserved.below_min_idle += 1;
          continue;
        }

        candidates.push({
          userId,
          session,
          listItemId,
          group,
          tabId,
          tabState,
          idleMs,
          toolCalls: tabState.toolCalls,
        });
      }
    }
  }

  candidates.sort((a, b) => (b.idleMs - a.idleMs) || (a.toolCalls - b.toolCalls));
  const selected = candidates.slice(0, maxTabsToClose);
  const selectedSummary = selected.map((item) => ({
    session: pressureHash(item.userId),
    tab: pressureHash(item.tabId),
    group: pressureHash(item.listItemId),
    idleMs: item.idleMs,
    toolCalls: item.toolCalls,
  }));
  const closed = [];

  if (!dryRun) {
    for (const item of selected) {
      if (!item.group.has(item.tabId)) continue;
      if ((sessionTabCounts.get(item.userId) || 0) <= minTabsPerSession) continue;
      const lockState = pressureLockState(item.tabId);
      if (lockState.active || lockState.queued > 0) continue;
      if (item.tabState.navigateAbort) item.tabState.navigateAbort.abort();
      await clearTabDownloads(item.tabState).catch(() => {});
      await safePageClose(item.tabState.page);
      item.group.delete(item.tabId);
      sessionTabCounts.set(item.userId, Math.max(0, (sessionTabCounts.get(item.userId) || 0) - 1));
      const lock = tabLocks.get(item.tabId);
      if (lock) {
        lock.drain();
        tabLocks.delete(item.tabId);
      }
      tabsReapedTotal.inc();
      pluginEvents.emit('tab:reaped', { userId: item.userId, tabId: item.tabId, listItemId: item.listItemId, reason: 'pressure_cleanup', idleMs: item.idleMs });
      log('info', 'tab reaped (pressure cleanup)', { userId: item.userId, tabId: item.tabId, listItemId: item.listItemId, idleMs: item.idleMs, toolCalls: item.toolCalls });
      closed.push({ session: pressureHash(item.userId), tab: pressureHash(item.tabId), group: pressureHash(item.listItemId), idleMs: item.idleMs, toolCalls: item.toolCalls });
    }

    for (const [userId, session] of Array.from(sessions.entries())) {
      for (const [listItemId, group] of Array.from(session.tabGroups.entries())) {
        if (group.size === 0) session.tabGroups.delete(listItemId);
      }
      if (closeEmptySessions && session.tabGroups.size === 0 && !hasActivePageLeases(session)) {
        session._closing = true;
        await closeSession(userId, session, { reason: 'pressure_cleanup_empty_session', clearDownloads: true, clearLocks: true });
        sessionsExpiredTotal.inc();
        log('info', 'session closed (pressure cleanup empty)', { userId });
      }
    }

    refreshTabLockQueueDepth();
    refreshActiveTabsGauge();
    if (sessions.size === 0) scheduleBrowserIdleShutdown();
  }

  return {
    ok: true,
    dryRun,
    minIdleMs,
    maxTabsToClose,
    minTabsPerSession,
    before,
    candidates: candidates.length,
    selected: selectedSummary,
    closed,
    preserved,
    after: { sessions: sessions.size, tabs: getTotalTabCount() },
  };
}

async function isGoogleUnavailable(page) {
  if (!page || page.isClosed()) return false;
  const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 600) || '').catch(() => '');
  return /Unable to connect|502 Bad Gateway or Proxy Error|Camoufox can't establish a connection/.test(bodyText);
}

async function isFallbackSearchBlocked(page, engine) {
  if (!page || page.isClosed()) return true;
  const url = page.url();
  const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 1000) || '').catch(() => '');
  if (/Unable to connect|502 Bad Gateway or Proxy Error|Camoufox can't establish a connection/i.test(bodyText)) return true;
  if (engine === 'duckduckgo') {
    return !/duckduckgo\.com/i.test(url) || /captcha|verify you are human|unusual traffic/i.test(bodyText);
  }
  if (engine === 'bing') {
    return !/bing\.com/i.test(url) || /captcha|verify you are human|unusual traffic/i.test(bodyText);
  }
  return true;
}

async function rotateGoogleTab(userId, sessionKey, tabId, previousTabState, reason, reqId) {
  if (!previousTabState?.lastRequestedUrl || !isGoogleSearchUrl(previousTabState.lastRequestedUrl)) return null;
  if ((previousTabState.googleRetryCount || 0) >= 3) return null;

  browserRestartsTotal.labels(reason).inc(); // track rotation events (not a full restart)

  // Rotate at context level -- create a fresh context with a new proxy session
  // instead of restarting the entire browser (which kills ALL sessions/tabs).
  const key = normalizeUserId(userId);
  const oldSession = sessions.get(key);
  if (oldSession) {
    await closeSession(key, oldSession, { reason: 'google_rotate_context', clearDownloads: true, clearLocks: true });
  }
  const session = await getSession(userId);
  const group = getTabGroup(session, sessionKey);
  const { page, lease } = await createLeasedPage(session);
  const tabState = createTabState(page);
  tabState.googleRetryCount = (previousTabState.googleRetryCount || 0) + 1;
  tabState.lastRequestedUrl = previousTabState.lastRequestedUrl;
  attachDownloadListener(tabState, tabId, log, pluginEvents, userId);
  group.set(tabId, tabState);
  releasePageLease(session, lease);
  attachPopupHandler(page, userId, sessionKey);
  refreshActiveTabsGauge();

  log('warn', 'replaying google search on fresh context (per-context proxy rotation)', {
    reqId,
    tabId,
    retryCount: tabState.googleRetryCount,
    url: tabState.lastRequestedUrl,
    proxySession: session.proxySessionId || null,
  });

  await withPageLoadDuration('navigate', () => navigatePage(page, 'https://www.google.com/', { timeout: NAVIGATE_TIMEOUT_MS }));
  tabState.visitedUrls.add('https://www.google.com/');
  await page.waitForTimeout(1200);
  await withPageLoadDuration('navigate', () => navigatePage(page, tabState.lastRequestedUrl, { timeout: NAVIGATE_TIMEOUT_MS }));
  tabState.visitedUrls.add(tabState.lastRequestedUrl);
  return { session, tabState };
}

function refreshActiveTabsGauge() {
  activeTabsGauge.set(getTotalTabCount());
}

function refreshTabLockQueueDepth() {
  let queued = 0;
  for (const lock of tabLocks.values()) {
    if (lock?.queue) queued += lock.queue.length;
  }
  tabLockQueueDepth.set(queued);
}

async function withPageLoadDuration(action, fn) {
  const end = pageLoadDuration.startTimer();
  try {
    return await fn();
  } finally {
    end();
  }
}

// Firefox rejects a goto whose response is a file, though the download listener still saves it.
const DOWNLOAD_STARTED = Object.freeze({ downloadStarted: true, status: () => null, headers: () => ({}) });

function isDownloadStartingError(err) {
  return /\bDownload is starting\b/.test(String(err?.message || ''));
}

async function navigatePage(page, url, { timeout = 30000 } = {}) {
  let response;
  try {
    response = await page.goto(url, { waitUntil: 'commit', timeout });
  } catch (err) {
    if (isDownloadStartingError(err)) return DOWNLOAD_STARTED;
    throw err;
  }
  if (response === DOWNLOAD_STARTED) return response;
  const contentType = response?.headers()?.['content-type']?.toLowerCase() || '';
  if (!contentType.startsWith('image/')) {
    await page.waitForLoadState('domcontentloaded', { timeout });
  }
  return response;
}



async function waitForPageReady(page, options = {}) {
  const {
    timeout = 10000,
    waitForNetwork = true,
    waitForHydration = true,
    settleMs = 200,
    hydrationPollMs = 250,
    hydrationTimeoutMs = Math.min(timeout, 10000),
    dismissConsent = false,
  } = options;
  
  try {
    await page.waitForLoadState('domcontentloaded', { timeout });
    
    if (waitForNetwork) {
      await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {
        log('warn', 'networkidle timeout, continuing');
      });
    }
    
    if (waitForHydration) {
      const maxIterations = Math.max(1, Math.floor(hydrationTimeoutMs / hydrationPollMs));
      await page.evaluate(async ({ maxIterations, hydrationPollMs }) => {
        for (let i = 0; i < maxIterations; i++) {
          const entries = performance.getEntriesByType('resource');
          const recentEntries = entries.slice(-5);
          const netQuiet = recentEntries.every(e => (performance.now() - e.responseEnd) > 400);
          
          if (document.readyState === 'complete' && netQuiet) {
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            break;
          }
          await new Promise(r => setTimeout(r, hydrationPollMs));
        }
      }, { maxIterations, hydrationPollMs }).catch(() => {
        log('warn', 'hydration wait failed, continuing');
      });
    }
    
    if (settleMs > 0) {
      await page.waitForTimeout(settleMs);
    }
    
    if (dismissConsent) {
      await dismissConsentDialogs(page);
    }
    
    return true;
  } catch (err) {
    log('warn', 'page ready failed', { error: err.message });
    return false;
  }
}

async function dismissConsentDialogs(page) {
  // Restrict this opt-in behavior to consent-manager controls. Broad dialog,
  // modal, and aria-label selectors can close application UI unrelated to consent.
  const dismissSelectors = [
    '#onetrust-banner-sdk #onetrust-accept-btn-handler',
    '#onetrust-banner-sdk #onetrust-reject-all-handler',
    '#onetrust-banner-sdk #onetrust-close-btn-container button',
    '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
    '#CybotCookiebotDialogBodyButtonDecline',
    '#qc-cmp2-ui button[mode="primary"]',
  ];
  
  for (const selector of dismissSelectors) {
    try {
      const button = page.locator(selector).first();
      if (await button.isVisible({ timeout: 100 })) {
        await button.click({ timeout: 1000 }).catch(() => {});
        log('info', 'dismissed consent dialog', { selector });
        await page.waitForTimeout(300); // Brief pause after dismiss
        break; // Only dismiss one dialog per page load
      }
    } catch (e) {
      // Selector not found or not clickable, continue
    }
  }
}

// --- Google SERP detection ---
function isGoogleSerp(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('google.') && parsed.pathname === '/search';
  } catch {
    return false;
  }
}

function isGoogleSearchUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.hostname.includes('google.') && parsed.pathname === '/search';
  } catch {
    return false;
  }
}

async function isGoogleSearchBlocked(page) {
  if (!page || page.isClosed()) return false;

  const url = page.url();
  if (url.includes('google.com/sorry/')) return true;

  const bodyText = await page.evaluate(() => document.body?.innerText?.slice(0, 600) || '').catch(() => '');
  return /Our systems have detected unusual traffic|About this page|If you're having trouble accessing Google Search|SG_REL/.test(bodyText);
}

// --- Google SERP: combined extraction (refs + snapshot in one DOM pass) ---
// Returns { refs: Map, snapshot: string }
async function extractGoogleSerp(page) {
  const refs = new Map();
  if (!page || page.isClosed()) return { refs, snapshot: '' };
  
  const start = Date.now();
  
  const alreadyRendered = await page.evaluate(() => !!document.querySelector('#rso h3, #search h3, #rso [data-snhf]')).catch(() => false);
  if (!alreadyRendered) {
    try {
      await page.waitForSelector('#rso h3, #search h3, #rso [data-snhf]', { timeout: 5000 });
    } catch {
      try {
        await page.waitForSelector('#rso a[href]:not([href^="/search"]), #search a[href]:not([href^="/search"])', { timeout: 2000 });
      } catch {}
    }
  }
  
  // Source, not a function: page.evaluate cannot take the lib helpers as arguments.
  const extracted = await page.evaluate(`(${(serpResultBlock, serpSnippet) => {
    const snapshot = [];
    const elements = [];
    let refCounter = 1;
    
    function addRef(role, name) {
      const id = 'e' + refCounter++;
      elements.push({ id, role, name });
      return id;
    }
    
    snapshot.push('- heading "' + document.title.replace(/"/g, '\\"') + '"');
    
    const searchInput = document.querySelector('input[name="q"], textarea[name="q"]');
    if (searchInput) {
      const name = 'Search';
      const refId = addRef('searchbox', name);
      snapshot.push('- searchbox "' + name + '" [' + refId + ']: ' + (searchInput.value || ''));
    }
    
    const navContainer = document.querySelector('div[role="navigation"], div[role="list"]');
    if (navContainer) {
      const navLinks = navContainer.querySelectorAll('a');
      if (navLinks.length > 0) {
        snapshot.push('- navigation:');
        navLinks.forEach(a => {
          const text = (a.textContent || '').trim();
          if (!text || text.length < 1) return;
          if (/^\d+$/.test(text) && parseInt(text) < 50) return;
          const refId = addRef('link', text);
          snapshot.push('  - link "' + text + '" [' + refId + ']');
        });
      }
    }
    
    const resultContainer = document.querySelector('#rso') || document.querySelector('#search');
    if (resultContainer) {
      const seenResultUrls = new Set();
      const resultHeadings = resultContainer.querySelectorAll('h3');
      for (const h3 of resultHeadings) {
        const mainLink = h3.closest('a[href]');
        if (!mainLink || !mainLink.href || seenResultUrls.has(mainLink.href)) continue;
        if (mainLink.href.includes('google.com/search')) continue;
        seenResultUrls.add(mainLink.href);

        // Google's organic cards are nested several wrappers below #rso. Walk up
        // to the result card instead of assuming direct children.
        const block = serpResultBlock(h3, mainLink, resultContainer);
        const title = h3.textContent.trim().replace(/"/g, '\\"');
        if (!title) continue;
        const href = mainLink.href;
        const cite = block.querySelector('cite');
        const displayUrl = cite ? cite.textContent.trim() : '';

        const snippet = serpSnippet(block, h3);

        const refId = addRef('link', title);
        snapshot.push('- link "' + title + '" [' + refId + ']:');
        snapshot.push('  - /url: ' + href);
        if (displayUrl) snapshot.push('  - cite: ' + displayUrl);
        if (snippet) snapshot.push('  - text: ' + snippet);
      }
    }
    
    const paaItems = document.querySelectorAll('[jsname="Cpkphb"], div.related-question-pair');
    if (paaItems.length > 0) {
      snapshot.push('- heading "People also ask"');
      paaItems.forEach(q => {
        const text = (q.textContent || '').trim().replace(/"/g, '\\"').slice(0, 150);
        if (text) {
          const refId = addRef('button', text);
          snapshot.push('  - button "' + text + '" [' + refId + ']');
        }
      });
    }
    
    const nextLink = document.querySelector('#botstuff a[aria-label="Next page"], td.d6cvqb a, a#pnnext');
    if (nextLink) {
      const refId = addRef('link', 'Next');
      snapshot.push('- navigation "pagination":');
      snapshot.push('  - link "Next" [' + refId + ']');
    }
    
    return { snapshot: snapshot.join('\n'), elements };
  }})(${serpResultBlock}, ${serpSnippet})`);
  
  const seenCounts = new Map();
  for (const el of extracted.elements) {
    const key = `${el.role}:${el.name}`;
    const nth = seenCounts.get(key) || 0;
    seenCounts.set(key, nth + 1);
    refs.set(el.id, { role: el.role, name: el.name, nth });
  }
  
  log('info', 'extractGoogleSerp', { elapsed: Date.now() - start, refs: refs.size });
  return { refs, snapshot: extracted.snapshot };
}

const REFRESH_READY_TIMEOUT_MS = 2500;

async function buildRefs(page) {
  const refs = new Map();
  
  if (!page || page.isClosed()) {
    log('warn', 'buildRefs: page closed or invalid');
    return refs;
  }
  
  // Google SERP fast path -- skip ariaSnapshot entirely
  const url = page.url();
  if (isGoogleSerp(url)) {
    const { refs: googleRefs } = await extractGoogleSerp(page);
    return googleRefs;
  }
  
  const start = Date.now();
  
  // Hard total timeout on the entire buildRefs operation
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error('buildRefs_timeout')), BUILDREFS_TIMEOUT_MS);
  });
  
  try {
    const result = await Promise.race([
      _buildRefsInner(page, refs, start),
      timeoutPromise
    ]);
    clearTimeout(timerId);
    return result;
  } catch (err) {
    clearTimeout(timerId);
    if (err.message === 'buildRefs_timeout') {
      log('warn', 'buildRefs: total timeout exceeded', { elapsed: Date.now() - start });
      return refs;
    }
    throw err;
  }
}

async function _buildRefsInner(page, refs, start) {
  await waitForPageReady(page, {
    timeout: REFRESH_READY_TIMEOUT_MS,
    waitForNetwork: false,
    waitForHydration: false,
    settleMs: 100,
  });
  
  // Budget remaining time for ariaSnapshot
  const elapsed = Date.now() - start;
  const remaining = BUILDREFS_TIMEOUT_MS - elapsed;
  if (remaining < 2000) {
    log('warn', 'buildRefs: insufficient time for ariaSnapshot', { elapsed });
    return refs;
  }
  
  let ariaYaml;
  try {
    ariaYaml = await page.locator('body').ariaSnapshot({ timeout: Math.min(remaining - 1000, 5000) });
  } catch (err) {
    log('warn', 'ariaSnapshot failed, retrying');
    const retryBudget = BUILDREFS_TIMEOUT_MS - (Date.now() - start);
    if (retryBudget < 2000) return refs;
    try {
      ariaYaml = await page.locator('body').ariaSnapshot({ timeout: Math.min(retryBudget - 500, 5000) });
    } catch (retryErr) {
      log('warn', 'ariaSnapshot retry failed, returning empty refs', { error: retryErr.message });
      return refs;
    }
  }
  
  if (!ariaYaml) {
    log('warn', 'buildRefs: no aria snapshot');
    return refs;
  }
  
  const lines = ariaYaml.split('\n');
  let refCounter = 1;
  
  // Track occurrences of each role+name combo for nth disambiguation
  const seenCounts = new Map(); // "role:name" -> count
  
  for (const line of lines) {
    if (refCounter > MAX_SNAPSHOT_NODES) break;
    
    const match = line.match(/^\s*-\s+(\w+)(?:\s+"([^"]*)")?/);
    if (match) {
      const [, role, name] = match;
      const normalizedRole = role.toLowerCase();
      
      if (name && SKIP_PATTERNS.some(p => p.test(name))) continue;
      
      if (INTERACTIVE_ROLES.includes(normalizedRole)) {
        const normalizedName = name || '';
        const key = `${normalizedRole}:${normalizedName}`;
        
        // Get current count and increment
        const nth = seenCounts.get(key) || 0;
        seenCounts.set(key, nth + 1);
        
        const refId = `e${refCounter++}`;
        refs.set(refId, { role: normalizedRole, name: normalizedName, nth });
      }
    }
  }
  
  // --- IFRAME SUPPORT ---
  // Process child frames to capture elements inside iframes (e.g., Stripe payment fields)
  const iframeRemaining = BUILDREFS_TIMEOUT_MS - (Date.now() - start);
  if (iframeRemaining > 2000 && refCounter <= MAX_SNAPSHOT_NODES) {
    const childFrames = page.frames().filter(f => f !== page.mainFrame());
    let iframesProcessed = 0;
    
    for (const frame of childFrames) {
      if (iframesProcessed >= MAX_IFRAMES_TO_PROCESS) break;
      if (refCounter > MAX_SNAPSHOT_NODES) break;
      
      const frameUrl = frame.url();
      const frameName = frame.name();
      
      // Skip tracking/analytics iframes
      if (IFRAME_SKIP_PATTERNS.some(p => p.test(frameUrl) || p.test(frameName))) continue;
      // Skip about:blank and empty frames
      if (!frameUrl || frameUrl === 'about:blank' || frameUrl === 'about:srcdoc') continue;
      
      try {
        const frameYaml = await frame.locator('body').ariaSnapshot({ timeout: IFRAME_SNAPSHOT_TIMEOUT_MS });
        if (!frameYaml || frameYaml.trim().length < 10) continue;
        
        // Check if frame has any interactive elements
        const hasInteractive = INTERACTIVE_ROLES.some(role => {
          const regex = new RegExp(`^\\s*-\\s+${role}`, 'im');
          return regex.test(frameYaml);
        });
        if (!hasInteractive) continue;
        
        iframesProcessed++;
        // Use a separate seenCounts for each iframe (nth is per-frame for locator resolution)
        const frameSeenCounts = new Map();
        
        const frameLines = frameYaml.split('\n');
        for (const line of frameLines) {
          if (refCounter > MAX_SNAPSHOT_NODES) break;
          
          const match = line.match(/^\s*-\s+(\w+)(?:\s+"([^"]*)")?/);
          if (match) {
            const [, role, name] = match;
            const normalizedRole = role.toLowerCase();
            if (name && SKIP_PATTERNS.some(p => p.test(name))) continue;
            
            if (INTERACTIVE_ROLES.includes(normalizedRole)) {
              const normalizedName = name || '';
              const key = `${normalizedRole}:${normalizedName}`;
              const nth = frameSeenCounts.get(key) || 0;
              frameSeenCounts.set(key, nth + 1);
              
              const refId = `e${refCounter++}`;
              refs.set(refId, { role: normalizedRole, name: normalizedName, nth, frameName: frameName || null, frameUrl });
            }
          }
        }
        
        log('debug', 'buildRefs: processed iframe', { frameName, frameUrl: frameUrl.slice(0, 80), refs: refCounter - 1 });
      } catch (err) {
        // Frame might have navigated away or be inaccessible — skip silently
        log('debug', 'buildRefs: iframe snapshot failed', { frameName, error: err.message?.slice(0, 80) });
      }
    }
    
    if (iframesProcessed > 0) {
      log('info', 'buildRefs: processed iframes', { count: iframesProcessed, totalRefs: refCounter - 1 });
    }
  }
  
  return refs;
}

async function getAriaSnapshot(page) {
  if (!page || page.isClosed()) {
    return null;
  }
  await waitForPageReady(page, {
    timeout: REFRESH_READY_TIMEOUT_MS,
    waitForNetwork: false,
    waitForHydration: false,
    settleMs: 100,
  });
  let mainYaml;
  try {
    mainYaml = await page.locator('body').ariaSnapshot({ timeout: 5000 });
  } catch (err) {
    log('warn', 'getAriaSnapshot failed', { error: err.message });
    return null;
  }
  
  if (!mainYaml) return null;
  
  // --- IFRAME SUPPORT ---
  // Append accessible iframe content to the snapshot YAML
  const childFrames = page.frames().filter(f => f !== page.mainFrame());
  const iframeYamls = [];
  let iframesProcessed = 0;
  
  for (const frame of childFrames) {
    if (iframesProcessed >= MAX_IFRAMES_TO_PROCESS) break;
    
    const frameUrl = frame.url();
    const frameName = frame.name();
    
    // Skip tracking/analytics iframes
    if (IFRAME_SKIP_PATTERNS.some(p => p.test(frameUrl) || p.test(frameName))) continue;
    if (!frameUrl || frameUrl === 'about:blank' || frameUrl === 'about:srcdoc') continue;
    
    try {
      const frameYaml = await frame.locator('body').ariaSnapshot({ timeout: IFRAME_SNAPSHOT_TIMEOUT_MS });
      if (!frameYaml || frameYaml.trim().length < 10) continue;
      
      // Only include frames with interactive elements
      const hasInteractive = INTERACTIVE_ROLES.some(role => {
        const regex = new RegExp(`^\\s*-\\s+${role}`, 'im');
        return regex.test(frameYaml);
      });
      if (!hasInteractive) continue;
      
      iframesProcessed++;
      // Derive a human-readable label from frame name or URL
      let label = frameName || '';
      if (!label) {
        try { label = new URL(frameUrl).hostname; } catch { label = 'iframe'; }
      }
      // Clean up Shopify-style frame names for readability
      label = label.replace(/card-fields-/, '').replace(/-[a-z0-9]{10,}$/, '');
      
      iframeYamls.push(`- iframe "${label}":\n${frameYaml.split('\n').map(l => '  ' + l).join('\n')}`);
    } catch {
      // Frame inaccessible — skip
    }
  }
  
  if (iframeYamls.length > 0) {
    return mainYaml + '\n' + iframeYamls.join('\n');
  }
  return mainYaml;
}

// Precondition check for click-by-ref: rebuild refs, then confirm the target
// still matches the caller's expected role / accessible name before clicking.
// Returns null when the target still matches (proceed), or a structured
// mismatch result (with a fresh annotated snapshot) when it no longer does.
async function semanticTargetMismatchResult(tabState, ref, expectedRole, expectedAccessibleName) {
  const ariaYaml = await getAriaSnapshot(tabState.page);
  tabState.refs = await refreshTabRefs(tabState, { reason: 'semantic_precondition' });
  const current = tabState.refs.get(ref);
  const roleMatches = !expectedRole || current?.role === expectedRole;
  const nameMatches = expectedAccessibleName === undefined
    || normalizedAccessibleName(current?.name) === normalizedAccessibleName(expectedAccessibleName);
  if (roleMatches && nameMatches) return null;

  const snapshot = annotateAriaSnapshotRefs(ariaYaml, tabState.refs);
  tabState.lastSnapshot = snapshot;
  return {
    ok: false,
    code: 'semantic_target_mismatch',
    retryable: true,
    recovery: 'use_returned_snapshot',
    error: 'The referenced element no longer matches the requested role or accessible name. No click was performed; use the returned snapshot and a current ref.',
    ref,
    expected: {
      ...(expectedRole ? { role: expectedRole } : {}),
      ...(expectedAccessibleName !== undefined ? { accessibleName: expectedAccessibleName } : {}),
    },
    actual: current ? { role: current.role, accessibleName: current.name } : null,
    url: tabState.page.url(),
    snapshot,
    refsCount: tabState.refs.size,
  };
}

function refToLocator(page, ref, refs) {
  const info = refs.get(ref);
  if (!info) return null;
  
  const { role, name, nth, frameName, frameUrl } = info;
  
  // If ref belongs to an iframe, resolve via frame locator
  if (frameName || frameUrl) {
    let frame = null;
    if (frameName) {
      frame = page.frame({ name: frameName });
    }
    if (!frame && frameUrl) {
      // Try matching by URL (partial match for long URLs)
      frame = page.frames().find(f => f.url() === frameUrl || f.url().startsWith(frameUrl.slice(0, 80)));
    }
    if (frame) {
      let locator = frame.getByRole(role, { name, exact: true });
      locator = locator.nth(nth);
      return locator;
    }
    // Frame not found (navigated away?) — fall through to page-level resolution
    log('warn', 'refToLocator: frame not found for iframe ref', { ref, frameName, frameUrl: frameUrl?.slice(0, 60) });
  }
  
  let locator = page.getByRole(role, { name, exact: true });
  
  // Always use .nth() to disambiguate duplicate role+name combinations
  // This avoids "strict mode violation" when multiple elements match
  locator = locator.nth(nth);
  
  return locator;
}

/**
 * Resolve each ref to its bounding box on the page.
 * Returns an array of { refId, role, name, x, y, width, height } objects.
 * Skips refs whose elements are not currently visible.
 */
async function getRefAnnotations(page, refs) {
  const annotations = [];
  if (!page || page.isClosed() || !refs || refs.size === 0) return annotations;

  for (const [refId, info] of refs) {
    try {
      const locator = refToLocator(page, refId, refs);
      if (!locator) continue;
      // Explicit short timeout per ref: a bare boundingBox() inherits
      // Playwright's 30s default, which across many refs could blow the
      // request budget. Detached/invisible elements are skipped fast.
      const box = await locator.boundingBox({ timeout: 1000 });
      if (box && box.width > 0 && box.height > 0) {
        annotations.push({
          refId,
          role: info.role,
          name: info.name,
          x: Math.round(box.x),
          y: Math.round(box.y),
          width: Math.round(box.width),
          height: Math.round(box.height),
        });
      }
    } catch {
      // Element may have disappeared — skip silently
    }
  }
  return annotations;
}

function actionableName(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}

// Candidate discovery for the /actionables route. Returns visible link/button/
// combobox elements paired with their current refs. This is discovery
// metadata only -- the selected ref is re-resolved in the interaction route,
// so this single document pass cannot authorize a stale click.
async function actionablesForRefs(page, refs, { limit = 200 } = {}) {
  const actionableRoles = new Set(['link', 'button', 'combobox']);
  const refsByRoleAndName = new Map();
  for (const [ref, info] of refs) {
    if (info.frameName || info.frameUrl || !actionableRoles.has(info.role)) continue;
    const key = `${info.role}:${actionableName(info.name)}`;
    const matches = refsByRoleAndName.get(key) || [];
    matches.push({ ref, label: info.name });
    refsByRoleAndName.set(key, matches);
  }

  const elements = await page.locator('a, button, [role="link"], [role="button"], [role="combobox"]').evaluateAll((nodes) => nodes.map((element) => {
    const tag = element.tagName.toLowerCase();
    const explicitRole = element.getAttribute('role')?.toLowerCase();
    const role = explicitRole === 'link' || explicitRole === 'button' || explicitRole === 'combobox'
      ? explicitRole
      : tag === 'a' ? 'link' : tag === 'button' ? 'button' : '';
    if (!role) return null;

    const rect = element.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    const visible = rect.width > 0 && rect.height > 0
      && rect.bottom > 0 && rect.right > 0
      && rect.top < window.innerHeight && rect.left < window.innerWidth
      && style.visibility !== 'hidden' && style.display !== 'none';
    if (!visible) return null;

    const labelledBy = (element.getAttribute('aria-labelledby') || '').split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent || '')
      .join(' ');
    const label = element.getAttribute('aria-label')
      || labelledBy
      || element.innerText
      || element.getAttribute('title')
      || element.querySelector('img[alt]')?.getAttribute('alt')
      || element.textContent
      || '';
    const anchor = element instanceof HTMLAnchorElement ? element : null;
    return {
      role,
      label: label.replace(/\s+/g, ' ').trim(),
      tag,
      href: anchor?.href || '',
      disabled: element.matches(':disabled,[aria-disabled="true"]'),
      inForm: Boolean(element.closest('form')),
      download: Boolean(anchor?.hasAttribute('download')),
    };
  })).catch(() => []);

  const actionables = [];
  const matchedRefs = new Set();
  for (const element of elements) {
    if (!element || actionables.length >= limit) continue;
    const matches = refsByRoleAndName.get(`${element.role}:${actionableName(element.label)}`);
    if (!matches?.length) continue;
    // Consume in document order so repeated accessible names retain the
    // role/name/nth mapping used during live revalidation.
    const { ref, label } = matches.shift();
    matchedRefs.add(ref);
    actionables.push({ ref, label, role: element.role, tag: element.tag, href: element.href, disabled: element.disabled, inForm: element.inForm, download: element.download, visible: true });
  }

  // Some dynamic pages expose an AX link name that differs from its DOM text
  // (Google result cards are one example). Preserve the fast one-pass matching
  // above, but when it produced too few candidates, resolve only unmatched AX
  // refs individually. The same fallback runs again immediately before an
  // interaction, so this remains discovery metadata rather than authorization.
  if (actionables.length < 8) {
    for (const [ref, info] of refs) {
      if (actionables.length >= limit || matchedRefs.has(ref) || info.frameName || info.frameUrl || !actionableRoles.has(info.role)) continue;
      try {
        const metadata = await refToLocator(page, ref, refs).evaluate((element) => {
          const tag = element.tagName.toLowerCase();
          const rect = element.getBoundingClientRect();
          const style = window.getComputedStyle(element);
          if (!(rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 && rect.top < window.innerHeight && rect.left < window.innerWidth) || style.visibility === 'hidden' || style.display === 'none') return null;
          const anchor = element instanceof HTMLAnchorElement ? element : null;
          return { tag, href: anchor?.href || '', disabled: element.matches(':disabled,[aria-disabled="true"]'), inForm: Boolean(element.closest('form')), download: Boolean(anchor?.hasAttribute('download')) };
        }, undefined, { timeout: 1_000 });
        if (!metadata) continue;
        matchedRefs.add(ref);
        actionables.push({ ref, label: info.name, role: info.role, ...metadata, visible: true });
      } catch {
        // This specific ref disappeared or changed while the fallback ran.
      }
    }
  }
  return actionables;
}

// Text-input discovery for the /actionables route. Emits a stable per-element
// targetId (hash of a document-scoped opaque identity token) so a caller can
// tell whether an input field is the same element across snapshots, plus
// bounded visibility/sensitivity metadata. Main-document only.
async function inputsForRefs(page, refs, { limit = 100 } = {}) {
  const inputs = [];
  for (const [ref, info] of refs) {
    if (inputs.length >= limit) break;
    // Input metadata only covers the main document. Frame-local metadata must not leave the browser process.
    if (info.frameName || info.frameUrl || !['textbox', 'searchbox', 'combobox'].includes(info.role)) continue;
    const locator = refToLocator(page, ref, refs);
    try {
      const input = await locator.evaluate((element) => {
        const tag = element.tagName.toLowerCase();
        const nativeInput = element instanceof HTMLInputElement;
        const textarea = element instanceof HTMLTextAreaElement;
        const contentEditable = element.isContentEditable;
        const inputType = nativeInput ? element.type.toLowerCase()
          : textarea ? 'textarea'
            : contentEditable ? 'contenteditable'
              : null;
        if (!((nativeInput && ['text', 'search'].includes(inputType)) || textarea || contentEditable)) return null;

        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        const visible = rect.width > 0 && rect.height > 0
          && rect.bottom > 0 && rect.right > 0
          && rect.top < window.innerHeight && rect.left < window.innerWidth
          && style.visibility !== 'hidden' && style.display !== 'none';
        const enabled = !element.matches(':disabled,[aria-disabled="true"]');
        const readOnly = Boolean(element.readOnly || element.getAttribute('aria-readonly') === 'true');
        const form = element.closest('form');
        const sensitiveSignals = { credentials: false, payment: false, oneTimeCode: false };
        if (form) {
          for (const control of form.elements) {
            const type = (control.type || '').toLowerCase();
            const autocomplete = (control.autocomplete || '').toLowerCase();
            const hint = `${control.name || ''} ${control.id || ''} ${control.getAttribute('aria-label') || ''}`.toLowerCase();
            sensitiveSignals.credentials ||= type === 'password' || /(?:^|\s)(?:username|current-password|new-password)(?:\s|$)/.test(autocomplete) || /password|passcode|username|login/.test(hint);
            sensitiveSignals.payment ||= /(?:^|\s)(?:cc-|transaction-amount)(?:\s|$)/.test(autocomplete) || /card|credit|debit|cvv|cvc|iban/.test(hint);
            sensitiveSignals.oneTimeCode ||= /(?:^|\s)one-time-code(?:\s|$)/.test(autocomplete) || /\b(?:otp|one.?time|verification.?code)\b/.test(hint);
          }
        }
        // Keep a document-scoped opaque token for this exact Element object.
        // Accessibility names and DOM layout routinely change while a public
        // control remains the same element, so neither is an identity source.
        // A replacement node gets a new WeakMap entry; navigation creates a
        // new Document and therefore a new registry.
        const registryKey = Symbol.for('chuskybrowser.input-identity-v1');
        let registry = document[registryKey];
        if (!registry || !(registry.elements instanceof WeakMap) || !(registry.inputListeners instanceof WeakSet)) {
          const nonce = Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(36)).join('-');
          registry = {
            nonce,
            next: 0,
            elements: new WeakMap(),
            inputListeners: new WeakSet(),
            pendingInputToken: null,
          };
          Object.defineProperty(document, registryKey, { value: registry });
        }
        let identityToken = registry.elements.get(element);
        // Some SPA frameworks replace a focused editable element immediately
        // after its input event. Preserve its opaque control lineage only for
        // the newly focused replacement produced by that input event. This is
        // browser state, not a label-, selector-, or site-specific rule.
        if (!identityToken && registry.pendingInputToken && document.activeElement === element) {
          identityToken = registry.pendingInputToken;
          registry.pendingInputToken = null;
          registry.elements.set(element, identityToken);
        }
        if (!identityToken) {
          identityToken = `${registry.nonce}:${++registry.next}`;
          registry.elements.set(element, identityToken);
        } else if (registry.pendingInputToken === identityToken) {
          registry.pendingInputToken = null;
        }
        if (!registry.inputListeners.has(element)) {
          registry.inputListeners.add(element);
          element.addEventListener('input', () => {
            registry.pendingInputToken = registry.elements.get(element) || null;
          }, { once: true });
        }
        return {
          tag,
          identityToken,
          inputType,
          autocomplete: element.getAttribute('autocomplete') || null,
          state: { visible, enabled, readOnly, editable: visible && enabled && !readOnly },
          form: {
            present: Boolean(form),
            method: form ? form.method.toLowerCase() : null,
            target: form ? ((!form.target || form.target.toLowerCase() === '_self') ? 'self' : 'other') : null,
            sensitiveSignals,
          },
        };
      }, undefined, { timeout: 1_000 });
      if (input?.state.visible) {
        const { identityToken, ...metadata } = input;
        const targetId = crypto.createHash('sha256')
          .update(identityToken)
          .digest('base64url');
        inputs.push({ ref, targetId, label: info.name, role: info.role, ...metadata });
      }
    } catch {
      // The page can change between the AX snapshot and this bounded inspection.
    }
  }
  return inputs;
}

async function refreshTabRefs(tabState, options = {}) {
  const {
    reason = 'refresh',
    timeoutMs = null,
    preserveExistingOnEmpty = true,
  } = options;

  const beforeUrl = tabState.page?.url?.() || '';
  const existingRefs = tabState.refs instanceof Map ? tabState.refs : new Map();
  const refreshPromise = buildRefs(tabState.page);

  let refreshedRefs;
  if (timeoutMs) {
    const timeoutLabel = `${reason}_refs_timeout`;
    refreshedRefs = await Promise.race([
      refreshPromise,
      new Promise((_, reject) => setTimeout(() => reject(new Error(timeoutLabel)), timeoutMs)),
    ]);
  } else {
    refreshedRefs = await refreshPromise;
  }

  const afterUrl = tabState.page?.url?.() || beforeUrl;
  if (preserveExistingOnEmpty && refreshedRefs.size === 0 && existingRefs.size > 0 && beforeUrl === afterUrl) {
    log('warn', 'preserving previous refs after empty rebuild', {
      reason,
      url: afterUrl,
      previousRefs: existingRefs.size,
    });
    return existingRefs;
  }

  return refreshedRefs;
}


/**
 * @openapi
 * /health:
 *   get:
 *     tags: [System]
 *     summary: Health check
 *     description: Detailed health with tab/session counts and failure tracking.
 *     responses:
 *       200:
 *         description: Healthy.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 engine:
 *                   type: string
 *                 browserConnected:
 *                   type: boolean
 *                 browserRunning:
 *                   type: boolean
 *                 activeTabs:
 *                   type: integer
 *                 activeSessions:
 *                   type: integer
 *                 consecutiveFailures:
 *                   type: integer
 *       503:
 *         description: Unhealthy or recovering.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 recovering:
 *                   type: boolean
 */
app.get('/health', (req, res) => {
  if (healthState.isRecovering) {
    return res.status(503).json({ ok: false, engine: 'camoufox', recovering: true });
  }
  const running = browser !== null && (browser.isConnected?.() ?? false);
  const mem = process.memoryUsage();
  const rssMb = Math.round(mem.rss / 1048576);
  const heapUsedMb = Math.round(mem.heapUsed / 1048576);
  const nativeMemMb = rssMb - heapUsedMb;

  // Browser not running: distinguish intentional idle stop from unexpected death
  if (!running && _lastBrowserStopReason && !INTENTIONAL_STOP_REASONS.has(_lastBrowserStopReason)) {
    // Unexpected browser absence — schedule recovery and report unhealthy
    scheduleBrowserWarmRetry();
    return res.status(503).json({
      ok: false,
      engine: 'camoufox',
      browserRunning: false,
      reason: _lastBrowserStopReason,
      activeTabs: 0,
      activeSessions: sessions.size,
      memory: { rssMb, heapUsedMb, nativeMemMb },
      ...(FLY_MACHINE_ID ? { machineId: FLY_MACHINE_ID } : {}),
    });
  }

  res.json({ 
    ok: true, 
    engine: 'camoufox',
    browserConnected: running,
    browserRunning: running,
    activeTabs: getTotalTabCount(),
    activeSessions: sessions.size,
    consecutiveFailures: Array.from(userNavHealth.values())
      .reduce((sum, h) => sum + h.consecutiveNavFailures, 0),
    memory: { rssMb, heapUsedMb, nativeMemMb, cgroup: cgroupMemory() },
    ...(FLY_MACHINE_ID ? { machineId: FLY_MACHINE_ID } : {}),
  });
});

/**
 * @openapi
 * /metrics:
 *   get:
 *     tags: [System]
 *     summary: Prometheus metrics
 *     description: Returns Prometheus text exposition format. Requires PROMETHEUS_ENABLED=1.
 *     responses:
 *       200:
 *         description: Prometheus metrics.
 *         content:
 *           text/plain:
 *             schema:
 *               type: string
 *       404:
 *         description: Metrics disabled.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/metrics', authMiddleware(), async (_req, res) => {
  const reg = getRegister();
  if (!reg) {
    res.status(404).json({ error: 'Prometheus metrics disabled. Set PROMETHEUS_ENABLED=1 to enable.' });
    return;
  }
  res.set('Content-Type', reg.contentType);
  res.send(await reg.metrics());
});

/**
 * @openapi
 * /pressure/cleanup:
 *   post:
 *     tags: [System]
 *     summary: Proactive memory-pressure cleanup
 *     description: |
 *       Closes tabs observed idle across multiple checks while preserving tabs
 *       with active/queued operations. Never returns URLs, titles, cookies,
 *       page text, or user IDs. Defaults to dry-run mode.
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               dryRun:
 *                 type: boolean
 *                 default: true
 *                 description: When true, returns candidates without closing them.
 *               minIdleMs:
 *                 type: number
 *                 default: 600000
 *                 description: Minimum idle time (ms) before a tab is eligible.
 *               maxTabsToClose:
 *                 type: number
 *                 default: 4
 *                 description: Maximum tabs to close per invocation.
 *               minTabsPerSession:
 *                 type: number
 *                 default: 1
 *                 description: Preserve at least this many tabs per session.
 *               closeEmptySessions:
 *                 type: boolean
 *                 default: true
 *                 description: Close sessions left with zero tabs after cleanup.
 *     responses:
 *       200:
 *         description: Cleanup result with before/after counts and hashed metadata.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 dryRun:
 *                   type: boolean
 *                 before:
 *                   type: object
 *                   properties:
 *                     sessions:
 *                       type: integer
 *                     tabs:
 *                       type: integer
 *                 after:
 *                   type: object
 *                   properties:
 *                     sessions:
 *                       type: integer
 *                     tabs:
 *                       type: integer
 *                 candidates:
 *                   type: integer
 *                 closed:
 *                   type: array
 *                   items:
 *                     type: object
 *                 preserved:
 *                   type: object
 */
app.post('/pressure/cleanup', async (req, res) => {
  try {
    const result = await chuskyPressureCleanup(req.body || {});
    log('info', 'pressure cleanup', {
      dryRun: result.dryRun,
      beforeTabs: result.before.tabs,
      afterTabs: result.after.tabs,
      candidates: result.candidates,
      closed: result.closed.length,
      preserved: result.preserved,
    });
    res.json(result);
  } catch (err) {
    log('error', 'pressure cleanup failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Create new tab
/**
 * @openapi
 * /tabs:
 *   post:
 *     tags: [Tabs]
 *     summary: Create a new tab
 *     description: Creates a tab in the given session. Optionally navigates to an initial URL.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, sessionKey]
 *             properties:
 *               userId:
 *                 type: string
 *                 description: Session owner.
 *               sessionKey:
 *                 type: string
 *                 description: Tab group identifier.
 *               listItemId:
 *                 type: string
 *                 description: Legacy alias for sessionKey.
 *               url:
 *                 type: string
 *                 description: Optional initial URL.
 *               trace:
 *                 type: boolean
 *                 description: Enable Playwright tracing for this session (screenshots, DOM snapshots, network). Must be set on first tab creation; cannot be added to an existing session.
 *     responses:
 *       200:
 *         description: Tab created.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 tabId:
 *                   type: string
 *                 url:
 *                   type: string
 *                 httpStatus:
 *                   type: integer
 *                   nullable: true
 *                   description: HTTP status of the optional initial document navigation.
 *                 navigationOk:
 *                   type: boolean
 *                   description: False when the optional initial document navigation returned HTTP 400 or higher.
 *                 download:
 *                   type: boolean
 *                   description: Present and true when the URL was a file. The browser saved it (GET /tabs/{tabId}/downloads) and the page did not change.
 *       400:
 *         description: Missing required fields.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       429:
 *         description: Tab limit reached.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Cannot enable tracing on an existing session.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       503:
 *         description: >-
 *           The browser is still cold-starting (coalesced context build warming up)
 *           and the route deadline fired before it finished (code tab_create_warming).
 *           Retriable — honor the Retry-After header. Also returned for memory-cap and
 *           Fly admission bounces.
 *         headers:
 *           Retry-After:
 *             schema:
 *               type: integer
 *             description: Seconds to wait before retrying (present for the warming-up case).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       504:
 *         description: >-
 *           The browser is ready but the requested url did not load in time (code
 *           tab_create_timeout). No tab is kept. Retriable — honor the Retry-After
 *           header; raise NAVIGATE_TIMEOUT_MS for slow, heavy pages.
 *         headers:
 *           Retry-After:
 *             schema:
 *               type: integer
 *             description: Seconds to wait before retrying.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs', async (req, res) => {
  // The tab is registered before it navigates, and the route deadline can pass
  // while navigation is still in flight. An error response carries no tabId, so
  // the catch below attempts to discard any registered tab, and a registration
  // completed after abandonment attempts its own cleanup.
  let createdTabId = null;
  let abandoned = false;
  // What the route is waiting on: 'session' and 'page' mean the browser is not
  // ready yet (cold start, context build, page recovery); 'navigate' means the
  // browser is up and the requested page is slow to load.
  let phase = 'session';
  const discardCreatedTab = async () => {
    if (!createdTabId) return;
    const session = sessions.get(normalizeUserId(req.body.userId));
    if (session) await destroyTimedOutTab(session, createdTabId, 'tab_create_failed', req.body.userId);
    createdTabId = null;
  };
  try {
    const { userId, sessionKey, listItemId, url, trace } = req.body;
    // Accept both sessionKey (preferred) and listItemId (legacy) for backward compatibility
    const resolvedSessionKey = sessionKey || listItemId;
    if (!userId || !resolvedSessionKey) {
      return res.status(400).json({ error: 'userId and sessionKey required' });
    }

    // Session overflow redirect (Fly.io only) — if this machine is above its
    // fair share of sessions and the user doesn't already have one here,
    // bounce back through the Fly Proxy to land on a less-loaded machine.
    if (FLY_MACHINE_ID) {
      const PER_MACHINE_SESSION_CAP = Math.max(3, Math.ceil(MAX_SESSIONS / 3));
      const key = normalizeUserId(userId);
      const isReplayed = !!req.headers['fly-replay-src'];
      if (sessions.size >= PER_MACHINE_SESSION_CAP && !sessions.has(key) && !isReplayed) {
        log('info', 'session overflow redirect', {
          userId: key, sessions: sessions.size, cap: PER_MACHINE_SESSION_CAP,
        });
        res.set('fly-replay', `app=${CONFIG.flyAppName || 'chuskybrowser'}`);
        return res.status(307).send();
      }
    }

    // At the cap the new page times out and recovery destroys every tab of this userId; refuse first.
    const mem = cgroupMemory();
    if (mem?.atCap) return memoryCapResponse(res, mem);

    // Keep a handle on the build work so the deadline can be extended once (see
    // below) without starting a second, racing build.
    const tabCreateKey = normalizeUserId(userId);
    const tabCreateWork = (async () => {
      const existing = sessions.get(normalizeUserId(userId));
      if (trace && existing && !existing.tracePath) {
        throw Object.assign(
          new Error('trace must be set on session creation. DELETE /sessions/:userId first to restart with tracing.'),
          { statusCode: 409 },
        );
      }
      let session = await getSession(userId, { trace: !!trace });
      
      let totalTabs = 0;
      for (const group of session.tabGroups.values()) totalTabs += group.size;
      
      // Recycle oldest tab when limits are reached instead of rejecting
      if (totalTabs >= planLimits.limitsFor(normalizeUserId(userId)).maxTabsPerSession || getTotalTabCount() >= MAX_TABS_GLOBAL) {
        const recycled = await recycleOldestTab(session, req.reqId, userId, resolvedSessionKey);
        if (!recycled) {
          throw Object.assign(new Error('Maximum tabs per session reached'), { statusCode: 429 });
        }
      }
      
      phase = 'page';
      const createdPage = await createPageWithRecoveryForUser(userId, session, { trace: !!trace });
      session = createdPage.session;
      let page = createdPage.page;
      const lease = createdPage.lease;
      const group = getTabGroup(session, resolvedSessionKey);

      const tabId = fly.makeTabId();
      let tabState = createTabState(page);
      attachDownloadListener(tabState, tabId, log, pluginEvents, userId);
      group.set(tabId, tabState);
      createdTabId = tabId;
      releasePageLease(session, lease);
      attachPopupHandler(page, userId, resolvedSessionKey);
      refreshActiveTabsGauge();
      if (abandoned) {
        // The route deadline passed during session or page creation.
        await discardCreatedTab();
        throw new Error('tab create abandoned after the route deadline');
      }

      if (url) {
        const urlErr = validateUrl(url);
        if (urlErr) throw Object.assign(new Error(urlErr), { statusCode: 400 });
        tabState.lastRequestedUrl = url;
        phase = 'navigate';
        try {
          const navigationResponse = await withPageLoadDuration('open_url', () => navigatePage(page, url, { timeout: NAVIGATE_TIMEOUT_MS }));
          tabState.lastNavigationHttpStatus = typeof navigationResponse?.status === 'function' ? navigationResponse.status() : null;
          tabState.lastNavigationDownload = navigationResponse === DOWNLOAD_STARTED;
          recordNavSuccess(userId);
        } catch (navErr) {
          // A page closed by discardCreatedTab is not a navigation verdict.
          if (abandoned) throw navErr;
          if ((isProxyError(navErr) || isTimeoutError(navErr)) && proxyPool?.canRotateSessions) {
            log('warn', 'tab create navigate failed, retrying with fresh proxy', {
              reqId: req.reqId, tabId, error: navErr.message,
            });
            browserRestartsTotal.labels('proxy_retry').inc();
            const key = normalizeUserId(userId);
            const oldSession = sessions.get(key);
            if (oldSession) {
              await closeSession(key, oldSession, { reason: 'proxy_retry_rotate', clearDownloads: true, clearLocks: true });
            }
            session = await getSession(userId, { trace: !!trace });
            const retryGroup = getTabGroup(session, resolvedSessionKey);
            const { page: retryPage, lease: retryLease } = await createLeasedPage(session);
            tabState = createTabState(retryPage);
            page = retryPage;
            tabState.lastRequestedUrl = url;
            attachDownloadListener(tabState, tabId, log, pluginEvents, userId);
            retryGroup.set(tabId, tabState);
            createdTabId = tabId;
            releasePageLease(session, retryLease);
            attachPopupHandler(retryPage, userId, resolvedSessionKey);
            refreshActiveTabsGauge();
            if (abandoned) {
              await discardCreatedTab();
              throw new Error('tab create abandoned after the route deadline');
            }
            const navigationResponse = await withPageLoadDuration('open_url', () => navigatePage(retryPage, url, { timeout: NAVIGATE_TIMEOUT_MS }));
            tabState.lastNavigationHttpStatus = typeof navigationResponse?.status === 'function' ? navigationResponse.status() : null;
            tabState.lastNavigationDownload = navigationResponse === DOWNLOAD_STARTED;
            recordNavSuccess(userId);
          } else {
            if (recordNavFailure(userId)) {
              await recoverUserSession(userId, 'tab_create_nav_failure');
            }
            throw navErr;
          }
        }
        tabState.visitedUrls.add(url);
      }
      // The route deadline passed during navigation and the catch below has
      // begun discarding the tab, so do not announce it.
      if (abandoned) throw new Error('tab create abandoned after the route deadline');

      if (billingAccountId(userId)) openTabs.open(tabId, userId);
      pluginEvents.emit('tab:created', { userId, tabId, page, url: page.url() });
      log('info', 'tab created', { reqId: req.reqId, tabId, userId, sessionKey: resolvedSessionKey, url: page.url() });
      return {
        tabId,
        url: page.url(),
        httpStatus: tabState.lastNavigationHttpStatus,
        navigationOk: tabState.lastNavigationHttpStatus === null || tabState.lastNavigationHttpStatus < 400,
        ...(tabState.lastNavigationDownload ? { download: true } : {}),
      };
    })();

    let result;
    try {
      result = await withTimeout(tabCreateWork, tabCreateRequestTimeoutMs(), 'tab create');
    } catch (deadlineErr) {
      // PART B — bounded one-time deadline extension.
      // The base deadline fired. If a cold CONTEXT BUILD is genuinely still in
      // flight for this user (its entry is present in the sessionCreations
      // coalescing map), the slow part is a heavy storage-state restore that is
      // about to finish, not a stuck navigation. Give the SAME build one extra
      // bounded budget to land instead of forcing a blind client retry.
      //
      // Race-safety: sessionCreations is a plain Map mutated only inside
      // getSession()/coalesceInflight() on this single-threaded event loop. The
      // entry is set synchronously before the build's first await and deleted in
      // the factory's finally. Reading .has() here is an atomic snapshot between
      // awaits — no interleaving can tear it. We extend by awaiting the existing
      // tabCreateWork promise (never a new build), so coalescing is untouched and
      // we cannot double-build. We extend at most ONCE; if no build is in flight
      // (a genuinely stuck navigation), or the extended deadline is also
      // exceeded, the error propagates to the catch below: a slow navigation
      // becomes a retriable 504 (tab_create_timeout), anything earlier a
      // retriable 503 (tab_create_warming, Part A).
      if (isTabCreateDeadlineTimeout(deadlineErr) && sessionCreations.has(tabCreateKey)) {
        log('info', 'tab create deadline extended: cold build in flight', {
          reqId: req.reqId, userId: tabCreateKey, extensionMs: TAB_CREATE_BUILD_EXTENSION_MS,
        });
        result = await withTimeout(tabCreateWork, TAB_CREATE_BUILD_EXTENSION_MS, 'tab create');
      } else {
        throw deadlineErr;
      }
    }

    res.json(result);
  } catch (err) {
    log('error', 'tab create failed', { reqId: req.reqId, phase, error: err.message });
    abandoned = true;
    try {
      await discardCreatedTab();
    } catch (cleanupErr) {
      log('warn', 'tab create cleanup failed', { reqId: req.reqId, tabId: createdTabId, error: cleanupErr?.message ?? String(cleanupErr) });
    }
    // A responsive new-page timeout (#14668) must stay on this machine with its
    // live session and win over the near-cap bounce (#14624): do not remap it to
    // memory_cap_reached.
    const mem = isTimeoutError(err) && err.code !== 'new_page_timeout' ? cgroupMemory() : null;
    if (mem?.nearCap) return memoryCapResponse(res, mem);
    // The browser is up and the requested page did not load in time (the route
    // deadline or the navigation's own timeout): a slow site, not a cold start.
    if (phase === 'navigate' && isTimeoutError(err) && err.code !== 'new_page_timeout') {
      res.set('Retry-After', '5');
      return res.status(504).json({
        error: 'The page took too long to load, retry shortly',
        code: 'tab_create_timeout',
        retryable: true,
        recovery: 'retry',
      });
    }
    // PART A — the tab-create route deadline fired before the page was opened:
    // a cold start that is still warming up (and, per Part B, already got its one extension). The build is
    // coalesced and typically completes microseconds later, so a generic 500
    // would be a lie: the work is succeeding. Return a retriable 503 that clients
    // can detect by field, not prose. This sits AFTER the near-cap bounce so the
    // memory-cap path still wins, and only matches the outer 'tab create'
    // deadline timeout (never err.code === 'new_page_timeout'); the Fly 503
    // fly-replay path below is keyed on err.statusCode === 503, which this
    // timeout error does not carry, so that precedence is preserved too.
    if (isTabCreateDeadlineTimeout(err)) {
      res.set('Retry-After', '5');
      return res.status(503).json({
        error: 'Browser is warming up, retry shortly',
        code: 'tab_create_warming',
        retryable: true,
        recovery: 'retry',
      });
    }
    // SSL certificate errors on initial navigation — non-retriable
    const isSslError = err.message && (
      err.message.includes('SEC_ERROR') ||
      err.message.includes('SSL_ERROR') ||
      err.message.includes('MOZILLA_PKIX_ERROR')
    );
    if (isSslError) {
      return res.status(502).json({
        error: `SSL certificate error: ${err.message.split('\n')[0]}`,
        code: 'ssl_error',
        recoverable: false,
      });
    }
    // Memory pressure / max sessions → bounce through LB to another machine.
    // A responsive new-page timeout must stay on this machine with its live session.
    if (FLY_MACHINE_ID && err.statusCode === 503 && err.code !== 'new_page_timeout') {
      res.set('fly-replay', `app=${CONFIG.flyAppName || 'chuskybrowser'}`);
      return res.status(503).json({ error: safeError(err), code: err.code || 'admission_rejected' });
    }
    handleRouteError(err, req, res);
  }
});

// Navigate
/**
 * @openapi
 * /tabs/{tabId}/navigate:
 *   post:
 *     tags: [Navigation]
 *     summary: Navigate a tab to a URL or macro
 *     description: Navigate to a URL or expand a search macro. Auto-creates tab if not found.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               url:
 *                 type: string
 *               macro:
 *                 type: string
 *                 description: Search macro (e.g. @google_search).
 *               query:
 *                 type: string
 *                 description: Search query for macro.
 *               sessionKey:
 *                 type: string
 *               listItemId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Navigation result. Destination HTTP status is reported even when a rendered error page is available.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 tabId:
 *                   type: string
 *                 url:
 *                   type: string
 *                 httpStatus:
 *                   type: integer
 *                   nullable: true
 *                   description: HTTP status of the final document navigation when available.
 *                 navigationOk:
 *                   type: boolean
 *                   description: False when the final document returned an HTTP status of 400 or greater.
 *                 download:
 *                   type: boolean
 *                   description: Present and true when the URL was a file. The browser saved it (GET /tabs/{tabId}/downloads) and the page did not change.
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
app.post('/tabs/:tabId/navigate', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  
  try {
    const { userId, url, macro, query, sessionKey, listItemId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId required' });

    let session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, tabId);
    session.lastAccess = Date.now();

    const result = await withUserLimit(userId, () => withTimeout((async () => {
      await ensureBrowser();
      const resolvedSessionKey = sessionKey || listItemId || found.listItemId || 'default';
      let tabState = found.tabState;
      tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
      
      let targetUrl = url;
      if (macro && macro !== '__NO__' && macro !== 'none' && macro !== 'null') {
        targetUrl = expandMacro(macro, query) || url;
      }
      const searchFallbacks = getSearchFallbacks(macro, query);
      let searchFallback = null;
      let navigationHttpStatus = null;
      let navigationDownload = false;
      
      if (!targetUrl) throw new Error('url or macro required');
      
      const urlErr = validateUrl(targetUrl);
      if (urlErr) throw new Error(urlErr);
      
      return await withTabLock(tabId, async () => {
        const currentSessionKey = found?.listItemId || resolvedSessionKey;
        const isGoogleSearch = isGoogleSearchUrl(targetUrl);
        const isAmazonSearch = macro === '@amazon_search';

        const navigateAmazonSearch = async () => {
          const amazonHomeUrl = 'https://www.amazon.com/';
          tabState.lastRequestedUrl = targetUrl;
          const homeResponse = await withPageLoadDuration('navigate', () => tabState.page.goto(amazonHomeUrl, { waitUntil: 'domcontentloaded', timeout: NAVIGATE_TIMEOUT_MS }));
          if (homeResponse && homeResponse.status() >= 500) {
            tabState.lastSnapshot = null;
            throw Object.assign(
              new Error(`Destination server returned HTTP ${homeResponse.status()}`),
              { statusCode: 502, code: 'destination_unavailable', retryable: true },
            );
          }

          const continueShopping = tabState.page.getByRole('button', { name: /continue shopping/i });
          const searchInput = tabState.page.locator('input#twotabsearchtextbox:visible, input[name="field-keywords"]:visible, input[type="search"]:visible').first();
          const amazonSurface = await Promise.race([
            continueShopping.waitFor({ state: 'visible', timeout: NAVIGATE_TIMEOUT_MS }).then(() => 'continue'),
            searchInput.waitFor({ state: 'visible', timeout: NAVIGATE_TIMEOUT_MS }).then(() => 'search'),
          ]);
          if (amazonSurface === 'continue') {
            let continueNavigation;
            try {
              continueNavigation = tabState.page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: NAVIGATE_TIMEOUT_MS });
              await continueShopping.click({ noWaitAfter: true });
              const continueResponse = await continueNavigation;
              if (continueResponse && continueResponse.status() >= 500) {
                tabState.lastSnapshot = null;
                throw Object.assign(
                  new Error(`Destination server returned HTTP ${continueResponse.status()}`),
                  { statusCode: 502, code: 'destination_unavailable', retryable: true },
                );
              }
            } catch (err) {
              continueNavigation?.catch(() => {});
              throw err;
            }
          }

          await searchInput.waitFor({ state: 'visible', timeout: NAVIGATE_TIMEOUT_MS });
          let searchNavigation;
          try {
            searchNavigation = tabState.page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: NAVIGATE_TIMEOUT_MS });
            await searchInput.fill(query || '');
            await searchInput.press('Enter');
            const searchResponse = await searchNavigation;
            if (searchResponse && searchResponse.status() >= 500) {
              tabState.lastSnapshot = null;
              throw Object.assign(
                new Error(`Destination server returned HTTP ${searchResponse.status()}`),
                { statusCode: 502, code: 'destination_unavailable', retryable: true },
              );
            }
          } catch (err) {
            searchNavigation?.catch(() => {});
            throw err;
          }
          tabState.visitedUrls.add(amazonHomeUrl);
          tabState.visitedUrls.add(targetUrl);
          tabState.lastSnapshot = null;
        };

        const navigateCurrentPage = async () => {
          if (isAmazonSearch) return navigateAmazonSearch();
          tabState.lastRequestedUrl = targetUrl;
          const ac = tabState.navigateAbort = new AbortController();
          const gotoP = withPageLoadDuration('navigate', () => navigatePage(tabState.page, targetUrl, { timeout: NAVIGATE_TIMEOUT_MS }));
          try {
            const response = await Promise.race([
              gotoP,
              new Promise((_, reject) => ac.signal.addEventListener('abort', () => reject(new Error('Navigation aborted: tab deleted')), { once: true })),
            ]);
            tabState.lastNavigationHttpStatus = typeof response?.status === 'function' ? response.status() : null;
            navigationHttpStatus = tabState.lastNavigationHttpStatus;
            navigationDownload = response === DOWNLOAD_STARTED;
            if (response && response.status() >= 500) {
              tabState.lastSnapshot = null;
              throw Object.assign(
                new Error(`Destination server returned HTTP ${response.status()}`),
                { statusCode: 502, code: 'destination_unavailable', retryable: true },
              );
            }
            tabState.visitedUrls.add(targetUrl);
            tabState.lastSnapshot = null;
          } catch (err) {
            gotoP.catch(() => {}); // suppress unhandled rejection from still-pending goto
            throw err;
          } finally {
            tabState.navigateAbort = null;
          }
        };

        // Pages can close independently while the BrowserContext remains usable.
        // Keep the public tab ID stable by replacing only that page and retrying
        // this navigation once. Destination errors are never recovered as success.
        const replaceDeadTabPage = async () => {
          const previousTabState = tabState;
          const createdPage = await createPageWithRecoveryForUser(userId, session);
          session = createdPage.session;
          const group = getTabGroup(session, currentSessionKey);
          const replacementPage = createdPage.page;
          const replacementLease = createdPage.lease;
          let replacementAttached = false;
          try {
            tabState = createTabState(replacementPage);
            tabState.googleRetryCount = previousTabState.googleRetryCount || 0;
            attachDownloadListener(tabState, tabId, log, pluginEvents, userId);
            group.set(tabId, tabState);
            attachPopupHandler(replacementPage, userId, currentSessionKey);
            replacementAttached = true;
          } finally {
            releasePageLease(session, replacementLease);
            if (!replacementAttached) await safePageClose(replacementPage);
          }
          await clearTabDownloads(previousTabState).catch(() => {});
          await safePageClose(previousTabState.page);
          refreshActiveTabsGauge();
        };

        const navigateWithDeadPageRecovery = async () => {
          if (tabState.page?.isClosed?.()) await replaceDeadTabPage();
          try {
            await navigateCurrentPage();
          } catch (err) {
            if (!isDeadContextError(err)) throw err;
            log('warn', 'navigate found a dead tab page; replacing it once', {
              reqId: req.reqId,
              tabId,
            });
            await replaceDeadTabPage();
            await navigateCurrentPage();
          }
        };

        const prewarmGoogleHome = async () => {
          if (!isGoogleSearch || tabState.visitedUrls.has('https://www.google.com/')) return;
          const prewarm = await createLeasedPage(session);
          const prewarmPage = prewarm.page;
          try {
            await withPageLoadDuration('navigate', () => navigatePage(prewarmPage, 'https://www.google.com/', { timeout: NAVIGATE_TIMEOUT_MS }));
            tabState.visitedUrls.add('https://www.google.com/');
            await prewarmPage.waitForTimeout(1200);
          } finally {
            await closeLeasedPage(session, prewarmPage, prewarm.lease);
          }
        };

        const navigateSearchFallback = async () => {
          for (const candidate of searchFallbacks) {
            targetUrl = candidate.url;
            try {
              await navigateCurrentPage();
              if (await isFallbackSearchBlocked(tabState.page, candidate.engine)) {
                log('warn', 'search fallback blocked', {
                  reqId: req.reqId,
                  tabId,
                  engine: candidate.engine,
                  url: tabState.page.url(),
                });
                continue;
              }
              searchFallback = { searchEngine: candidate.engine, fallbackFrom: 'google' };
              log('info', 'search fallback succeeded', {
                reqId: req.reqId,
                tabId,
                engine: candidate.engine,
                url: tabState.page.url(),
              });
              return true;
            } catch (fallbackErr) {
              log('warn', 'search fallback failed', {
                reqId: req.reqId,
                tabId,
                engine: candidate.engine,
                error: fallbackErr.message,
              });
            }
          }
          return false;
        };

        const recreateTabOnFreshContext = async () => {
          const previousRetryCount = tabState.googleRetryCount || 0;
          browserRestartsTotal.labels('google_search_block').inc();
          // Rotate at context level -- destroy this user's session and create
          // a fresh one with a new proxy session. Does NOT restart the browser.
          const key = normalizeUserId(userId);
          const oldSession = sessions.get(key);
          if (oldSession) {
            await closeSession(key, oldSession, { reason: 'google_blocked_context_rotate', clearDownloads: true, clearLocks: true });
          }
          session = await getSession(userId);
          const group = getTabGroup(session, currentSessionKey);
          const { page, lease } = await createLeasedPage(session);
          tabState = createTabState(page);
          tabState.googleRetryCount = previousRetryCount + 1;
          attachDownloadListener(tabState, tabId, log, pluginEvents, userId);
          group.set(tabId, tabState);
          releasePageLease(session, lease);
          attachPopupHandler(page, userId, currentSessionKey);
          refreshActiveTabsGauge();
        };

        if (isGoogleSearch && proxyPool?.canRotateSessions) {
          await prewarmGoogleHome().catch((prewarmErr) => {
            log('warn', 'google prewarm failed; continuing to search navigation', {
              reqId: req.reqId,
              tabId,
              error: prewarmErr.message,
            });
          });
        }

        // Navigate with transparent retry on proxy/timeout errors.
        // If the proxy is blocked or the page times out, destroy the session,
        // get a fresh proxy, and retry once before failing to the caller.
        try {
          await navigateWithDeadPageRecovery();
          recordNavSuccess(userId);
        } catch (navErr) {
          if ((isProxyError(navErr) || isTimeoutError(navErr)) && proxyPool?.canRotateSessions) {
            log('warn', 'navigate failed, retrying with fresh proxy session', {
              reqId: req.reqId, tabId, error: navErr.message,
            });
            browserRestartsTotal.labels('proxy_retry').inc();
            await recreateTabOnFreshContext();
            if (isGoogleSearch) await prewarmGoogleHome().catch(() => {});
            try {
              await navigateWithDeadPageRecovery();
              recordNavSuccess(userId);
            } catch (retryErr) {
              if (!isGoogleSearch || !await navigateSearchFallback()) throw retryErr;
              recordNavSuccess(userId);
            }
          } else if (isGoogleSearch && navErr.code === 'destination_unavailable' && await navigateSearchFallback()) {
            // The Google request failed upstream; a successful fallback is the
            // existing search behavior and is the only success reported here.
          } else {
            if (recordNavFailure(userId)) {
              await recoverUserSession(userId, 'navigate_failure');
            }
            throw navErr;
          }
        }

        if (isGoogleSearch && proxyPool?.canRotateSessions && await isGoogleSearchBlocked(tabState.page)) {
          log('warn', 'google search blocked, rotating browser proxy session', {
            reqId: req.reqId,
            tabId,
            url: tabState.page.url(),
            proxySession: browserLaunchProxy?.sessionId || null,
          });
          await recreateTabOnFreshContext();
          await prewarmGoogleHome().catch(() => {});
          try {
            await navigateWithDeadPageRecovery();
          } catch (retryErr) {
            if (!await navigateSearchFallback()) throw retryErr;
          }
        }
        
        // A Google HTTP 200 shell can have a search box but no organic cards after
        // proxy rotation. Do not report it as a successful search: wait briefly for
        // cards, then use the ordinary DuckDuckGo → Bing fallback.
        if (isGoogleSerp(tabState.page.url())) {
          if (await hasGoogleOrganicResults(tabState.page)) {
            tabState.refs = new Map();
            return { ok: true, tabId, url: tabState.page.url(), refsAvailable: false, googleSerp: true };
          }

          log('warn', 'google search returned no organic results; using fallback', {
            reqId: req.reqId,
            tabId,
            url: tabState.page.url(),
          });
          if (!await navigateSearchFallback()) {
            return {
              ok: false,
              tabId,
              url: tabState.page.url(),
              refsAvailable: false,
              googleResultsAvailable: false,
              searchFallbackAttempted: searchFallbacks.length > 0,
              searchFallbacksExhausted: searchFallbacks.length > 0,
            };
          }
        }

        if (isGoogleSearch && await isGoogleSearchBlocked(tabState.page)) {
          if (!await navigateSearchFallback()) {
            return {
              ok: false,
              tabId,
              url: tabState.page.url(),
              refsAvailable: false,
              googleBlocked: true,
              searchFallbackAttempted: searchFallbacks.length > 0,
            };
          }
        }
        
        tabState.refs = await buildRefs(tabState.page);
        return {
          ok: true,
          tabId,
          url: tabState.page.url(),
          refsAvailable: tabState.refs.size > 0,
          httpStatus: navigationHttpStatus,
          navigationOk: navigationHttpStatus === null || navigationHttpStatus < 400,
          ...(navigationDownload ? { download: true } : {}),
          ...searchFallback,
        };
      }, navigationRequestTimeoutMs());
    })(), navigationRequestTimeoutMs(), 'navigate'));
    
    log('info', 'navigated', { reqId: req.reqId, tabId, url: result.url });
    pluginEvents.emit('tab:navigated', { userId: req.body.userId, tabId, url: result.url, prevUrl: null });
    res.json(result);
  } catch (err) {
    log('error', 'navigate failed', { reqId: req.reqId, tabId, error: err.message });
    const is400 = err.message && (err.message.startsWith('Blocked URL scheme') || err.message === 'url or macro required');
    if (is400) {
      return res.status(400).json({ error: safeError(err) });
    }
    // SSL certificate errors — site has a bad/self-signed cert. Non-retriable.
    const isSslError = err.message && (
      err.message.includes('SEC_ERROR') ||
      err.message.includes('SSL_ERROR') ||
      err.message.includes('MOZILLA_PKIX_ERROR')
    );
    if (isSslError) {
      return res.status(502).json({
        error: `SSL certificate error: ${err.message.split('\n')[0]}`,
        code: 'ssl_error',
        recoverable: false,
      });
    }
    handleRouteError(err, req, res);
  }
});

// Snapshot
/**
 * @openapi
 * /tabs/{tabId}/snapshot:
 *   get:
 *     tags: [Content]
 *     summary: Accessibility snapshot
 *     description: Returns accessibility tree with element refs. Supports pagination via offset.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *       - name: format
 *         in: query
 *         schema:
 *           type: string
 *           enum: [text, json]
 *           default: text
 *       - name: offset
 *         in: query
 *         schema:
 *           type: integer
 *         description: Character offset for paginated retrieval.
 *       - name: includeScreenshot
 *         in: query
 *         schema:
 *           type: string
 *           enum: ['true', 'false']
 *       - name: annotateScreenshot
 *         in: query
 *         description: When 'true', include screenshotAnnotations — per-ref bounding boxes ({ refId, role, name, x, y, width, height }) for visible elements, aligned with the screenshot pixel space.
 *         schema:
 *           type: string
 *           enum: ['true', 'false']
 *     responses:
 *       200:
 *         description: Snapshot.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 url:
 *                   type: string
 *                 snapshot:
 *                   type: string
 *                 structure:
 *                   type: object
 *                   description: Optional bounded read-only DOM summary of forms and tables. The snapshot field remains unchanged.
 *                 refsCount:
 *                   type: integer
 *                 truncated:
 *                   type: boolean
 *                 totalChars:
 *                   type: integer
 *                 hasMore:
 *                   type: boolean
 *                 nextOffset:
 *                   type: integer
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/snapshot', async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const format = req.query.format || 'text';
    const offset = parseInt(req.query.offset) || 0;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    // Cached chunk retrieval for offset>0 requests
    if (offset > 0 && tabState.lastSnapshot) {
      const win = windowSnapshot(tabState.lastSnapshot, offset);
      const response = { url: tabState.page.url(), snapshot: win.text, structure: tabState.lastStructure, refsCount: tabState.refs.size, truncated: win.truncated, totalChars: win.totalChars, hasMore: win.hasMore, nextOffset: win.nextOffset };
      if (req.query.includeScreenshot === 'true') {
        const pngBuffer = await tabState.page.screenshot({ type: 'png' });
        response.screenshot = { data: pngBuffer.toString('base64'), mimeType: 'image/png' };
      }
      if (req.query.annotateScreenshot === 'true') {
        response.screenshotAnnotations = await getRefAnnotations(tabState.page, tabState.refs);
      }
      log('info', 'snapshot (cached offset)', { reqId: req.reqId, tabId: req.params.tabId, offset, totalChars: win.totalChars });
      return res.json(response);
    }

    const result = await withUserLimit(userId, () => withTimeout((async () => {
      if (proxyPool?.canRotateSessions && isGoogleSearchUrl(tabState.lastRequestedUrl || '')) {
        const blocked = await isGoogleSearchBlocked(tabState.page);
        const unavailable = !blocked && await isGoogleUnavailable(tabState.page);
        if (blocked || unavailable) {
          const rotated = await rotateGoogleTab(userId, found.listItemId, req.params.tabId, tabState, blocked ? 'google_search_block_snapshot' : 'google_search_unavailable_snapshot', req.reqId);
          if (rotated) {
            tabState.page = rotated.tabState.page;
            tabState.refs = rotated.tabState.refs;
            tabState.visitedUrls = rotated.tabState.visitedUrls;
            tabState.downloads = rotated.tabState.downloads;
            tabState.toolCalls = rotated.tabState.toolCalls;
            tabState.consecutiveTimeouts = rotated.tabState.consecutiveTimeouts;
            tabState.lastSnapshot = rotated.tabState.lastSnapshot;
            tabState.lastRequestedUrl = rotated.tabState.lastRequestedUrl;
            tabState.googleRetryCount = rotated.tabState.googleRetryCount;
          }
        }
      }

      const pageUrl = tabState.page.url();
      
      // Google SERP fast path -- DOM extraction instead of ariaSnapshot
      if (isGoogleSerp(pageUrl)) {
        const { refs: googleRefs, snapshot: googleSnapshot } = await extractGoogleSerp(tabState.page);
        tabState.refs = googleRefs;
        tabState.lastSnapshot = googleSnapshot;
        snapshotBytes.labels('google_serp').observe(Buffer.byteLength(googleSnapshot, 'utf8'));
        const annotatedYaml = googleSnapshot;
        const win = windowSnapshot(annotatedYaml, 0);
        const response = {
          url: pageUrl,
          snapshot: win.text,
          refsCount: tabState.refs.size,
          truncated: win.truncated,
          totalChars: win.totalChars,
          hasMore: win.hasMore,
          nextOffset: win.nextOffset,
        };
        if (req.query.includeScreenshot === 'true') {
          const pngBuffer = await tabState.page.screenshot({ type: 'png' });
          response.screenshot = { data: pngBuffer.toString('base64'), mimeType: 'image/png' };
        }
        if (req.query.annotateScreenshot === 'true') {
          response.screenshotAnnotations = await getRefAnnotations(tabState.page, tabState.refs);
        }
        return response;
      }
      
      tabState.refs = await refreshTabRefs(tabState, { reason: 'snapshot' });
      const ariaYaml = await getAriaSnapshot(tabState.page);
      const structure = attachStructureRefs(await extractPageStructure(tabState.page), tabState.refs);
      let annotatedYaml = annotateAriaSnapshotRefs(ariaYaml || '', tabState.refs);
      
      tabState.lastSnapshot = annotatedYaml;
      tabState.lastStructure = structure;
      if (annotatedYaml) snapshotBytes.labels('full').observe(Buffer.byteLength(annotatedYaml, 'utf8'));
      const win = windowSnapshot(annotatedYaml, 0);

      const response = {
        url: tabState.page.url(),
        snapshot: win.text,
        structure,
        refsCount: tabState.refs.size,
        truncated: win.truncated,
        totalChars: win.totalChars,
        hasMore: win.hasMore,
        nextOffset: win.nextOffset,
      };

      if (req.query.includeScreenshot === 'true') {
        const pngBuffer = await tabState.page.screenshot({ type: 'png' });
        response.screenshot = { data: pngBuffer.toString('base64'), mimeType: 'image/png' };
      }
      if (req.query.annotateScreenshot === 'true') {
        response.screenshotAnnotations = await getRefAnnotations(tabState.page, tabState.refs);
      }

      return response;
    })(), requestTimeoutMs(), 'snapshot'));

    pluginEvents.emit('tab:snapshot', { userId: req.query.userId, tabId: req.params.tabId, snapshot: result.snapshot });
    log('info', 'snapshot', { reqId: req.reqId, tabId: req.params.tabId, url: result.url, snapshotLen: result.snapshot?.length, refsCount: result.refsCount, hasScreenshot: !!result.screenshot, hasAnnotations: !!result.screenshotAnnotations, truncated: result.truncated });
    res.json(result);
  } catch (err) {
    log('error', 'snapshot failed', { reqId: req.reqId, tabId: req.params.tabId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/ax:
 *   get:
 *     tags: [Content]
 *     summary: Raw accessibility (ARIA) snapshot
 *     description: Return the page's raw ariaSnapshot() YAML plus url, title, and viewport. Lower-level than /snapshot — it does not build or annotate refs, extract DOM structure, or manufacture candidates. Intended as an AX transport for decision models.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Raw AX snapshot.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Missing userId.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/ax', async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);
    session.lastAccess = Date.now();
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    // Deliberately raw: this route is the AX transport for decision models.
    // It does not build refs, inspect DOM nodes, extract page structure, or
    // manufacture site-specific candidates.
    const result = await withUserLimit(userId, () => withTimeout((async () => {
      const url = tabState.page.url();
      const title = await tabState.page.title().catch(() => '');
      return { url, title, viewport: tabState.page.viewportSize() || null, snapshot: await getAriaSnapshot(tabState.page) };
    })(), requestTimeoutMs(), 'ax'));
    log('info', 'ax', { reqId: req.reqId, tabId: req.params.tabId, url: result.url, snapshotLen: result.snapshot?.length });
    res.json(result);
  } catch (err) {
    log('error', 'ax failed', { reqId: req.reqId, tabId: req.params.tabId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/actionables:
 *   get:
 *     tags: [Content]
 *     summary: List actionable elements and text inputs
 *     description: Discovery metadata for the current page. Returns visible link/button/combobox candidates (each paired with its ref) and visible text inputs (each with a stable targetId plus visibility and sensitivity signals). This is candidate discovery only — the selected ref is re-resolved in the interaction route before acting.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *       - name: limit
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 200
 *         description: Maximum number of actionable candidates to return (default 100).
 *     responses:
 *       200:
 *         description: Actionable candidates and text inputs.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Missing userId.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/actionables', async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 200) : 100;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);
    session.lastAccess = Date.now();

    const result = await withUserLimit(userId, () => withTabLock(req.params.tabId, async () => {
      const { tabState } = found;
      tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
      return {
        url: tabState.page.url(),
        actionables: await actionablesForRefs(tabState.page, tabState.refs, { limit }),
        inputs: await inputsForRefs(tabState.page, tabState.refs),
      };
    }, HANDLER_TIMEOUT_MS, () => destroyTimedOutTab(session, req.params.tabId, 'operation_timeout', userId)));
    res.json(result);
  } catch (err) {
    log('error', 'actionables failed', { reqId: req.reqId, tabId: req.params.tabId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/tables/{tableId}/rows:
 *   get:
 *     tags: [Content]
 *     summary: Read paginated rows of an advertised table
 *     description: Returns a row-paginated, read-only view of a single table. tableId must be one advertised by the current snapshot's structure (table.id or the positional table-N fallback). Rowspan/colspan are expanded so each row aligns with the header fields. Tables containing credential/secret/token/api-key inputs are not returned.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: tableId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *       - name: offset
 *         in: query
 *         required: false
 *         schema:
 *           type: integer
 *           minimum: 0
 *         description: Row offset to start from (default 0).
 *     responses:
 *       200:
 *         description: A bounded page of rendered table rows.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Missing userId or invalid offset.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab or advertised table not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/tables/:tableId/rows', async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const offset = Number.parseInt(req.query.offset, 10);
    if (req.query.offset !== undefined && (!Number.isInteger(offset) || offset < 0)) {
      return res.status(400).json({ error: 'offset must be a non-negative integer' });
    }
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);
    session.lastAccess = Date.now();

    const table = await withUserLimit(userId, () => withTabLock(req.params.tabId, () => extractTableRows(
      found.tabState.page,
      req.params.tableId,
      offset || 0,
    ), HANDLER_TIMEOUT_MS, () => destroyTimedOutTab(session, req.params.tabId, 'operation_timeout', userId)));
    if (!table) return res.status(404).json({ error: 'Rendered table not found or unavailable' });
    res.json({ url: found.tabState.page.url(), ...table });
  } catch (err) {
    log('error', 'table rows failed', { reqId: req.reqId, tabId: req.params.tabId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Wait for page ready
/**
 * @openapi
 * /tabs/{tabId}/wait:
 *   post:
 *     tags: [Interaction]
 *     summary: Wait for a selector or for the page to settle
 *     description: |
 *       Without `selector`, waits for the page to settle (load, optional network idle) and
 *       answers 200 even if it is not fully ready (`ready: false`). With `selector`, waits
 *       until an element matching it reaches `state` and answers 408 if it does not within
 *       `timeout`; the tab is kept.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               selector:
 *                 type: string
 *                 description: CSS (or Playwright) selector to wait for.
 *               state:
 *                 type: string
 *                 enum: [visible, attached, hidden, detached]
 *                 default: visible
 *                 description: State the selector must reach. Only used with `selector`.
 *               timeout:
 *                 type: integer
 *                 description: Max wait in ms (default 10000).
 *               waitForNetwork:
 *                 type: boolean
 *                 description: Without `selector`, also wait for network idle (default true).
 *               dismissConsent:
 *                 type: boolean
 *                 description: Try to dismiss a cookie/consent dialog first (default false).
 *     responses:
 *       200:
 *         description: Wait completed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 ready:
 *                   type: boolean
 *       400:
 *         description: Invalid selector, state or timeout.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       408:
 *         description: The selector did not reach the requested state in time (code selector_timeout). The tab is kept.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
const WAIT_SELECTOR_STATES = new Set(['visible', 'attached', 'hidden', 'detached']);

app.post('/tabs/:tabId/wait', async (req, res) => {
  try {
    const { userId, waitForNetwork = true, dismissConsent = false, state = 'visible' } = req.body;
    const timeout = req.body.timeout ?? 10000;
    // An empty or null selector means "no selector", as it did before selectors were honoured.
    const selector = req.body.selector == null || req.body.selector === '' ? undefined : req.body.selector;
    if (selector !== undefined) {
      if (typeof selector !== 'string' || !selector.trim()) {
        return res.status(400).json({ error: 'selector must be a non-empty string' });
      }
      if (!WAIT_SELECTOR_STATES.has(state)) {
        return res.status(400).json({ error: `state must be one of: ${[...WAIT_SELECTOR_STATES].join(', ')}` });
      }
      // Playwright treats 0 as "no timeout": never let a request hang forever.
      if (!Number.isFinite(timeout) || timeout <= 0) {
        return res.status(400).json({ error: 'timeout must be a positive number of milliseconds' });
      }
    }
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    if (selector === undefined) {
      const ready = await waitForPageReady(tabState.page, { timeout, waitForNetwork, dismissConsent });
      return res.json({ ok: true, ready });
    }

    const deadline = Date.now() + timeout;
    if (dismissConsent) {
      // Only the consent step: no network/hydration wait, so the selector keeps its budget.
      await waitForPageReady(tabState.page, {
        timeout, waitForNetwork: false, waitForHydration: false, settleMs: 0, dismissConsent,
      });
    }
    try {
      await tabState.page.waitForSelector(selector, { state, timeout: Math.max(1, deadline - Date.now()) });
    } catch (err) {
      // A selector that never shows up is the caller's answer, not a stuck tab:
      // answer here so handleRouteError does not count it towards auto-destroy.
      if (isTimeoutError(err)) {
        return res.status(408).json({
          ok: false,
          error: `Selector ${JSON.stringify(selector)} did not become ${state} within ${timeout}ms`,
          code: 'selector_timeout', selector, state, timeout, retryable: true, tabKept: true,
        });
      }
      throw err; // invalid selector -> handleRouteError answers 400 invalid_selector
    }
    res.json({ ok: true, ready: true, selector, state });
  } catch (err) {
    log('error', 'wait failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Page state (read-only)
/**
 * @openapi
 * /tabs/{tabId}/state:
 *   get:
 *     tags: [Content]
 *     summary: Describe the current page state
 *     description: >
 *       Returns the page URL and title, a state classification (captcha, block,
 *       two_factor, login_wall, consent, no_results, or ok), and the refs of
 *       overlays that can safely be closed. Overlay refs come from the most
 *       recent snapshot, so call /snapshot first if the page has changed.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Page state.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 url:
 *                   type: string
 *                 title:
 *                   type: string
 *                 state:
 *                   type: object
 *                   properties:
 *                     kind:
 *                       type: string
 *                       enum: [captcha, block, two_factor, login_wall, consent, no_results, ok]
 *                     reasons:
 *                       type: array
 *                       items:
 *                         type: string
 *                 overlayRefs:
 *                   type: array
 *                   items:
 *                     type: string
 *                 refsCount:
 *                   type: integer
 *       400:
 *         description: userId missing.
 *       404:
 *         description: Tab not found.
 */
app.get('/tabs/:tabId/state', async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++;
    const page = tabState.page;
    const { title, text } = await withTimeout((async () => ({
      title: await page.title().catch(() => ''),
      text: await page.evaluate(() => ((document.body && document.body.innerText) || '').slice(0, 20000)).catch(() => ''),
    }))(), 10000, 'page state');

    const url = page.url();
    const state = classifyPageState({ url, title, text });
    const overlayRefs = selectOverlayTargets(refsToCandidates(tabState.refs), { limit: 5 }).map((c) => c.ref);
    log('info', 'page state', { reqId: req.reqId, tabId: req.params.tabId, kind: state.kind });
    res.json({
      ok: true,
      url,
      title,
      state,
      overlayRefs,
      refsCount: tabState.refs.size,
    });
  } catch (err) {
    log('error', 'page state failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Overlay dismissal: closes pop-ups, modals and banners using only safe close labels
/**
 * @openapi
 * /tabs/{tabId}/overlays/dismiss:
 *   post:
 *     tags: [Interaction]
 *     summary: Close pop-ups and overlays
 *     description: >
 *       Refreshes element refs, then clicks up to maxClicks buttons whose exact
 *       name is a close label (Close, Dismiss, No thanks, Not now, and similar).
 *       Consent, sign-in, purchase and submit controls are never clicked.
 *       Hidden controls are skipped and reported with reason not_visible.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               maxClicks:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *                 default: 3
 *     responses:
 *       200:
 *         description: Which overlays were closed and which could not be.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 dismissed:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       ref:
 *                         type: string
 *                       name:
 *                         type: string
 *                 failed:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       ref:
 *                         type: string
 *                       name:
 *                         type: string
 *                       reason:
 *                         type: string
 *       400:
 *         description: userId missing.
 *       404:
 *         description: Tab not found.
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
app.post('/tabs/:tabId/overlays/dismiss', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  try {
    const { userId, maxClicks = 3 } = req.body || {};
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++;
    const result = await withUserLimit(userId, () => withTimeout((async () => {
      tabState.refs = await refreshTabRefs(tabState, { reason: 'overlay_dismiss' });
      const max = Math.min(Math.max(Number(maxClicks) || 1, 1), 5);
      // Hidden controls are skipped and do not use up the click limit.
      const candidates = selectOverlayTargets(refsToCandidates(tabState.refs), { limit: 5 });
      const dismissed = [];
      const failed = [];
      for (const target of candidates) {
        if (dismissed.length >= max) break;
        const locator = refToLocator(tabState.page, target.ref, tabState.refs);
        if (!locator) {
          failed.push({ ref: target.ref, name: target.name, reason: 'ref_not_found' });
          continue;
        }
        let visible = false;
        try {
          visible = await locator.isVisible({ timeout: 500 });
        } catch {
          visible = false;
        }
        if (!visible) {
          failed.push({ ref: target.ref, name: target.name, reason: 'not_visible' });
          continue;
        }
        try {
          await locator.click({ timeout: 2000 });
          dismissed.push({ ref: target.ref, name: target.name });
          await tabState.page.waitForTimeout(300);
        } catch (err) {
          failed.push({ ref: target.ref, name: target.name, reason: String(err.message || 'click_failed').split('\n')[0] });
        }
      }
      return { dismissed, failed };
    })(), 30000, 'overlay dismiss'));

    log('info', 'overlay dismiss', { reqId: req.reqId, tabId: req.params.tabId, dismissed: result.dismissed.length, failed: result.failed.length });
    res.json({ ok: true, ...result });
  } catch (err) {
    log('error', 'overlay dismiss failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Click
/**
 * @openapi
 * /tabs/{tabId}/click:
 *   post:
 *     tags: [Interaction]
 *     summary: Click an element
 *     description: Click by element ref, CSS selector, or coordinates.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               ref:
 *                 type: string
 *                 description: Element ref ID (e.g. "e3").
 *               selector:
 *                 type: string
 *                 description: CSS selector fallback.
 *               doubleClick:
 *                 type: boolean
 *               coordinates:
 *                 type: object
 *                 description: Viewport-coordinate click target. Use when no ref or selector addresses the element (e.g. a widget inside a cross-origin iframe).
 *                 properties:
 *                   x:
 *                     type: number
 *                   y:
 *                     type: number
 *               expected_role:
 *                 type: string
 *                 description: Optional precondition. The click is refused with a 200 semantic_target_mismatch result (and a fresh snapshot) if the ref no longer resolves to this ARIA role.
 *               expected_accessible_name:
 *                 type: string
 *                 description: Optional precondition. The click is refused with a 200 semantic_target_mismatch result (and a fresh snapshot) if the ref no longer resolves to this accessible name.
 *     responses:
 *       200:
 *         description: Click result with optional post-action snapshot.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A 409 with error human_in_control means a person holds the tab; page changed during the click; caller should take a fresh snapshot and retry with current refs.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/click', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  
  try {
    const { userId, ref, selector, coordinates, expected_role: expectedRoleInput, expected_accessible_name: expectedAccessibleNameInput } = req.body;
    const expectedRole = typeof expectedRoleInput === 'string' && expectedRoleInput.trim()
      ? expectedRoleInput.trim().toLowerCase()
      : undefined;
    const expectedAccessibleName = typeof expectedAccessibleNameInput === 'string'
      ? expectedAccessibleNameInput
      : undefined;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    const hasCoordinates = coordinates && Number.isFinite(Number(coordinates.x)) && Number.isFinite(Number(coordinates.y));
    if (!ref && !selector && !hasCoordinates) {
      return res.status(400).json({ error: 'ref, selector, or coordinates {x, y} required' });
    }
    const selectorErr = selectorValidationError(selector);
    if (selectorErr) throw invalidSelectorError(selectorErr);
    
    const result = await withUserLimit(userId, () => withTabLock(tabId, async () => {
      const clickStart = Date.now();
      const remainingBudget = () => Math.max(0, HANDLER_TIMEOUT_MS - 2000 - (Date.now() - clickStart));
      const { dispatchDomClick, dispatchMouseSequence, recoverForceClickFailure } = createClickFallbacks({
        page: tabState.page,
        remainingBudget,
        log,
        withTimeout,
      });

      // On Google SERPs, skip the normal click attempt (always intercepted by overlays)
      // and go directly to force click -- saves 5s timeout per click
      const onGoogleSerp = isGoogleSerp(tabState.page.url());
      
      const doClick = async (locatorOrSelector, isLocator) => {
        let locator = isLocator ? locatorOrSelector : tabState.page.locator(locatorOrSelector);
        // CSS selectors supplied by callers can match both the visible menu and
        // inactive template copies. Prefer one visible match when that is
        // unambiguous, while leaving selector lists untouched because appending
        // :visible would change their meaning.
        const visibleSelector = isLocator ? null : visibleSelectorCandidate(locatorOrSelector);
        if (visibleSelector) {
          const visibleLocator = tabState.page.locator(visibleSelector);
          if (await visibleLocator.count() === 1) {
            locator = visibleLocator;
            log('info', 'click constrained selector to visible match', { selector: locatorOrSelector });
          }
        }
        const click = async (options) => clickWithDownloadGuard(tabState, () => locator.click(options));
        const navigatedSinceClick = createNavigationCheck(tabState.page);
        const clickNavigated = createClickNavigated(navigatedSinceClick, remainingBudget, log);
        
        try {
          if (onGoogleSerp) {
            try {
              await click({ timeout: 3000, force: true });
            } catch (forceErr) {
              if (await clickNavigated(forceErr)) return;
              log('warn', 'google force click failed, trying DOM click fallback');
              await recoverForceClickFailure(locator);
            }
            return;
          }

          try {
            // First try normal click (respects visibility, enabled, not-obscured)
            await click({ timeout: 3000 });
          } catch (err) {
            if (await clickNavigated(err)) return;
            // Fallback 1: If intercepted by overlay, retry with force
            if (err.message.includes('intercepts pointer events')) {
              log('warn', 'click intercepted, retrying with force');
              try {
                await click({ timeout: 3000, force: true });
              } catch (forceErr) {
                if (await clickNavigated(forceErr)) return;
                log('warn', 'force click failed, trying DOM click fallback');
                await recoverForceClickFailure(locator);
              }
            } else if (err.message.includes('not visible') || err.message.toLowerCase().includes('timeout')) {
              log('warn', 'click timeout, retrying with force');
              try {
                await click({ timeout: Math.max(1, Math.min(3000, remainingBudget())), force: true });
              } catch (forceErr) {
                if (await clickNavigated(forceErr)) return;
                log('warn', 'force click failed, trying DOM click fallback');
                await recoverForceClickFailure(locator);
              }
            } else {
              throw err;
            }
          }
        } finally {
          navigatedSinceClick.dispose();
        }
      };
      
      if (hasCoordinates) {
        // Viewport-coordinate click (e.g. a caller-driven challenge widget inside a
        // cross-origin iframe that exposes no refs). Native mouse events only.
        const x = Number(coordinates.x);
        const y = Number(coordinates.y);
        await withTimeout(tabState.page.mouse.move(x, y), Math.max(1, remainingBudget()), 'native mouse move');
        await tabState.page.waitForTimeout(50);
        await withTimeout(tabState.page.mouse.click(x, y), Math.max(1, remainingBudget()), 'native mouse click');
        log('info', 'coordinate click dispatched', { x: x.toFixed(0), y: y.toFixed(0) });
        // Coordinate clicks usually target challenge widgets inside cross-origin
        // iframes, where a post-click ref rebuild is slow and worthless. Return
        // now; the caller re-snapshots before its next decision.
        await tabState.page.waitForTimeout(300);
        tabState.lastSnapshot = null;
        tabState.refs = new Map();
        const clickedUrl = tabState.page.url();
        tabState.visitedUrls.add(clickedUrl);
        return { ok: true, url: clickedUrl, refsAvailable: false };
      } else if (ref) {
        let locator = refToLocator(tabState.page, ref, tabState.refs);
        if (!locator) {
          // Use tight timeout (4s max) to leave budget for click + post-click buildRefs
          log('info', 'auto-refreshing refs before click', { ref, hadRefs: tabState.refs.size });
          try {
            const preClickBudget = Math.min(4000, remainingBudget());
            tabState.refs = await refreshTabRefs(tabState, { reason: 'pre_click', timeoutMs: preClickBudget });
          } catch (e) {
            if (e.message === 'pre_click_refs_timeout' || e.message === 'buildRefs_timeout') {
              log('warn', 'pre-click buildRefs timed out, proceeding without refresh');
            } else {
              throw e;
            }
          }
          locator = refToLocator(tabState.page, ref, tabState.refs);
        }
        if (!locator) {
          const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none';
          throw new StaleRefsError(ref, maxRef, tabState.refs.size);
        }
        // Optional semantic precondition: refuse to click if the ref no longer
        // resolves to the role / accessible name the caller expected. Prevents
        // acting on a stale ref that now points at a different element.
        if (expectedRole || expectedAccessibleName !== undefined) {
          const mismatch = await semanticTargetMismatchResult(tabState, ref, expectedRole, expectedAccessibleName);
          if (mismatch) return mismatch;
          locator = refToLocator(tabState.page, ref, tabState.refs);
          if (!locator) throw new StaleRefsError(ref, 'none', tabState.refs.size);
        }
        await doClick(locator, true);
      } else {
        await doClick(selector, false);
      }
      
      // If clicking on a Google SERP, wait for potential navigation to complete
      if (onGoogleSerp) {
        try {
          await tabState.page.waitForLoadState('domcontentloaded', { timeout: 3000 });
        } catch {}
        await tabState.page.waitForTimeout(200);
        // Skip buildRefs here -- SERP clicks typically navigate to a new page,
        // and the caller always requests /snapshot next which rebuilds refs.
        tabState.lastSnapshot = null;
        tabState.refs = new Map();
        const newUrl = tabState.page.url();
        tabState.visitedUrls.add(newUrl);
        return { ok: true, url: newUrl, refsAvailable: false };
      } else {
        await tabState.page.waitForTimeout(500);
      }
      tabState.lastSnapshot = null;
      // buildRefs after click -- use remaining budget (min 2s) so we don't blow the handler timeout.
      // If it times out, return without refs (caller's next /snapshot will rebuild them).
      const postClickBudget = Math.max(2000, remainingBudget());
      try {
        tabState.refs = await refreshTabRefs(tabState, { reason: 'post_click', timeoutMs: postClickBudget });
      } catch (e) {
        if (e.message === 'post_click_refs_timeout' || e.message === 'buildRefs_timeout') {
          log('warn', 'post-click buildRefs timed out, returning without refs', { budget: postClickBudget, elapsed: Date.now() - clickStart });
          tabState.refs = new Map();
        } else {
          throw e;
        }
      }
      
      const newUrl = tabState.page.url();
      tabState.visitedUrls.add(newUrl);
      return { ok: true, url: newUrl, refsAvailable: tabState.refs.size > 0 };
    }, HANDLER_TIMEOUT_MS, () => destroyTimedOutTab(session, tabId, 'operation_timeout', userId)));
    
    log('info', 'clicked', { reqId: req.reqId, tabId, url: result.url });
    pluginEvents.emit('tab:click', { userId: req.body.userId, tabId, ref: req.body.ref, selector: req.body.selector });
    res.json(result);
  } catch (err) {
    log('error', 'click failed', { reqId: req.reqId, tabId, error: err.message });
    if (err.code !== 'tab_timeout' && err.message?.includes('timed out')) {
      try {
        const session = sessions.get(normalizeUserId(req.body.userId));
        const found = session && findTab(session, tabId);
        if (found?.tabState?.page && !found.tabState.page.isClosed()) {
          found.tabState.refs = await refreshTabRefs(found.tabState, { reason: 'click_timeout' });
          found.tabState.lastSnapshot = null;
          return res.status(409).json({
            error: 'Page changed during click. Call snapshot to see the current state and retry with current refs.',
            code: 'page_changed',
            retryable: true,
            recovery: 'snapshot_then_retry',
            hint: 'The page may have changed. Call snapshot to see the current state and retry.',
            url: safePageUrl(found.tabState.page),
            refsCount: found.tabState.refs.size,
          });
        }
      } catch (refreshErr) {
        log('warn', 'post-timeout refresh failed', { error: refreshErr.message });
      }
    }
    handleRouteError(err, req, res);
  }
});

// Atomic trusted pointer drag
/**
 * @openapi
 * /tabs/{tabId}/drag:
 *   post:
 *     tags: [Interaction]
 *     summary: Perform an atomic trusted mouse drag
 *     description: >
 *       Dispatches one low-level Playwright mouse gesture: move to `start`, press
 *       `button`, move through deterministic interpolated points to `end` over
 *       `durationMs`, and release the button. This is an atomic gesture rather
 *       than a generic replacement for the individual mouse actions.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         description: Managed tab identifier.
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             additionalProperties: false
 *             required: [userId, start, end]
 *             properties:
 *               userId:
 *                 type: string
 *                 minLength: 1
 *                 description: Non-empty user/session identifier.
 *               start:
 *                 type: object
 *                 additionalProperties: false
 *                 required: [x, y]
 *                 properties:
 *                   x:
 *                     type: number
 *                     description: Starting horizontal viewport coordinate.
 *                   y:
 *                     type: number
 *                     description: Starting vertical viewport coordinate.
 *               end:
 *                 type: object
 *                 additionalProperties: false
 *                 required: [x, y]
 *                 properties:
 *                   x:
 *                     type: number
 *                     description: Ending horizontal viewport coordinate.
 *                   y:
 *                     type: number
 *                     description: Ending vertical viewport coordinate.
 *               steps:
 *                 type: integer
 *                 default: 12
 *                 minimum: 1
 *                 maximum: 24
 *                 description: Number of interpolated moves after pressing the button.
 *               durationMs:
 *                 type: integer
 *                 default: 800
 *                 minimum: 1
 *                 maximum: 5000
 *                 description: Total delay, in milliseconds, distributed across the interpolated moves.
 *               button:
 *                 type: string
 *                 enum: [left, right, middle]
 *                 default: left
 *                 description: Mouse button held for the gesture.
 *     responses:
 *       200:
 *         description: Completed atomic drag gesture.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               required: [ok, start, end, steps, durationMs, button]
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 start:
 *                   type: object
 *                 end:
 *                   type: object
 *                 steps:
 *                   type: integer
 *                 durationMs:
 *                   type: integer
 *                 button:
 *                   type: string
 *       400:
 *         description: Invalid request body or drag options.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Drag failed in the browser.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/drag', async (req, res) => {
  const tabId = req.params.tabId;

  try {
    const validation = validateTrustedDragRequest(req.body);
    if (!validation.ok) return res.status(400).json({ error: validation.error });

    const { userId, ...dragOptions } = validation.value;
    // Keep centralized timeout/dead-page handling on the same normalized ID
    // used by session lookup and concurrency accounting.
    req.body.userId = userId;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    // Camoufox may humanize each low-level mouse call. Keep the gesture budget
    // below the lock acquisition timeout so a queued request cannot time out
    // first and tear down the tab while this drag is still running.
    const dragTimeoutMs = trustedDragTimeoutMs(
      dragOptions,
      HANDLER_TIMEOUT_MS,
      TAB_LOCK_TIMEOUT_MS,
    );
    const result = await withUserLimit(userId, () => withTabLock(tabId, async () => {
      try {
        return await runTrustedDrag(tabState.page, dragOptions);
      } finally {
        // A pointer gesture can change rendered content without navigation.
        // Never return a snapshot or refs captured before the gesture.
        tabState.lastSnapshot = null;
        tabState.refs = new Map();
      }
    }, dragTimeoutMs));

    res.json(result);
  } catch (err) {
    log('error', 'drag failed', { reqId: req.reqId, tabId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// --- /tabs/:tabId/upload timeouts (ms) ---
// UPLOAD_UI_TIMEOUT_MS is the default for the request's optional `timeout`: the
// overall budget to wait for an upload UI to appear after the trigger is
// activated -- either an in-app panel <input type=file> (preferred) or the
// native file chooser. The panel-poll window sits UPLOAD_PANEL_MARGIN_MS inside
// that budget so a native chooser that fires late is still caught after polling
// stops. The remaining constants bound the individual Playwright calls.
const UPLOAD_UI_TIMEOUT_MS = 12000;
const UPLOAD_PANEL_MARGIN_MS = 2000;
const UPLOAD_INPUT_TIMEOUT_MS = 4000; // setInputFiles() on an <input type=file>
const UPLOAD_FOCUS_TIMEOUT_MS = 3000; // focus() the trigger before pressing Enter
const UPLOAD_CLICK_TIMEOUT_MS = 4000; // forced click() fallback on the trigger
const UPLOAD_PANEL_POLL_MS = 500; // interval between panel-input polls
const UPLOAD_REFS_TIMEOUT_MS = 4000; // refreshTabRefs() before/after the upload
const UPLOAD_SETTLE_MS = 1500; // let the page process the upload / render a preview

// Upload (file attach via filechooser / setInputFiles)
/**
 * @openapi
 * /tabs/{tabId}/upload:
 *   post:
 *     tags: [Interaction]
 *     summary: Attach a file to an upload control
 *     description: >
 *       Attaches files from the configured upload directory without going through
 *       the native OS file dialog. Set CHUSKY_UPLOADS_DIR to a directory that
 *       contains the files (default: ~/.chusky/uploads). Two strategies are
 *       tried in order: (1) if an
 *       <input type="file"> is already present, call Playwright setInputFiles
 *       on it directly (works for hidden inputs); (2) otherwise arm a
 *       filechooser listener, activate the trigger element (ref or selector)
 *       via keyboard (focus + Enter) then a forced click as fallback, and call
 *       setFiles on the resulting chooser. Each path must be an absolute path
 *       that resolves inside the configured upload directory.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, path]
 *             properties:
 *               userId:
 *                 type: string
 *               path:
 *                 description: "Absolute path, or array of paths, that resolves within CHUSKY_UPLOADS_DIR."
 *                 oneOf:
 *                   - type: string
 *                   - type: array
 *                     items:
 *                       type: string
 *               ref:
 *                 type: string
 *                 description: "Trigger element ref (e.g. e36). Optional when an input[type=file] already exists."
 *               selector:
 *                 type: string
 *                 description: "Trigger element CSS/Playwright selector. Optional when an input[type=file] already exists."
 *               timeout:
 *                 type: integer
 *                 default: 12000
 *                 description: "Overall budget in ms to wait for an upload UI (in-app panel input or native file chooser) to appear after the trigger is activated. Ignored values (non-numeric or <= 0) fall back to the default."
 *     responses:
 *       200:
 *         description: "File(s) attached."
 *       400:
 *         description: "Bad request (missing path/userId; non-regular file; or a path that is missing or outside the configured upload directory)."
 *       404:
 *         description: "Tab not found."
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
/**
 * @openapi
 * /uploads:
 *   post:
 *     tags: [Content]
 *     summary: Send a file to the browser server
 *     description: >
 *       Stores a file for this user and returns its server path. Attach that path with
 *       POST /tabs/{tabId}/upload. The file is kept for a limited time, then removed.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, filename, contentBase64]
 *             properties:
 *               userId:
 *                 type: string
 *               filename:
 *                 type: string
 *               contentBase64:
 *                 type: string
 *                 description: The file's bytes, base64 encoded. Up to 20 MB before encoding.
 *     responses:
 *       200:
 *         description: File stored.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 path:
 *                   type: string
 *                 bytes:
 *                   type: integer
 *       400:
 *         description: Missing or invalid fields.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       413:
 *         description: File is larger than 20 MB.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/uploads', express.json({ limit: '30mb' }), async (req, res) => {
  try {
    const userId = String(req.body?.userId || '').trim();
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const contentBase64 = req.body?.contentBase64;
    if (typeof contentBase64 !== 'string' || !contentBase64) return res.status(400).json({ error: 'contentBase64 required' });
    const bytes = Buffer.from(contentBase64, 'base64');
    if (!bytes.length) return res.status(400).json({ error: 'file is empty' });
    if (bytes.length > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'file_too_large', maxBytes: MAX_UPLOAD_BYTES });
    const dir = customerUploadDir(CONFIG.uploadsDir, userId);
    await fs.promises.mkdir(dir, { recursive: true });
    const file = pathJoin(dir, `${crypto.randomUUID()}-${safeFileName(req.body?.filename)}`);
    await fs.promises.writeFile(file, bytes, { mode: 0o600 });
    res.json({ path: file, bytes: bytes.length });
  } catch (err) {
    handleRouteError(err, req, res);
  }
});

app.post('/tabs/:tabId/upload', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  try {
    const { userId, ref, selector } = req.body;
    const { path: filePath } = req.body;
    const uploadTimeout = Number.isFinite(req.body.timeout) && req.body.timeout > 0
      ? req.body.timeout
      : UPLOAD_UI_TIMEOUT_MS;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    if (!filePath) return res.status(400).json({ error: 'path required (container-side file path)' });

    const paths = await resolveUploadPaths({ uploadsDir: CONFIG.uploadsDir, filePaths: Array.isArray(filePath) ? filePath : [filePath] });
    // A customer may attach only files it uploaded itself, never another customer's or the server's own.
    if (billingAccountId(String(userId))) {
      const scope = await fs.promises.realpath(customerUploadDir(CONFIG.uploadsDir, userId)).catch(() => null);
      if (!scope || !paths.every((p) => isInsideDir(scope, p))) {
        return res.status(403).json({ error: 'upload_path_outside_customer_folder', message: 'Upload the file with POST /v1/uploads first, then attach the path it returns.' });
      }
    }

    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    const result = await withUserLimit(userId, () => withTabLock(tabId, async () => {
      const directInput = tabState.page.locator('input[type="file"]').first();
      let attachedVia = null;

      const trySetExistingInput = async () => {
        try {
          if (await directInput.count() > 0) {
            await directInput.setInputFiles(paths, { timeout: UPLOAD_INPUT_TIMEOUT_MS });
            return true;
          }
        } catch (e) {
          log('info', 'upload: setInputFiles on existing input failed', { error: e.message });
        }
        return false;
      };

      // Strategy 1: an <input type=file> already exists right now (an upload
      // panel was opened before this call) -> set files directly. setInputFiles
      // works on hidden inputs and skips the OS dialog entirely.
      if (await trySetExistingInput()) {
        attachedVia = 'direct_input';
      }

      // Strategy 2: activate the trigger element, then handle EITHER UI path:
      //   (a) the trigger opens the OS file chooser  -> answer the filechooser;
      //   (b) the trigger opens an in-app upload panel that mounts a hidden
      //       <input type=file> a beat later          -> setInputFiles on it.
      // LinkedIn A/B-tests both behaviors for the same "Photo" control, so we
      // arm the filechooser listener BEFORE clicking and then race it against
      // polling for a freshly-mounted input. Whichever resolves first wins.
      if (!attachedVia) {
        let locator;
        if (ref) {
          locator = refToLocator(tabState.page, ref, tabState.refs);
          if (!locator) {
            try {
              tabState.refs = await refreshTabRefs(tabState, { reason: 'pre_upload', timeoutMs: UPLOAD_REFS_TIMEOUT_MS });
            } catch (e) { /* proceed without refresh */ }
            locator = refToLocator(tabState.page, ref, tabState.refs);
          }
          if (!locator) {
            const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none';
            throw new StaleRefsError(ref, maxRef, tabState.refs.size);
          }
        } else if (selector) {
          locator = tabState.page.locator(selector);
        } else {
          const err = new Error('No input[type=file] present and no ref/selector trigger provided.');
          err.statusCode = 400;
          throw err;
        }

        // Arm the filechooser listener FIRST (catch a no-quotes rejection so an
        // unfired listener never crashes the handler), then activate the trigger.
        const fcPromise = tabState.page
          .waitForEvent('filechooser', { timeout: uploadTimeout })
          .catch(() => null);
        try {
          await locator.focus({ timeout: UPLOAD_FOCUS_TIMEOUT_MS });
          await tabState.page.keyboard.press('Enter');
        } catch (e) {
          try { await locator.click({ timeout: UPLOAD_CLICK_TIMEOUT_MS, force: true }); } catch (e2) { /* chooser/panel may still appear */ }
        }

        // The trigger may surface EITHER UI path (LinkedIn A/B-tests both, and
        // its "Add media" control opens a native chooser AND mounts a hidden
        // panel <input>). We must attach the file EXACTLY ONCE — attaching via
        // both paths produces a duplicate ("1 of 2") image. So this is a
        // PREFERENCE order, not a race:
        //   1. Poll for an in-app <input type=file> and setInputFiles on it
        //      (the reliable LinkedIn path -> via: panel_input).
        //   2. Only if no panel input ever mounts, fall back to the native
        //      chooser if it fired -> via: filechooser.
        const panelWindow = Math.max(UPLOAD_PANEL_POLL_MS, uploadTimeout - UPLOAD_PANEL_MARGIN_MS);
        const deadline = Date.now() + panelWindow;
        while (!attachedVia && Date.now() < deadline) {
          if (await trySetExistingInput()) { attachedVia = 'panel_input'; break; }
          await tabState.page.waitForTimeout(UPLOAD_PANEL_POLL_MS);
        }
        if (!attachedVia) {
          const fc = await fcPromise;
          if (fc) {
            try {
              await fc.setFiles(paths);
              attachedVia = 'filechooser';
            } catch (e) {
              log('info', 'upload: setFiles on filechooser failed', { error: e.message });
            }
          }
        }
        // If the panel path won, a native chooser may still have fired and be
        // sitting on fcPromise. fcPromise is already .catch()'d to null so it
        // can never reject; Playwright intercepts file choosers (no real OS
        // dialog is left open), so an un-actioned chooser is harmless and needs
        // no cancel() — which FileChooser doesn't expose in this PW version
        // anyway. Nothing to do here; documented so nobody re-adds a second
        // setFiles (that was the source of the duplicate-image bug).

        if (!attachedVia) {
          const err = new Error('Upload trigger did not open a file chooser or mount a file input.');
          err.statusCode = 422;
          throw err;
        }
      }

      // Allow the page to process the upload / render a preview.
      await tabState.page.waitForTimeout(UPLOAD_SETTLE_MS);

      // Refresh refs so the caller's next snapshot reflects the post-upload UI.
      try {
        tabState.refs = await refreshTabRefs(tabState, { reason: 'post_upload', timeoutMs: UPLOAD_REFS_TIMEOUT_MS });
      } catch (e) { tabState.refs = new Map(); }

      return { ok: true, attached: paths, via: attachedVia, refsAvailable: tabState.refs.size > 0 };
    }));

    log('info', 'uploaded', { reqId: req.reqId, tabId, attached: paths, via: result.via });
    pluginEvents.emit('tab:upload', { userId, tabId, paths });
    res.json(result);
  } catch (err) {
    log('error', 'upload failed', { reqId: req.reqId, tabId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Type
/**
 * @openapi
 * /tabs/{tabId}/type:
 *   post:
 *     tags: [Interaction]
 *     summary: Type text into an element
 *     description: Types text into a focused element or a specific ref/selector.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, text]
 *             properties:
 *               userId:
 *                 type: string
 *               ref:
 *                 type: string
 *               selector:
 *                 type: string
 *               text:
 *                 type: string
 *               clear:
 *                 type: boolean
 *                 description: Clear field before typing.
 *               submit:
 *                 type: boolean
 *                 description: Press Enter after typing.
 *     responses:
 *       200:
 *         description: Type result.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A 409 with error human_in_control means a person holds the tab; page changed or target became invalid; caller should take a fresh snapshot and retry.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// Login vault routes. Passwords go in once and are never returned.
/**
 * @openapi
 * /vault/logins:
 *   post:
 *     tags: [Sessions]
 *     summary: Save a login to the vault
 *     description: Stores a username and password, encrypted, for one user. The password is never returned by any route. allowedHosts limits which sites the login can be filled into.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, site, password]
 *             properties:
 *               userId:
 *                 type: string
 *               site:
 *                 type: string
 *               username:
 *                 type: string
 *               password:
 *                 type: string
 *               label:
 *                 type: string
 *               allowedHosts:
 *                 type: array
 *                 items:
 *                   type: string
 *     responses:
 *       201:
 *         description: Saved login, without the password.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Missing or invalid fields, or the vault is not configured.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/vault/logins', express.json({ limit: '16kb' }), (req, res) => {
  if (!vaultReady(res)) return;
  const { userId, site, username, password, label, allowedHosts } = req.body || {};
  if (!userId) return res.status(400).json({ error: 'userId required' });
  try {
    const saved = vault.save(normalizeUserId(userId), { site, username: username ?? '', password, label, allowedHosts });
    vault.audit('save', { userId: normalizeUserId(userId), loginId: saved.id });
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

/**
 * @openapi
 * /vault/logins:
 *   get:
 *     tags: [Sessions]
 *     summary: List saved logins for a user
 *     description: Lists the user's saved logins. Passwords are never included.
 *     parameters:
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Saved logins.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 logins:
 *                   type: array
 *                   items:
 *                     type: object
 *       400:
 *         description: userId missing.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/vault/logins', (req, res) => {
  if (!vaultReady(res)) return;
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: 'userId required' });
  res.json({ logins: vault.list(normalizeUserId(userId)) });
});

/**
 * @openapi
 * /vault/logins/{loginId}:
 *   delete:
 *     tags: [Sessions]
 *     summary: Delete a saved login
 *     parameters:
 *       - name: loginId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Deleted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *       404:
 *         description: No such login for this user.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.delete('/vault/logins/:loginId', (req, res) => {
  if (!vaultReady(res)) return;
  const userId = req.query.userId;
  if (!userId) return res.status(400).json({ error: 'userId required' });
  const removed = vault.remove(normalizeUserId(userId), req.params.loginId);
  if (!removed) return res.status(404).json({ error: 'login_not_found' });
  vault.audit('remove', { userId: normalizeUserId(userId), loginId: req.params.loginId });
  res.json({ ok: true });
});

// Fill a saved login into the tab's sign-in form. Works for a single page (email and password together)
// and for two steps (email, then password on the next page). The tab must be on an allowed host of the
// login, checked again at every step. The password goes from the vault to the page and is never returned,
// logged or stored. A page that asks for a code or a check returns status "needs_code" for a person to finish.
const LOGIN_FIELDS = {
  username: 'input[autocomplete="username"]:visible, input[type="email"]:visible, input[name*="user" i]:visible, input[name*="email" i]:visible, input[type="text"]:visible:not([autocomplete="one-time-code"]):not([name*="code" i]):not([name*="otp" i])',
  password: 'input[type="password"]:visible',
  code: 'input[autocomplete="one-time-code"]:visible, input[name*="otp" i]:visible, input[name*="code" i]:visible',
};
const MAX_LOGIN_STEPS = 4;

/**
 * @openapi
 * /tabs/{tabId}/vault/fill:
 *   post:
 *     tags: [Interaction]
 *     summary: Fill a saved login into the tab's sign-in form
 *     description: The password goes from the vault to the page and is never returned. The tab must be on an allowed host for the login, checked at every step. A page that asks for a code or a check returns status needs_code, and a person can finish it through handoff.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, loginId]
 *             properties:
 *               userId:
 *                 type: string
 *               loginId:
 *                 type: string
 *               submit:
 *                 type: boolean
 *               handoff:
 *                 type: boolean
 *               idleMs:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Fill result, with the status of the sign-in.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       404:
 *         description: Tab or login not found, or the page is not an allowed host.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person holds the tab (human_in_control).
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       429:
 *         description: This login was filled too often in the last minute.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/vault/fill', express.json({ limit: '4kb' }), async (req, res) => {
  if (!vaultReady(res)) return;
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  const { userId, loginId, submit = false, handoff = true, idleMs } = req.body || {};
  if (!userId || !loginId) return res.status(400).json({ error: 'userId and loginId required' });
  const uid = normalizeUserId(userId);
  const session = sessions.get(uid);
  const found = session && findTab(session, tabId);
  if (!found) return tabNotFoundResponse(res, tabId);
  session.lastAccess = Date.now();
  const { tabState } = found;
  const page = tabState.page;
  const audit = (status, extra = {}) => vault.audit('fill', { userId: uid, loginId, tabId, status, ...extra });

  if (!vault.allowFill(uid, loginId)) {
    audit('rate_limited');
    return res.status(429).json({ error: 'fill_rate_limited', detail: 'This login was filled too often in the last minute. Wait before trying again.' });
  }
  try {
    const host = new URL(page.url()).hostname;
    if (!vault.credentialsFor(uid, loginId, page.url())) {
      audit('refused_wrong_site', { host });
      return res.status(404).json({ error: 'login_not_for_this_site', detail: 'The current page is not an allowed host for this login.' });
    }
    const filled = [];
    let status = 'no_fields';
    let submitted = false;
    let usernameDone = false;
    let advanced = false;
    await withTabLock(tabId, async () => {
      for (let step = 1; step <= MAX_LOGIN_STEPS; step += 1) {
        // Checked at every step: a login that moves to a host outside the list stops here.
        const creds = vault.credentialsFor(uid, loginId, page.url());
        if (!creds) { status = 'left_allowed_host'; return; }
        const pw = page.locator(LOGIN_FIELDS.password).first();
        const un = page.locator(LOGIN_FIELDS.username).first();
        const code = page.locator(LOGIN_FIELDS.code).first();
        const hasPassword = (await pw.count()) > 0 && (await pw.isVisible());
        const hasUser = (await un.count()) > 0 && (await un.isVisible());

        if (hasUser && !usernameDone && creds.username) {
          await un.fill(creds.username, { timeout: 10000 });
          usernameDone = true;
          filled.push('username');
        }
        if (hasPassword) {
          await pw.fill(creds.password, { timeout: 10000 });
          filled.push('password');
          status = 'password_filled';
          if (submit) { await page.keyboard.press('Enter'); submitted = true; }
          return;
        }
        if (usernameDone && hasUser && !advanced) {
          // Email is in, but the password is on the next page: move on once. Never resubmit the same email.
          advanced = true;
          await page.keyboard.press('Enter');
          submitted = true;
          await page.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {});
          await page.waitForSelector(`${LOGIN_FIELDS.password}, ${LOGIN_FIELDS.code}`, { timeout: 10000 }).catch(() => {});
          continue;
        }
        if ((await code.count()) > 0 && (await code.isVisible())) { status = 'needs_code'; return; }
        status = usernameDone ? 'username_only' : 'no_fields';
        return;
      }
      status = 'steps_exhausted';
    });

    if (status === 'no_fields') { audit(status); return res.status(422).json({ error: 'no_login_fields', detail: 'No sign-in fields on this page.', filled, status }); }
    if (status === 'left_allowed_host') { audit(status, { host, filled }); return res.status(409).json({ error: 'left_allowed_host', detail: 'The page moved to a host this login is not allowed on. Nothing more was filled.', filled, status }); }

    // A code is needed: hand the tab to the person in the live view, the same way a checkpoint does.
    let handoffInfo = null;
    if (status === 'needs_code' && handoff !== false) {
      const control = setHuman(tabId, { reason: HANDOFF_REASON_BY_STATE.two_factor, idleMs });
      handoffInfo = { mode: 'human', until: new Date(control.until).toISOString(), reason: control.reason };
    }
    audit(status, { filled, submitted, host });
    res.json({ ok: status === 'password_filled', status, filled, submitted, handoff: handoffInfo });
  } catch (err) {
    audit('error');
    log('error', 'vault fill failed', { reqId: req.reqId, error: err.message });
    res.status(500).json({ error: 'vault_fill_failed', detail: 'The login could not be filled. Check that the form is on the page.' });
  }
});

app.post('/tabs/:tabId/type', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  
  try {
    const { userId, ref, selector, text, mode = 'fill', delay = 30, submit = false, pressEnter = false } = req.body;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    if (mode !== 'fill' && mode !== 'keyboard') {
      return res.status(400).json({ error: "mode must be 'fill' or 'keyboard'" });
    }
    if (typeof text !== 'string') {
      return res.status(400).json({ error: 'text is required' });
    }
    // keyboard mode: ref/selector are optional (types into current focus)
    if (mode === 'fill' && !ref && !selector) {
      return res.status(400).json({ error: 'ref or selector required for mode=fill' });
    }
    const selectorErr = selectorValidationError(selector);
    if (selectorErr) throw invalidSelectorError(selectorErr);
    const shouldSubmit = submit || pressEnter;
    
    await withTabLock(tabId, async () => {
      // Resolve and focus the target if ref/selector provided
      let locator = null;
      if (ref) {
        locator = refToLocator(tabState.page, ref, tabState.refs);
        if (!locator) {
          log('info', 'auto-refreshing refs before type', { ref, hadRefs: tabState.refs.size, mode });
          tabState.refs = await refreshTabRefs(tabState, { reason: 'type' });
          locator = refToLocator(tabState.page, ref, tabState.refs);
        }
        if (!locator) { const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none'; throw new StaleRefsError(ref, maxRef, tabState.refs.size); }
      }
      
      if (mode === 'fill') {
        if (locator) {
          await fillLocator(locator, text);
        } else {
          await fillLocator(tabState.page.locator(selector), text);
        }
      } else {
        // keyboard mode -- char-by-char real key events (required for Ember/contenteditable)
        if (locator) {
          await locator.focus({ timeout: 10000 });
        } else if (selector) {
          await tabState.page.focus(selector, { timeout: 10000 });
        }
        await tabState.page.keyboard.type(text, { delay });
      }
      if (shouldSubmit) await tabState.page.keyboard.press('Enter');
    });
    
    pluginEvents.emit('tab:type', typeEventPayload({ userId: req.body.userId, tabId, text: req.body.text, ref: req.body.ref, mode: req.body.mode }));
    res.json({ ok: true });
  } catch (err) {
    log('error', 'type failed', { reqId: req.reqId, error: err.message });
    if (err.message?.includes('timed out') || err.message?.includes('not an <input>')) {
      try {
        const session = sessions.get(normalizeUserId(req.body.userId));
        const found = session && findTab(session, tabId);
        if (found?.tabState?.page && !found.tabState.page.isClosed()) {
          found.tabState.refs = await refreshTabRefs(found.tabState, { reason: 'type_timeout' });
          found.tabState.lastSnapshot = null;
          return res.status(409).json({
            error: 'Page changed during type. Call snapshot to see the current state and retry with current refs.',
            code: 'page_changed',
            retryable: true,
            recovery: 'snapshot_then_retry',
            hint: 'The page may have changed. Call snapshot to see the current state and retry.',
            url: safePageUrl(found.tabState.page),
            refsCount: found.tabState.refs.size,
          });
        }
      } catch (refreshErr) {
        log('warn', 'post-timeout refresh failed', { error: refreshErr.message });
      }
    }
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/select:
 *   post:
 *     tags: [Interaction]
 *     summary: Select a native form option
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, option]
 *             properties:
 *               userId:
 *                 type: string
 *               ref:
 *                 type: string
 *               selector:
 *                 type: string
 *               option:
 *                 type: string
 *                 description: Visible option label or HTML value.
 *     responses:
 *       200:
 *         description: Option selected.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
// Select a native form option by its visible label or HTML value.
app.post('/tabs/:tabId/select', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  try {
    const { userId, ref, selector, option } = req.body;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    if ((!ref && !selector) || typeof option !== 'string' || !option) {
      return res.status(400).json({ error: 'ref or selector and a nonempty option are required' });
    }
    const selectorErr = selectorValidationError(selector);
    if (selectorErr) throw invalidSelectorError(selectorErr);
    session.lastAccess = Date.now();
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    await withTabLock(tabId, async () => {
      let locator = ref ? refToLocator(tabState.page, ref, tabState.refs) : tabState.page.locator(selector);
      if (!locator && ref) {
        tabState.refs = await refreshTabRefs(tabState, { reason: 'select' });
        locator = refToLocator(tabState.page, ref, tabState.refs);
      }
      if (!locator) throw new StaleRefsError(ref, `e${tabState.refs.size}`, tabState.refs.size);
      if (selector && await locator.count() === 0) {
        const error = new Error('Selector did not match any element. Call snapshot and use a current element ref or a matching selector.');
        error.statusCode = 422;
        throw error;
      }
      await selectOption(locator, option);
    });
    pluginEvents.emit('tab:select', { userId, tabId, ref, option });
    res.json({ ok: true });
  } catch (err) {
    log('error', 'select failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Press key
/**
 * @openapi
 * /tabs/{tabId}/press:
 *   post:
 *     tags: [Interaction]
 *     summary: Press a keyboard key
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, key]
 *             properties:
 *               userId:
 *                 type: string
 *               key:
 *                 type: string
 *                 description: Key name (e.g. "Enter", "Escape", "Tab").
 *     responses:
 *       200:
 *         description: Key pressed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
app.post('/tabs/:tabId/press', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  
  try {
    const { userId, key } = req.body;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    const normalizedKey = normalizeBrowserKey(key);
    
    await withTabLock(tabId, async () => {
      await tabState.page.keyboard.press(normalizedKey);
    });
    
    pluginEvents.emit('tab:press', { userId, tabId, key: normalizedKey });
    res.json({ ok: true });
  } catch (err) {
    log('error', 'press failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Scroll
/**
 * @openapi
 * /tabs/{tabId}/init-script:
 *   post:
 *     tags: [Interaction]
 *     summary: Register a script that runs before every navigation
 *     description: >
 *       Adds a persistent init script to the tab's page. It executes in the page
 *       context before any page script on every subsequent navigation, which is the
 *       only reliable way to install fetch/XHR hooks that must catch the first
 *       request after a full reload. Scripts accumulate: each call adds one more,
 *       and they are dropped when the tab is destroyed. Requires the same bearer
 *       token as /tabs/{tabId}/evaluate, since the script runs arbitrary JS.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, script]
 *             properties:
 *               userId:
 *                 type: string
 *               script:
 *                 type: string
 *                 description: JavaScript source evaluated in the page context before every navigation.
 *               world:
 *                 type: string
 *                 enum: [main, isolated]
 *                 default: main
 *                 description: >
 *                   main installs the script in the page's own JavaScript world, so a fetch or
 *                   XHR hook sees the page's requests. isolated installs it in Camoufox's
 *                   sandbox, where the page cannot see it and it cannot patch what the page uses.
 *     responses:
 *       200:
 *         description: Init script registered.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 scriptLen:
 *                   type: integer
 *       400:
 *         description: Missing userId or empty script.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Missing or invalid bearer token.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/init-script', authMiddleware(), express.json({ limit: '256kb' }), async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  try {
    const { userId, script } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    if (typeof script !== 'string' || !script.trim()) return res.status(400).json({ error: 'script (string) required' });
    const worldError = evaluateWorldError(req.body.world);
    if (worldError) return res.status(400).json({ error: worldError });

    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    await withTabLock(req.params.tabId, async () => {
      await tabState.page.addInitScript({ content: sourceForWorld(script, req.body.world) });
    });

    pluginEvents.emit('tab:init-script', { userId, tabId: req.params.tabId, scriptLen: script.length });
    res.json({ ok: true, scriptLen: script.length });
  } catch (err) {
    log('error', 'init-script failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/scroll:
 *   post:
 *     tags: [Interaction]
 *     summary: Scroll the page
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               direction:
 *                 type: string
 *                 description: '"up" or "down" (default "down").'
 *               amount:
 *                 type: integer
 *                 description: Pixels to scroll.
 *     responses:
 *       200:
 *         description: Scroll result.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/scroll', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  try {
    const { userId, direction = 'down', amount = 500 } = req.body;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    await withTabLock(req.params.tabId, async () => {
      await scrollPage(tabState.page, direction, amount, { wheelTimeoutMs: SCROLL_WHEEL_TIMEOUT_MS, log });
      await tabState.page.waitForTimeout(300);
    });
    
    pluginEvents.emit('tab:scroll', { userId, tabId: req.params.tabId, direction, amount });
    res.json({ ok: true });
  } catch (err) {
    log('error', 'scroll failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/activate:
 *   post:
 *     tags: [Interaction]
 *     summary: Bring a tab to the front
 *     description: Make the tab the active/foreground page in its browser context. Useful when driving multiple tabs so input and screenshots target the intended tab.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Tab activated.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Missing userId.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       410:
 *         description: Tab was destroyed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/activate', async (req, res) => {
  const tabId = req.params.tabId;
  try {
    const { userId } = req.body || {};
    if (!userId) return res.status(400).json({ error: 'userId required' });

    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();

    await withUserLimit(userId, () => withTabLock(tabId, async () => {
      const currentSession = sessions.get(normalizeUserId(userId));
      const current = currentSession && findTab(currentSession, tabId);
      if (!current || current.tabState !== found.tabState || current.tabState.page?.isClosed?.()) {
        throw new Error('Tab destroyed');
      }
      current.tabState.toolCalls++;
      current.tabState.consecutiveTimeouts = 0;
      current.tabState.consecutiveFailures = 0;
      await current.tabState.page.bringToFront();
    }, HANDLER_TIMEOUT_MS, () => destroyTimedOutTab(session, tabId, 'operation_timeout', userId)));

    res.json({ ok: true, tabId });
  } catch (err) {
    log('error', 'tab activation failed', { reqId: req.reqId, tabId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Element-scoped mouse wheel (real Playwright wheel event at specific coordinates).
// Use this when page-level /scroll doesn't reach a nested scrollable container
// (e.g. virtualised feeds with anti-automation guards).
/**
 * @openapi
 * /tabs/{tabId}/mouse-wheel:
 *   post:
 *     tags: [Interaction]
 *     summary: Dispatch a real wheel event at element or coordinate
 *     description: >
 *       Moves the mouse to a target (resolved from a ref's bounding-box centre,
 *       an explicit (x, y) pair, or the viewport centre) and dispatches a real
 *       Playwright wheel event. Useful for nested scrollable containers that
 *       ignore programmatic scrollTop or JS-dispatched WheelEvents.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               ref:
 *                 type: string
 *                 description: Element ref (e.g. "e22"). Wheel is dispatched at its bounding-box centre.
 *               x:
 *                 type: number
 *                 description: Explicit x coordinate (ignored if ref is set).
 *               y:
 *                 type: number
 *                 description: Explicit y coordinate (ignored if ref is set).
 *               deltaX:
 *                 type: number
 *                 default: 0
 *                 description: Horizontal scroll delta (-100000..100000). At least one delta must be non-zero.
 *               deltaY:
 *                 type: number
 *                 default: 0
 *                 description: Vertical scroll delta (-100000..100000). At least one delta must be non-zero.
 *     responses:
 *       200:
 *         description: Wheel dispatched.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 x:
 *                   type: number
 *                 y:
 *                   type: number
 *                 deltaX:
 *                   type: number
 *                 deltaY:
 *                   type: number
 *       400:
 *         description: Missing userId, invalid coordinates/deltas, or both deltas are zero.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       422:
 *         description: Ref is stale or the element has no bounding box.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/mouse-wheel', async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId required' });

    const parsed = parseWheelParams(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error, code: parsed.code });
    const { ref, coords, deltaX, deltaY } = parsed.params;

    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    const result = await withTabLock(req.params.tabId, async () => {
      const wheelStart = Date.now();
      const remainingBudget = () => Math.max(0, HANDLER_TIMEOUT_MS - 2000 - (Date.now() - wheelStart));
      let targetX, targetY;
      if (ref) {
        let locator = refToLocator(tabState.page, ref, tabState.refs);
        if (!locator) {
          try {
            const preWheelBudget = Math.min(4000, remainingBudget());
            tabState.refs = await refreshTabRefs(tabState, { reason: 'pre_wheel', timeoutMs: preWheelBudget });
          } catch (e) {
            if (e.message !== 'pre_wheel_refs_timeout' && e.message !== 'buildRefs_timeout') throw e;
          }
          locator = refToLocator(tabState.page, ref, tabState.refs);
        }
        if (!locator) {
          const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none';
          throw new StaleRefsError(ref, maxRef, tabState.refs.size);
        }
        // Same bounded lookup as the click path: an unbounded boundingBox()
        // inherits Playwright's 30s default and eats the whole handler budget
        // when the element detached, turning a 422 into a 500. The message
        // avoids 'timed out after' so isTimeoutError() doesn't classify a
        // detached element as a navigation timeout and destroy the session.
        const bboxTimeout = Math.max(500, Math.min(3000, remainingBudget()));
        let box;
        try {
          box = await locator.boundingBox({ timeout: bboxTimeout });
        } catch {
          const detachedErr = new Error(`Element not actionable: no bounding box within ${bboxTimeout}ms (element likely detached after page change). Call snapshot to refresh refs and retry.`);
          detachedErr.statusCode = 422;
          throw detachedErr;
        }
        if (!box) throw new Error('Element not visible (no bounding box)');
        targetX = box.x + box.width / 2;
        targetY = box.y + box.height / 2;
      } else if (coords) {
        targetX = coords.x;
        targetY = coords.y;
      } else {
        const centre = await resolveViewportCenter(tabState.page);
        targetX = centre.x;
        targetY = centre.y;
      }

      await tabState.page.mouse.move(targetX, targetY);
      await tabState.page.waitForTimeout(50);
      await tabState.page.mouse.wheel(deltaX, deltaY);
      await tabState.page.waitForTimeout(300);

      return { x: Math.round(targetX), y: Math.round(targetY) };
    });

    pluginEvents.emit('tab:mouse-wheel', { userId, tabId: req.params.tabId, ref, deltaX, deltaY, ...result });
    res.json({ ok: true, ...result, deltaX, deltaY });
  } catch (err) {
    log('error', 'mouse-wheel failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Persistent init script that runs before every navigation in the tab's page context.
// Useful for installing fetch/XHR hooks that must catch the very first request after
// a full-page reload, where evaluate() injection arrives too late.

// Viewport
/**
 * @openapi
 * /tabs/{tabId}/viewport:
 *   post:
 *     tags: [Interaction]
 *     summary: Set the page viewport size
 *     description: >
 *       Physically resizes the page via Playwright's `page.setViewportSize`,
 *       triggering a real layout reflow. Use for responsive testing —
 *       `window.resizeTo()` is a no-op on non-popup windows.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, width, height]
 *             properties:
 *               userId:
 *                 type: string
 *               width:
 *                 type: integer
 *                 minimum: 100
 *                 maximum: 4000
 *               height:
 *                 type: integer
 *                 minimum: 100
 *                 maximum: 4000
 *     responses:
 *       200:
 *         description: Viewport set.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 width:
 *                   type: integer
 *                 height:
 *                   type: integer
 *       400:
 *         description: Width or height missing or out of range.
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       501:
 *         description: >
 *           Viewport control is unsupported on this browser build because the
 *           Juggler transport shim could not be installed. Returned with code
 *           `viewport_unsupported`.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/viewport', async (req, res) => {
  try {
    if (!viewportShimInstalled) {
      return res.status(501).json({
        error: 'viewport control unsupported on this browser build',
        code: 'viewport_unsupported',
      });
    }
    const { userId, width, height } = req.body;
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < 100 || height < 100 || width > 4000 || height > 4000) {
      return res.status(400).json({ error: 'width and height required (100..4000 px)' });
    }
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return res.status(404).json({ error: 'Tab not found' });
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    await tabState.page.setViewportSize({ width: Math.round(width), height: Math.round(height) });
    await tabState.page.waitForTimeout(150);

    pluginEvents.emit('tab:viewport', { userId, tabId: req.params.tabId, width, height });
    res.json({ ok: true, width: Math.round(width), height: Math.round(height) });
  } catch (err) {
    log('error', 'viewport failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Back
/**
 * @openapi
 * /tabs/{tabId}/back:
 *   post:
 *     tags: [Navigation]
 *     summary: Go back
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Navigated back.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 url:
 *                   type: string
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
app.post('/tabs/:tabId/back', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  
  try {
    const { userId } = req.body;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    const result = await withTabLock(tabId, async () => {
      try {
        await tabState.page.goBack({ timeout: 20000 });
      } catch (navErr) {
        // NS_BINDING_CANCELLED_OLD_LOAD: Firefox cancels the old load when going back.
        // The navigation itself succeeded -- just the prior page's load was interrupted.
        if (navErr.message && navErr.message.includes('NS_BINDING_CANCELLED')) {
          log('info', 'goBack cancelled old load (expected)', { reqId: req.reqId, tabId });
        } else {
          throw navErr;
        }
      }
      tabState.refs = await buildRefs(tabState.page);
      return { ok: true, url: tabState.page.url() };
    });
    
    res.json(result);
  } catch (err) {
    log('error', 'back failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Forward
/**
 * @openapi
 * /tabs/{tabId}/forward:
 *   post:
 *     tags: [Navigation]
 *     summary: Go forward
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Navigated forward.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 url:
 *                   type: string
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
app.post('/tabs/:tabId/forward', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  
  try {
    const { userId } = req.body;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    const result = await withTabLock(tabId, async () => {
      await tabState.page.goForward({ timeout: 10000 });
      tabState.refs = await buildRefs(tabState.page);
      return { ok: true, url: tabState.page.url() };
    });
    
    res.json(result);
  } catch (err) {
    log('error', 'forward failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Refresh
/**
 * @openapi
 * /tabs/{tabId}/refresh:
 *   post:
 *     tags: [Navigation]
 *     summary: Refresh page
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Page refreshed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 url:
 *                   type: string
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person is controlling this tab (handoff). Agent actions are refused until control returns.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   enum: [human_in_control]
 *                 message:
 *                   type: string
 *                 until:
 *                   type: string
 *                 reason:
 *                   type: string
 */
app.post('/tabs/:tabId/refresh', async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  const tabId = req.params.tabId;
  
  try {
    const { userId } = req.body;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    const result = await withTabLock(tabId, async () => {
      await tabState.page.reload({ timeout: 30000 });
      tabState.refs = await buildRefs(tabState.page);
      return { ok: true, url: tabState.page.url() };
    });
    
    res.json(result);
  } catch (err) {
    log('error', 'refresh failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Get links
/**
 * @openapi
 * /tabs/{tabId}/links:
 *   get:
 *     tags: [Content]
 *     summary: Extract page links
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Links extracted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 links:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       text:
 *                         type: string
 *                       href:
 *                         type: string
 *                       ref:
 *                         type: string
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/links', async (req, res) => {
  try {
    const userId = req.query.userId;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) {
      log('warn', 'links: tab not found', { reqId: req.reqId, tabId: req.params.tabId, userId, hasSession: !!session });
      return tabNotFoundResponse(res, req.params.tabId);
    }
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    const result = await withTabLock(req.params.tabId, async () => {
      const allLinks = await tabState.page.evaluate(() => {
        const links = [];
        document.querySelectorAll('a[href]').forEach(a => {
          const href = a.href;
          const text = a.textContent?.trim().slice(0, 100) || '';
          if (href && href.startsWith('http')) {
            links.push({ url: href, text });
          }
        });
        return links;
      });
      
      const total = allLinks.length;
      const paginated = allLinks.slice(offset, offset + limit);
      
      return {
        links: paginated,
        pagination: { total, offset, limit, hasMore: offset + limit < total }
      };
    });
    
    res.json(result);
  } catch (err) {
    log('error', 'links failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Fetch the currently displayed PDF through its existing browser context.
/**
 * @openapi
 * /tabs/{tabId}/fetch-current-resource:
 *   post:
 *     tags: [Content]
 *     summary: Save the current tab's PDF as a download artifact
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Saved PDF download artifact.
 *       404:
 *         description: Tab not found.
 *       415:
 *         description: Current resource is not a PDF.
 */
app.post('/tabs/:tabId/fetch-current-resource', async (req, res) => {
  try {
    const userId = req.body?.userId;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);
    const { tabState } = found;
    const url = tabState.page.url();
    if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: 'Current tab does not have an HTTP resource' });

    // Prefer the bytes the browser already received for the current document
    // (inline PDF); fall back to a Node-side refetch when unavailable.
    let body = null;
    let mimeType = null;
    let source = 'navigation_response';
    const inline = await readInlinePdfResponse(tabState, url);
    if (inline?.exceedsLimit) {
      return res.status(413).json({ error: `Current resource exceeds ${MAX_FETCHED_RESOURCE_BYTES} byte limit` });
    }
    if (inline) {
      ({ body, mimeType } = inline);
    } else {
      source = 'refetch';
      const response = await tabState.page.context().request.get(url);
      const headers = response.headers();
      mimeType = String(headers['content-type'] || '').split(';', 1)[0].toLowerCase();
      if (mimeType !== 'application/pdf') return res.status(415).json({ error: 'Current resource is not a PDF' });
      const declaredBytes = Number(headers['content-length']);
      if (Number.isFinite(declaredBytes) && declaredBytes > MAX_FETCHED_RESOURCE_BYTES) {
        return res.status(413).json({ error: `Current resource exceeds ${MAX_FETCHED_RESOURCE_BYTES} byte limit` });
      }
      body = await response.body();
    }
    if (body.length > MAX_FETCHED_RESOURCE_BYTES) {
      return res.status(413).json({ error: `Current resource exceeds ${MAX_FETCHED_RESOURCE_BYTES} byte limit` });
    }
    log('debug', 'fetch current resource', { reqId: req.reqId, source, bytes: body.length });
    const pathname = new URL(url).pathname;
    const filename = pathname.split('/').pop() || 'document.pdf';
    const download = await captureFetchedResource(tabState, {
      url,
      mimeType,
      filename,
      body,
      userId,
      tabId: req.params.tabId,
    });
    tabState.toolCalls++;
    session.lastAccess = Date.now();
    res.json({ tabId: req.params.tabId, download });
  } catch (err) {
    failuresTotal.labels(classifyError(err), 'fetch_current_resource').inc();
    log('error', 'fetch current resource failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Get captured downloads
/**
 * @openapi
 * /tabs/{tabId}/downloads:
 *   get:
 *     tags: [Content]
 *     summary: List tab downloads
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Downloads list.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 downloads:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       filename:
 *                         type: string
 *                       url:
 *                         type: string
 *                       state:
 *                         type: string
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/downloads', async (req, res) => {
  try {
    const userId = req.query.userId;
    const includeData = req.query.includeData === 'true';
    const consume = req.query.consume === 'true';
    const maxBytesRaw = Number(req.query.maxBytes);
    const maxBytes = Number.isFinite(maxBytesRaw) && maxBytesRaw > 0 ? maxBytesRaw : MAX_DOWNLOAD_INLINE_BYTES;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++;

    const downloads = await getDownloadsList(tabState, {
      includeData,
      maxBytes,
      downloadUrl: (downloadId) => `/tabs/${encodeURIComponent(req.params.tabId)}/downloads/${encodeURIComponent(downloadId)}/content?userId=${encodeURIComponent(userId)}`,
    });

    if (consume) {
      await clearTabDownloads(tabState);
    }

    res.json({ tabId: req.params.tabId, downloads });
  } catch (err) {
    failuresTotal.labels(classifyError(err), 'downloads').inc();
    log('error', 'downloads failed', { reqId: req.reqId, error: err.message });
    res.status(500).json({ error: safeError(err) });
  }
});

/**
 * @openapi
 * /tabs/{tabId}/downloads/{downloadId}/content:
 *   get:
 *     tags: [Content]
 *     summary: Fetch a completed download
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *       - name: downloadId
 *         in: path
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - name: userId
 *         in: query
 *         required: true
 *         schema: { type: string }
 *       - name: Range
 *         in: header
 *         required: false
 *         description: A single byte range (for example, `bytes=0-1023`).
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Complete download bytes.
 *         headers:
 *           Accept-Ranges:
 *             schema: { type: string, enum: [bytes] }
 *           Content-Length:
 *             schema: { type: integer }
 *           Content-Disposition:
 *             schema: { type: string }
 *         content:
 *           application/octet-stream:
 *             schema: { type: string, format: binary }
 *       206:
 *         description: Requested byte range.
 *         headers:
 *           Accept-Ranges:
 *             schema: { type: string, enum: [bytes] }
 *           Content-Range:
 *             schema: { type: string }
 *           Content-Length:
 *             schema: { type: integer }
 *         content:
 *           application/octet-stream:
 *             schema: { type: string, format: binary }
 *       416:
 *         description: Malformed, multiple, or unsatisfiable byte range.
 *         headers:
 *           Content-Range:
 *             schema: { type: string }
 *       404:
 *         description: Download is unknown, expired, failed, or unavailable.
 *         content:
 *           application/json:
 *             schema: { $ref: '#/components/schemas/Error' }
 *   head:
 *     tags: [Content]
 *     summary: Fetch completed download headers
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema: { type: string }
 *       - name: downloadId
 *         in: path
 *         required: true
 *         schema: { type: string, format: uuid }
 *       - name: userId
 *         in: query
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Complete download headers.
 *         headers:
 *           Accept-Ranges:
 *             schema: { type: string, enum: [bytes] }
 *           Content-Length:
 *             schema: { type: integer }
 *           Content-Disposition:
 *             schema: { type: string }
 *       404:
 *         description: Download is unknown, expired, failed, or unavailable.
 */
async function downloadContentHandler(req, res) {
  try {
    const userId = req.query.userId;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);
    const result = await openDownloadContent(found.tabState, req.params.downloadId, userId);
    if (!result) return res.status(404).json({ error: 'Download not found' });
    return await sendDownloadContent(req, res, result);
  } catch (err) {
    failuresTotal.labels(classifyError(err), 'download_content').inc();
    log('error', 'download content failed', { reqId: req.reqId, error: err.message });
    if (res.headersSent) {
      if (!res.destroyed) res.destroy();
      return;
    }
    return res.status(404).json({ error: 'Download not found' });
  }
}

app.head('/tabs/:tabId/downloads/:downloadId/content', downloadContentHandler);
app.get('/tabs/:tabId/downloads/:downloadId/content', downloadContentHandler);

// Get image elements from current page
/**
 * @openapi
 * /tabs/{tabId}/images:
 *   get:
 *     tags: [Content]
 *     summary: Extract page images
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Images extracted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 images:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       src:
 *                         type: string
 *                       alt:
 *                         type: string
 *                       width:
 *                         type: integer
 *                       height:
 *                         type: integer
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/images', async (req, res) => {
  try {
    const userId = req.query.userId;
    const includeData = req.query.includeData === 'true';
    const maxBytesRaw = Number(req.query.maxBytes);
    const limitRaw = Number(req.query.limit);
    const maxBytes = Number.isFinite(maxBytesRaw) && maxBytesRaw > 0 ? maxBytesRaw : MAX_DOWNLOAD_INLINE_BYTES;
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 20) : 8;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();

    const { tabState } = found;
    tabState.toolCalls++;

    const images = await extractPageImages(tabState.page, { includeData, maxBytes, limit });

    res.json({ tabId: req.params.tabId, images });
  } catch (err) {
    failuresTotal.labels(classifyError(err), 'images').inc();
    log('error', 'images failed', { reqId: req.reqId, error: err.message });
    res.status(500).json({ error: safeError(err) });
  }
});

// Screenshot
/**
 * @openapi
 * /tabs/{tabId}/screenshot:
 *   get:
 *     tags: [Content]
 *     summary: Take a screenshot
 *     description: Returns a base64-encoded PNG screenshot.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *       - name: fullPage
 *         in: query
 *         required: false
 *         description: Capture the full scrollable page instead of the viewport.
 *         schema:
 *           type: boolean
 *           default: false
 *     responses:
 *       200:
 *         description: Screenshot.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 screenshot:
 *                   type: object
 *                   properties:
 *                     data:
 *                       type: string
 *                     mimeType:
 *                       type: string
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/screenshot', async (req, res) => {
  try {
    const userId = req.query.userId;
    const fullPage = req.query.fullPage === 'true';
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState } = found;
    const buffer = await tabState.page.screenshot({ type: 'png', fullPage });
    pluginEvents.emit('tab:screenshot', { userId, tabId: req.params.tabId, buffer });
    res.set('Content-Type', 'image/png');
    res.send(buffer);
  } catch (err) {
    log('error', 'screenshot failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Stats
/**
 * @openapi
 * /tabs/{tabId}/stats:
 *   get:
 *     tags: [Tabs]
 *     summary: Tab statistics
 *     description: Returns tab metadata including URL, tool call count, visited URLs, download/failure counts.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tab stats.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 tabId:
 *                   type: string
 *                 url:
 *                   type: string
 *                 toolCalls:
 *                   type: integer
 *                 visitedUrls:
 *                   type: array
 *                   items:
 *                     type: string
 *                 downloadCount:
 *                   type: integer
 *                 consecutiveFailures:
 *                   type: integer
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/stats', async (req, res) => {
  try {
    const userId = req.query.userId;
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);
    session.lastAccess = Date.now();
    
    const { tabState, listItemId } = found;
    res.json({
      tabId: req.params.tabId,
      sessionKey: listItemId,
      listItemId, // Legacy compatibility
      url: tabState.page.url(),
      visitedUrls: Array.from(tabState.visitedUrls),
      downloadsCount: Array.isArray(tabState.downloads) ? tabState.downloads.length : 0,
      toolCalls: tabState.toolCalls,
      refsCount: tabState.refs.size
    });
  } catch (err) {
    log('error', 'stats failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Evaluate JavaScript in page context
/**
 * @openapi
 * /tabs/{tabId}/evaluate:
 *   post:
 *     tags: [Interaction]
 *     summary: Evaluate JavaScript in tab
 *     description: Runs arbitrary JS in the page context and returns the result.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, expression]
 *             properties:
 *               userId:
 *                 type: string
 *               expression:
 *                 type: string
 *                 description: >
 *                   JavaScript expression to evaluate. This is an expression, not a
 *                   function body: a top-level `return` is a syntax error. Wrap
 *                   statements in an IIFE — `(() => { ... return x; })()` — and note
 *                   that a bare arrow function (`() => x`, uncalled) evaluates to a
 *                   function object and serializes to no result.
 *                 example: document.title
 *               timeoutMs:
 *                 type: integer
 *                 minimum: 1000
 *                 maximum: 900000
 *                 description: Deadline for this evaluate. Defaults to the handler timeout. A timeout keeps the tab.
 *               world:
 *                 type: string
 *                 enum: [main, isolated]
 *                 default: main
 *                 description: >
 *                   main runs in the page's own JavaScript world, so page globals such as
 *                   app state are visible. isolated runs in Camoufox's sandbox, which shares
 *                   the DOM but cannot see or be seen by page scripts. An expression that
 *                   starts with `mw:` runs in the main world either way.
 *     responses:
 *       504:
 *         description: The evaluate passed timeoutMs (code evaluate_timeout). The tab is kept and the script may still be running.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       200:
 *         description: Evaluation result.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 result: {}
 *       400:
 *         description: >
 *           Bad request. `code: invalid_expression` means the expression did not
 *           compile (for example a top-level `return`); it is not retryable until the
 *           caller fixes the JavaScript.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A 409 with error human_in_control means a person holds the tab; page navigated while evaluating; caller should retry once the page settles.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       503:
 *         description: Browser session expired; caller should retry to get a fresh session.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/evaluate', express.json({ limit: CONFIG.evaluateMaxBodySize }), async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  try {
    const { userId, expression } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    if (!expression) return res.status(400).json({ error: 'expression is required' });
    const worldError = evaluateWorldError(req.body.world);
    if (worldError) return res.status(400).json({ error: worldError });
    const source = sourceForWorld(expression, req.body.world);
    const timeoutMs = req.body.timeoutMs ?? requestTimeoutMs();
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > EVALUATE_MAX_TIMEOUT_MS) {
      return res.status(400).json({ error: `timeoutMs must be an integer from 1000 to ${EVALUATE_MAX_TIMEOUT_MS}` });
    }

    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);

    session.lastAccess = Date.now();
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    pluginEvents.emit('tab:evaluate', { userId, tabId: req.params.tabId, expression });
    // The idle reapers count tool calls, not running scripts, so a running evaluate holds its tab
    // busy until it settles or reaches its deadline (a script may never settle).
    const evaluate = () => {
      const running = { until: Date.now() + timeoutMs };
      (tabState.evaluating ??= new Set()).add(running);
      return tabState.page.evaluate(source).finally(() => tabState.evaluating.delete(running));
    };
    // A slow script is the caller's, not a stuck tab: on timeout the tab and its page stay up.
    // Evaluate never takes the per-tab lock: a stuck script must not block other evaluates on the
    // same tab. Playwright tolerates concurrent page.evaluate; the lock hardening still serializes
    // the mutating operations (click/type/navigate) where overlapping CDP calls corrupt state.
    const result = await withUserLimit(userId, () => withTimeout(evaluate(), timeoutMs, 'action'));
    pluginEvents.emit('tab:evaluated', { userId, tabId: req.params.tabId, result });
    log('info', 'evaluate', { reqId: req.reqId, tabId: req.params.tabId, userId, resultType: typeof result });
    res.json({ ok: true, result });
  } catch (err) {
    log('error', 'evaluate failed', { reqId: req.reqId, tabId: req.params.tabId, error: err.message });
    if (isTimeoutError(err)) {
      return res.status(504).json({
        error: `${err.message}; the tab was kept and the script may still be running in the page`,
        code: 'evaluate_timeout', retryable: false, tabKept: true,
      });
    }
    handleRouteError(err, req, res);
  }
});

// Structured extraction. One route, two modes:
//   - schema: { userId, schema } reads the fields the schema names, using the
//     element refs from the last snapshot. Existing behaviour, unchanged.
//   - kinds:  { userId, kinds? } reads tables, prices, JSON-LD and listings from
//     the page itself. Read-only, and it needs no snapshot.
/**
 * @openapi
 * /tabs/{tabId}/extract:
 *   post:
 *     tags: [Content]
 *     summary: Extract data from a page as JSON
 *     description: >
 *       Two modes. Send schema for the fields it names (uses refs from the
 *       last snapshot; returns 409 if there is none). Send kinds, or nothing,
 *       to read the page itself: tables (with headers), prices, schema.org
 *       JSON-LD and listings. Kinds mode is read-only and needs no snapshot.
 *       Refused with 409 human_in_control while a person holds the tab. Send
 *       either schema or kinds, not both.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               schema:
 *                 type: object
 *                 description: JSON Schema (type object) with x-ref hints. Schema mode.
 *               kinds:
 *                 type: array
 *                 description: Kinds mode. Any of tables, prices, json_ld, listings. Defaults to all.
 *                 items:
 *                   type: string
 *                   enum: [tables, prices, json_ld, listings]
 *     responses:
 *       200:
 *         description: Extracted data. Schema mode returns data; kinds mode returns the requested parts.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   description: Schema mode result.
 *                 url:
 *                   type: string
 *                 title:
 *                   type: string
 *                 tables:
 *                   type: array
 *                   items:
 *                     type: object
 *                 prices:
 *                   type: array
 *                   items:
 *                     type: object
 *                 json_ld:
 *                   type: object
 *                 listings:
 *                   type: array
 *                   items:
 *                     type: object
 *       400:
 *         description: Invalid request (missing userId, bad schema or kinds, or both schema and kinds).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: A person holds the tab, or (schema mode) no refs yet.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                 snapshot:
 *                   type: string
 *                   nullable: true
 *       422:
 *         description: Schema mode could not satisfy a required property.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 error:
 *                   type: string
 *                 snapshot:
 *                   type: string
 *                   nullable: true
 *       500:
 *         description: Internal server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/extract', express.json({ limit: '256kb' }), async (req, res) => {
  const blocked = agentActionBlock(req.params.tabId);
  if (blocked) return res.status(409).json(blocked);
  try {
    const { userId, schema, kinds } = req.body || {};
    if (!userId) return res.status(400).json({ error: 'userId is required' });
    if (schema !== undefined && kinds !== undefined) {
      return res.status(400).json({ error: 'send either schema or kinds, not both' });
    }

    const schemaMode = schema !== undefined;
    let requested = EXTRACT_KINDS;
    if (schemaMode) {
      const check = validateExtractSchema(schema);
      if (!check.ok) return res.status(400).json({ error: check.error });
    } else {
      requested = kinds === undefined ? EXTRACT_KINDS : kinds;
      if (!Array.isArray(requested) || requested.length === 0 || !requested.every((k) => EXTRACT_KINDS.includes(k))) {
        return res.status(400).json({ error: `kinds must be one or more of: ${EXTRACT_KINDS.join(', ')}` });
      }
    }

    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId || req.body?.tabId);

    session.lastAccess = Date.now();
    const { tabState } = found;
    tabState.toolCalls++;
    tabState.consecutiveTimeouts = 0;

    if (schemaMode) {
      if (!tabState.refs || tabState.refs.size === 0) {
        return res.status(409).json({
          error: 'no refs available -- call GET /tabs/:tabId/snapshot first to build the ref table',
          snapshot: tabState.lastSnapshot || null,
        });
      }
      try {
        const data = extractDeterministic({ schema, refs: tabState.refs });
        log('info', 'extract', { reqId: req.reqId, tabId: req.params.tabId, userId, keys: Object.keys(data) });
        return res.json({ ok: true, data });
      } catch (extractErr) {
        log('warn', 'extract failed', { reqId: req.reqId, error: extractErr.message });
        return res.status(422).json({ ok: false, error: extractErr.message, snapshot: tabState.lastSnapshot || null });
      }
    }

    // Read-only: collectPageData clicks, types and changes nothing on the page.
    const raw = await withTimeout(tabState.page.evaluate(collectPageData), 15000, 'extract');
    const data = buildExtraction(raw, requested);
    log('info', 'page extracted', {
      reqId: req.reqId,
      tabId: req.params.tabId,
      kinds: requested,
      tables: data.tables?.length,
      prices: data.prices?.length,
      listings: data.listings?.length,
    });
    return res.json({ ok: true, ...data });
  } catch (err) {
    failuresTotal.labels(classifyError(err), 'extract').inc();
    log('error', 'extract error', { reqId: req.reqId, error: err.message });
    res.status(500).json({ error: safeError(err) });
  }
});

// Close tab
/**
 * @openapi
 * /tabs/{tabId}:
 *   delete:
 *     tags: [Tabs]
 *     summary: Close a tab
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Tab closed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.delete('/tabs/:tabId', async (req, res) => {
  try {
    const userId = req.query.userId || req.body?.userId;
    if (!userId) return res.status(400).json({ error: 'userId required (query or body)' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (found) {
      // Report the close before any await, so a failed page close still stops billing.
      found.group.delete(req.params.tabId);
      reportTabClosed(userId, req.params.tabId, 'closed');
      if (found.tabState.navigateAbort) found.tabState.navigateAbort.abort();
      openTabs.close(req.params.tabId);
      setAgent(req.params.tabId);
      { const _l = tabLocks.get(req.params.tabId); if (_l) _l.drain(); tabLocks.delete(req.params.tabId); refreshTabLockQueueDepth(); }
      dropEmptyTabGroup(session, found.listItemId, found.group);
      refreshActiveTabsGauge();
      log('info', 'tab closed', { reqId: req.reqId, tabId: req.params.tabId, userId });
      // Answer now. The page closes after the client has its answer, so release is not held up by Firefox.
      res.json({ ok: true });
      try {
        await clearTabDownloads(found.tabState);
        await safePageClose(found.tabState.page);
      } catch (closeErr) {
        log('warn', 'tab page close failed after response', { reqId: req.reqId, tabId: req.params.tabId, error: closeErr.message });
      }
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    log('error', 'tab close failed', { reqId: req.reqId, error: err.message });
    if (res.headersSent) return;
    handleRouteError(err, req, res);
  }
});

// Handoff: a person takes over a tab while the agent waits
/**
 * @openapi
 * /tabs/{tabId}/handoff:
 *   post:
 *     tags: [Interaction]
 *     summary: Hand a tab to a person
 *     description: >
 *       Pauses agent actions on the tab. Action routes return 409
 *       human_in_control until the handoff ends. The person works in the live
 *       view: create a control link with POST /live-viewer/links and
 *       control set to true. The handoff ends when the person presses Done, when
 *       the agent calls /handoff/release, or after idleMs with no input. Only the
 *       tab owner (userId) can start a handoff. Starting a new handoff replaces
 *       an active one.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               reason:
 *                 type: string
 *                 description: Shown to the person and in 409 responses. Max 200 characters.
 *               idleMs:
 *                 type: integer
 *                 description: Idle time before control returns to the agent. Clamped to 10 seconds to 30 minutes. Default 10 minutes.
 *     responses:
 *       200:
 *         description: Handoff started.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 mode:
 *                   type: string
 *                   enum: [human]
 *                 until:
 *                   type: string
 *                   format: date-time
 *                 reason:
 *                   type: string
 *       400:
 *         description: userId missing.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/handoff', (req, res) => {
  try {
    const userId = req.body?.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);

    const control = setHuman(req.params.tabId, { reason: req.body?.reason, idleMs: req.body?.idleMs });
    log('info', 'handoff started', { reqId: req.reqId, tabId: req.params.tabId, userId });
    res.json({
      ok: true,
      mode: 'human',
      until: new Date(control.until).toISOString(),
      reason: control.reason,
    });
  } catch (err) {
    log('error', 'handoff start failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/handoff/release:
 *   post:
 *     tags: [Interaction]
 *     summary: Return a tab to the agent
 *     description: >
 *       Ends an active handoff so agent actions work again. Safe to call when no
 *       handoff is active.
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Tab returned to the agent.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 mode:
 *                   type: string
 *                   enum: [agent]
 *       400:
 *         description: userId missing.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/handoff/release', (req, res) => {
  try {
    const userId = req.body?.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);

    setAgent(req.params.tabId);
    log('info', 'handoff released', { reqId: req.reqId, tabId: req.params.tabId, userId });
    pluginEvents.emit('handoff:ended', { userId: normalizeUserId(userId), tabId: req.params.tabId, reason: 'released' });
    res.json({ ok: true, mode: 'agent' });
  } catch (err) {
    log('error', 'handoff release failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/control:
 *   get:
 *     tags: [Interaction]
 *     summary: Read who controls a tab
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Current control mode.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 mode:
 *                   type: string
 *                   enum: [agent, human]
 *                 until:
 *                   type: string
 *                   format: date-time
 *                   description: Present when mode is human.
 *                 reason:
 *                   type: string
 *                   description: Present when mode is human.
 *       400:
 *         description: userId missing.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/tabs/:tabId/control', (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);

    const control = getControl(req.params.tabId);
    if (control.mode !== 'human') return res.json({ mode: 'agent' });
    res.json({ mode: 'human', until: new Date(control.until).toISOString(), reason: control.reason });
  } catch (err) {
    log('error', 'control read failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

/**
 * @openapi
 * /tabs/{tabId}/checkpoint:
 *   post:
 *     tags: [Interaction]
 *     summary: Check the page and hand off to a person when one is needed
 *     description: >
 *       Reads the page state. When the page is a captcha, a sign-in wall or a
 *       verification-code prompt, starts a handoff so the agent pauses and a
 *       person can act. Other page states never start a handoff. Idempotent: if
 *       a handoff is already active, nothing new starts. To give the person a
 *       link, create a control link with POST /live-viewer/links (control true).
 *     parameters:
 *       - name: tabId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId]
 *             properties:
 *               userId:
 *                 type: string
 *               idleMs:
 *                 type: integer
 *                 description: Idle time before control returns to the agent. Clamped to 10 seconds to 30 minutes.
 *     responses:
 *       200:
 *         description: Page state, and the handoff if one is active.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 state:
 *                   type: object
 *                   properties:
 *                     kind:
 *                       type: string
 *                       enum: [captcha, block, two_factor, login_wall, consent, no_results, ok]
 *                     reasons:
 *                       type: array
 *                       items:
 *                         type: string
 *                 started:
 *                   type: boolean
 *                   description: True when this call started a new handoff.
 *                 handoff:
 *                   type: object
 *                   properties:
 *                     mode:
 *                       type: string
 *                       enum: [agent, human]
 *                     until:
 *                       type: string
 *                       format: date-time
 *                     reason:
 *                       type: string
 *       400:
 *         description: userId missing.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/:tabId/checkpoint', async (req, res) => {
  try {
    const userId = req.body?.userId;
    if (!userId) return res.status(400).json({ error: 'userId required' });
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, req.params.tabId);
    if (!found) return tabNotFoundResponse(res, req.params.tabId);
    session.lastAccess = Date.now();

    const page = found.tabState.page;
    const { title, text } = await withTimeout((async () => ({
      title: await page.title().catch(() => ''),
      text: await page.evaluate(() => ((document.body && document.body.innerText) || '').slice(0, 20000)).catch(() => ''),
    }))(), 10000, 'page state');
    const state = classifyPageState({ url: page.url(), title, text });

    let control = getControl(req.params.tabId);
    let started = false;
    const reason = HANDOFF_REASON_BY_STATE[state.kind];
    if (reason && control.mode !== 'human') {
      control = setHuman(req.params.tabId, { reason, idleMs: req.body?.idleMs });
      started = true;
      log('info', 'handoff started by checkpoint', { reqId: req.reqId, tabId: req.params.tabId, userId, kind: state.kind });
    }

    res.json({
      ok: true,
      state,
      started,
      handoff: control.mode === 'human'
        ? { mode: 'human', until: new Date(control.until).toISOString(), reason: control.reason }
        : { mode: 'agent' },
    });
  } catch (err) {
    log('error', 'checkpoint failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Close tab group
/**
 * @openapi
 * /tabs/group/{listItemId}:
 *   delete:
 *     tags: [Tabs]
 *     summary: Close all tabs in a group
 *     parameters:
 *       - name: listItemId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Group closed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 closed:
 *                   type: integer
 *       404:
 *         description: Session not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.delete('/tabs/group/:listItemId', async (req, res) => {
  try {
    const userId = req.query.userId || req.body?.userId;
    if (!userId) return res.status(400).json({ error: 'userId required (query or body)' });
    const session = sessions.get(normalizeUserId(userId));
    const group = session?.tabGroups.get(req.params.listItemId);
    if (group) {
      for (const [tabId, tabState] of group) {
        reportTabClosed(userId, tabId, 'closed');
        await clearTabDownloads(tabState);
        await safePageClose(tabState.page);
        const lock = tabLocks.get(tabId);
        if (lock) {
          lock.drain();
          tabLocks.delete(tabId);
        }
        group.delete(tabId);
      }
      // Do not remove a replacement group registered under the same key.
      dropEmptyTabGroup(session, req.params.listItemId, group);
      refreshTabLockQueueDepth();
      refreshActiveTabsGauge();
      log('info', 'tab group closed', { reqId: req.reqId, listItemId: req.params.listItemId, userId });
    }
    res.json({ ok: true });
  } catch (err) {
    log('error', 'tab group close failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// List trace files for a session
/**
 * @openapi
 * /sessions/{userId}/traces:
 *   get:
 *     tags: [Sessions]
 *     summary: List trace files
 *     description: Returns all Playwright trace zip files for the given user session, sorted newest first.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: Session owner identifier.
 *     responses:
 *       200:
 *         description: Trace list.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 traces:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       filename:
 *                         type: string
 *                       sizeBytes:
 *                         type: integer
 *                       createdAt:
 *                         type: number
 *                       modifiedAt:
 *                         type: number
 *       403:
 *         description: Forbidden.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/sessions/:userId/traces', authMiddleware(), async (req, res) => {
  try {
    const userId = normalizeUserId(req.params.userId);
    const traces = await listUserTraces(CONFIG.tracesDir, userId);
    res.json({ traces });
  } catch (err) {
    log('error', 'list traces failed', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

// Stream one trace file
/**
 * @openapi
 * /sessions/{userId}/traces/{filename}:
 *   get:
 *     tags: [Sessions]
 *     summary: Download a trace file
 *     description: Streams a Playwright trace zip for viewing in trace.playwright.dev.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: Session owner identifier.
 *       - name: filename
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: Trace zip filename.
 *     responses:
 *       200:
 *         description: Trace zip stream.
 *         content:
 *           application/zip:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Invalid filename.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Trace not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/sessions/:userId/traces/:filename', authMiddleware(), async (req, res) => {
  try {
    const userId = normalizeUserId(req.params.userId);
    const full = resolveTracePath(CONFIG.tracesDir, userId, req.params.filename);
    if (!full) return res.status(400).json({ error: 'invalid filename' });
    const st = await statTrace(full);
    if (!st) return res.status(404).json({ error: 'not found' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Length', String(st.size));
    const stream = fs.createReadStream(full);
    stream.on('error', (err) => {
      if (!res.headersSent) res.status(404).json({ error: 'not found' });
      else res.destroy();
    });
    stream.pipe(res);
  } catch (err) {
    log('error', 'stream trace failed', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

// Delete one trace file
/**
 * @openapi
 * /sessions/{userId}/traces/{filename}:
 *   delete:
 *     tags: [Sessions]
 *     summary: Delete a trace file
 *     description: Removes a specific Playwright trace zip from the server.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: Session owner identifier.
 *       - name: filename
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *         description: Trace zip filename.
 *     responses:
 *       200:
 *         description: Trace deleted.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *       400:
 *         description: Invalid filename.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Trace not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Server error.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.delete('/sessions/:userId/traces/:filename', authMiddleware(), async (req, res) => {
  try {
    const userId = normalizeUserId(req.params.userId);
    const full = resolveTracePath(CONFIG.tracesDir, userId, req.params.filename);
    if (!full) return res.status(400).json({ error: 'invalid filename' });
    try {
      await deleteTrace(full);
    } catch (err) {
      if (err.code === 'ENOENT') return res.status(404).json({ error: 'not found' });
      throw err;
    }
    res.json({ ok: true });
  } catch (err) {
    log('error', 'delete trace failed', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

// Close session
/**
 * @openapi
 * /sessions/{userId}:
 *   delete:
 *     tags: [Sessions]
 *     summary: Destroy a user session
 *     description: Closes all tabs and cleans up state for the given userId.
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Session destroyed.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 closed:
 *                   type: integer
 *       404:
 *         description: Session not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// --- Plan assignment (trusted callers only) ---

/**
 * @openapi
 * /internal/users/{userId}/plan:
 *   post:
 *     tags: [Sessions]
 *     summary: Set a user's capacity plan
 *     description: Sets which plan a user's limits come from. Only the billing service may call this. It must send the internal secret in the x-chusky-internal header. Customer API keys cannot change a plan. Route is off when no internal secret is configured.
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: x-chusky-internal
 *         in: header
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [plan]
 *             properties:
 *               plan:
 *                 type: string
 *     responses:
 *       200:
 *         description: Plan set.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 plan:
 *                   type: string
 *                 limits:
 *                   type: object
 *       400:
 *         description: Unknown plan.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Route off, or wrong secret.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/internal/users/:userId/plan', express.json({ limit: '2kb' }), (req, res) => {
  const secret = CONFIG.internalSecret;
  const sent = String(req.get('x-chusky-internal') || '');
  if (!secret || !_timingSafeCompare(sent, secret)) return res.status(404).json({ error: 'not found' });
  const userId = normalizeUserId(req.params.userId);
  const name = String(req.body?.plan || '');
  if (!planLimits.setPlan(userId, name)) {
    return res.status(400).json({ error: `unknown plan; use one of: ${planLimits.names().join(', ')}` });
  }
  res.json({ plan: name, limits: planLimits.limitsFor(userId) });
});

// --- Reconnect: what is still open for a user ---

/**
 * @openapi
 * /sessions/{userId}/status:
 *   get:
 *     tags: [Sessions]
 *     summary: Find the open tabs for a user after a reconnect
 *     description: Use this after a client restart or a dropped connection. It lists the user's open session and every tab in it, with the tab id to use in later calls, the URL and title, who holds the tab, and when the idle session will close. Nothing is changed. The browser keeps running between client connections, so the client can continue with the same tab ids.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Session state. active is false when the user has no open session.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 active:
 *                   type: boolean
 *                 sessionKeys:
 *                   type: array
 *                   items:
 *                     type: string
 *                 tabs:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       tabId:
 *                         type: string
 *                       sessionKey:
 *                         type: string
 *                       url:
 *                         type: string
 *                       title:
 *                         type: string
 *                       control:
 *                         type: object
 *                         description: mode is agent or human. For human, until is the expiry time in ms.
 *                 lastActivityAt:
 *                   type: integer
 *                   nullable: true
 *                 idleCloseAt:
 *                   type: integer
 *                   nullable: true
 *                   description: Time in ms when the session closes if nothing else happens.
 *                 proxy:
 *                   type: object
 *                   description: Proxy location settings and usage totals for this user, when a proxy is configured.
 */
app.get('/sessions/:userId/status', authMiddleware(), async (req, res) => {
  try {
    const userId = normalizeUserId(req.params.userId);
    const session = sessions.get(userId);
    const proxy = proxyPool ? { geo: proxyUsage.getGeo(userId), usage: proxyUsage.getUsage(userId) } : undefined;
    if (!session) return res.json({ active: false, sessionKeys: [], tabs: [], lastActivityAt: null, idleCloseAt: null, plan: planLimits.limitsFor(userId), proxy });

    const tabs = [];
    const sessionKeys = [];
    for (const [sessionKey, group] of session.tabGroups) {
      sessionKeys.push(sessionKey);
      for (const [tabId, tabState] of group) {
        const page = tabState.page;
        tabs.push({
          tabId,
          sessionKey,
          url: page?.isClosed?.() ? '' : (page?.url?.() || ''),
          title: page && !page.isClosed?.() ? await page.title().catch(() => '') : '',
          control: getControl(tabId),
        });
      }
    }
    const idleCloseAt = session.lastAccess + CONFIG.sessionTimeoutMs;
    res.json({
      active: true,
      sessionKeys,
      tabs,
      lastActivityAt: session.lastAccess,
      idleCloseAt,
      plan: planLimits.limitsFor(userId),
      proxy,
    });
  } catch (err) {
    log('error', 'session status failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// --- Per-user proxy location and usage ---

/**
 * @openapi
 * /sessions/{userId}/proxy:
 *   post:
 *     tags: [Sessions]
 *     summary: Set the proxy location for a user
 *     description: Sets the country, state, city, zip and session length used the next time a proxied session is created for this user. Send an empty body to clear the settings. Changes do not move a session that is already open; close the session to apply them now.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               country:
 *                 type: string
 *                 description: Two-letter country code, for example us or gb.
 *               state:
 *                 type: string
 *               city:
 *                 type: string
 *               zip:
 *                 type: string
 *               sessionDurationMinutes:
 *                 type: integer
 *                 description: How long one proxy IP is kept. 1 to 1440.
 *     responses:
 *       200:
 *         description: Settings in effect for this user.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 proxy:
 *                   type: object
 */
app.post('/sessions/:userId/proxy', authMiddleware(), express.json({ limit: '4kb' }), (req, res) => {
  if (!proxyPool) return res.status(409).json({ error: 'proxy not configured' });
  const userId = normalizeUserId(req.params.userId);
  const geo = pickProxyGeo(req.body || {});
  proxyUsage.setGeo(userId, geo);
  res.json({ proxy: proxyUsage.getGeo(userId) });
});

/**
 * @openapi
 * /sessions/{userId}/proxy-usage:
 *   get:
 *     tags: [Sessions]
 *     summary: Proxy bytes used by a user
 *     description: Total bytes that passed through the proxy for this user since metering began. Counts request and response headers and bodies.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Usage totals.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 bytes:
 *                   type: integer
 *                 requests:
 *                   type: integer
 *                 updatedAt:
 *                   type: string
 *                   nullable: true
 */
app.get('/sessions/:userId/proxy-usage', authMiddleware(), (req, res) => {
  res.json(proxyUsage.getUsage(normalizeUserId(req.params.userId)));
});

// --- Session replay: signed links to the Playwright trace viewer ---
// Stable across restarts: derived from a secret that is set on the server (never from a random value).
const replaySecret = makeReplaySecret(CONFIG.apiKey || CONFIG.accessKey || CONFIG.storageKey);
app.use('/replay', express.static(traceViewerDir(), { index: 'index.html', fallthrough: true }));

/**
 * @openapi
 * /sessions/{userId}/traces/{filename}/replay:
 *   post:
 *     tags: [Sessions]
 *     summary: Create a replay link for a trace
 *     description: Returns a short-lived link that opens the trace in the Playwright trace viewer. The link carries a signed token, not the access key, so it can be opened in a browser.
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *       - name: filename
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               ttlMs:
 *                 type: integer
 *                 description: Link lifetime in milliseconds. Default 15 minutes, maximum 1 hour.
 *     responses:
 *       200:
 *         description: Replay link.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 url:
 *                   type: string
 *                   description: Path on this server. Prefix it with the server base URL.
 *                 expiresAt:
 *                   type: integer
 *       400:
 *         description: Invalid filename.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Trace not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/sessions/:userId/traces/:filename/replay', authMiddleware(), async (req, res) => {
  try {
    const userId = normalizeUserId(req.params.userId);
    const full = resolveTracePath(CONFIG.tracesDir, userId, req.params.filename);
    if (!full) return res.status(400).json({ error: 'invalid filename' });
    if (!(await statTrace(full))) return res.status(404).json({ error: 'not found' });
    const expiresAt = Date.now() + replayTtlMs(req.body?.ttlMs);
    const token = signReplayToken(replaySecret, { userId, filename: req.params.filename, expiresAt });
    res.json({ url: `/replay/?trace=${encodeURIComponent(`/replay/t/${token}`)}`, expiresAt });
  } catch (err) {
    log('error', 'replay link failed', { error: err.message });
    res.status(500).json({ error: err.message });
  }
});

/**
 * @openapi
 * /replay/t/{token}:
 *   get:
 *     tags: [Sessions]
 *     summary: Stream a trace for the replay viewer
 *     description: Serves the trace zip named by a valid, unexpired replay token. No access key is needed; the token is the credential.
 *     parameters:
 *       - name: token
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Trace zip.
 *         content:
 *           application/zip:
 *             schema:
 *               type: string
 *               format: binary
 *       404:
 *         description: Token invalid, expired, or trace gone.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/replay/t/:token', async (req, res) => {
  const claim = verifyReplayToken(replaySecret, req.params.token);
  if (!claim) return res.status(404).json({ error: 'not found' });
  const full = resolveTracePath(CONFIG.tracesDir, claim.userId, claim.filename);
  const st = full ? await statTrace(full) : null;
  if (!st) return res.status(404).json({ error: 'not found' });
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Length', String(st.size));
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(full).on('error', () => res.destroy()).pipe(res);
});

app.delete('/sessions/:userId', async (req, res) => {
  try {
    const userId = normalizeUserId(req.params.userId);
    const session = sessions.get(userId);
    if (session) {
      await closeSession(userId, session, { reason: 'api_delete_session', clearDownloads: true, clearLocks: true });
      log('info', 'session closed', { userId });
    }
    if (sessions.size === 0) scheduleBrowserIdleShutdown();
    res.json({ ok: true });
  } catch (err) {
    log('error', 'session close failed', { error: err.message });
    handleRouteError(err, req, res);
  }
});

// Customer uploads are kept for a day, then removed.
setInterval(() => {
  sweepOldUploads(CONFIG.uploadsDir, { maxAgeMs: 24 * 3600 * 1000 }).catch(() => {});
}, 3600 * 1000);

// Safety net: a customer tab the ledger still counts as open, but that no session holds, was closed
// without a report. Report it now, so billing stops instead of waiting for the frontend's cap.
setInterval(() => {
  const liveTabIds = new Set();
  for (const session of sessions.values()) {
    for (const group of session.tabGroups.values()) for (const tabId of group.keys()) liveTabIds.add(tabId);
  }
  for (const orphan of findOrphanTabs({ ledger: openTabs.entries(), liveTabIds })) {
    log('warn', 'reporting a tab that was closed without a report', { tabId: orphan.tabId, openedAt: orphan.openedAt });
    reportTabClosed(orphan.userId, orphan.tabId, 'reaped');
  }
}, 60000);
/**
 * @openapi
 * /sessions/{userId}/keepalive:
 *   put:
 *     tags: [Sessions]
 *     summary: Keep a user's tabs and session from expiring for idleness
 *     description: |
 *       Until the deadline, the tab inactivity reaper and the session timeout skip this userId, for work that makes
 *       no API calls, such as a person signing in over VNC. Memory pressure handling, crashed-tab reaping and
 *       DELETE /sessions/{userId} are unchanged. userIds listed in CHUSKY_KEEPALIVE_USERS are always kept.
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: false
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               minutes:
 *                 type: number
 *                 description: How long to keep the session, above 0 and at most 1440.
 *                 default: 120
 *     responses:
 *       200:
 *         description: Kept alive until the returned time.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 userId:
 *                   type: string
 *                 until:
 *                   type: string
 *                   format: date-time
 *       400:
 *         description: Invalid minutes.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *   delete:
 *     tags: [Sessions]
 *     summary: End a keep-alive
 *     description: The userId expires for idleness again. A userId listed in CHUSKY_KEEPALIVE_USERS stays kept.
 *     parameters:
 *       - name: userId
 *         in: path
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Keep-alive ended.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 userId:
 *                   type: string
 *                 ended:
 *                   type: boolean
 *                 standing:
 *                   type: boolean
 */
app.put('/sessions/:userId/keepalive', authMiddleware(), (req, res) => {
  const minutes = req.body?.minutes ?? KEEPALIVE_DEFAULT_MINUTES;
  if (!validKeepaliveMinutes(minutes)) {
    return res.status(400).json({ error: `minutes must be a number above 0 and at most ${KEEPALIVE_MAX_MINUTES}` });
  }
  const userId = normalizeUserId(req.params.userId);
  const until = new Date(keepAlive.keep(userId, minutes)).toISOString();
  log('info', 'session kept alive', { userId, until });
  res.json({ ok: true, userId, until });
});

app.delete('/sessions/:userId/keepalive', authMiddleware(), (req, res) => {
  const userId = normalizeUserId(req.params.userId);
  const ended = keepAlive.end(userId);
  log('info', 'session keep-alive ended', { userId, ended });
  res.json({ ok: true, userId, ended, standing: keepAlive.isStanding(userId) });
});

// Cleanup stale sessions
setInterval(() => {
  const now = Date.now();
  for (const [userId, session] of Array.from(sessions.entries())) {
    const evaluating = Array.from(session.tabGroups.values()).some((group) =>
      Array.from(group.values()).some((tabState) => isEvaluating(tabState, now)));
    if (evaluating) session.lastAccess = now;
    if (keepAlive.isKeptAlive(userId, now)) session.lastAccess = now;
    if (SESSION_TIMEOUT_MS > 0 && now - session.lastAccess > SESSION_TIMEOUT_MS) {
      session._closing = true;
      const idleMs = now - session.lastAccess;
      sessionsExpiredTotal.inc();
      pluginEvents.emit('session:expired', { userId, idleMs });
      closeSession(userId, session, { reason: 'session_timeout', clearDownloads: true, clearLocks: true }).catch(() => {});
      log('info', 'session expired', { userId });
    }
  }
  // When all sessions gone, start idle timer to kill browser
  if (sessions.size === 0) {
    scheduleBrowserIdleShutdown();
  }
  refreshTabLockQueueDepth();
}, 60_000);

// Memory pressure eviction (Fly.io only) — evict oldest session when RAM is high.
// Prevents Camoufox OOM by proactively freeing BrowserContexts.
if (FLY_MACHINE_ID) {
  const MEMORY_HIGH_WATERMARK = 0.80;
  setInterval(() => {
    let totalMem = os.totalmem();
    let freeMem = os.freemem();
    let usedRatio = 1 - (freeMem / totalMem);

    // Evict sessions in a loop until memory drops below the watermark
    // or no more sessions remain. closeSession is async but memory
    // reclamation (context.close → Firefox frees pages) starts immediately.
    let evicted = 0;
    while (usedRatio >= MEMORY_HIGH_WATERMARK && sessions.size > 0) {
      let oldestKey = null;
      let oldestAccess = Infinity;
      for (const [key, session] of sessions) {
        if (session._closing || hasActivePageLeases(session)) continue;
        if (session.lastAccess < oldestAccess) {
          oldestAccess = session.lastAccess;
          oldestKey = key;
        }
      }
      if (!oldestKey) break;
      const session = sessions.get(oldestKey);
      const idleMs = Date.now() - session.lastAccess;
      log('warn', 'memory pressure eviction', {
        userId: oldestKey,
        usedPct: (usedRatio * 100).toFixed(1),
        freeMb: Math.round(freeMem / 1048576),
        idleMs,
        sessions: sessions.size,
      });
      session._closing = true;
      sessionsExpiredTotal.inc();
      closeSession(oldestKey, session, {
        reason: 'memory_pressure', clearDownloads: true, clearLocks: true,
      }).catch(() => {});
      evicted++;
      // Re-check after marking session for closure
      freeMem = os.freemem();
      usedRatio = 1 - (freeMem / totalMem);
    }
  }, 30_000);
}

// Per-tab inactivity reaper — close tabs idle for TAB_INACTIVITY_MS
setInterval(() => {
  const now = Date.now();
  for (const [userId, session] of sessions) {
    for (const [listItemId, group] of session.tabGroups) {
      for (const [tabId, tabState] of group) {
        if (!tabState._lastReaperCheck || isEvaluating(tabState, now) || keepAlive.isKeptAlive(userId, now)) {
          tabState._lastReaperCheck = now;
          tabState._lastReaperToolCalls = tabState.toolCalls;
          continue;
        }
        if (tabState.toolCalls === tabState._lastReaperToolCalls) {
          const idleMs = now - tabState._lastReaperCheck;
          // A crashed page keeps holding a content-process slot for as long as
          // it stays registered; waiting out the full idle timeout only delays
          // the leak. Reap crashed tabs after a short quiet period instead —
          // long enough that an in-flight call which just surfaced the crash
          // (and will retry on a new tab) has time to finish.
          const reapAfterMs = tabState.crashed ? Math.min(60_000, TAB_INACTIVITY_MS) : TAB_INACTIVITY_MS;
          if (idleMs >= reapAfterMs) {
            tabsReapedTotal.inc();
            log('info', 'tab reaped (inactive)', { userId, tabId, listItemId, idleMs, toolCalls: tabState.toolCalls, crashed: !!tabState.crashed });
            safePageClose(tabState.page);
            group.delete(tabId);
            { const _l = tabLocks.get(tabId); if (_l) _l.drain(); tabLocks.delete(tabId); }
            refreshTabLockQueueDepth();
            refreshActiveTabsGauge();
          }
        } else {
          tabState._lastReaperCheck = now;
          tabState._lastReaperToolCalls = tabState.toolCalls;
        }
      }
      if (group.size === 0) {
        session.tabGroups.delete(listItemId);
      }
    }
    // Clean up sessions with zero tabs remaining -- free browser context memory
    if (session.tabGroups.size === 0 && !hasActivePageLeases(session)) {
      session._closing = true;
      log('info', 'session empty after tab reaper, closing', { userId });
      closeSession(userId, session, { reason: 'tab_reaper_empty_session', clearDownloads: true, clearLocks: true }).catch(() => {});
      sessionsExpiredTotal.inc();
    }
  }
  if (sessions.size === 0) scheduleBrowserIdleShutdown();
}, 60_000);

// Orphan page reaper -- force-closes Playwright pages that survived a safePageClose
// timeout or were otherwise dropped from tabGroups tracking. Without this, leaked
// pages starve Firefox of DOM threads and eventually block new tab creation.
setInterval(() => {
  let reaped = 0;
  for (const session of sessions.values()) {
    if (session._closing) continue;
    let contextPages;
    try {
      contextPages = session.context.pages();
    } catch (_) {
      continue; // context already dead
    }
    const registered = new Set();
    for (const group of session.tabGroups.values()) {
      for (const tabState of group.values()) registered.add(tabState.page);
    }
    for (const page of contextPages) {
      if (!registered.has(page) && !isPageLeased(session, page)) {
        reaped++;
        page.removeAllListeners();
        page.close({ runBeforeUnload: false }).catch(() => {});
      }
    }
  }
  if (reaped > 0) log('warn', 'orphan page reaper closed leaked pages', { reaped });
}, 60_000);

// Memory pressure restart -- when either Node native (non-heap) memory or the
// Camoufox process tree grows past its threshold, restart the browser to
// release the leaked memory.
//
// Idle phase (no sessions): kill the browser directly; the next request
// relaunches it. This prevents idle Firefox children from holding most of the
// VM RAM while Node reports zero sessions/tabs.
//
// Active phase (sessions open): close the sessions first so in-flight and
// follow-up requests see a clean 503 (session_expired) instead of a half-dead
// context, and clients recreate their session on retry. Without this branch,
// a leaking browser with a live session would never be restarted until the
// session went idle, and could OOM the host in the meantime.
//
// Note: if the threshold is hit while sessions are routinely reopened at the
// same scale, this will restart in a loop — the log lines below make that
// visible; in that case raise BROWSER_RSS_RESTART_THRESHOLD_MB.
//
// Two guards keep this from thrashing:
//  - _memPressureInFlight: only one memory restart runs at a time, since the
//    active-phase session close can itself stall on the hung storageState call
//    we are trying to recover from, and the 30s timer would otherwise re-enter
//    and run a second concurrent teardown of the same sessions.
//  - MEM_PRESSURE_RESTART_COOLDOWN_MS: skip the whole check for a while after a
//    restart. A just-killed Camoufox tree lingers for tens of seconds, and the
//    name-based RSS fallback sums old + new firefox processes by name, so a
//    fresh browser can look instantly over-threshold and get re-killed.
const MEM_PRESSURE_RESTART_COOLDOWN_MS = 120_000;
let _memPressureInFlight = false;
setInterval(async () => {
  if (_memPressureInFlight) return;
  try {
    if (!browser) return;
    if (_lastBrowserRestartAt && (Date.now() - _lastBrowserRestartAt) < MEM_PRESSURE_RESTART_COOLDOWN_MS) return;
    const idle = sessions.size === 0;
    const mem = process.memoryUsage();
    const nativeMemMb = Math.round((mem.rss - mem.heapUsed) / 1048576);
    // During the post-restart window the name fallback is unreliable (it would
    // count a dying old tree); the cooldown above already excludes that window,
    // so by here the PID-tree reading is the trustworthy source.
    const browserRssMb = browserProcessTreeRssMb(_browserPid()) ?? browserProcessNameRssMb();

    let reason = null;
    if (browserRssMb !== null && browserRssMb >= CONFIG.browserRssRestartThresholdMb) {
      reason = 'browser_rss_pressure';
      log('warn', 'browser rss pressure, restarting browser', {
        browserRssMb,
        thresholdMb: CONFIG.browserRssRestartThresholdMb,
        idle,
        sessions: sessions.size,
      });
    } else if (idle) {
      // Native-memory baseline is only meaningful within one browser launch
      // cycle (it is reset in closeBrowserFully), so track it when idle.
      if (_nativeMemBaseline === null) {
        _nativeMemBaseline = nativeMemMb;
        return;
      }
      const growth = nativeMemMb - _nativeMemBaseline;
      if (growth >= NATIVE_MEM_RESTART_THRESHOLD_MB) {
        reason = 'memory_pressure';
        log('warn', 'native memory pressure, restarting browser', {
          baselineMb: _nativeMemBaseline,
          currentMb: nativeMemMb,
          growthMb: growth,
          thresholdMb: NATIVE_MEM_RESTART_THRESHOLD_MB,
        });
      }
    }
    if (!reason) return;

    _memPressureInFlight = true;
    browserRestartsTotal.labels(reason).inc();
    if (!idle) {
      try {
        await closeAllSessions(`memory_pressure:${reason}`, { clearDownloads: true, clearLocks: true });
      } catch (err) {
        log('warn', 'memory pressure session close failed', { error: err.message });
      }
    }
    try {
      await closeBrowserFully(reason);
    } catch (err) {
      log('error', 'memory pressure browser close failed', { reason, error: err.message });
    }
  } catch (err) {
    log('warn', 'memory pressure check failed', { error: err.message });
  } finally {
    _memPressureInFlight = false;
  }
}, 30_000);

// =============================================================================
// OpenClaw-compatible endpoint aliases
// These allow camoufox to be used as a profile backend for OpenClaw's browser tool
// =============================================================================

// GET / - Status (passive -- does not launch browser)
/**
 * @openapi
 * /:
 *   get:
 *     tags: [System]
 *     summary: Server status
 *     description: Returns basic server liveness and browser state.
 *     responses:
 *       200:
 *         description: Server status.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 enabled:
 *                   type: boolean
 *                 running:
 *                   type: boolean
 *                 engine:
 *                   type: string
 *                 browserConnected:
 *                   type: boolean
 *                 browserRunning:
 *                   type: boolean
 */
app.get('/', (req, res) => {
  const running = browser !== null && (browser.isConnected?.() ?? false);
  res.json({ 
    ok: true,
    enabled: true,
    running,
    engine: 'camoufox',
    browserConnected: running,
    browserRunning: running,
  });
});

// GET /tabs - List all tabs (OpenClaw expects this)
/**
 * @openapi
 * /tabs:
 *   get:
 *     tags: [Tabs]
 *     summary: List open tabs
 *     description: Returns all tabs for a given userId.
 *     parameters:
 *       - name: userId
 *         in: query
 *         schema:
 *           type: string
 *         description: Filter by session owner.
 *     responses:
 *       200:
 *         description: Tab list.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 running:
 *                   type: boolean
 *                 tabs:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       tabId:
 *                         type: string
 *                       targetId:
 *                         type: string
 *                       url:
 *                         type: string
 *                       title:
 *                         type: string
 *                       listItemId:
 *                         type: string
 */
app.get('/tabs', async (req, res) => {
  try {
    const userId = req.query.userId;
    const session = sessions.get(normalizeUserId(userId));
    
    if (!session) {
      return res.json({ running: true, tabs: [] });
    }
    
    const tabs = [];
    for (const [listItemId, group] of session.tabGroups) {
      for (const [tabId, tabState] of group) {
        tabs.push({
          targetId: tabId,
          tabId,
          url: tabState.page.url(),
          title: await tabState.page.title().catch(() => ''),
          listItemId
        });
      }
    }
    
    res.json({ running: true, tabs });
  } catch (err) {
    log('error', 'list tabs failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// POST /tabs/open - Open tab (alias for POST /tabs, OpenClaw format)
/**
 * @openapi
 * /tabs/open:
 *   post:
 *     tags: [Legacy]
 *     summary: Open tab (OpenClaw format)
 *     deprecated: true
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, url]
 *             properties:
 *               userId:
 *                 type: string
 *               url:
 *                 type: string
 *               listItemId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Tab opened.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/tabs/open', async (req, res) => {
  try {
    const { url, userId, listItemId = 'default' } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }
    if (!url) {
      return res.status(400).json({ error: 'url is required' });
    }
    
    const urlErr = validateUrl(url);
    if (urlErr) return res.status(400).json({ error: urlErr });
    
    let session = await getSession(userId);
    
    // Recycle oldest tab when limits are reached instead of rejecting
    let totalTabs = 0;
    for (const g of session.tabGroups.values()) totalTabs += g.size;
    if (totalTabs >= planLimits.limitsFor(normalizeUserId(userId)).maxTabsPerSession || getTotalTabCount() >= MAX_TABS_GLOBAL) {
      const recycled = await recycleOldestTab(session, req.reqId, userId, listItemId);
      if (!recycled) {
        return res.status(429).json({ error: 'Maximum tabs per session reached' });
      }
    }
    
    let group = getTabGroup(session, listItemId);
    
    let { page, lease } = await createLeasedPage(session);
    const tabId = fly.makeTabId();
    let tabState = createTabState(page);
    attachDownloadListener(tabState, tabId, log, pluginEvents, userId);
    group.set(tabId, tabState);
    releasePageLease(session, lease);
    attachPopupHandler(page, userId, listItemId);
    refreshActiveTabsGauge();
    
    try {
      await withPageLoadDuration('open_url', () => navigatePage(page, url));
      recordNavSuccess(userId);
    } catch (navErr) {
      if ((isProxyError(navErr) || isTimeoutError(navErr)) && proxyPool?.canRotateSessions) {
        log('warn', 'tab open failed, retrying with fresh proxy', {
          reqId: req.reqId, tabId, error: navErr.message,
        });
        browserRestartsTotal.labels('proxy_retry').inc();
        const key = normalizeUserId(userId);
        const oldSession = sessions.get(key);
        if (oldSession) {
          await closeSession(key, oldSession, { reason: 'proxy_retry_rotate', clearDownloads: true, clearLocks: true });
        }
        session = await getSession(userId);
        group = getTabGroup(session, listItemId);
        ({ page, lease } = await createLeasedPage(session));
        tabState = createTabState(page);
        attachDownloadListener(tabState, tabId, log, pluginEvents, userId);
        group.set(tabId, tabState);
        releasePageLease(session, lease);
        attachPopupHandler(page, userId, listItemId);
        refreshActiveTabsGauge();
        await withPageLoadDuration('open_url', () => navigatePage(page, url));
        recordNavSuccess(userId);
      } else {
        if (recordNavFailure(userId)) {
          await recoverUserSession(userId, 'tab_open_nav_failure');
        }
        throw navErr;
      }
    }
    tabState.visitedUrls.add(url);
    
    log('info', 'openclaw tab opened', { reqId: req.reqId, tabId, url: page.url() });
    res.json({ 
      ok: true,
      targetId: tabId,
      tabId,
      url: page.url(),
      title: await page.title().catch(() => '')
    });
  } catch (err) {
    log('error', 'openclaw tab open failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// POST /start - Start browser (OpenClaw expects this)
/**
 * @openapi
 * /start:
 *   post:
 *     tags: [Browser]
 *     summary: Start browser
 *     description: Ensures the browser process is running. Idempotent.
 *     responses:
 *       200:
 *         description: Browser started.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 profile:
 *                   type: string
 *       500:
 *         description: Launch failed.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/start', async (req, res) => {
  try {
    await ensureBrowser();
    res.json({ ok: true, profile: 'camoufox' });
  } catch (err) {
    failuresTotal.labels('browser_launch', 'start').inc();
    res.status(500).json({ ok: false, error: safeError(err) });
  }
});

// POST /stop - Stop browser (OpenClaw expects this)
/**
 * @openapi
 * /stop:
 *   post:
 *     tags: [Browser]
 *     summary: Stop browser
 *     description: Stops the browser and closes all sessions. Requires x-admin-key header.
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Browser stopped.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 ok:
 *                   type: boolean
 *                 stopped:
 *                   type: boolean
 *                 profile:
 *                   type: string
 *       403:
 *         description: Forbidden.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/stop', async (req, res) => {
  try {
    const adminKey = req.headers['x-admin-key'];
    if (!adminKey || !timingSafeCompare(adminKey, CONFIG.adminKey)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    await closeAllSessions('admin_stop', { clearDownloads: true, clearLocks: true });
    await closeBrowserFully('admin_stop');
    res.json({ ok: true, stopped: true, profile: 'camoufox' });
  } catch (err) {
    res.status(500).json({ ok: false, error: safeError(err) });
  }
});

// POST /navigate - Navigate (OpenClaw format with targetId in body)
/**
 * @openapi
 * /navigate:
 *   post:
 *     tags: [Legacy]
 *     summary: Navigate (OpenClaw format)
 *     description: Navigate with targetId in body instead of path param.
 *     deprecated: true
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, url]
 *             properties:
 *               userId:
 *                 type: string
 *               targetId:
 *                 type: string
 *               url:
 *                 type: string
 *     responses:
 *       200:
 *         description: Navigation result.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/navigate', async (req, res) => {
  try {
    const { targetId, url, userId } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }
    if (!url) {
      return res.status(400).json({ error: 'url is required' });
    }
    
    const urlErr = validateUrl(url);
    if (urlErr) return res.status(400).json({ error: urlErr });
    
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, targetId);
    if (!found) {
      return tabNotFoundResponse(res, req.params.tabId || targetId);
    }
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    const result = await withTabLock(targetId, async () => {
      await withPageLoadDuration('navigate', () => navigatePage(tabState.page, url));
      recordNavSuccess(userId);
      tabState.visitedUrls.add(url);
      tabState.lastSnapshot = null;
      
      // Google SERP: defer extraction to snapshot call
      if (isGoogleSerp(tabState.page.url())) {
        tabState.refs = new Map();
        return { ok: true, targetId, url: tabState.page.url(), googleSerp: true };
      }
      
      tabState.refs = await buildRefs(tabState.page);
      return { ok: true, targetId, url: tabState.page.url() };
    });
    
    res.json(result);
  } catch (err) {
    log('error', 'openclaw navigate failed', { reqId: req.reqId, error: err.message });
    if (recordNavFailure(req.body?.userId)) {
      await recoverUserSession(req.body.userId, 'openclaw_navigate_failure');
    }
    handleRouteError(err, req, res);
  }
});

// GET /snapshot - Snapshot (OpenClaw format with query params)
/**
 * @openapi
 * /snapshot:
 *   get:
 *     tags: [Legacy]
 *     summary: Snapshot (OpenClaw format)
 *     description: Snapshot with targetId/userId as query params.
 *     deprecated: true
 *     parameters:
 *       - name: targetId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *       - name: userId
 *         in: query
 *         required: true
 *         schema:
 *           type: string
 *       - name: format
 *         in: query
 *         schema:
 *           type: string
 *       - name: offset
 *         in: query
 *         schema:
 *           type: integer
 *       - name: includeScreenshot
 *         in: query
 *         schema:
 *           type: string
 *           enum: ['true', 'false']
 *     responses:
 *       200:
 *         description: Snapshot.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.get('/snapshot', async (req, res) => {
  try {
    const { targetId, userId, format = 'text' } = req.query;
    const offset = parseInt(req.query.offset) || 0;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }
    
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, targetId);
    if (!found) {
      return tabNotFoundResponse(res, req.params.tabId || targetId);
    }
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;

    // Cached chunk retrieval
    if (offset > 0 && tabState.lastSnapshot) {
      const win = windowSnapshot(tabState.lastSnapshot, offset);
      const response = { ok: true, format: 'aria', targetId, url: tabState.page.url(), snapshot: win.text, structure: tabState.lastStructure, refsCount: tabState.refs.size, truncated: win.truncated, totalChars: win.totalChars, hasMore: win.hasMore, nextOffset: win.nextOffset };
      if (req.query.includeScreenshot === 'true') {
        const pngBuffer = await tabState.page.screenshot({ type: 'png' });
        response.screenshot = { data: pngBuffer.toString('base64'), mimeType: 'image/png' };
      }
      return res.json(response);
    }

    const pageUrl = tabState.page.url();
    
    // Google SERP fast path
    if (isGoogleSerp(pageUrl)) {
      const { refs: googleRefs, snapshot: googleSnapshot } = await extractGoogleSerp(tabState.page);
      tabState.refs = googleRefs;
      tabState.lastSnapshot = googleSnapshot;
      tabState.lastStructure = null;
      snapshotBytes.labels('google_serp').observe(Buffer.byteLength(googleSnapshot, 'utf8'));
      const annotatedYaml = googleSnapshot;
      const win = windowSnapshot(annotatedYaml, 0);
      const response = {
        ok: true, format: 'aria', targetId, url: pageUrl,
        snapshot: win.text, refsCount: tabState.refs.size,
        truncated: win.truncated, totalChars: win.totalChars,
        hasMore: win.hasMore, nextOffset: win.nextOffset,
      };
      if (req.query.includeScreenshot === 'true') {
        const pngBuffer = await tabState.page.screenshot({ type: 'png' });
        response.screenshot = { data: pngBuffer.toString('base64'), mimeType: 'image/png' };
      }
      return res.json(response);
    }
    
    tabState.refs = await buildRefs(tabState.page);
    
    const ariaYaml = await getAriaSnapshot(tabState.page);
    const structure = attachStructureRefs(await extractPageStructure(tabState.page), tabState.refs);
    let annotatedYaml = ariaYaml || '';
    if (annotatedYaml && tabState.refs.size > 0) {
      annotatedYaml = annotateLegacySnapshotRefs(annotatedYaml, tabState.refs);
    }
    
    tabState.lastSnapshot = annotatedYaml;
    tabState.lastStructure = structure;
    if (annotatedYaml) snapshotBytes.labels('full').observe(Buffer.byteLength(annotatedYaml, 'utf8'));
    const win = windowSnapshot(annotatedYaml, 0);

    const response = {
      ok: true,
      format: 'aria',
      targetId,
      url: tabState.page.url(),
      snapshot: win.text,
      structure,
      refsCount: tabState.refs.size,
      truncated: win.truncated,
      totalChars: win.totalChars,
      hasMore: win.hasMore,
      nextOffset: win.nextOffset,
    };

    if (req.query.includeScreenshot === 'true') {
      const pngBuffer = await tabState.page.screenshot({ type: 'png' });
      response.screenshot = { data: pngBuffer.toString('base64'), mimeType: 'image/png' };
    }

    res.json(response);
  } catch (err) {
    log('error', 'openclaw snapshot failed', { reqId: req.reqId, error: err.message });
    handleRouteError(err, req, res);
  }
});

// POST /act - Combined action endpoint (OpenClaw format)
// Routes to click/type/scroll/press/etc based on 'kind' parameter
/**
 * @openapi
 * /act:
 *   post:
 *     tags: [Legacy]
 *     summary: Combined action (OpenClaw format)
 *     description: Routes to click/type/scroll/press/etc based on "kind" parameter.
 *     deprecated: true
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userId, kind]
 *             properties:
 *               userId:
 *                 type: string
 *               kind:
 *                 type: string
 *                 description: 'Action kind: click, type, scroll, press, key, select_option, drag, hover, screenshot, wait, back, forward.'
 *               targetId:
 *                 type: string
 *               ref:
 *                 type: string
 *               selector:
 *                 type: string
 *               text:
 *                 type: string
 *               key:
 *                 type: string
 *               direction:
 *                 type: string
 *               url:
 *                 type: string
 *     responses:
 *       200:
 *         description: Action result.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *       400:
 *         description: Bad request.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Tab not found.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
app.post('/act', async (req, res) => {
  try {
    const { kind, targetId, userId, ...params } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }
    
    if (!kind) {
      return res.status(400).json({ error: 'kind is required' });
    }
    
    const session = sessions.get(normalizeUserId(userId));
    const found = session && findTab(session, targetId);
    if (!found) {
      return tabNotFoundResponse(res, req.params.tabId || targetId);
    }
    
    const { tabState } = found;
    tabState.toolCalls++; tabState.consecutiveTimeouts = 0; tabState.consecutiveFailures = 0;
    
    const result = await withTabLock(targetId, async () => {
      switch (kind) {
        case 'click': {
          const { ref, selector, doubleClick } = params;
          if (!ref && !selector) {
            throw new Error('ref or selector required');
          }
          
          const doClick = async (locatorOrSelector, isLocator) => {
            const locator = isLocator ? locatorOrSelector : tabState.page.locator(locatorOrSelector);
            const clickOpts = { timeout: 3000 };
            if (doubleClick) clickOpts.clickCount = 2;
            
            try {
              await locator.click(clickOpts);
            } catch (err) {
              if (err.message.includes('intercepts pointer events')) {
                await locator.click({ ...clickOpts, force: true });
              } else {
                throw err;
              }
            }
          };
          
          if (ref) {
            let locator = refToLocator(tabState.page, ref, tabState.refs);
            if (!locator) {
              log('info', 'auto-refreshing refs before click (openclaw)', { ref, hadRefs: tabState.refs.size });
              tabState.refs = await buildRefs(tabState.page);
              locator = refToLocator(tabState.page, ref, tabState.refs);
            }
            if (!locator) { const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none'; throw new StaleRefsError(ref, maxRef, tabState.refs.size); }
            await doClick(locator, true);
          } else {
            await doClick(selector, false);
          }
          
          await tabState.page.waitForTimeout(500);
          tabState.refs = await buildRefs(tabState.page);
          return { ok: true, targetId, url: tabState.page.url() };
        }
        
        case 'type': {
          const { ref, selector, text, submit, mode = 'fill', delay = 30 } = params;
          if (mode === 'fill' && !ref && !selector) {
            throw new Error('ref or selector required for mode=fill');
          }
          if (typeof text !== 'string') {
            throw new Error('text is required');
          }
          if (mode !== 'fill' && mode !== 'keyboard') {
            throw new Error("mode must be 'fill' or 'keyboard'");
          }
          
          let locator = null;
          if (ref) {
            locator = refToLocator(tabState.page, ref, tabState.refs);
            if (!locator) {
              log('info', 'auto-refreshing refs before type (openclaw)', { ref, hadRefs: tabState.refs.size, mode });
              tabState.refs = await buildRefs(tabState.page);
              locator = refToLocator(tabState.page, ref, tabState.refs);
            }
            if (!locator) { const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none'; throw new StaleRefsError(ref, maxRef, tabState.refs.size); }
          }
          
          if (mode === 'fill') {
            if (locator) {
              await fillLocator(locator, text);
            } else {
              await fillLocator(tabState.page.locator(selector), text);
            }
          } else {
            if (locator) {
              await locator.focus({ timeout: 10000 });
            } else if (selector) {
              await tabState.page.focus(selector, { timeout: 10000 });
            }
            await tabState.page.keyboard.type(text, { delay });
          }
          if (submit) await tabState.page.keyboard.press('Enter');
          return { ok: true, targetId };
        }
        
        case 'press': {
          const { key } = params;
          if (!key) throw new Error('key is required');
          await tabState.page.keyboard.press(key);
          return { ok: true, targetId };
        }
        
        case 'scroll':
        case 'scrollIntoView': {
          const { ref, direction = 'down', amount = 500 } = params;
          if (ref) {
            let locator = refToLocator(tabState.page, ref, tabState.refs);
            if (!locator) {
              tabState.refs = await buildRefs(tabState.page);
              locator = refToLocator(tabState.page, ref, tabState.refs);
            }
            if (!locator) { const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none'; throw new StaleRefsError(ref, maxRef, tabState.refs.size); }
            await locator.scrollIntoViewIfNeeded({ timeout: 5000 });
          } else {
            await scrollPage(tabState.page, direction, amount, { wheelTimeoutMs: SCROLL_WHEEL_TIMEOUT_MS, log });
          }
          await tabState.page.waitForTimeout(300);
          return { ok: true, targetId };
        }
        
        case 'hover': {
          const { ref, selector } = params;
          if (!ref && !selector) throw new Error('ref or selector required');
          
          if (ref) {
            let locator = refToLocator(tabState.page, ref, tabState.refs);
            if (!locator) {
              tabState.refs = await buildRefs(tabState.page);
              locator = refToLocator(tabState.page, ref, tabState.refs);
            }
            if (!locator) { const maxRef = tabState.refs.size > 0 ? `e${tabState.refs.size}` : 'none'; throw new StaleRefsError(ref, maxRef, tabState.refs.size); }
            await locator.hover({ timeout: 5000 });
          } else {
            await tabState.page.locator(selector).hover({ timeout: 5000 });
          }
          return { ok: true, targetId };
        }
        
        case 'wait': {
          const { timeMs, text, loadState } = params;
          if (timeMs) {
            await tabState.page.waitForTimeout(timeMs);
          } else if (text) {
            await tabState.page.waitForSelector(`text=${text}`, { timeout: 30000 });
          } else if (loadState) {
            await tabState.page.waitForLoadState(loadState, { timeout: 30000 });
          }
          return { ok: true, targetId, url: tabState.page.url() };
        }
        
        case 'close': {
          await safePageClose(tabState.page);
          found.group.delete(targetId);
          { const _l = tabLocks.get(targetId); if (_l) _l.drain(); tabLocks.delete(targetId); }
          return { ok: true, targetId };
        }
        
        default:
          throw new Error(`Unsupported action kind: ${kind}`);
      }
    });
    
    res.json(result);
  } catch (err) {
    log('error', 'act failed', { reqId: req.reqId, kind: req.body?.kind, error: err.message });
    handleRouteError(err, req, res);
  }
});

// Periodic stats beacon (every 5 min)
setInterval(() => {
  const mem = process.memoryUsage();
  const cg = cgroupMemory();
  let totalTabs = 0;
  for (const [, session] of sessions) {
    for (const [, group] of session.tabGroups) {
      totalTabs += group.size;
    }
  }
  log('info', 'stats', {
    sessions: sessions.size,
    tabs: totalTabs,
    rssBytes: mem.rss,
    heapUsedBytes: mem.heapUsed,
    uptimeSeconds: Math.floor(process.uptime()),
    browserConnected: browser?.isConnected() ?? false,
    cgroupUsedMb: cg?.usedMb, cgroupAnonMb: cg?.anonMb, cgroupCapMb: cg?.capMb, cgroupStalledPct: cg?.stalledPct, cgroupAtCap: cg?.atCap,
  });
}, 5 * 60_000);

// Active health probe -- detect hung browser even when isConnected() lies
setInterval(async () => {
  if (!browser || healthState.isRecovering) return;
  const timeSinceSuccess = Date.now() - healthState.lastSuccessfulNav;
  // Skip probe if operations are in flight AND last success was recent.
  // If it's been >120s since any successful operation, probe anyway --
  // active ops are likely stuck on a frozen browser and will time out eventually.
  if (healthState.activeOps > 0 && timeSinceSuccess < 120000) {
    log('info', 'health probe skipped, operations active', { activeOps: healthState.activeOps });
    return;
  }
  if (timeSinceSuccess < 120000) return;
  
  if (healthState.activeOps > 0) {
    log('warn', 'health probe forced despite active ops', { activeOps: healthState.activeOps, timeSinceSuccessMs: timeSinceSuccess });
  }
  
  try {
    await healthProbe.probe();
    healthState.lastSuccessfulNav = Date.now();
  } catch (err) {
    failuresTotal.labels('health_probe', 'internal').inc();
    log('warn', 'health probe failed', { error: err.message, timeSinceSuccessMs: timeSinceSuccess });
    await healthProbe.dispose();
    restartBrowser('health probe failed').catch(() => {});
  }
}, 60_000);

// Crash logging
process.on('uncaughtException', (err) => {
  pluginEvents.emit('browser:error', { error: err });
  log('error', 'uncaughtException', { error: err.message, stack: err.stack });
  reporter.reportCrash(err, { resourceOpts: _resourceOpts() });
  sentryCaptureException(err, { type: 'uncaughtException' });
  sentryFlush(2000).finally(() => process.exit(1));
});
process.on('unhandledRejection', (reason) => {
  log('error', 'unhandledRejection', { reason: String(reason) });
  if (reason instanceof Error) {
    sentryCaptureException(reason, { type: 'unhandledRejection' });
  }
});

// Graceful shutdown
let shuttingDown = false;

async function gracefulShutdown(signal) {
  try { agentcard.flush(); } catch { /* best effort: writes are already atomic */ }
  if (shuttingDown) return;
  shuttingDown = true;
  log('info', 'shutting down', { signal });

  // Arm the watchdog and stop accepting new connections before anything
  // that can block or reject -- a hung or failing server:shutdown listener
  // must not disable the force-exit safety net or widen the window where
  // the server still accepts new sessions.
  const forceTimeout = setTimeout(() => {
    log('error', 'shutdown timed out, forcing exit');
    process.exit(1);
  }, CONFIG.shutdownTimeoutMs);
  forceTimeout.unref();

  server.close();
  stopMemoryReporter();

  await pluginEvents.emitAsync('server:shutdown', { signal }).catch((err) => {
    log('error', 'server:shutdown listener failed', { error: err.message });
  });
  await proxyUsage.flush().catch((err) => {
    log('error', 'proxy usage flush failed', { error: err.message });
  });

  await closeAllSessions(`shutdown:${signal}`, {
    clearDownloads: false,
    clearLocks: false,
  });

  await closeBrowserFully(`shutdown:${signal}`);
  await sentryFlush(2000);
  process.exit(0);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Idle self-shutdown REMOVED -- it was racing with min_machines_running=2
// and stopping machines that Fly couldn't auto-restart fast enough, leaving
// only 1 machine to handle all browser traffic (causing timeouts for users).
// Fly's auto_stop_machines=false + min_machines_running=2 handles scaling.

const PORT = CONFIG.port;
pluginEvents.emit('server:starting', { port: PORT });

// Load plugins before starting the server
const pluginCtx = {
  sessions,
  config: CONFIG,
  log,
  events: pluginEvents,
  auth: authMiddleware,
  ensureBrowser,
  getSession,
  findTab,
  destroySession,
  closeSession,
  withUserLimit,
  safePageClose,
  createLeasedPage,
  closeLeasedPage,
  normalizeUserId,
  validateUrl,
  safeError,
  buildProxyUrl,
  proxyPool,
  failuresTotal,
  metricsRegistry: getRegister,
  createMetric,
  registerVirtualDisplayProvider: (pluginName, factory) => virtualDisplayRegistry.register(pluginName, factory),
  /** The upstream VirtualDisplay class -- plugins can subclass it. */
  VirtualDisplay,
};
const toolRegistry = createToolRegistry({ reservedNames: new Set(TOOL_NAMES) });
const loadedPlugins = await loadPlugins(app, pluginCtx, { toolRegistry });

/**
 * @openapi
 * /plugins/tools:
 *   get:
 *     tags: [System]
 *     summary: List MCP tools declared by loaded plugins
 *     description: Tool definitions that loaded plugins registered for their own routes, so MCP hosts can expose them.
 *     responses:
 *       200:
 *         description: Plugin tool definitions.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 tools:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       plugin:
 *                         type: string
 *                       name:
 *                         type: string
 *                       description:
 *                         type: string
 *                       inputSchema:
 *                         type: object
 *                       request:
 *                         type: object
 *                         properties:
 *                           method:
 *                             type: string
 *                           path:
 *                             type: string
 *                           argsIn:
 *                             type: string
 *                           userId:
 *                             type: string
 *                           sessionKey:
 *                             type: string
 */
// No route-level auth: under NODE_ENV=production with no keys, requireAuth would
// refuse even loopback callers and plugin tools would never show. The global
// accessKeyMiddleware still gates this route when CHUSKY_ACCESS_KEY is set.
app.get('/plugins/tools', pluginToolsHandler(toolRegistry));

// --- OpenAPI docs (after all routes are registered) ---
mountDocs(app);

// --- Sentry Express error handler (after all routes, before app.listen) ---
setupSentryErrorHandler(app);

const server = app.listen(PORT, CONFIG.bindHost || undefined, async () => {
  startMemoryReporter();
  refreshActiveTabsGauge();
  refreshTabLockQueueDepth();
  const address = server.address();
  const bindHost = typeof address === 'object' && address ? address.address : CONFIG.bindHost;
  pluginEvents.emit('server:started', { port: PORT, host: bindHost, pid: process.pid, plugins: loadedPlugins });
  if (FLY_MACHINE_ID) {
    log('info', 'server started (fly)', { port: PORT, host: bindHost, pid: process.pid, machineId: FLY_MACHINE_ID, nodeVersion: process.version });
  } else {
    log('info', 'server started', { port: PORT, host: bindHost, pid: process.pid, nodeVersion: process.version });
  }
  const tmpCleanup = cleanupOrphanedTempFiles({ tmpDir: os.tmpdir() });
  if (tmpCleanup.removed > 0) {
    log('info', 'cleaned up orphaned browser temp files', tmpCleanup);
  }
  const traceSweep = sweepOldTraces({
    baseDir: CONFIG.tracesDir,
    ttlMs: CONFIG.tracesTtlHours * 3600 * 1000,
    maxBytesPerFile: CONFIG.tracesMaxBytes,
  });
  if (traceSweep.removedTtl > 0 || traceSweep.removedOversized > 0) {
    log('info', 'swept old traces', traceSweep);
  }
  // Pre-warm browser so first request doesn't eat a 6-7s cold start
  try {
    const start = Date.now();
    await ensureBrowser();
    log('info', 'browser pre-warmed', { ms: Date.now() - start });
    scheduleBrowserIdleShutdown();
  } catch (err) {
    if (isFatalInstallError(err)) {
      log('error', 'browser pre-warm aborted: browser binaries are not installed', {
        error: err.message,
        remediation: camoufoxInstallRemediation(),
      });
    } else {
      log('error', 'browser pre-warm failed (will retry in background)', { error: err.message });
      scheduleBrowserWarmRetry();
    }
  }
  // Idle self-shutdown removed -- Fly manages machine lifecycle via fly.toml.
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    log('error', 'port in use', { port: PORT });
    process.exit(1);
  }
  log('error', 'server error', { error: err.message });
  process.exit(1);
});
