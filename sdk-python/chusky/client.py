"""chuskybrowser Python client. One instance per end user. Standard library only.

    from chusky import ChuskyClient

    browser = ChuskyClient(user_id=user_id_from_your_session)   # never from user-typed text
    tab = browser.open_tab(url="https://example.com", session_key="task-1")
    page = browser.snapshot(tab["tabId"])
    browser.close_tab(tab["tabId"])

Set CHUSKYBROWSER_API_KEY in the environment or in a .env file in the working folder.
Optional: CHUSKYBROWSER_BASE_URL (defaults to the hosted gateway).
The key is never printed, and error messages do not include it.
"""

import json
import os
import urllib.error
import urllib.parse
import urllib.request

DEFAULT_GATEWAY_URL = "https://chuskybrowser.up.railway.app/v1"


class ChuskyError(Exception):
    """An API call failed. Carries status, code (for example 'human_in_control') and the body."""

    def __init__(self, message, status=None, code=None, body=None):
        super().__init__(message)
        self.status = status
        self.code = code
        self.body = body


def _load_dotenv(path=".env"):
    values = {}
    if not os.path.exists(path):
        return values
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            values[key.strip()] = value.strip().strip("'\"")
    return values


_ENV = {**_load_dotenv(), **os.environ}


class ChuskyClient:
    def __init__(self, user_id, api_key=None, base_url=None, timeout=120):
        key = api_key or _ENV.get("CHUSKYBROWSER_API_KEY", "").strip()
        if not key:
            raise ChuskyError("CHUSKYBROWSER_API_KEY is not set. Put it in .env or your environment.")
        if not isinstance(user_id, str) or not user_id.strip():
            raise ChuskyError("user_id is required. Pass the end user's ID from your authenticated session.")
        self._key = key
        self._base = (base_url or _ENV.get("CHUSKYBROWSER_BASE_URL") or DEFAULT_GATEWAY_URL).rstrip("/")
        self._timeout = timeout
        self.user_id = user_id.strip()

    # ----- transport -----

    def _call(self, method, path, query=None, body=None, raw=False):
        url = self._base + path
        if method in ("GET", "DELETE"):
            params = {"userId": self.user_id, **(query or {})}
            params = {k: v for k, v in params.items() if v is not None}
            url += "?" + urllib.parse.urlencode(params)
            data = None
        else:
            payload = {"userId": self.user_id, **(body or {})}
            data = json.dumps({k: v for k, v in payload.items() if v is not None}).encode("utf-8")
            if query is not None:
                params = {"userId": self.user_id, **query}
                url += "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
        headers = {"Authorization": f"Bearer {self._key}"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(url, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=self._timeout) as res:
                payload = res.read()
                if raw:
                    return payload
                return json.loads(payload) if payload else None
        except urllib.error.HTTPError as err:
            text = err.read().decode("utf-8", errors="replace")
            try:
                body_json = json.loads(text)
            except ValueError:
                body_json = {"raw": text[:200]}
            code = body_json.get("code") or body_json.get("error")
            raise ChuskyError(
                f"Chusky {method} {path} failed (HTTP {err.code})" + (f": {code}" if code else ""),
                status=err.code, code=code, body=body_json,
            ) from None

    def health(self):
        """Check the server is up. Needs no user ID, and no key is sent to the health route."""
        return self._call("GET", "/health")

    # ----- tabs -----

    def open_tab(self, url=None, session_key=None, trace=False):
        if not session_key:
            raise ChuskyError("session_key is required (groups the tabs of one task).")
        return self._call("POST", "/tabs", body={"sessionKey": session_key, "url": url, "trace": trace or None})

    def navigate(self, tab_id, url=None, macro=None, query=None, session_key=None):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/navigate",
                          body={"url": url, "macro": macro, "query": query, "sessionKey": session_key})

    def state(self, tab_id):
        return self._call("GET", f"/tabs/{_enc(tab_id)}/state")

    def snapshot(self, tab_id, offset=None):
        return self._call("GET", f"/tabs/{_enc(tab_id)}/snapshot", query={"offset": offset})

    def screenshot(self, tab_id):
        """Returns the PNG as bytes."""
        return self._call("GET", f"/tabs/{_enc(tab_id)}/screenshot", raw=True)

    def click(self, tab_id, ref=None, selector=None):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/click", body={"ref": ref, "selector": selector})

    def type(self, tab_id, text, ref=None, selector=None, press_enter=False):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/type",
                          body={"text": text, "ref": ref, "selector": selector, "pressEnter": press_enter})

    def press(self, tab_id, key):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/press", body={"key": key})

    def scroll(self, tab_id, direction="down", amount=None):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/scroll", body={"direction": direction, "amount": amount})

    def close_tab(self, tab_id):
        return self._call("DELETE", f"/tabs/{_enc(tab_id)}")

    def end_session(self):
        """Close every tab for this user."""
        return self._call("DELETE", f"/sessions/{_enc(self.user_id)}")

    # ----- handoff to a person -----

    def checkpoint(self, tab_id):
        """Hand the tab to a person at a captcha, sign-in or confirmation step. Same as start_handoff with defaults."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/checkpoint")

    def start_handoff(self, tab_id, reason, idle_ms=None):
        if not reason:
            raise ChuskyError("reason is required so the person knows what to do.")
        return self._call("POST", f"/tabs/{_enc(tab_id)}/handoff", body={"reason": reason, "idleMs": idle_ms})

    def release(self, tab_id):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/handoff/release")

    def viewer_link(self, tab_id, control=False, ttl_seconds=3600):
        """A live view link for this user only. Returns the URL string."""
        out = self._call("POST", "/live-viewer/links",
                         body={"tabId": tab_id, "control": control, "ttlSeconds": ttl_seconds})
        return out.get("url")


    # ----- more tab operations -----

    def list_tabs(self):
        return self._call("GET", "/tabs")

    def delete_group(self, session_key):
        """Close every tab that shares one session_key."""
        return self._call("DELETE", f"/tabs/group/{_enc(session_key)}")

    def back(self, tab_id):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/back")

    def forward(self, tab_id):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/forward")

    def refresh(self, tab_id):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/refresh")

    def links(self, tab_id, offset=None, limit=None):
        return self._call("GET", f"/tabs/{_enc(tab_id)}/links", query={"offset": offset, "limit": limit})

    def downloads(self, tab_id):
        return self._call("GET", f"/tabs/{_enc(tab_id)}/downloads")

    def extract(self, tab_id, kinds=None, schema=None):
        """Read structured data such as prices, listings, tables or JSON-LD. Read-only."""
        if kinds and schema:
            raise ChuskyError("Pass kinds or schema, not both.")
        return self._call("POST", f"/tabs/{_enc(tab_id)}/extract", body={"kinds": kinds, "schema": schema})

    def select(self, tab_id, ref=None, selector=None, option=None):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/select", body={"ref": ref, "selector": selector, "option": option})

    def wait(self, tab_id, selector=None, timeout=None):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/wait", body={"selector": selector, "timeout": timeout})

    def upload(self, tab_id, path, ref=None, selector=None, timeout=None):
        """Attach a file to a file input on the page. The file must already be uploaded for this user."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/upload",
                          body={"path": path, "ref": ref, "selector": selector, "timeout": timeout})

    def list_traces(self):
        return self._call("GET", f"/sessions/{_enc(self.user_id)}/traces")


    # ----- page reading and control -----

    def images(self, tab_id):
        return self._call("GET", f"/tabs/{_enc(tab_id)}/images")

    def actionables(self, tab_id, limit=None):
        """Clickable elements, each with a ref you can pass to click, type or select."""
        return self._call("GET", f"/tabs/{_enc(tab_id)}/actionables", query={"limit": limit})

    def ax(self, tab_id):
        """The accessibility tree of the page. Use it to check page structure; snapshot() is for acting."""
        return self._call("GET", f"/tabs/{_enc(tab_id)}/ax")

    def table_rows(self, tab_id, table_id, offset=None, limit=None):
        """One page of rows from a table. table_id comes from a snapshot, for example "table-0"."""
        return self._call("GET", f"/tabs/{_enc(tab_id)}/tables/{_enc(table_id)}/rows",
                          query={"offset": offset, "limit": limit})

    def activate(self, tab_id):
        """Bring a tab to the front."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/activate")

    def mouse_wheel(self, tab_id, ref=None, x=None, y=None, delta_x=None, delta_y=None):
        """Scroll over an element (ref) or a point (x, y). delta_y is the vertical amount."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/mouse-wheel", body={
            "ref": ref, "x": x, "y": y, "deltaX": delta_x, "deltaY": delta_y,
        })

    def drag(self, tab_id, start, end, steps=None, button=None):
        """Press and drag from start to end, each {"x": n, "y": n}. button: left (default), right or middle."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/drag", body={
            "start": start, "end": end, "steps": steps, "button": button,
        })

    def init_script(self, tab_id, script, world=None):
        """Run a script before every navigation in this tab. world: "main" (default) or "isolated". Dropped when the tab closes."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/init-script", body={"script": script, "world": world})


    def stats(self, tab_id):
        return self._call("GET", f"/tabs/{_enc(tab_id)}/stats")

    def evaluate(self, tab_id, expression):
        """Run a JavaScript expression on the page and return its value."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/evaluate", body={"expression": expression})

    def viewport(self, tab_id, width, height):
        return self._call("POST", f"/tabs/{_enc(tab_id)}/viewport", body={"width": width, "height": height})

    def dismiss_overlays(self, tab_id, max_clicks=None):
        """Close cookie banners and pop-ups. Stops after max_clicks."""
        return self._call("POST", f"/tabs/{_enc(tab_id)}/overlays/dismiss", body={"maxClicks": max_clicks})

    def control(self, tab_id):
        """Who holds the tab right now."""
        return self._call("GET", f"/tabs/{_enc(tab_id)}/control")

    def control_link(self, tab_id, ttl_seconds=3600):
        """A link that lets the person control the tab. Needs an active handoff. Same as viewer_link(control=True)."""
        return self.viewer_link(tab_id, control=True, ttl_seconds=ttl_seconds)

    # ----- sessions and storage -----

    def export_storage_state(self):
        """The session's cookies and localStorage, in the standard storage-state format. Contains sign-in data: keep it server-side."""
        return self._call("GET", f"/sessions/{_enc(self.user_id)}/storage_state")

    def import_local_storage(self, origins):
        """origins: [{"origin": "https://example.com", "localStorage": [{"name": n, "value": v}]}], up to 20 origins."""
        return self._call("POST", f"/sessions/{_enc(self.user_id)}/local-storage", body={"origins": origins})

    # ----- traces, sessions, proxy and cookies -----

    def get_trace(self, filename):
        return self._call("GET", f"/sessions/{_enc(self.user_id)}/traces/{_enc(filename)}")

    def delete_trace(self, filename):
        return self._call("DELETE", f"/sessions/{_enc(self.user_id)}/traces/{_enc(filename)}")

    def replay_link(self, filename, ttl_ms=None):
        """A short-lived link to open a trace in the trace viewer. ttl_ms: 1 to 3600000, default 15 minutes."""
        return self._call("POST", f"/sessions/{_enc(self.user_id)}/traces/{_enc(filename)}/replay", body={"ttlMs": ttl_ms})

    def session_status(self):
        """What is still open for this user: tab ids, URLs, who holds each tab, and when the session closes."""
        return self._call("GET", f"/sessions/{_enc(self.user_id)}/status")

    def set_proxy(self, country=None, state=None, city=None, zip_code=None, session_duration_minutes=None):
        """Location for this user's proxy. Call with no arguments to clear it."""
        return self._call("POST", f"/sessions/{_enc(self.user_id)}/proxy", body={
            "country": country, "state": state, "city": city, "zip": zip_code,
            "sessionDurationMinutes": session_duration_minutes,
        })

    def proxy_usage(self):
        return self._call("GET", f"/sessions/{_enc(self.user_id)}/proxy-usage")

    def import_cookies(self, cookies):
        """cookies: a list of dicts with name, value, domain, path, expires, httpOnly, secure and sameSite."""
        return self._call("POST", f"/sessions/{_enc(self.user_id)}/cookies", body={"cookies": cookies})


    # ----- login vault -----

    def save_login(self, site, password, username="", label=None, allowed_hosts=None):
        """Save a site login for this user. The password is encrypted and never returned."""
        if not site or not isinstance(password, str):
            raise ChuskyError("save_login needs a site and a password.")
        return self._call("POST", "/vault/logins", body={
            "site": site, "username": username or "", "password": password,
            "label": label, "allowedHosts": allowed_hosts,
        })

    def list_logins(self):
        """The user's saved logins: id, site, hosts and label. No usernames or passwords."""
        return self._call("GET", "/vault/logins")

    def delete_login(self, login_id):
        if not login_id:
            raise ChuskyError("delete_login needs a login_id.")
        return self._call("DELETE", f"/vault/logins/{_enc(login_id)}")

    def fill_login(self, tab_id, login_id, submit=False, handoff=True):
        """Fill a saved login into the sign-in form on a tab.

        Raises ChuskyError with code 'verification_code_needed' when the site asks for a code.
        The tab is then handed to the person, so ask them for the code and do not retry.
        """
        if not login_id:
            raise ChuskyError("fill_login needs a login_id.")
        data = self._call("POST", f"/tabs/{_enc(tab_id)}/vault/fill",
                          body={"loginId": login_id, "submit": submit, "handoff": handoff})
        if data and data.get("ok") is True and data.get("status") == "password_filled":
            return data
        if data and data.get("status") == "needs_code":
            raise ChuskyError("This site asks for a verification code. The person must enter it in the live view.",
                              status=409, code="verification_code_needed", body=data)
        raise ChuskyError(f"The login was not filled (status: {(data or {}).get('status', 'unknown')}).",
                          status=422, code=(data or {}).get("status", "login_not_filled"), body=data)

    # ----- cards, purchases, presets, merchants -----
    # Card numbers never reach your backend or the agent. The user adds a card on the vault page.

    def enrol_card(self, add_another=False):
        """Start adding a card. Returns status 'has_card', or 'link' with a url to send to the user."""
        return self._call("POST", "/agentcard/vault/enrol", body={"addAnother": add_another})

    def enrol_status(self, session_id):
        """Check an enrolment link. Status is pending, linked, expired or conflict."""
        return self._call("GET", f"/agentcard/vault/sessions/{_enc(session_id)}")

    def list_cards(self):
        """List the user's cards: brand, last four digits and expiry. Card numbers are never returned."""
        return self._call("GET", "/agentcard/vault/cards")

    def placeholder(self, card_id):
        return self._call("GET", "/agentcard/cards/placeholder", query={"cardId": card_id})

    def send_enrol_link(self):
        return self._call("POST", "/agentcard/vault/send-link")

    def disconnect_vault(self):
        """Disconnect the vault. The cards stay in the user's vault."""
        return self._call("DELETE", "/agentcard/vault/connection")

    def erase_card_data(self):
        """Erase everything held for this user. Use only when the user asks to delete their payment data."""
        return self._call("DELETE", "/agentcard/users")

    def merchants(self, kind=None, q=None, limit=None, cursor=None):
        return self._call("GET", "/agentcard/merchants",
                          query={"kind": kind, "q": q, "limit": limit, "cursor": cursor})

    def processors(self):
        return self._call("GET", "/agentcard/processors")

    def commerce_tool(self):
        """The full input schema for buy()."""
        return self._call("GET", "/agentcard/commerce/tool")

    def buy(self, **fields):
        """Buy in one call from plain words, e.g. buy(ask='Order a large flat white from Cafe Example').

        Read result["status"]: needs_input, needs_card, approval_sent, placing, order_placed or declined.
        If result["total_changed"] is true, show the new total and ask the user again before anything else.
        Send result["links"] to the user unchanged. Pass confirm=True only when the user said yes to the cart.
        """
        return self._call("POST", "/agentcard/commerce/buy", body=fields)

    def shopper_messages(self):
        """Messages AgentCard wrote for this user's purchases. Each "text" is ready to post into the user's chat."""
        return self._call("GET", "/agentcard/commerce/messages")

    def create_purchase(self, merchant, amount, currency, checkout_origin=None, card_id=None):
        return self._call("POST", "/agentcard/purchases", body={
            "merchant": merchant, "amount": amount, "currency": currency,
            "checkoutOrigin": checkout_origin, "cardId": card_id,
        })

    def prepare_purchase(self, merchant, amount, currency, psp, merchant_origin,
                         card_id=None, checkout_key=None):
        """Prepare a purchase for the user to approve on their device. Returns purchaseId and approvalUrl."""
        return self._call("POST", "/agentcard/purchases/prepare", body={
            "merchant": merchant, "amount": amount, "currency": currency, "psp": psp,
            "merchantOrigin": merchant_origin, "cardId": card_id, "checkoutKey": checkout_key,
        })

    def list_purchases(self):
        return self._call("GET", "/agentcard/purchases")

    def get_purchase(self, purchase_id):
        return self._call("GET", f"/agentcard/purchases/{_enc(purchase_id)}")

    def cancel_purchase(self, purchase_id):
        """Cancel only while the purchase waits for approval."""
        return self._call("POST", f"/agentcard/purchases/{_enc(purchase_id)}/cancel")

    def refresh_purchase(self, purchase_id):
        """Read the latest status from the payment provider. Use when an update seems late."""
        return self._call("POST", f"/agentcard/purchases/{_enc(purchase_id)}/refresh")

    def report_outcome(self, purchase_id, outcome):
        """Report a charge that was not seen. outcome is a dict such as {'outcome': 'charged', 'amount': 2306}."""
        return self._call("POST", f"/agentcard/purchases/{_enc(purchase_id)}/outcome", body=dict(outcome))

    def list_presets(self):
        return self._call("GET", "/agentcard/presets")

    def get_preset(self, label):
        return self._call("GET", f"/agentcard/presets/{_enc(label)}")

    def set_preset(self, label, rules):
        """Create or replace a spending preset, e.g. set_preset('everyday', {'perDayCents': 10000, 'currencies': ['usd']})."""
        return self._call("PUT", f"/agentcard/presets/{_enc(label)}", body={"rules": rules})

    def delete_preset(self, label):
        return self._call("DELETE", f"/agentcard/presets/{_enc(label)}")

    def attach_preset(self, label, card_id):
        return self._call("POST", f"/agentcard/presets/{_enc(label)}/attach", body={"cardId": card_id})

    def arm_payment(self, tab_id, merchant, amount, currency, checkout_origin=None, card_id=None):
        """Arm a card for the checkout on this tab. Returns an attachmentId. The card request waits for approval."""
        return self._call("POST", f"/agentcard/tabs/{_enc(tab_id)}/payment", body={
            "merchant": merchant, "amount": amount, "currency": currency,
            "checkoutOrigin": checkout_origin, "cardId": card_id,
        })

    def payment_status(self, tab_id, attachment_id):
        """Phase is idle, pending or completed. When pending, approvalUrl is the link to send to the user."""
        return self._call("GET", f"/agentcard/tabs/{_enc(tab_id)}/payment/{_enc(attachment_id)}")

    def confirm_order(self, tab_id, attachment_id, order_id=None, confirmed_without_order_id=None):
        """Record the merchant order. The order counts as complete only after this call."""
        return self._call("POST", f"/agentcard/tabs/{_enc(tab_id)}/payment/{_enc(attachment_id)}/order",
                          body={"orderId": order_id, "confirmedWithoutOrderId": confirmed_without_order_id},
                          query={})

    def disarm_payment(self, tab_id, attachment_id):
        """Cancel an armed payment, e.g. when the user decides not to buy."""
        return self._call("DELETE", f"/agentcard/tabs/{_enc(tab_id)}/payment/{_enc(attachment_id)}")


def _enc(value):
    return urllib.parse.quote(str(value), safe="")
