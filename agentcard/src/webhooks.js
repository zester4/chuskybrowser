/**
 * Webhook receiver for AgentCard events.
 *
 * AgentCard webhook rules (docs: Webhooks):
 *  - Each delivery carries `AgentCard-Signature: t=<unix>,v1=<hex>`, an
 *    HMAC-SHA256 over `${t}.${rawBody}` keyed with the endpoint secret.
 *    Check it on the raw bytes, and reject timestamps older than a few minutes.
 *  - Delivery is at least once. De-duplicate on the event `id`.
 *  - Answer 2xx quickly. A failed delivery is retried up to 5 times, so a
 *    failed handler returns 500 and releases the event id for the retry.
 *
 * Events handled:
 *  - vault.session_linked   -> the session's user_id is stored against our user
 *  - vault.card_stored      -> recorded for the audit trail
 *  - checkout_authorization.* -> purchase status and settlement
 *  - purchase.message, order.confirmed, order.updated -> kept as shopper messages for the user
 * Every other event is accepted (200) and logged; nothing else changes state.
 */
import { readShopperMessage } from '@agent-cards/commerce-sdk';
import { verifyWebhookSignature } from './webhook.js';

/** Event types that carry a message for a shopper, read by the SDK into one message each. */
const SHOPPER_EVENTS = new Set(['purchase.message', 'order.confirmed', 'order.updated']);

export const SIGNATURE_HEADER = 'agentcard-signature';

/**
 * @param {{
 *   secret: string,
 *   store: ReturnType<import('./store.js').createMemoryStore>,
 *   vault: ReturnType<import('./vault.js').createVault>,
 *   checkout: ReturnType<import('./checkout.js').createCheckout>,
 *   log?: (level: string, msg: string, fields?: object) => void,
 *   onEvent?: (event: object) => void,
 *   now?: () => number,
 * }} deps
 */
export function createWebhookHandler({ secret, store, vault, checkout, nextStep = null, log = () => {}, onEvent, now }) {
  if (!secret) throw new Error('webhook secret is required');

  /** Next-step runs still in flight. Each one is independent: a failure is logged, never retried here. */
  const running = new Set();

  /** Take the step after a shopper's card, sign-in or declined approval, and keep what Agentcard answered. */
  function takeNextStep(message) {
    if (!nextStep || !message.advances || !message.externalUserId) return;
    const job = (async () => {
      const result = await nextStep(message);
      if (!result) return;
      store.addShopperMessage(message.externalUserId, {
        eventId: `${message.eventId}:next_step`,
        type: 'purchase.message',
        kind: result.answered ? 'next_step_reply' : 'next_step_for_model',
        text: result.text || null,
        links: result.links ?? [],
        facts: {},
        order: null,
        advances: false,
        status: result.status,
        threadId: message.threadId ?? null,
        conversationId: message.conversationId ?? null,
      });
    })().catch((err) => {
      log('error', 'agentcard: next step failed', { kind: message.kind, id: message.eventId, reason: err.message });
    }).finally(() => running.delete(job));
    running.add(job);
  }

  async function dispatch(event) {
    const data = event.data ?? {};
    if (event.type === 'vault.session_linked') {
      vault.onSessionLinked(data);
    } else if (event.type === 'vault.card_stored') {
      vault.onCardStored(data);
    } else if (event.type.startsWith('checkout_authorization.')) {
      checkout.applyWebhookEvent(event);
    } else if (SHOPPER_EVENTS.has(event.type)) {
      let message = null;
      try {
        message = readShopperMessage(event);
      } catch (err) {
        // A malformed message will not parse on a retry either, so log it and acknowledge it.
        log('error', 'agentcard: shopper message unreadable', { type: event.type, id: event.id, reason: err.message });
      }
      if (message?.externalUserId) {
        store.addShopperMessage(message.externalUserId, {
          eventId: message.eventId,
          type: message.type,
          kind: message.kind,
          text: message.text ?? null,
          facts: message.facts ?? {},
          order: message.order ?? null,
          advances: Boolean(message.advances),
          threadId: message.threadId ?? null,
          conversationId: message.conversationId ?? null,
        });
        takeNextStep(message);
      } else if (message) {
        log('info', 'agentcard: shopper message without an external user id', { type: event.type, id: event.id });
      }
    } else {
      log('info', 'agentcard: event accepted', { type: event.type, id: event.id });
    }
    if (onEvent) onEvent(event);
  }

  /**
   * @param {{ headers: Record<string, string | string[] | undefined>, rawBody: string | Buffer }} request
   * @returns {Promise<{ status: number, body: object }>}
   */
  const handle = async function handle({ headers, rawBody }) {
    const header = headers?.[SIGNATURE_HEADER];
    const ok = verifyWebhookSignature({
      header: Array.isArray(header) ? header[0] : header,
      rawBody,
      secret,
      now: now ? Math.floor(now() / 1000) : undefined,
    });
    if (!ok) {
      log('warn', 'agentcard: webhook signature rejected');
      return { status: 401, body: { error: 'invalid_signature' } };
    }

    let event;
    try {
      event = JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : String(rawBody));
    } catch {
      return { status: 400, body: { error: 'invalid_json' } };
    }
    if (!event?.id || typeof event.type !== 'string') {
      return { status: 400, body: { error: 'missing_id_or_type' } };
    }

    if (!store.markEventSeen(event.id)) {
      return { status: 200, body: { received: true, duplicate: true } };
    }

    try {
      await dispatch(event);
      log('info', 'agentcard: webhook handled', { type: event.type, id: event.id });
      return { status: 200, body: { received: true } };
    } catch (err) {
      store.unmarkEvent(event.id);
      log('error', 'agentcard: webhook handler failed', { type: event.type, id: event.id, reason: err.message });
      return { status: 500, body: { error: 'handler_failed' } };
    }
  };
  /** Wait for the next-step runs still in flight (tests and shutdown). */
  handle.drain = async () => { while (running.size) await Promise.allSettled([...running]); };
  return handle;
}
