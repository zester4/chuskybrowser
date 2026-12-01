import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as realSdk from '@agent-cards/commerce-sdk';
import { createAgentCardService, SUBSCRIBED_EVENTS } from '../src/service.js';
import { createCommerce } from '../src/commerce.js';
import { DEFAULT_MAX_AMOUNT_CENTS, overCap } from '../src/checkout.js';
import { createFakeAgentCard, FAKE_CLIENT, signedDelivery } from './fake-agentcard.js';
import { WEBHOOK_SECRET } from './helpers.js';

const CONFIG = { clientId: 'id_test', clientSecret: 'secret_test', baseUrl: 'https://api.agentcard.test' };

// ---------- the $100 per-purchase cap ----------

describe('per-purchase cap', () => {
  test('the production default is $100 in US cents', () => {
    assert.equal(DEFAULT_MAX_AMOUNT_CENTS, 10_000);
  });

  test('overCap: at the cap is allowed, over it is refused, other currencies are refused while a cap is set', () => {
    assert.equal(overCap(10_000, 10_000, 'usd'), false);
    assert.equal(overCap(10_000, 10_001, 'usd'), true);
    assert.equal(overCap(10_000, 100, 'eur'), true);
    assert.equal(overCap(null, 10_001, 'eur'), false, 'no cap means no check');
  });

  test('checkout refuses an over-cap purchase by default and accepts one at the cap', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    let clock = Date.now();
    const service = createAgentCardService({
      config: { ...CONFIG, clientId: FAKE_CLIENT.id, clientSecret: FAKE_CLIENT.secret, webhookSecret: WEBHOOK_SECRET, baseUrl: 'https://api.agentcard.sh' },
      fetchImpl: fake.fetch,
      sleep: async () => {},
      now: () => clock,
    });
    const { sessionId } = await service.vault.start('buyer');
    fake.linkSession(sessionId, 'usr_buyer');
    clock += 3000;
    await service.vault.poll('buyer', sessionId);
    fake.addCard('usr_buyer', { last4: '4242' });
    const base = { merchant: 'Shop', psp: 'stripe', currency: 'usd', request: { url: 'https://api.stripe.com/v1/tokens', method: 'POST' } };

    await assert.rejects(service.checkout.request('buyer', { ...base, amount: 10_001 }), (err) => err.code === 'over_limit');
    await assert.rejects(service.checkout.request('buyer', { ...base, amount: 5_000, currency: 'eur' }), (err) => err.code === 'over_limit');
    const ok = await service.checkout.request('buyer', { ...base, amount: 10_000 });
    assert.ok(ok.purchaseId);
  });
});

// ---------- commerce: the buy result and the confirm guard ----------

/** A buy tool stand-in that returns scripted answers and records each call. */
function scriptedSdk(answers) {
  const calls = [];
  let i = 0;
  const sdk = {
    ...realSdk,
    AgentcardClient: class { constructor(options) { this.options = options; } },
    buyTool: () => ({
      answer: async (input) => {
        calls.push(input);
        const next = answers[Math.min(i, answers.length - 1)];
        i += 1;
        return { links: [], products: [], messages: [], carts: [], link_sent: false, shopper_need_not_reply: false, ...next };
      },
    }),
    forModel: (result) => ({ status: result.status, reply: result.reply }),
  };
  return { sdk, calls };
}

const cart = (totalCents) => ({ merchant: 'm', merchant_name: 'Shop', store: null, items: [], subtotalCents: null, serviceFeesCents: null, merchantFeeLines: null, tipCents: 0, totalCents, totalIsEstimate: false });

