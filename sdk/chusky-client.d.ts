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

  // Login vault
  saveLogin(options: { site: string; password: string; username?: string; label?: string; allowedHosts?: string[] }): Promise<SavedLogin>;
  listLogins(): Promise<{ items?: SavedLogin[] } & Record<string, unknown>>;
  deleteLogin(loginId: string): Promise<unknown>;
  fillLogin(tabId: string, options: { loginId: string; submit?: boolean; handoff?: boolean }): Promise<FillResult>;
}

export declare function chusky(userId: string, options?: Omit<ClientOptions, 'userId'>): ChuskyClient;
