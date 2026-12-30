// TypeScript types for chuskybrowser-sdk. Import the same way as JavaScript:
//   import { chusky, ChuskyClient, ChuskyError } from 'chuskybrowser-sdk';

export declare const DEFAULT_GATEWAY_URL: string;

export declare class ChuskyError extends Error {
  status: number | undefined;
  code: string | undefined;
  body: unknown;
}

export interface ClientOptions {
  /** Customer key, cb_live_... . Defaults to the CHUSKYBROWSER_API_KEY environment variable. */
  apiKey?: string;
  /** Defaults to the hosted gateway. Set CHUSKYBROWSER_BASE_URL to override. */
  baseUrl?: string;
  /** The user this client acts for. Always your own authenticated user ID, never typed input. */
  userId?: string;
  /** Local server only: the access key set in the server's environment. */
  accessKey?: string;
}

export interface OpenTabResult {
  tabId: string;
  url?: string;
  sessionKey?: string;
}

export interface Snapshot {
  url: string;
  /** Page text. Interactive elements carry a reference such as e1 in square brackets. */
  snapshot: string;
  refsCount: number;
  truncated: boolean;
  totalChars: number;
  structure?: unknown;
}

export interface PageState {
  state: { kind: 'ok' | 'captcha' | 'block' | 'two_factor' | 'login_wall' | 'consent' | 'no_results' };
}

export interface ElementTarget {
  /** Reference from the latest snapshot, such as e1. Preferred. */
  ref?: string;
  /** CSS selector, used when no reference is given. */
  selector?: string;
}

export interface SavedLogin {
  id: string;
  site: string;
  hosts: string[];
  label: string;
  createdAt: string;
}

export interface FillResult {
  ok: boolean;
  status: 'password_filled' | 'needs_code' | string;
  filled?: unknown;
  handoff?: unknown;
}

export interface EnrolResult {
  status: 'has_card' | 'link' | string;
  url?: string;
  cards?: unknown[];
}

/** What the agent sends to buy(). Only ask is required. */
export interface BuyInput {
  /** What the user said, in their own words. */
  ask: string;
  /** Your id for the chat, so one purchase stays in one chat (max 128 characters). */
  threadId?: string;
  /** true only when the user said yes to the cart or asks to check out. */
  confirm?: boolean;
  /** true only when the user drops the cart to start a new order. */
  new_order?: boolean;
  product_id?: string | null;
  store_id?: string | null;
}

export type BuyStatus = 'needs_input' | 'needs_card' | 'approval_sent' | 'placing' | 'order_placed' | 'declined';

export interface BuyResult {
  status: BuyStatus;
  reply: string;
  messages: string[];
  /** The cart on the table, or null. totalCents is the total in US cents. */
  cart: { totalCents: number; totalIsEstimate: boolean; items: unknown[] } | null;
  carts: unknown[];
  products: unknown[];
  stores: unknown[];
  /** Vault, approval, and store-login links, plus product and store pages. Send them to the user unchanged. */
  links: Array<{ kind: 'vault' | 'approval' | 'store_login' | 'product' | 'store'; url: string | null; expiresAt: string | null }>;
  link_sent: boolean;
  approval_expires_at: string | null;
  shopper_need_not_reply: boolean;
  /** True when the price changed after the user said yes. Ask the user again before anything else. */
  total_changed: boolean;
  yes_carried: { said_yes_to: string; total: string; total_changed: boolean } | null;
  order_id: string | null;
  /** Why it was declined, such as over_limit when the cart is above the $100 per-purchase cap. */
  decline_code: string | null;
  error_code: string | null;
  next_action: string | null;
  conversation_id: string | null;
  /** What the model may read. It holds no links. */
  model: unknown;
}

/** A message AgentCard wrote for one of the user's purchases. */
export interface ShopperMessage {
  /** The AgentCard event id. Next-step answers use the event id with ':next_step' added. */
  eventId: string;
  type: string;
  kind: string;
  text: string | null;
  facts?: Record<string, unknown>;
  order?: unknown;
  advances: boolean;
  threadId: string | null;
  conversationId: string | null;
  /** Set on the answer to a next step: the links the user needs. */
  links?: Array<{ kind: string; url: string | null; expiresAt: string | null }>;
  status?: string;
  at: string;
}

export declare class ChuskyClient {
  constructor(options?: ClientOptions);
  health(): Promise<unknown>;

  // Tabs
  openTab(options: { url?: string; sessionKey: string; trace?: boolean }): Promise<OpenTabResult>;
  listTabs(): Promise<unknown>;
  closeTab(tabId: string): Promise<unknown>;
  deleteGroup(sessionKey: string): Promise<unknown>;
  navigate(tabId: string, options: { url?: string; macro?: string; query?: string; sessionKey?: string }): Promise<unknown>;
  back(tabId: string): Promise<unknown>;
  forward(tabId: string): Promise<unknown>;
  refresh(tabId: string): Promise<unknown>;
  endSession(): Promise<unknown>;