describe('commerce: cap on the confirm, and the result', () => {
  test('a confirm of a cart over the cap is refused before AgentCard sees it', async () => {
    const { sdk, calls } = scriptedSdk([
      { status: 'needs_input', reply: 'Here is your cart.', cart: cart(12_000), carts: [cart(12_000)] },
    ]);
    const c = createCommerce({ sdk, ensureConfigured: () => {}, config: CONFIG, api: {}, maxAmountCents: 10_000 });
    await c.buy('user-1', { ask: 'a case of water' });
    const res = await c.buy('user-1', { ask: 'yes', confirm: true });
    assert.equal(res.status, 'declined');
    assert.equal(res.decline_code, 'over_limit');
    assert.equal(res.links.length, 0);
    assert.equal(calls.length, 1, 'the confirm never reached the SDK');
  });

  test('a confirm of a cart under the cap goes through', async () => {
    const { sdk, calls } = scriptedSdk([
      { status: 'needs_input', reply: 'Cart ready.', cart: cart(4_000), carts: [cart(4_000)] },
      { status: 'approval_sent', reply: 'Approve on your phone.', cart: cart(4_000), carts: [cart(4_000)] },
    ]);
    const c = createCommerce({ sdk, ensureConfigured: () => {}, config: CONFIG, api: {}, maxAmountCents: 10_000 });
    await c.buy('user-2', { ask: 'a case of water' });
    const res = await c.buy('user-2', { ask: 'yes', confirm: true });
    assert.equal(res.status, 'approval_sent');
    assert.equal(calls.length, 2);
  });

  test('the cap is per chat: an over-cap cart in one thread does not block another', async () => {
    const { sdk } = scriptedSdk([
      { status: 'needs_input', reply: 'big cart', cart: cart(50_000), carts: [cart(50_000)] },
    ]);
    const c = createCommerce({ sdk, ensureConfigured: () => {}, config: CONFIG, api: {}, maxAmountCents: 10_000 });
    await c.buy('user-3', { ask: 'a fridge', threadId: 'chat-a' });
    const other = await c.buy('user-3', { ask: 'yes', confirm: true, threadId: 'chat-b' });
    assert.notEqual(other.decline_code, 'over_limit');
  });

  test('a null cap removes the check', async () => {
    const { sdk, calls } = scriptedSdk([
      { status: 'needs_input', reply: 'big cart', cart: cart(50_000), carts: [cart(50_000)] },
      { status: 'approval_sent', reply: 'approve', cart: cart(50_000), carts: [cart(50_000)] },
    ]);
    const c = createCommerce({ sdk, ensureConfigured: () => {}, config: CONFIG, api: {}, maxAmountCents: null });
    await c.buy('user-4', { ask: 'a fridge' });
    await c.buy('user-4', { ask: 'yes', confirm: true });
    assert.equal(calls.length, 2);
  });

  test('the result carries the fields the backend and the frontend need', async () => {
    const { sdk } = scriptedSdk([{
      status: 'approval_sent',
      reply: 'Approve the new total.',
      cart: cart(4_500),
      carts: [cart(4_500)],
      approval_expires_at: '2026-12-02T10:00:00.000Z',
      yes_carried: { said_yes_to: '$40.00', total: '$45.00', total_changed: true },
      order_id: null,
      decline_code: null,
      error_code: null,
      next_action: null,
      conversation_id: 'conv_1',
      stores: [{ store_id: 's1' }],
    }]);
    const c = createCommerce({ sdk, ensureConfigured: () => {}, config: CONFIG, api: {}, maxAmountCents: 10_000 });
    const res = await c.buy('user-5', { ask: 'yes', confirm: true });
    assert.equal(res.total_changed, true, 'the caller must ask again when the total changed');
    assert.equal(res.approval_expires_at, '2026-12-02T10:00:00.000Z');
    assert.equal(res.conversation_id, 'conv_1');
    assert.deepEqual(res.stores, [{ store_id: 's1' }]);
    assert.equal(res.yes_carried.total_changed, true);
    assert.ok('order_id' in res && 'decline_code' in res && 'next_action' in res);
  });

  test('the production default cap applies to the commerce path too', async () => {
    const { sdk, calls } = scriptedSdk([
      { status: 'needs_input', reply: 'big cart', cart: cart(10_001), carts: [cart(10_001)] },
    ]);
    const c = createCommerce({ sdk, ensureConfigured: () => {}, config: CONFIG, api: {} });
    await c.buy('user-6', { ask: 'a thing' });
    const res = await c.buy('user-6', { ask: 'yes', confirm: true });
    assert.equal(res.decline_code, 'over_limit');
    assert.equal(calls.length, 1);
  });
});

// ---------- webhooks: subscriptions, shopper messages, unknown events ----------

