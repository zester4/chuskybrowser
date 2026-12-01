/**
 * Commerce: the buy tool from @agent-cards/commerce-sdk, run on our backend, and
 * the merchant check.
 *
 * Who the shopper is: our backend passes its own user id. We hand it to the SDK as
 * `externalUserId`, so AgentCard resolves the user. The model never supplies a user
 * id, an AgentCard id or an externalUserId. The input schema has five fields, and
 * anything else is refused, so the model cannot name another user.
 *
 * Links: the SDK returns the Vault, approval and store-login links in the result,
 * and product and store links as well. Our backend delivers them to the user
 * untouched. The model gets `forModel()`, which has no links in it.
 *
 * What the docs do not cover: there are no flight-traveler or flight-cancel tools in
 * the current Commerce SDK or REST docs. Flights are bought through the same buy
 * tool, as products with action `book`, and tables as action `reserve`.
 */
import * as defaultSdk from '@agent-cards/commerce-sdk';
import { AgentCardError } from './api.js';
import { DEFAULT_MAX_AMOUNT_CENTS } from './checkout.js';

const MAX_TOOLS = 5000;
const MERCHANT_KIND = /^[a-z_]{1,32}$/;

function codeError(message, code = 'invalid_request') {
  const err = new Error(message);
  err.code = code;
  return err;
}

/** Keys the buy tool's schema allows, plus our own routing fields. Anything else is refused. */
const MODEL_FIELDS = ['ask', 'confirm', 'new_order', 'product_id', 'store_id'];
const ROUTING_FIELDS = ['userId', 'threadId'];

/**
 * Checks the body of a buy request. The five model fields are checked by the SDK's own
 * parser, so they match the schema the model sees.
 * Exported for tests.
 */
export function buyInputFrom(body, sdk) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw codeError('body must be an object');
  for (const key of Object.keys(body)) {
    if (!MODEL_FIELDS.includes(key) && !ROUTING_FIELDS.includes(key)) {
      throw codeError(`unknown field "${key}"`);
    }
  }
  const input = {};
  // The SDK's schema marks all five as required, so absent fields take their neutral value.
  const defaults = { ask: undefined, confirm: false, new_order: false, product_id: null, store_id: null };
  for (const key of MODEL_FIELDS) input[key] = body[key] !== undefined ? body[key] : defaults[key];
  if (typeof input.ask !== 'string' || !input.ask.trim()) throw codeError('ask is required');
  if (input.ask.length > 2000) throw codeError('ask must be 2000 characters or fewer');
  if (input.product_id && input.store_id) throw codeError('pick a product or a store, not both');
  try {
    return sdk.parseBuyToolInput(input);
  } catch (err) {
    throw codeError(err?.message || 'input does not match the buy tool schema');
  }
}

/**
 * @param {{
 *   sdk?: object,                        // @agent-cards/commerce-sdk (injected in tests)
 *   ensureConfigured: () => void,        // throws when credentials are missing
 *   config: { clientId: string, clientSecret: string, baseUrl: string },
 *   fetchImpl?: typeof fetch,
 *   api: object,                         // the REST client (for the merchant check)
 *   maxAmountCents?: number | null,      // per-purchase cap in US cents; null removes it
 *   log?: (level: string, msg: string, fields?: object) => void,
 * }} deps
 */