  // Reading
  state(tabId: string): Promise<PageState>;
  snapshot(tabId: string, options?: { offset?: number }): Promise<Snapshot>;
  screenshot(tabId: string): Promise<Buffer>;
  links(tabId: string, options?: { offset?: number; limit?: number }): Promise<unknown>;
  actionables(tabId: string, options?: { limit?: number }): Promise<unknown>;
  ax(tabId: string): Promise<unknown>;
  tableRows(tabId: string, tableId: string, options?: { offset?: number; limit?: number }): Promise<unknown>;
  activate(tabId: string): Promise<unknown>;
  mouseWheel(tabId: string, options: { ref?: string; x?: number; y?: number; deltaX?: number; deltaY?: number }): Promise<unknown>;
  drag(tabId: string, options: { start: { x: number; y: number }; end: { x: number; y: number }; steps?: number; button?: "left" | "right" | "middle" }): Promise<unknown>;
  initScript(tabId: string, options: { script: string; world?: "main" | "isolated" }): Promise<unknown>;
  downloads(tabId: string): Promise<unknown>;
  listTraces(): Promise<unknown>;
  extract(tabId: string, options?: { kinds?: string[]; schema?: unknown }): Promise<unknown>;

  // Actions
  click(tabId: string, target: ElementTarget): Promise<unknown>;
  type(tabId: string, target: ElementTarget & { text: string; pressEnter?: boolean }): Promise<unknown>;
  select(tabId: string, target: ElementTarget & { option: string }): Promise<unknown>;
  press(tabId: string, options: { key: string }): Promise<unknown>;
  scroll(tabId: string, options?: { direction?: 'up' | 'down' | 'left' | 'right'; amount?: number }): Promise<unknown>;
  wait(tabId: string, options?: { selector?: string; timeout?: number }): Promise<unknown>;
  upload(tabId: string, options: ElementTarget & { path: string; timeout?: number }): Promise<unknown>;

  // Handoff to a person
  startHandoff(tabId: string, options: { reason: string; idleMs?: number }): Promise<unknown>;
  release(tabId: string): Promise<unknown>;
  viewerLink(tabId: string, options?: { control?: boolean; ttlSeconds?: number }): Promise<string>;

  // Sessions
  exportStorageState(): Promise<unknown>;
  importLocalStorage(origins: { origin: string; localStorage: { name: string; value: string }[] }[]): Promise<unknown>;

  // Cards
  enrolCard(options?: { addAnother?: boolean }): Promise<EnrolResult>;
  enrolStatus(sessionId: string): Promise<unknown>;
  listCards(): Promise<unknown>;
  placeholder(cardId?: string): Promise<unknown>;
  sendEnrolLink(): Promise<unknown>;
  disconnectVault(): Promise<unknown>;
  eraseCardData(): Promise<unknown>;

  // Stores and buying
  merchants(options?: { kind?: string; q?: string; limit?: number; cursor?: string }): Promise<unknown>;
  processors(): Promise<unknown>;
  commerceTool(): Promise<unknown>;
  buy(input: BuyInput): Promise<BuyResult>;
  shopperMessages(): Promise<{ messages: ShopperMessage[] }>;

  // Purchases (checkout on a page, or prepared)
  createPurchase(options: { merchant: string; amount: number; currency: string; checkoutOrigin?: string; cardId?: string }): Promise<unknown>;
  preparePurchase(options: Record<string, unknown>): Promise<unknown>;
  listPurchases(): Promise<unknown>;
  getPurchase(purchaseId: string): Promise<unknown>;
  cancelPurchase(purchaseId: string): Promise<unknown>;
  refreshPurchase(purchaseId: string): Promise<unknown>;
  reportOutcome(purchaseId: string, outcome: { outcome: 'charged' | 'declined' | 'refunded'; amount?: number }): Promise<unknown>;

  // Presets (per-user rules that AgentCard enforces; see the Payments page)
  listPresets(): Promise<unknown>;
  getPreset(label: string): Promise<unknown>;
  setPreset(label: string, rules: Record<string, unknown>): Promise<unknown>;
  deletePreset(label: string): Promise<unknown>;
  attachPreset(label: string, cardId?: string): Promise<unknown>;

  // Paying on a page
  armPayment(tabId: string, options: { merchant: string; amount: number; currency: string; checkoutOrigin?: string; cardId?: string }): Promise<{ attachmentId: string } & Record<string, unknown>>;
  paymentStatus(tabId: string, attachmentId: string): Promise<unknown>;
  confirmOrder(tabId: string, attachmentId: string, options?: { orderId?: string; confirmedWithoutOrderId?: boolean }): Promise<unknown>;
  disarmPayment(tabId: string, attachmentId: string): Promise<unknown>;

  // Login vault
  saveLogin(options: { site: string; password: string; username?: string; label?: string; allowedHosts?: string[] }): Promise<SavedLogin>;
  listLogins(): Promise<{ items?: SavedLogin[] } & Record<string, unknown>>;
  deleteLogin(loginId: string): Promise<unknown>;
  fillLogin(tabId: string, options: { loginId: string; submit?: boolean; handoff?: boolean }): Promise<FillResult>;
}

export declare function chusky(userId: string, options?: Omit<ClientOptions, 'userId'>): ChuskyClient;