describe('webhook subscriptions and events', () => {
  test('the endpoint subscribes to every event type AgentCard sends, by name', () => {
    assert.ok(SUBSCRIBED_EVENTS.includes('purchase.message'));
    assert.ok(SUBSCRIBED_EVENTS.includes('order.updated'));
    assert.ok(SUBSCRIBED_EVENTS.includes('card.updated'));
    assert.ok(SUBSCRIBED_EVENTS.includes('checkout_authorization.settled'));
    assert.deepEqual([...SUBSCRIBED_EVENTS].sort(), [...realSdk.AGENTCARD_EVENT_TYPES].sort());
  });

  test('a purchase.message is kept for its shopper, once per event id', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    const service = createAgentCardService({ config: { ...CONFIG, webhookSecret: WEBHOOK_SECRET }, fetchImpl: fake.fetch, sleep: async () => {} });
    const handler = service.webhooks();
    const now = Math.floor(Date.now() / 1000);
    const event = {
      id: 'evt_msg_1', type: 'purchase.message', created: now, livemode: false,
      data: { kind: 'order_placed', user_id: 'usr_x', external_user_id: 'shopper-9', text: 'Your order is placed.', thread_id: 'chat-1', conversation_id: 'conv_9', facts: {} },
    };
    const d = signedDelivery(event, WEBHOOK_SECRET, now);
    assert.equal((await handler({ headers: d.headers, rawBody: d.body })).status, 200);
    const list = service.store.listShopperMessages('shopper-9');
    assert.equal(list.length, 1);
    assert.equal(list[0].text, 'Your order is placed.');
    assert.equal(list[0].kind, 'order_placed');
    assert.equal(list[0].threadId, 'chat-1');
    assert.equal(list[0].eventId, 'evt_msg_1');
  });

  test('a malformed purchase.message is acknowledged, not retried forever', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    const logs = [];
    const service = createAgentCardService({ config: { ...CONFIG, webhookSecret: WEBHOOK_SECRET }, fetchImpl: fake.fetch, sleep: async () => {}, log: (level, msg) => logs.push(msg) });
    const now = Math.floor(Date.now() / 1000);
    const event = { id: 'evt_bad_msg', type: 'purchase.message', created: now, livemode: false, data: { kind: 'order_placed' } };
    const d = signedDelivery(event, WEBHOOK_SECRET, now);
    const res = await service.webhooks()({ headers: d.headers, rawBody: d.body });
    assert.equal(res.status, 200);
    assert.ok(logs.some((m) => /unreadable/.test(m)));
  });

  test('an event type this app does not act on is accepted and logged', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    const logs = [];
    const service = createAgentCardService({ config: { ...CONFIG, webhookSecret: WEBHOOK_SECRET }, fetchImpl: fake.fetch, sleep: async () => {}, log: (level, msg, f) => logs.push({ msg, f }) });
    const now = Math.floor(Date.now() / 1000);
    const event = { id: 'evt_card_1', type: 'card.updated', created: now, livemode: false, data: { id: 'c1', balance_cents: 0 } };
    const d = signedDelivery(event, WEBHOOK_SECRET, now);
    const res = await service.webhooks()({ headers: d.headers, rawBody: d.body });
    assert.equal(res.status, 200);
    assert.ok(logs.some((l) => l.f?.type === 'card.updated'));
  });

  test('shopper messages are capped per user', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    const service = createAgentCardService({ config: { ...CONFIG, webhookSecret: WEBHOOK_SECRET }, fetchImpl: fake.fetch, sleep: async () => {} });
    for (let i = 0; i < 205; i += 1) {
      service.store.addShopperMessage('cap-user', { eventId: `e${i}`, kind: 'order_placed', text: `m${i}` });
    }
    const list = service.store.listShopperMessages('cap-user');
    assert.equal(list.length, 200);
    assert.equal(list[0].eventId, 'e5', 'the oldest are dropped');
  });
});

// ---------- advancing messages: something takes the next step ----------