export function createCommerce({ sdk: injected, ensureConfigured, config, fetchImpl, api, maxAmountCents = DEFAULT_MAX_AMOUNT_CENTS, log = () => {} }) {
  const sdk = injected ?? defaultSdk;
  let client = null;
  const tools = new Map(); // key: userId + threadId, one buy tool per shopper and chat
  /** key -> the cart total (US cents) the shopper last saw in that chat. A confirm buys this cart. */
  const lastCartCents = new Map();

  function companyClient() {
    ensureConfigured();
    if (!client) {
      client = new sdk.AgentcardClient({
        clientId: config.clientId,
        clientSecret: config.clientSecret,
        baseUrl: config.baseUrl,
        ...(fetchImpl ? { fetch: fetchImpl } : {}),
      });
    }
    return client;
  }

  function toolFor(userId, threadId) {
    const key = chatKey(userId, threadId);
    if (tools.has(key)) return tools.get(key);
    const tool = sdk.buyTool({
      agentcard: companyClient(),
      externalUserId: userId,
      ...(threadId ? { threadId } : {}),
    });
    if (tools.size >= MAX_TOOLS) tools.delete(tools.keys().next().value);
    tools.set(key, tool);
    return tool;
  }

  function chatKey(userId, threadId) {
    return `${userId}\u0000${threadId ?? ''}`;
  }

  /** The answer for a confirm refused before AgentCard saw it. Same shape as a buy answer. */
  function refusedOverCap(totalCents) {
    const usd = (cents) => `$${(cents / 100).toFixed(2)}`;
    const reply = `This order is ${usd(totalCents)}, which is over the ${usd(maxAmountCents)} limit for one purchase, so it was not bought. Ask the shopper to pick a smaller order.`;
    return {
      status: 'declined',
      reply,
      messages: [reply],
      cart: null,
      carts: [],
      products: [],
      stores: [],
      links: [],
      link_sent: false,
      approval_expires_at: null,
      shopper_need_not_reply: false,
      total_changed: false,
      yes_carried: null,
      order_id: null,
      decline_code: 'over_limit',
      error_code: null,
      next_action: null,
      conversation_id: null,
      model: { status: 'declined', reply, decline_code: 'over_limit' },
    };
  }

  return {
    /** The tool's JSON definition (name, description, input schema) for the backend's model. */
    definition() {
      return sdk.buyToolDefinition();
    },

    /**
     * Run one buy call for one of our users. Returns what the model may read (`model`)
     * and what the backend delivers to the user (links, products, reply).
     */
    async buy(userId, body) {
      const input = buyInputFrom(body, sdk);
      const threadId = typeof body.threadId === 'string' && body.threadId.trim() ? body.threadId.trim() : undefined;
      if (threadId && threadId.length > 128) throw codeError('threadId must be 128 characters or fewer');
      const key = chatKey(userId, threadId);

      // The shopper's yes buys the cart they last saw. Refuse it here, before AgentCard, when that
      // cart is over the per-purchase cap. Nothing is sent, so no approval link is opened either.
      if (input.confirm && maxAmountCents !== null && lastCartCents.has(key)) {
        const total = lastCartCents.get(key);
        if (total > maxAmountCents) {
          log('warn', 'agentcard: buy confirm refused over cap', { userId, totalCents: total });
          return refusedOverCap(total);
        }
      }

      let result;
      try {
        result = await toolFor(userId, threadId).answer(input);
      } catch (err) {
        if (err instanceof AgentCardError) throw err;
        if (err?.name === 'AgentcardApiError' || err?.status) {
          const wrapped = new AgentCardError(err.message, { status: err.status ?? 0, code: err.code ?? null });
          throw wrapped;
        }
        throw err;
      }
      const cart = result.cart ?? result.carts?.at?.(-1) ?? null;
      if (cart && typeof cart.totalCents === 'number') lastCartCents.set(key, cart.totalCents);
      else if (result.status === 'order_placed' || result.status === 'declined') lastCartCents.delete(key);

      log('info', 'agentcard: buy call', { userId, status: result.status, links: result.links?.length ?? 0 });
      return {
        status: result.status,
        reply: result.reply,
        messages: result.messages,
        cart: result.cart,
        carts: result.carts,
        products: result.products,
        stores: result.stores,
        links: result.links,
        link_sent: result.link_sent,
        approval_expires_at: result.approval_expires_at,
        shopper_need_not_reply: result.shopper_need_not_reply,
        total_changed: result.yes_carried?.total_changed ?? false,
        yes_carried: result.yes_carried ?? null,
        order_id: result.order_id ?? null,
        decline_code: result.decline_code ?? null,
        error_code: result.error_code ?? null,
        next_action: result.next_action ?? null,
        conversation_id: result.conversation_id ?? null,
        model: sdk.forModel(result),
      };
    },

    /**
     * GET /buy/merchants. Whether AgentCard can pay at a store. With a userId, direct
     * merchants also carry `link_status` for that user (connections such as DoorDash).
     */
    async merchants({ userId, kind, q, limit, cursor } = {}) {
      if (kind !== undefined && (typeof kind !== 'string' || !MERCHANT_KIND.test(kind))) {
        throw codeError('kind must be lowercase letters or underscores');
      }
      if (q !== undefined && (typeof q !== 'string' || q.length > 100)) throw codeError('q must be 100 characters or fewer');
      let lim;
      if (limit !== undefined) {
        lim = Number(limit);
        if (!Number.isInteger(lim) || lim < 1 || lim > 100) throw codeError('limit must be a whole number from 1 to 100');
      }
      if (cursor !== undefined && (typeof cursor !== 'string' || cursor.length > 500)) throw codeError('cursor is invalid');
      let raw;
      let userConnected = Boolean(userId);
      try {
        raw = await api.listMerchants({ kind, q, limit: lim, cursor, externalUserId: userId });
      } catch (err) {
        const notConnected = err instanceof AgentCardError
          && (err.code === 'user_not_connected' || /user_not_connected/.test(err.message));
        if (!userId || !notConnected) throw err;
        // AgentCard says this user has no connection to the app. The catalog still works, so return
        // it without link_status, and say so in the answer. This is not a silent fallback.
        raw = await api.listMerchants({ kind, q, limit: lim, cursor });
        userConnected = false;
      }
      return {
        merchants: Array.isArray(raw?.merchants) ? raw.merchants : [],
        next_cursor: raw?.next_cursor ?? null,
        counts: raw?.counts ?? null,
        user_connected: userConnected,
        ...(userConnected ? {} : {
          link_note: 'This user is not connected to the app, so no merchant link_status is included. Connect the user before shopping at merchants that need a link.',
        }),
      };
    },

    /**
     * Take the next step after a shopper finished one outside the chat: they saved a card, signed in to a
     * store, or declined an approval (message.advances). Agentcard answers with the card link, the cart,
     * or the approval link. Resolves null when there is no step to take (already taken, not for this
     * shopper, or the link closed). `answered` is false when Agentcard left the words to a model; the
     * message then stays as its own text, and nothing else is sent.
     */
    async nextStep(message) {
      const tool = toolFor(message.externalUserId, message.threadId ?? undefined);
      const turn = tool.nextStep(message, { replyAsWritten: true, direct: true });
      if (!turn) return null;
      let answered = false;
      try {
        answered = await turn.handled();
      } catch (err) {
        turn.release();
        turn.end();
        throw err;
      }
      const texts = turn.items.filter((item) => item.kind === 'text').map((item) => item.text);
      const text = turn.replyAsWritten ?? texts.join('\n\n');
      const links = turn.links;
      if (!answered) turn.release();
      turn.end();
      const last = turn.results.at(-1) ?? null;
      log('info', 'agentcard: next step taken', { userId: message.externalUserId, kind: message.kind, answered, status: last?.status ?? null });
      return { answered, text, links, status: last?.status ?? null, decline_code: last?.decline_code ?? null };
    },

    /** Test-only view of how many buy tools are held. */
    _toolCount: () => tools.size,
  };
}
