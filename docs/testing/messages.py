"""
Browser checks for private client-to-owner messaging. Run against a fresh local
build started with OWNER_PASSWORD=test-owner-pass (and optionally OWNER_WHATSAPP
and OWNER_EMAIL to show the direct-contact buttons).
"""
import time
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3100"
PW = "test-owner-pass"
R = []

def check(n, ok, d=""):
    R.append(("PASS " if ok else "FAIL ") + n + ("" if ok else f"   [{d}]"))

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    errs = []

    # Client C reviews a request (shared) then messages the owner about it.
    C = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    c = C.new_page(); c.on("pageerror", lambda e: errs.append(str(e)))
    c.goto(BASE); c.wait_for_timeout(400)
    c.fill("#request", "We need a landing page for our yoga studio with a contact form. Launch on 1 February 2027.")
    c.check("label:has-text('Add this request to the shared history') input"); c.click("text=Review this request"); c.wait_for_selector("#progress-h")
    c.click("button:has-text('Message us')"); c.wait_for_selector("#message-panel")
    check("Message panel opens and says it's private", c.locator("#message-panel >> text=only you and the owner").count() == 1)
    check("Direct WhatsApp and Email buttons show when configured",
          c.locator("#message-panel a:has-text('WhatsApp')").get_attribute("href").startswith("https://wa.me/919000000000")
          and c.locator("#message-panel a:has-text('Email')").get_attribute("href") == "mailto:owner@example.com")
    c.fill("#message-panel textarea[aria-label='Your message']", "Hi! Can we add a class timetable too?")
    c.click("#message-panel button:has-text('Send message')"); c.wait_for_timeout(500)
    check("Contact details are required so the owner can reply", c.locator("#message-panel [role=alert]").count() == 1 or c.locator("#message-panel input:invalid").count() == 1)
    c.fill("#message-panel input[aria-label='Your name']", "Ritika")
    c.fill("#message-panel input[aria-label='Email or phone']", "ritika@studio.in, 98765 43210")
    check("Option to link the message to the request being viewed", c.locator("#message-panel >> text=This is about the request I’m viewing").count() == 1)
    c.click("#message-panel button:has-text('Send message')")
    c.wait_for_function("localStorage.getItem('briefready:thread') !== null", timeout=10000)
    c.wait_for_selector("#message-panel >> text=Sent. The owner will reply here")
    check("Client's message appears in their conversation", c.locator("#message-panel p:has-text('Can we add a class timetable too?')").count() == 1)
    token = c.evaluate("JSON.parse(localStorage.getItem('briefready:thread'))")
    check("A private conversation key is kept in the client's browser", bool(token and token.get("token")))

    # A different visitor can't read it.
    X = b.new_context(); x = X.new_page()
    r1 = x.request.get(f"{BASE}/api/messages")
    r2 = x.request.get(f"{BASE}/api/messages?thread={token['threadId']}&token=wrong")
    r3 = x.request.post(f"{BASE}/api/messages/{token['threadId']}", data={"text": "fake reply"})
    check("Strangers can't list, read or reply to conversations", r1.status == 403 and r2.status == 404 and r3.status == 403, f"{r1.status} {r2.status} {r3.status}")
    r4 = x.request.post(f"{BASE}/api/messages", data={"text": "spam", "contact": "x@y.z", "website": "http://spam"})
    check("Bot-filled hidden field is silently dropped", r4.status == 200 and "thread" not in r4.json())

    # Owner signs in (through the history pop-up) and sees the message.
    O = b.new_context(viewport={"width": 1366, "height": 900}); o = O.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    o.goto(BASE); o.wait_for_timeout(400)
    o.click("text=Previous requests"); o.wait_for_selector("[role=dialog]")
    o.fill("#owner-pw", PW); o.click("form:has(#owner-pw) button[type=submit]"); o.wait_for_timeout(600)
    o.keyboard.press("Escape"); o.wait_for_timeout(300)
    check("Owner's button switches to Messages with an unread badge", o.locator("button:has-text('Messages') >> text=1").count() >= 1, o.locator("button[aria-controls=message-panel]").inner_text())
    o.click("button[aria-controls=message-panel]"); o.wait_for_selector("#message-panel")
    o.wait_for_selector("#message-panel >> text=Ritika")
    check("Inbox shows who wrote and which request it's about", o.locator("#message-panel >> text=yoga studio").count() >= 1 or o.locator("#message-panel >> text=Landing page").count() >= 1)
    o.locator("#message-panel li button").first.click()
    o.wait_for_selector("#message-panel >> text=Can we add a class timetable too?")
    hrefs = [o.locator(f"#message-panel a:has-text('{l}')").get_attribute("href") for l in ["Email", "Call", "WhatsApp"]]
    check("Owner gets tap-to-email, call and WhatsApp links", hrefs[0] == "mailto:ritika@studio.in" and hrefs[1].startswith("tel:") and hrefs[2] == "https://wa.me/919876543210", str(hrefs))
    o.fill("#message-panel textarea[aria-label='Your message']", "Yes, happy to add a timetable. I'll send a quote today.")
    o.click("#message-panel button:has-text('Send')")
    o.wait_for_selector("#message-panel >> text=happy to add a timetable")
    check("Owner's reply is sent", True)

    # Client sees the reply live (panel open, polling every 10 seconds).
    t0 = time.time(); ok = False
    while time.time() - t0 < 25:
        if c.locator("#message-panel >> text=happy to add a timetable").count():
            ok = True; break
        c.wait_for_timeout(1000)
    check(f"Client sees the owner's reply without reloading (in {round(time.time()-t0)}s)", ok)
    # Continue on another device
    check("Client can copy a link to continue on another device", c.locator("#message-panel button:has-text('continue on another device')").count() == 1)
    D = b.new_context(viewport={"width": 1280, "height": 800}); d = D.new_page(); d.on("pageerror", lambda e: errs.append(str(e)))
    d.goto(f"{BASE}/#chat={token['threadId']}.{token['token']}")
    d.wait_for_selector("#message-panel", timeout=8000); d.wait_for_timeout(1500)
    check("The link opens the same conversation on another device", d.locator("#message-panel >> text=Can we add a class timetable too?").count() == 1)
    check("The key is removed from the address bar after opening", "#chat=" not in d.url, d.url)
    D.close()
    c.screenshot(path="/tmp/msg-client.png")
    o.screenshot(path="/tmp/msg-owner.png")

    # Client closes the panel, owner replies again -> badge on the client's button.
    c.click("button[aria-label='Close messages']")
    o.fill("#message-panel textarea[aria-label='Your message']", "Quote sent to your email.")
    o.click("#message-panel button:has-text('Send')"); o.wait_for_timeout(500)
    c.reload(); c.wait_for_timeout(2500)
    check("Client's button shows an unread badge for new replies", c.locator("button[aria-controls=message-panel] >> text=1").count() >= 1, c.locator("button[aria-controls=message-panel]").inner_text())

    # Owner deletes the conversation.
    o.click("#message-panel button:has-text('Delete…')"); o.click("#message-panel button:has-text('Delete')")
    o.wait_for_selector("#message-panel >> text=No messages yet")
    check("Owner can delete a conversation", True)

    check("No JavaScript errors", not errs, "; ".join(errs)[:200])
    b.close()

print("\n".join(R)); print(sum(r.startswith("PASS") for r in R), "/", len(R))