describe('advancing shopper messages', () => {
  function turnStub({ answered = true, text = 'Card saved. Here is your cart.', links = [], status = 'needs_input' } = {}) {
    const log = [];
    return {
      log,
      items: [{ kind: 'text', text }],
      links,
      results: [{ status }],
      replyAsWritten: null,
      handled: async () => answered,
      release: () => log.push('release'),
      end: () => log.push('end'),
    };
  }

  test('a card_added message takes the next step, and the answer is kept for the user', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    const service = createAgentCardService({ config: { ...CONFIG, webhookSecret: WEBHOOK_SECRET }, fetchImpl: fake.fetch, sleep: async () => {} });
    const seen = [];
    service.commerce.nextStep = async (message) => {
      seen.push(message.kind);
      return { answered: true, text: 'Card saved. Here is your cart.', links: [{ kind: 'approval', url: 'https://approve.example/x' }], status: 'needs_input' };
    };
    const handler = service.webhooks();
    const now = Math.floor(Date.now() / 1000);
    const event = { id: 'evt_card', type: 'purchase.message', created: now, livemode: false, data: { kind: 'card_added', user_id: 'usr_x', external_user_id: 'shopper-7', text: 'Card saved.', facts: {} } };
    const d = signedDelivery(event, WEBHOOK_SECRET, now);
    assert.equal((await handler({ headers: d.headers, rawBody: d.body })).status, 200);
    await handler.drain();
    assert.deepEqual(seen, ['card_added']);
    const kept = service.store.listShopperMessages('shopper-7');
    const reply = kept.find((m) => m.eventId === 'evt_card:next_step');
    assert.ok(reply, 'the next-step answer is stored');
    assert.equal(reply.kind, 'next_step_reply');
    assert.equal(reply.text, 'Card saved. Here is your cart.');
    assert.equal(reply.links[0].url, 'https://approve.example/x');
  });

  test('a message that is not a step does not start one', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    const service = createAgentCardService({ config: { ...CONFIG, webhookSecret: WEBHOOK_SECRET }, fetchImpl: fake.fetch, sleep: async () => {} });
    let calls = 0;
    service.commerce.nextStep = async () => { calls += 1; return null; };
    const handler = service.webhooks();
    const now = Math.floor(Date.now() / 1000);
    const event = { id: 'evt_plain', type: 'purchase.message', created: now, livemode: false, data: { kind: 'cart_ready', user_id: 'usr_x', external_user_id: 'shopper-8', text: 'Your cart is ready.', facts: {} } };
    const d = signedDelivery(event, WEBHOOK_SECRET, now);
    await handler({ headers: d.headers, rawBody: d.body });
    await handler.drain();
    assert.equal(calls, 0);
    assert.equal(service.store.listShopperMessages('shopper-8').length, 1);
  });

  test('a failing next step is logged and does not fail the webhook', async () => {
    const fake = createFakeAgentCard({ webhookSecret: WEBHOOK_SECRET });
    const logs = [];
    const service = createAgentCardService({ config: { ...CONFIG, webhookSecret: WEBHOOK_SECRET }, fetchImpl: fake.fetch, sleep: async () => {}, log: (level, msg) => logs.push(msg) });
    service.commerce.nextStep = async () => { throw new Error('AgentCard timed out'); };
    const handler = service.webhooks();
    const now = Math.floor(Date.now() / 1000);
    const event = { id: 'evt_fail', type: 'purchase.message', created: now, livemode: false, data: { kind: 'approval_declined', user_id: 'usr_x', external_user_id: 'shopper-9', text: 'You declined.', facts: {} } };
    const d = signedDelivery(event, WEBHOOK_SECRET, now);
    assert.equal((await handler({ headers: d.headers, rawBody: d.body })).status, 200);
    await handler.drain();
    assert.ok(logs.some((m) => /next step failed/.test(m)));
  });

  test('commerce.nextStep sends the step to AgentCard and returns its text and links', async () => {
    const turn = turnStub({ links: [{ kind: 'approval', url: 'https://approve.example/y' }], status: 'approval_sent', text: 'Approve the payment.' });
    const sdk = {
      ...realSdk,
      AgentcardClient: class { constructor(o) { this.options = o; } },
      buyTool: () => ({ answer: async () => ({ status: 'needs_input' }), nextStep: () => turn }),
      forModel: (r) => r,
    };
    const c = createCommerce({ sdk, ensureConfigured: () => {}, config: CONFIG, api: {}, maxAmountCents: 10_000 });
    const out = await c.nextStep({ externalUserId: 'user-n', threadId: 'chat-n', eventId: 'evt_n', kind: 'approval_declined' });
    assert.equal(out.answered, true);
    assert.equal(out.text, 'Approve the payment.');
    assert.equal(out.links[0].url, 'https://approve.example/y');
    assert.deepEqual(turn.log, ['end']);
  });
});
