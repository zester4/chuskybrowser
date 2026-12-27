/**
 * Canonical tool contracts for the chuskybrowser REST API.
 *
 * Single source of truth shared by two hosts that expose the same 31 tools:
 *   - mcp/server.mjs   (stdio MCP server for Claude Code, Codex, agy, Cursor, opencode)
 *   - plugin.ts        (OpenClaw plugin)
 *
 * Importing this module from both hosts means tool names, JSON-Schema
 * parameters, REST routes, request bodies, auth semantics, and response
 * shaping cannot drift — the REST server sees identical traffic regardless of
 * which host the agent reached it through.
 *
 * Auth model (mirrors lib/auth.js):
 *   - CHUSKY_ACCESS_KEY (global superkey): when set, every route except
 *     /health, cookie import, /auth-sessions, /stop requires
 *     `Authorization: Bearer <accessKey>`.
 *   - CHUSKY_API_KEY (cookie-only gate): the cookie-import route requires
 *     `Authorization: Bearer <apiKey>` (or loopback + non-production).
 *
 * Each buildRequest() result declares `auth: 'accessKey' | 'apiKey' | 'none'`
 * (plugin tool requests use `'plugin'`: the access key, else the API key)
 * and `responseKind: 'json' | 'snapshot' | 'image'` so the host's fetch layer
 * and response adapter stay declarative.
 */

import { readCookieFile } from './cookies.mjs';

/**
 * @typedef {Object} ToolDef
 * @property {string} name
 * @property {string} description
 * @property {object} inputSchema - JSON Schema (object) for tool arguments.
 */

/**
 * @typedef {Object} RequestSpec
 * @property {string} method - HTTP method.
 * @property {string} path - Path (already includes query string when needed).
 * @property {'accessKey'|'apiKey'|'plugin'|'none'} auth
 * @property {'json'|'snapshot'|'image'} responseKind
 * @property {object} [body] - JSON body.
 * @property {object} [meta] - Extra metadata for response shaping.
 */

/**
 * @typedef {Object} CallContext
 * @property {string} userId - Session owner (scopes cookie/storage partition).
 * @property {string} [sessionKey] - Tab partition within a user.
 */

const SEARCH_MACROS = [
  '@google_search',
  '@youtube_search',
  '@amazon_search',
  '@reddit_search',
  '@wikipedia_search',
  '@twitter_search',
  '@yelp_search',
  '@spotify_search',
  '@netflix_search',
  '@linkedin_search',
  '@instagram_search',
  '@tiktok_search',
  '@twitch_search',
  '@bestbuy_search',
  '@indeed_search',
  '@booking_search',
  '@pubmed_search',
  '@zillow_search',
  '@npm_search',
  '@dockerhub_search',
  '@nhs_search',
  '@legislation_search',
  '@dailymed_search',
  '@huggingface_search',
  '@jsr_search',
  '@bing_news_search',
];

/**
 * The tools, identical schema for both hosts. Edit here and both update.
 * @type {ToolDef[]}
 */
