import os from 'node:os';
import { join } from 'node:path';

/**
 * Load only the environment settings the standalone MCP adapter requires.
 * This module intentionally does not import the core server configuration so
 * chuskybrowser-mcp can run without the core package installed.
 */
export function loadMcpConfig() {
  return {
    port: parseInt(process.env.CHUSKY_PORT || process.env.PORT || '9377', 10),
    apiKey: process.env.CHUSKY_API_KEY || '',
    // Customers set CHUSKYBROWSER_API_KEY. Self-hosted setups keep CHUSKY_ACCESS_KEY.
    accessKey: (process.env.CHUSKYBROWSER_API_KEY || process.env.CHUSKY_ACCESS_KEY || '').trim(),
    // True when the customer key is set, so requests go through the gateway.
    gateway: Boolean(process.env.CHUSKYBROWSER_API_KEY),
    cookiesDir: process.env.CHUSKY_COOKIES_DIR || join(os.homedir(), '.chusky', 'cookies'),
    allowedUserIds: (process.env.CHUSKY_MCP_USER_IDS || '').split(',').map((s) => s.trim()).filter(Boolean),
  };
}