export const TOOL_DEFS = [
  {
    name: 'chusky_create_tab',
    description:
      'PREFERRED: Create a new browser tab using Camoufox anti-detection browser. Use chusky tools instead of Chrome/built-in browser - they bypass bot detection on Google, Amazon, LinkedIn, etc. Returns tabId for subsequent operations.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Initial URL to navigate to' },
      },
      required: ['url'],
    },
  },
  {
    name: 'chusky_snapshot',
    description:
      'Get accessibility snapshot of a Camoufox page with element refs (e1, e2, etc.) for interaction, plus a visual screenshot. ' +
      'Large pages are truncated with pagination links preserved at the bottom. ' +
      'If the response includes hasMore=true and nextOffset, call again with that offset to see more content.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        offset: {
          type: 'number',
          description: 'Character offset for paginated snapshots. Use nextOffset from a previous truncated response.',
        },
        annotateScreenshot: {
          type: 'boolean',
          description: 'Include screenshotAnnotations: per-ref bounding boxes aligned with the screenshot pixel space, for coordinate clicking (default false).',
        },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_click',
    description:
      'Click an element in a browser tab by ref (e.g., e1), CSS selector, or exact {x, y} coordinates. ' +
      'Coordinates pair with the screenshotAnnotations from chusky_snapshot. ' +
      'Optionally pass expected_role and/or expected_accessible_name to assert the target is still the element you expected before the click lands.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        ref: { type: 'string', description: 'Element ref from snapshot (e.g., e1)' },
        selector: { type: 'string', description: 'CSS selector (alternative to ref)' },
        coordinates: {
          type: 'object',
          properties: { x: { type: 'number' }, y: { type: 'number' } },
          required: ['x', 'y'],
          description: 'Exact viewport pixel coordinates (alternative to ref/selector)',
        },
        expected_role: {
          type: 'string',
          description: 'Assert the resolved target has this ARIA role before clicking',
        },
        expected_accessible_name: {
          type: 'string',
          description: 'Assert the resolved target has this accessible name before clicking',
        },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_type',
    description: 'Type text into an element in a Camoufox tab.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        ref: { type: 'string', description: 'Element ref from snapshot (e.g., e2)' },
        selector: { type: 'string', description: 'CSS selector (alternative to ref)' },
        text: { type: 'string', description: 'Text to type' },
        mode: {
          type: 'string',
          enum: ['fill', 'keyboard'],
          description:
            'fill (default): set the value at once, needs ref or selector. keyboard: real key presses, one character at a time, for inputs that ignore fill (contenteditable, some framework inputs); ref/selector optional, types into the focused element if omitted',
        },
        delay: { type: 'number', minimum: 0, description: 'keyboard mode only: milliseconds between key presses (default 30)' },
        pressEnter: { type: 'boolean', description: 'Press Enter after typing' },
      },
      required: ['tabId', 'text'],
    },
  },
  {
    name: 'chusky_upload',
    description:
      'Attach files to a file upload control in a browser tab without the native OS file dialog. ' +
      'Each path must be an absolute path inside the server upload directory (CHUSKY_UPLOADS_DIR, default ~/.camofox/uploads). ' +
      'Pass the upload trigger ref or selector from a snapshot; it may be omitted when the page already has an <input type="file">.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        path: {
          anyOf: [
            { type: 'string' },
            { type: 'array', items: { type: 'string' }, minItems: 1 },
          ],
          description: 'Absolute file path, or array of paths, inside CHUSKY_UPLOADS_DIR',
        },
        ref: { type: 'string', description: 'Upload trigger element ref from snapshot (e.g., e36)' },
        selector: { type: 'string', description: 'Upload trigger CSS selector (alternative to ref)' },
        timeout: {
          type: 'number',
          description: 'Milliseconds to wait for the upload input or file chooser to appear after the trigger (default 12000)',
        },
      },
      required: ['tabId', 'path'],
    },
  },
  {
    name: 'chusky_navigate',
    description:
      'Navigate a Camoufox tab to a URL or use a search macro (@google_search, @youtube_search, etc.). Preferred over Chrome for sites with bot detection.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        url: { type: 'string', description: 'URL to navigate to' },
        macro: {
          type: 'string',
          description: 'Search macro (e.g., @google_search, @youtube_search)',
          enum: SEARCH_MACROS,
        },
        query: { type: 'string', description: 'Search query (when using macro)' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_scroll',
    description: 'Scroll a Camoufox page.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] },
        amount: { type: 'number', description: 'Pixels to scroll' },
      },
      required: ['tabId', 'direction'],
    },
  },
  {
    name: 'chusky_screenshot',
    description: 'Take a screenshot of a Camoufox page.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        fullPage: {
          type: 'boolean',
          description: 'Capture the full scrollable page instead of the viewport (default false)',
        },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_close_tab',
    description: 'Close a Camoufox browser tab.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_vault_list_logins',
    description:
      "List the saved site logins for this user: site, label and id. Never returns usernames or passwords. Use the id with chusky_vault_fill_login.",
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_vault_fill_login',
    description:
      "Fill a saved login into the sign-in form on the current tab. The password goes straight into the page and is never returned to you. Works on the page's own sign-in form only; refuses any page outside the login's allowed sites. If the site asks for a verification code, returns status 'needs_code' and the person must enter it in the live view before you continue.",
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        loginId: { type: 'string', description: 'Login id from chusky_vault_list_logins' },
        submit: { type: 'boolean', description: 'Press Enter after the password is filled' },
      },
      required: ['tabId', 'loginId'],
    },
  },
  {
    name: 'chusky_vault_delete_login',
    description: 'Delete a saved site login for this user.',
    inputSchema: {
      type: 'object',
      properties: {
        loginId: { type: 'string', description: 'Login id from chusky_vault_list_logins' },
      },
      required: ['loginId'],
    },
  },
  {
    name: 'chusky_evaluate',
    description:
      "Execute JavaScript in a Camoufox tab's page context. Returns the result of the expression. Use for injecting scripts, reading page state, or calling web app APIs.",
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        expression: {
          type: 'string',
          description: 'JavaScript expression to evaluate in the page context',
        },
        timeoutMs: {
          type: 'number',
          description:
            'Evaluate deadline in ms (1000 to 900000, default 30000). Over 30000 the script runs as a server job and this call waits for it. On timeout the tab is kept.',
        },
        world: {
          type: 'string',
          enum: ['main', 'isolated'],
          description:
            "main (default): the page's own JavaScript world, where page globals and app state are visible. isolated: browser's sandbox, which shares the DOM but cannot see page scripts or be seen by them.",
        },
      },
      required: ['tabId', 'expression'],
    },
  },
  {
    name: 'chusky_list_tabs',
    description: 'List all open Chusky tabs for the current session.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_activate',
    description: 'Bring a browser tab to the front (focus/activate it).',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_ax',
    description:
      'Get the raw accessibility tree of a browser page (unfiltered, no element refs). Use chusky_snapshot for interaction; use this to inspect the full ARIA structure.',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_actionables',
    description:
      'List the clickable and fillable elements on a browser page as candidate interaction targets, each with its ref.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        limit: { type: 'number', description: 'Maximum candidates to return (default 200)' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_table_rows',
    description:
      'Read one page of rows from a table on a browser page. Table ids come from chusky_snapshot (table.id or positional table-N). Use offset/limit to page through large tables.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        tableId: { type: 'string', description: 'Table id from a snapshot (e.g., table-0)' },
        offset: { type: 'number', description: 'Row offset to start from (default 0)' },
        limit: { type: 'number', description: 'Maximum rows to return' },
      },
      required: ['tabId', 'tableId'],
    },
  },
  {
    name: 'chusky_mouse_wheel',
    description:
      'Send a mouse wheel scroll over a specific element (by ref) or coordinate in a browser tab. Unlike chusky_scroll (which scrolls the page), this wheels over nested scrollable containers and hover menus.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        ref: { type: 'string', description: 'Element ref to wheel over (from snapshot)' },
        x: { type: 'number', description: 'X coordinate to wheel over (with y; alternative to ref)' },
        y: { type: 'number', description: 'Y coordinate to wheel over (with x; alternative to ref)' },
        deltaX: { type: 'number', description: 'Horizontal wheel delta' },
        deltaY: { type: 'number', description: 'Vertical wheel delta' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_drag',
    description:
      'Perform a trusted press-move-release mouse drag between two coordinates in a browser tab.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        start: {
          type: 'object',
          properties: { x: { type: 'number' }, y: { type: 'number' } },
          required: ['x', 'y'],
          description: 'Start point',
        },
        end: {
          type: 'object',
          properties: { x: { type: 'number' }, y: { type: 'number' } },
          required: ['x', 'y'],
          description: 'End point',
        },
        steps: { type: 'number', description: 'Intermediate move steps (default 20)' },
        button: { type: 'string', enum: ['left', 'right', 'middle'], description: 'Mouse button (default left)' },
      },
      required: ['tabId', 'start', 'end'],
    },
  },
  {
    name: 'chusky_init_script',
    description:
      'Register a script that runs in the page context before every subsequent navigation in a browser tab. Use to install fetch/XHR hooks that must catch the first request after a reload. Scripts accumulate and are dropped when the tab closes. Runs arbitrary JS, like chusky_evaluate.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        script: { type: 'string', description: 'JavaScript source to run before each navigation' },
        world: {
          type: 'string',
          enum: ['main', 'isolated'],
          description:
            "main (default): the page's own JavaScript world, so a fetch or XHR hook sees the page's requests. isolated: browser's sandbox, invisible to the page.",
        },
      },
      required: ['tabId', 'script'],
    },
  },
  {
    name: 'chusky_export_storage_state',
    description:
      'Export the current session cookies and storage state (Playwright storageState format) for the current user.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_import_local_storage',
    description:
      'Seed localStorage for one or more HTTP(S) origins in the current session. Each origin entry has { origin, localStorage: [{ name, value }] }.',
    inputSchema: {
      type: 'object',
      properties: {
        origins: {
          type: 'array',
          minItems: 1,
          maxItems: 20,
          items: {
            type: 'object',
            properties: {
              origin: { type: 'string', description: 'HTTP or HTTPS origin, e.g. https://example.com' },
              localStorage: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: { name: { type: 'string' }, value: { type: 'string' } },
                  required: ['name', 'value'],
                },
              },
            },
            required: ['origin', 'localStorage'],
          },
        },
      },
      required: ['origins'],
    },
  },
  {
    name: 'chusky_back',
    description: 'Go back one entry in a browser tab\'s history.',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_forward',
    description: 'Go forward one entry in a browser tab\'s history.',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_refresh',
    description: 'Reload the current page in a browser tab.',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_press',
    description:
      'Press a single keyboard key in a browser tab (e.g., Enter, Escape, Tab, ArrowDown). Use chusky_type to enter text.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        key: { type: 'string', description: 'Key name, e.g. Enter, Escape, Tab, ArrowDown' },
      },
      required: ['tabId', 'key'],
    },
  },
  {
    name: 'chusky_select',
    description:
      'Choose an option in a native <select> dropdown in a browser tab, by ref or CSS selector. The option is matched by value or visible label.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        ref: { type: 'string', description: 'Select element ref from snapshot' },
        selector: { type: 'string', description: 'CSS selector (alternative to ref)' },
        option: { type: 'string', description: 'Option value or visible label to select' },
      },
      required: ['tabId', 'option'],
    },
  },
  {
    name: 'chusky_viewport',
    description: 'Set the viewport (window) size of a browser tab in pixels.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        width: { type: 'number', description: 'Viewport width in pixels' },
        height: { type: 'number', description: 'Viewport height in pixels' },
      },
      required: ['tabId', 'width', 'height'],
    },
  },
  {
    name: 'chusky_wait',
    description:
      'Wait for a browser page to settle before continuing: up to timeout ms, optionally until the network is idle, optionally dismissing a consent dialog. With selector, wait until a matching element reaches state instead, and fail with selector_timeout if it does not.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        selector: { type: 'string', description: 'CSS selector to wait for (optional)' },
        state: { type: 'string', enum: ['visible', 'attached', 'hidden', 'detached'], description: 'State the selector must reach (default visible)' },
        timeout: { type: 'number', description: 'Maximum milliseconds to wait (default 10000)' },
        waitForNetwork: { type: 'boolean', description: 'Wait for network idle (default true)' },
        dismissConsent: { type: 'boolean', description: 'Attempt to dismiss a cookie/consent dialog (default false)' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_extract',
    description:
      'Extract structured data from a browser page using a JSON Schema describing the fields to pull out. Returns data matching the schema.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        schema: { type: 'object', description: 'JSON Schema describing the data to extract' },
      },
      required: ['tabId', 'schema'],
    },
  },
  {
    name: 'chusky_links',
    description: 'List the links on a browser page, with pagination.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        limit: { type: 'number', description: 'Maximum links to return (default 50)' },
        offset: { type: 'number', description: 'Offset to start from (default 0)' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_images',
    description:
      'List the images on a browser page. Optionally inline the image bytes (base64) up to a byte cap.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        limit: { type: 'number', description: 'Maximum images to return (default 8, max 20)' },
        includeData: { type: 'boolean', description: 'Inline base64 image bytes (default false)' },
        maxBytes: { type: 'number', description: 'Per-image byte cap when includeData is true' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_import_cookies',
    description:
      'Import cookies into the current Camoufox session (Netscape cookie file). Use to authenticate to sites like LinkedIn without interactive login. Requires CHUSKY_API_KEY on the REST server.',
    inputSchema: {
      type: 'object',
      properties: {
        cookiesPath: {
          type: 'string',
          description: 'Relative path to a Netscape-format cookies.txt file within the server cookies directory',
        },
        domainSuffix: {
          type: 'string',
          description: 'Only import cookies whose domain ends with this suffix',
        },
      },
      required: ['cookiesPath'],
    },
  },
  {
    name: 'chusky_handoff_start',
    description:
      'Hand a tab to the human for a login, a CAPTCHA or a check. Returns a controlUrl: send it to the user only, unchanged. The agent must not act on the tab until the handoff is released.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        reason: { type: 'string', description: 'Shown to the user, e.g. "Sign in to your bank"' },
        idleMs: { type: 'number', description: 'Milliseconds of inactivity before control returns to the agent' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_handoff_release',
    description: 'Return control of a tab to the agent after a handoff.',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_pay_arm',
    description:
      'Pay on this tab with the user\'s own card. Arms payment on the page: when the checkout sends its card request, it is paused until the user approves on their device with their passkey. The user never gives the card number, and the agent never sees it. Returns attachmentId; then call chusky_pay_status to get the approval link to send to the user.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier of the checkout page' },
        merchant: { type: 'string', description: 'Store name, shown on the approval screen (max 120 characters)' },
        amount: { type: 'integer', description: 'Most the user can be charged, in minor units (cents). 2306 is $23.06' },
        currency: { type: 'string', description: 'Lowercase ISO 4217 code, e.g. usd' },
        checkoutOrigin: { type: 'string', description: 'https origin of the checkout page, e.g. https://shop.example.com' },
        cardId: { type: 'string', description: 'Which stored card to use; omit for the first one' },
      },
      required: ['tabId', 'merchant', 'amount', 'currency'],
    },
  },
  {
    name: 'chusky_pay_status',
    description:
      'Read a payment attachment. approvalUrl appears once a card request is paused: send it to the user unchanged. phase is idle, pending or completed.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        attachmentId: { type: 'string', description: 'From chusky_pay_arm' },
      },
      required: ['tabId', 'attachmentId'],
    },
  },
  {
    name: 'chusky_pay_disarm',
    description: 'Stop paying on a tab. Any paused card request that is not yet approved is cancelled.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        attachmentId: { type: 'string', description: 'From chusky_pay_arm' },
      },
      required: ['tabId', 'attachmentId'],
    },
  },
  {
    name: 'chusky_pay_confirm_order',
    description: 'Record the merchant order after the checkout has finished. The order counts as complete only after this call. Pass orderId from the store confirmation page, or confirmedWithoutOrderId true only when the store shows no order number.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        attachmentId: { type: 'string', description: 'From chusky_pay_arm' },
        orderId: { type: 'string', description: 'The order number the store shows' },
        confirmedWithoutOrderId: { type: 'boolean', description: 'true only when the store shows no order number' },
      },
      required: ['tabId', 'attachmentId'],
    },
  },
  {
    name: 'chusky_card_enrol',
    description:
      'Start storing the user\'s card with chuskybrowser. Returns has_card when a card is already stored (nothing to do), otherwise a vault link. Send the link to the user unchanged. The user enters the card on chuskybrowser\'s page. Card numbers never pass through this tool.',
    inputSchema: {
      type: 'object',
      properties: {
        addAnother: { type: 'boolean', description: 'true to add a second card for this user' },
      },
      required: [],
    },
  },
  {
    name: 'chusky_cards',
    description: 'List the cards stored for this user (brand, last4, expiry). Card numbers are never returned.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_buy',
    description:
      'Shop for the user at real stores through chuskybrowser: products, food delivery, table reservations (action reserve) and flights (action book). Pass the shopper\'s words in ask. Pass product_id or store_id only when the user picked one from a previous result. Set confirm true only when the user said yes to the cart. The response has links for the user: send them exactly as given, never change or summarise them. Read status: needs_input (ask the user, or show the cart), needs_card (the user must add a card from the link first), approval_sent (the user must approve on their device from the link), placing (approved, the order is going through), order_placed (done), declined (not bought; reply says why). A purchase above $100 is refused. If total_changed is true, the price changed after the user said yes: show the new total and ask again before anything else. Never confirm on the user\'s behalf.',
    inputSchema: {
      type: 'object',
      properties: {
        ask: { type: 'string', description: 'What the user said, in their own words (max 2000 characters)' },
        threadId: { type: 'string', description: 'The chat, so one purchase stays in one chat (max 128 characters)' },
        confirm: { type: 'boolean', description: 'true only when the user said yes to the cart or asks to check out' },
        new_order: { type: 'boolean', description: 'true only when the user drops the cart to start a new order' },
        product_id: { type: 'string', description: 'The product the user picked from the last result' },
        store_id: { type: 'string', description: 'The store the user picked from the last result' },
      },
      required: ['ask'],
    },
  },
  {
    name: 'chusky_merchants',
    description:
      'Check whether chuskybrowser can pay at a store before sending the user there. supported is true (a real purchase went through), false (cannot pay there) or null (not known yet). For direct merchants such as DoorDash, link_status shows whether the user still has to connect.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', description: 'e.g. catalog or direct' },
        q: { type: 'string', description: 'Part of a store name or domain (max 100 characters)' },
        limit: { type: 'integer', description: '1 to 100' },
        cursor: { type: 'string', description: 'next_cursor from the previous page' },
      },
      required: [],
    },
  },
  {
    name: 'chusky_card_placeholder',
    description:
      'The test card to type into a checkout for one of this user\'s stored cards: the card number, security code and expiry that match the card that pays. The real card number is never returned. Use the same cardId as chusky_pay_arm.',
    inputSchema: {
      type: 'object',
      properties: {
        cardId: { type: 'string', description: 'Which stored card; omit for the first one. Pass the same cardId to chusky_pay_arm.' },
      },
      required: [],
    },
  },
  {
    name: 'chusky_presets',
    description: 'List this user\'s spending rules (presets). Limits are enforced by chuskybrowser before any approval.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_preset_set',
    description:
      'Create or change one of the user\'s spending rules. Money is in cents. Rules apply to the next purchase. Use this when the user sets a limit, such as a daily cap or merchants they allow.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: '1 to 40 lowercase letters, digits or hyphens, e.g. groceries-weekly' },
        rules: {
          type: 'object',
          description: 'At least one rule. Money fields are integer cents.',
          properties: {
            perDayCents: { type: 'integer' },
            perWeekCents: { type: 'integer' },
            perMonthCents: { type: 'integer' },
            totalCents: { type: 'integer' },
            onlyMerchants: { type: 'array', items: { type: 'string' } },
            categories: { type: 'array', items: { type: 'string', enum: ['meals', 'groceries', 'travel', 'software', 'ai', 'wellness', 'retail'] } },
            currencies: { type: 'array', items: { type: 'string' } },
            onlyDays: { type: 'string' },
            onlyHours: { type: 'string', description: 'e.g. 9-17' },
            timezone: { type: 'string', description: 'IANA zone, e.g. Europe/London' },
            mode: { type: 'string', enum: ['strict', 'watch'] },
          },
        },
      },
      required: ['label', 'rules'],
    },
  },
  {
    name: 'chusky_preset_attach',
    description: 'Attach one of the user\'s spending rules to one of their cards (default: the first card).',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string', description: 'The rule\'s label' },
        cardId: { type: 'string', description: 'Which stored card' },
      },
      required: ['label'],
    },
  },
  {
    name: 'chusky_viewer_link',
    description:
      'Get a live view link for a tab so the user can watch it. Set control to true to let the user click and type too (the agent is paused on the tab until released). Send the url to the user only, unchanged. Needs CHUSKY_ACCESS_KEY on the server.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        control: { type: 'boolean', description: 'true to let the user control the tab' },
        ttlSeconds: { type: 'number', description: 'How long the link stays valid, in seconds' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_checkpoint',
    description:
      'Check the page for something that needs a person (a login, a CAPTCHA, a confirmation). If one is found, the tab is handed to the user and the response includes a controlUrl to send them unchanged.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        idleMs: { type: 'number', description: 'Milliseconds of inactivity before control returns to the agent' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_dismiss_overlays',
    description: 'Close cookie banners, pop-ups and overlays that cover the page.',
    inputSchema: {
      type: 'object',
      properties: {
        tabId: { type: 'string', description: 'Tab identifier' },
        maxClicks: { type: 'integer', description: 'Most close or accept clicks to make' },
      },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_page_state',
    description: 'Describe the current page: url, title, whether it is loading, and whether a person has control of the tab.',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_list_downloads',
    description: 'List the files downloaded in a tab.',
    inputSchema: {
      type: 'object',
      properties: { tabId: { type: 'string', description: 'Tab identifier' } },
      required: ['tabId'],
    },
  },
  {
    name: 'chusky_list_traces',
    description: 'List recorded session traces for the current user, for debugging a run.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_session_status',
    description: 'Check what is still open for the current user: the tab ids to continue with, their URLs and titles, who holds each tab, and when the idle session closes. Use this after a restart or a dropped connection, before opening new tabs.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_proxy_set',
    description: 'Choose where the current user\'s traffic exits: a two-letter country (for example us or gb), optional state, city or zip, and how long one IP is kept (1 to 1440 minutes). Applies to the next session the user opens. Send no fields to go back to the default.',
    inputSchema: {
      type: 'object',
      properties: {
        country: { type: 'string', description: 'Two-letter country code.' },
        state: { type: 'string' },
        city: { type: 'string' },
        zip: { type: 'string' },
        sessionDurationMinutes: { type: 'integer', minimum: 1, maximum: 1440 },
      },
      required: [],
    },
  },
  {
    name: 'chusky_proxy_usage',
    description: 'Show how many bytes the current user\'s traffic has used through the proxy, and how many requests.',
    inputSchema: { type: 'object', properties: {}, required: [] },
  },
  {
    name: 'chusky_trace_replay_link',
    description: 'Create a short-lived link that opens a recorded session trace in the trace viewer, step by step. Send the link to the user unchanged.',
    inputSchema: {
      type: 'object',
      properties: {
        filename: { type: 'string', description: 'Trace file name from chusky_list_traces.' },
        ttlMinutes: { type: 'integer', minimum: 1, maximum: 60, description: 'Link lifetime. Default 15.' },
      },
      required: ['filename'],
    },
  },
];

// Optional per-call profile, so one host can reach tabs opened under another userId.
for (const def of TOOL_DEFS) {
  Object.assign(def.inputSchema.properties, {
    userId: { type: 'string', description: "Camofox profile that owns the tab (default: this host's userId; others must be listed in CHUSKY_MCP_USER_IDS)" },
    sessionKey: { type: 'string', description: "Tab group within the profile, used when creating a tab (default: this host's sessionKey)" },
  });
}

/** Quick name → def lookup. */
export const TOOL_BY_NAME = Object.fromEntries(TOOL_DEFS.map((t) => [t.name, t]));

/** Tool names in canonical order. */
export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/**
 * Strip the routing key (tabId) from args, returning the REST body fields.
 * @param {Record<string, unknown>} args
 * @param {string} [dropKey]
 * @returns {Record<string, unknown>}
 */
function without(args, dropKey = 'tabId') {
  const { [dropKey]: _omit, ...rest } = args;
  return rest;
}

/**
 * Build a REST request spec for a tool. Pure / synchronous — except cookie
 * import, which needs async file parsing; use buildCookieRequest() for that.
 *
 * @param {string} name - Tool name.
 * @param {Record<string, unknown>} args - Tool arguments.
 * @param {CallContext} ctx - { userId, sessionKey }.
 * @returns {RequestSpec}
 * @throws {Error} if the tool is unknown.
 */
export function buildRequest(name, args, ctx) {
  const userId = ctx.userId;
  const sessionKey = ctx.sessionKey;
  switch (name) {
    case 'chusky_create_tab':
      return {
        method: 'POST',
        path: '/tabs',
        auth: 'accessKey',
        responseKind: 'json',
        body: { url: args.url, userId, sessionKey },
      };
    case 'chusky_snapshot': {
      const params = new URLSearchParams({ userId, includeScreenshot: 'true' });
      if (args.offset != null && args.offset !== '') params.set('offset', String(args.offset));
      if (args.annotateScreenshot === true || args.annotateScreenshot === 'true') params.set('annotateScreenshot', 'true');
      return {
        method: 'GET',
        path: `/tabs/${args.tabId}/snapshot?${params}`,
        auth: 'accessKey',
        responseKind: 'snapshot',
      };
    }
    case 'chusky_click':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/click`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { ...without(args), userId },
      };
    case 'chusky_type':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/type`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { ...without(args), userId },
      };
    case 'chusky_navigate':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/navigate`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { ...without(args), userId },
      };
    case 'chusky_scroll':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/scroll`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { ...without(args), userId },
      };
    case 'chusky_upload':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/upload`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { ...without(args), userId },
      };
    case 'chusky_screenshot': {
      const params = new URLSearchParams({ userId });
      if (args.fullPage === true || args.fullPage === 'true') params.set('fullPage', 'true');
      return {
        method: 'GET',
        path: `/tabs/${args.tabId}/screenshot?${params}`,
        auth: 'accessKey',
        responseKind: 'image',
      };
    }
    case 'chusky_close_tab':
      return {
        method: 'DELETE',
        path: `/tabs/${args.tabId}?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_vault_list_logins':
      return {
        method: 'GET',
        path: `/vault/logins?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_vault_fill_login':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/vault/fill`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, loginId: args.loginId, submit: args.submit === true },
      };
    case 'chusky_vault_delete_login':
      return {
        method: 'DELETE',
        path: `/vault/logins/${args.loginId}?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_evaluate':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/evaluate`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, expression: args.expression, ...(args.timeoutMs != null ? { timeoutMs: args.timeoutMs } : {}), ...(args.world != null ? { world: args.world } : {}) },
      };
    case 'chusky_activate':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/activate`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId },
      };
    case 'chusky_ax':
      return {
        method: 'GET',
        path: `/tabs/${args.tabId}/ax?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_actionables': {
      const params = new URLSearchParams({ userId });
      if (args.limit != null && args.limit !== '') params.set('limit', String(args.limit));
      return {
        method: 'GET',
        path: `/tabs/${args.tabId}/actionables?${params}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    }
    case 'chusky_table_rows': {
      const params = new URLSearchParams({ userId });
      if (args.offset != null && args.offset !== '') params.set('offset', String(args.offset));
      if (args.limit != null && args.limit !== '') params.set('limit', String(args.limit));
      return {
        method: 'GET',
        path: `/tabs/${args.tabId}/tables/${encodeURIComponent(args.tableId)}/rows?${params}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    }
    case 'chusky_mouse_wheel':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/mouse-wheel`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { ...without(args), userId },
      };
    case 'chusky_drag':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/drag`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { ...without(args), userId },
      };
    case 'chusky_init_script':
      return {
        method: 'POST',
        path: `/tabs/${args.tabId}/init-script`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, script: args.script, ...(args.world != null ? { world: args.world } : {}) },
      };
    case 'chusky_export_storage_state':
      return {
        method: 'GET',
        path: `/sessions/${encodeURIComponent(userId)}/storage_state`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_import_local_storage':
      return {
        method: 'POST',
        path: `/sessions/${encodeURIComponent(userId)}/local-storage`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { origins: args.origins },
      };
    case 'chusky_back':
      return { method: 'POST', path: `/tabs/${args.tabId}/back`, auth: 'accessKey', responseKind: 'json', body: { userId } };
    case 'chusky_forward':
      return { method: 'POST', path: `/tabs/${args.tabId}/forward`, auth: 'accessKey', responseKind: 'json', body: { userId } };
    case 'chusky_refresh':
      return { method: 'POST', path: `/tabs/${args.tabId}/refresh`, auth: 'accessKey', responseKind: 'json', body: { userId } };
    case 'chusky_press':
      return { method: 'POST', path: `/tabs/${args.tabId}/press`, auth: 'accessKey', responseKind: 'json', body: { userId, key: args.key } };
    case 'chusky_select':
      return { method: 'POST', path: `/tabs/${args.tabId}/select`, auth: 'accessKey', responseKind: 'json', body: { ...without(args), userId } };
    case 'chusky_viewport':
      return { method: 'POST', path: `/tabs/${args.tabId}/viewport`, auth: 'accessKey', responseKind: 'json', body: { userId, width: args.width, height: args.height } };
    case 'chusky_wait':
      return { method: 'POST', path: `/tabs/${args.tabId}/wait`, auth: 'accessKey', responseKind: 'json', body: { ...without(args), userId } };
    case 'chusky_extract':
      return { method: 'POST', path: `/tabs/${args.tabId}/extract`, auth: 'accessKey', responseKind: 'json', body: { userId, schema: args.schema } };
    case 'chusky_links': {
      const params = new URLSearchParams({ userId });
      if (args.limit != null && args.limit !== '') params.set('limit', String(args.limit));
      if (args.offset != null && args.offset !== '') params.set('offset', String(args.offset));
      return { method: 'GET', path: `/tabs/${args.tabId}/links?${params}`, auth: 'accessKey', responseKind: 'json' };
    }
    case 'chusky_images': {
      const params = new URLSearchParams({ userId });
      if (args.limit != null && args.limit !== '') params.set('limit', String(args.limit));
      if (args.includeData === true || args.includeData === 'true') params.set('includeData', 'true');
      if (args.maxBytes != null && args.maxBytes !== '') params.set('maxBytes', String(args.maxBytes));
      return { method: 'GET', path: `/tabs/${args.tabId}/images?${params}`, auth: 'accessKey', responseKind: 'json' };
    }
    case 'chusky_list_tabs':
      return {
        method: 'GET',
        path: `/tabs?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_import_cookies':
      // Async (Netscape parse + path check) — caller must use buildCookieRequest().
      throw new Error('chusky_import_cookies requires buildCookieRequest() (async cookie parsing)');
    case 'chusky_handoff_start':
      return {
        method: 'POST',
        path: `/tabs/${encodeURIComponent(args.tabId)}/handoff`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, reason: args.reason, idleMs: args.idleMs },
      };
    case 'chusky_handoff_release':
      return {
        method: 'POST',
        path: `/tabs/${encodeURIComponent(args.tabId)}/handoff/release`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId },
      };
    case 'chusky_pay_arm':
      return {
        method: 'POST',
        path: `/agentcard/tabs/${encodeURIComponent(args.tabId)}/payment`,
        auth: 'accessKey',
        responseKind: 'json',
        body: {
          userId,
          merchant: args.merchant,
          amount: args.amount,
          currency: args.currency,
          checkoutOrigin: args.checkoutOrigin,
          cardId: args.cardId,
        },
      };
    case 'chusky_pay_status':
      return {
        method: 'GET',
        path: `/agentcard/tabs/${encodeURIComponent(args.tabId)}/payment/${encodeURIComponent(args.attachmentId)}?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_pay_disarm':
      return {
        method: 'DELETE',
        path: `/agentcard/tabs/${encodeURIComponent(args.tabId)}/payment/${encodeURIComponent(args.attachmentId)}?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_pay_confirm_order': {
      const body = {};
      if (args.orderId) body.orderId = args.orderId;
      if (args.confirmedWithoutOrderId) body.confirmedWithoutOrderId = true;
      return {
        method: 'POST',
        path: `/agentcard/tabs/${encodeURIComponent(args.tabId)}/payment/${encodeURIComponent(args.attachmentId)}/order?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
        body,
      };
    }
    case 'chusky_card_enrol':
      return {
        method: 'POST',
        path: '/agentcard/vault/enrol',
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, addAnother: args.addAnother === true },
      };
    case 'chusky_card_placeholder':
      return {
        method: 'GET',
        path: `/agentcard/cards/placeholder?${new URLSearchParams({ userId, ...(args.cardId ? { cardId: args.cardId } : {}) })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_cards':
      return {
        method: 'GET',
        path: `/agentcard/vault/cards?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_buy': {
      const body = { userId };
      for (const key of ['ask', 'threadId', 'confirm', 'new_order', 'product_id', 'store_id']) {
        if (args[key] !== undefined) body[key] = args[key];
      }
      return { method: 'POST', path: '/agentcard/commerce/buy', auth: 'accessKey', responseKind: 'json', body };
    }
    case 'chusky_merchants': {
      const params = new URLSearchParams({ userId });
      for (const key of ['kind', 'q', 'limit', 'cursor']) {
        if (args[key] !== undefined && args[key] !== '') params.set(key, String(args[key]));
      }
      return { method: 'GET', path: `/agentcard/merchants?${params}`, auth: 'accessKey', responseKind: 'json' };
    }
    case 'chusky_presets':
      return {
        method: 'GET',
        path: `/agentcard/presets?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_preset_set':
      return {
        method: 'PUT',
        path: `/agentcard/presets/${encodeURIComponent(args.label)}`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, rules: args.rules },
      };
    case 'chusky_preset_attach':
      return {
        method: 'POST',
        path: `/agentcard/presets/${encodeURIComponent(args.label)}/attach`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, cardId: args.cardId },
      };
    case 'chusky_viewer_link':
      return {
        method: 'POST',
        path: '/live-viewer/links',
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, tabId: args.tabId, control: args.control, ttlSeconds: args.ttlSeconds },
      };
    case 'chusky_checkpoint':
      return {
        method: 'POST',
        path: `/tabs/${encodeURIComponent(args.tabId)}/checkpoint`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, idleMs: args.idleMs },
      };
    case 'chusky_dismiss_overlays':
      return {
        method: 'POST',
        path: `/tabs/${encodeURIComponent(args.tabId)}/overlays/dismiss`,
        auth: 'accessKey',
        responseKind: 'json',
        body: { userId, maxClicks: args.maxClicks },
      };
    case 'chusky_page_state':
      return {
        method: 'GET',
        path: `/tabs/${encodeURIComponent(args.tabId)}/state?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_list_downloads':
      return {
        method: 'GET',
        path: `/tabs/${encodeURIComponent(args.tabId)}/downloads?${new URLSearchParams({ userId })}`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_list_traces':
      return {
        method: 'GET',
        path: `/sessions/${encodeURIComponent(userId)}/traces`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_session_status':
      return {
        method: 'GET',
        path: `/sessions/${encodeURIComponent(userId)}/status`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_proxy_set': {
      const geo = {};
      for (const key of ['country', 'state', 'city', 'zip', 'sessionDurationMinutes']) {
        if (args[key] !== undefined && args[key] !== '') geo[key] = args[key];
      }
      return {
        method: 'POST',
        path: `/sessions/${encodeURIComponent(userId)}/proxy`,
        auth: 'accessKey',
        responseKind: 'json',
        body: geo,
      };
    }
    case 'chusky_proxy_usage':
      return {
        method: 'GET',
        path: `/sessions/${encodeURIComponent(userId)}/proxy-usage`,
        auth: 'accessKey',
        responseKind: 'json',
      };
    case 'chusky_trace_replay_link':
      return {
        method: 'POST',
        path: `/sessions/${encodeURIComponent(userId)}/traces/${encodeURIComponent(args.filename)}/replay`,
        auth: 'accessKey',
        responseKind: 'json',
        body: args.ttlMinutes ? { ttlMs: args.ttlMinutes * 60 * 1000 } : {},
      };
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

/**
 * Cookie import is special: the Netscape file must be parsed locally (matching
 * the OpenClaw plugin) and the REST route accepts a parsed `{ cookies: [...] }`
 * body, never a path. This function does the parse and returns a request spec
 * that the host fetch layer can dispatch like any other tool.
 *
 * @param {{cookiesPath: string, domainSuffix?: string}} args
 * @param {CallContext} ctx
 * @param {{apiKey: string, cookiesDir: string}} config - server config (apiKey + cookiesDir).
 * @returns {Promise<RequestSpec & {meta: {imported: number, userId: string}}>}
 * @throws {Error} if CHUSKY_API_KEY is unset.
 */
export async function buildCookieRequest(args, ctx, config) {
  // Customer mode (CHUSKYBROWSER_API_KEY): the gateway holds the server's cookie key,
  // so the host sends the customer key instead.
  if (!config.apiKey && !config.gateway) {
    throw new Error(
      'CHUSKY_API_KEY is not set. Cookie import is disabled unless both the server and the host (MCP/OpenClaw) have CHUSKY_API_KEY.'
    );
  }
  const cookies = await readCookieFile({
    cookiesDir: config.cookiesDir,
    cookiesPath: args.cookiesPath,
    domainSuffix: args.domainSuffix,
  });
  return {
    method: 'POST',
    path: `/sessions/${encodeURIComponent(ctx.userId)}/cookies`,
    auth: config.gateway ? 'accessKey' : 'apiKey',
    responseKind: 'json',
    body: { cookies },
    meta: { imported: cookies.length, userId: ctx.userId },
  };
}

/**
 * Resolve which bearer token a request needs, given server config.
 * @param {RequestSpec} spec
 * @param {{accessKey?: string, apiKey?: string}} config
 * @returns {{header?: {Authorization: string}, missing?: string}}
 */
export function authHeaders(spec, config) {
  if (spec.auth === 'accessKey') {
    if (!config.accessKey) return {}; // server not gated — no header needed
    return { Authorization: `Bearer ${config.accessKey}` };
  }
  if (spec.auth === 'plugin') {
    // Plugin routes use ctx.auth() (requireAuth), which accepts either key.
    // GET /plugins/tools has no route-level auth; the global gate wants the
    // access key, which is sent first when the host has one.
    const key = config.accessKey || config.apiKey;
    return key ? { Authorization: `Bearer ${key}` } : {};
  }
  if (spec.auth === 'apiKey') {
    // apiKey presence is enforced by buildCookieRequest(); here we only attach it.
    return { Authorization: `Bearer ${config.apiKey}` };
  }
  return {};
}

/**
 * A tab create that outlived the server's deadline while the browser, or a big
 * saved profile's restore, was still warming up: 503 with
 * `code: 'tab_create_warming'` and a Retry-After. The work goes on server-side,
 * so the same request is retried for up to WARMING_RETRY_BUDGET_MS, and the
 * agent gets the tab or a final error rather than a warming error to retry.
 */
const WARMING_CODE = 'tab_create_warming';
const WARMING_RETRY_BUDGET_MS = 90000;
const WARMING_RETRY_DEFAULT_MS = 5000;

const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isWarming(status, text) {
  if (status !== 503) return false;
  try {
    return JSON.parse(text)?.code === WARMING_CODE;
  } catch {
    return false;
  }
}

/** Retry-After as milliseconds: delta-seconds or an HTTP date; the default when absent or unreadable. */
function retryAfterMs(value, now) {
  if (value == null || value === '') return WARMING_RETRY_DEFAULT_MS;
  const trimmed = String(value).trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const at = Date.parse(trimmed);
  return Number.isNaN(at) ? WARMING_RETRY_DEFAULT_MS : Math.max(0, at - now);
}

/**
 * Execute a request spec against a REST base URL. Shared by the MCP server and
 * the OpenClaw plugin so the wire-level behavior (auth headers, image decoding,
 * error formatting, the warming retry) is identical across hosts.
 *
 * @param {string} baseUrl - REST server origin (e.g. http://localhost:9377).
 * @param {RequestSpec} spec
 * @param {{accessKey?: string, apiKey?: string}} config
 * @param {{sleep?: (ms: number) => Promise<void>, now?: () => number, log?: (line: string) => void}} [io] -
 *   Waits, clock and the one-line-per-retry log (stderr by default; stdout carries the MCP protocol).
 * @returns {Promise<unknown>} JSON value, or an image content block for image specs.
 * @throws {Error} on non-2xx, or when an image route returns non-image bytes.
 */
export async function fetchSpec(baseUrl, spec, config, { sleep = realSleep, now = Date.now, log = (line) => console.error(line) } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...authHeaders(spec, config),
  };
  const started = now();
  let res;
  for (let retries = 0; ; retries++) {
    res = await fetch(`${baseUrl}${spec.path}`, {
      method: spec.method,
      headers,
      body: spec.body ? JSON.stringify(spec.body) : undefined,
    });
    if (res.ok) break;
    const text = await res.text();
    if (!isWarming(res.status, text)) throw new Error(`${res.status}: ${text}`);
    const elapsed = now() - started;
    const waitMs = retryAfterMs(res.headers.get('retry-after'), Date.now());
    if (elapsed + waitMs > WARMING_RETRY_BUDGET_MS) {
      throw new Error(`${res.status}: ${text} (still warming up after ${retries} retries over ${Math.round(elapsed / 1000)} s)`);
    }
    log(`[camofox] ${spec.method} ${spec.path.split('?')[0]}: 503 ${WARMING_CODE}, retry ${retries + 1} in ${Math.round(waitMs / 1000)} s (${Math.round(elapsed / 1000)} s of ${WARMING_RETRY_BUDGET_MS / 1000} s)`);
    await sleep(waitMs);
  }
  if (spec.responseKind === 'image') {
    const contentType = res.headers.get('content-type') || '';
    // Guard: server may return JSON/text (e.g. error with 200) — don't base64 it.
    if (!contentType.startsWith('image/')) {
      const text = await res.text();
      throw new Error(`Screenshot failed: ${text}`);
    }
    const data = Buffer.from(await res.arrayBuffer()).toString('base64');
    return { type: 'image', data, mimeType: contentType };
  }
  return res.json();
}

/**
 * Build + dispatch a tool call end-to-end. The single entry point both hosts
 * call, so a tool's full behavior (request shape + auth + transport + response
 * shaping) lives in exactly one place. Hosts only differ in how they source
 * `ctx` (userId/sessionKey) and `config`.
 *
 * @param {string} name - Tool name.
 * @param {Record<string, unknown>} args - Tool arguments.
 * @param {CallContext} ctx - { userId, sessionKey }.
 * @param {string} baseUrl - REST server origin.
 * @param {{apiKey?: string, accessKey?: string, cookiesDir: string}} config - server config.
 * @param {object} [io] - fetchSpec's waits, clock and retry log.
 * @returns {Promise<{spec: RequestSpec, payload: unknown}>}
 */
export async function runTool(name, args, ctx, baseUrl, config, io) {
  ({ args, ctx } = resolveCallContext(args, ctx, config));
  if (name === 'chusky_evaluate' && args.timeoutMs > 30000) return runEvaluateJob(args, ctx, baseUrl, config);
  const spec =
    name === 'chusky_import_cookies'
      ? await buildCookieRequest(args, ctx, config)
      : buildRequest(name, args, ctx);
  const payload = await fetchSpec(baseUrl, spec, config, io);
  return { spec, payload };
}

/**
 * Apply the per-call userId/sessionKey overrides: check the userId allowlist and
 * strip both from the tool arguments.
 *
 * @param {Record<string, unknown>} args
 * @param {CallContext} ctx
 * @param {{allowedUserIds?: string[]}} config
 * @returns {{args: Record<string, unknown>, ctx: CallContext}}
 */
export function resolveCallContext(args, ctx, config) {
  const { userId, sessionKey, ...rest } = args;
  // A profile is a signed-in identity, so a host reaches only the ones its operator listed.
  if (userId && userId !== ctx.userId && !(config.allowedUserIds || []).includes(userId)) {
    throw new Error(`userId "${userId}" is not in CHUSKY_MCP_USER_IDS`);
  }
  return {
    args: rest,
    ctx: { userId: userId || ctx.userId, sessionKey: sessionKey || ctx.sessionKey },
  };
}

/**
 * A long evaluate runs as a server job read back in short waits: Node fetch drops a response
 * slower than 300 s. A server without jobs answers the start request synchronously instead.
 */
async function runEvaluateJob(args, ctx, baseUrl, config) {
  const spec = buildRequest('chusky_evaluate', args, ctx);
  spec.body.async = true;
  const deadline = Date.now() + args.timeoutMs + 60000;
  let payload = await fetchSpec(baseUrl, spec, config);
  while (payload?.jobId && payload.state === 'running') {
    if (Date.now() > deadline) {
      throw new Error(`504: ${JSON.stringify({ ...payload, code: 'evaluate_timeout', tabKept: true, error: 'job still running past its deadline' })}`);
    }
    const params = new URLSearchParams({ userId: ctx.userId, waitMs: '60000' });
    payload = await fetchSpec(baseUrl, {
      method: 'GET',
      path: `/tabs/${args.tabId}/evaluate/${payload.jobId}?${params}`,
      auth: 'accessKey',
      responseKind: 'json',
    }, config);
  }
  if (payload?.jobId && payload.state !== 'done') {
    throw new Error(`${payload.state === 'timeout' ? 504 : 500}: ${JSON.stringify(payload)}`);
  }
  return { spec, payload };
}

/**
 * Shape a REST JSON payload into MCP/OpenClaw content blocks.
 *
 * - snapshot: splits the embedded screenshot out as an image block
 * - image: already an image block produced by the fetch layer
 * - json (default): pretty-printed JSON text block
 *
 * @param {RequestSpec} spec
 * @param {unknown} payload - JSON value ('json'/'snapshot') or an image block ('image').
 * @returns {Array<{type: string, text?: string, data?: string, mimeType?: string}>}
 */
export function adaptResponse(spec, payload) {
  if (spec.responseKind === 'image') {
    return [payload];
  }
  if (spec.responseKind === 'snapshot') {
    const { screenshot, ...rest } = /** @type {any} */ (payload) || {};
    const content = [{ type: 'text', text: JSON.stringify(rest, null, 2) }];
    if (screenshot?.data) {
      content.push({
        type: 'image',
        data: screenshot.data,
        mimeType: screenshot.mimeType || 'image/png',
      });
    }
    return content;
  }
  // Cookie import: surface the parsed count alongside the server reply.
  if (spec.meta && spec.meta.imported != null) {
    return [
      {
        type: 'text',
        text: JSON.stringify({ imported: spec.meta.imported, userId: spec.meta.userId, result: payload }, null, 2),
      },
    ];
  }
  return [{ type: 'text', text: JSON.stringify(payload, null, 2) }];
}
