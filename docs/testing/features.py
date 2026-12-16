"""Browser checks for the features added after the final-round build: printable brief and
quote, quote builder, brief history, scope-change checker, reminders, answer alerts,
calendar, and reading a WhatsApp chat or email file.

    PORT=3100 npm start          (no AI key, so results are deterministic)
    python3 docs/testing/features.py http://localhost:3100 <path to axe.min.js> <output folder>
"""
import io
import json
import os
import sys

from playwright.sync_api import sync_playwright
from pypdf import PdfReader

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
AXE = sys.argv[2] if len(sys.argv) > 2 else None
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/features"
os.makedirs(OUT, exist_ok=True)
R = []


def check(name, ok, detail=""):
    R.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def axe(page, label):
    if not AXE:
        return
    page.add_script_tag(path=AXE)
    found = page.evaluate(
        "async () => (await axe.run(document, {runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(v => v.id + ':' + v.nodes.length)"
    )
    check(f"axe: no WCAG A/AA violations on {label}", not found, ", ".join(found))


def pdf_text(page):
    page.emulate_media(media="print")
    data = page.pdf(format="A4", print_background=True)
    page.emulate_media(media="screen")
    return "\n".join(p.extract_text() or "" for p in PdfReader(io.BytesIO(data)).pages), len(PdfReader(io.BytesIO(data)).pages)


def session(page):
    return page.evaluate("() => JSON.parse(localStorage.getItem('briefready:v1')).session")


CHAT = "\n".join([
    "17/12/26, 9:58 pm - Messages and calls are end-to-end encrypted. No one outside of this chat can read them.",
    "17/12/26, 10:01 pm - Priya Salon: hey can u make a website for my salon Glow Studio?",
    "17/12/26, 10:02 pm - Priya Salon: want online booking",
    "and show prices",
    "17/12/26, 10:03 pm - Me: Sure! What's your budget and deadline?",
    "17/12/26, 10:05 pm - Priya Salon: <Media omitted>",
    "17/12/26, 10:06 pm - Priya Salon: Budget ₹25,000. Need it live by 10 January 2027.",
])
EML = "\r\n".join([
    "From: Neha <neha@example.com>",
    "Subject: Website for our bakery",
    "Content-Type: text/plain; charset=utf-8",
    "",
    "Hi, we need a website with a menu. Budget ₹30,000.",
    "",
    "On Mon, 14 Dec 2026, you wrote:",
    "> What do you need?",
])

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1366, "height": 900}, accept_downloads=True)
    ctx.grant_permissions(["notifications", "clipboard-read", "clipboard-write"], origin=BASE)
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "/")
    pg.wait_for_selector("#request")

    # --- Reading a WhatsApp chat export
    with pg.expect_file_chooser() as fc:
        pg.click("button:has-text('Upload a chat or email')")
    fc.value.set_files(files=[{"name": "WhatsApp Chat with Priya Salon.txt", "mimeType": "text/plain", "buffer": CHAT.encode()}])
    pg.wait_for_function("document.querySelector('#request').value.length > 0")
    draft = pg.input_value("#request")
    check("A WhatsApp export fills in the client's messages only", "online booking\nand show prices" in draft and "What's your budget" not in draft and "10:01" not in draft, draft)
    check("…skipping media and system lines", "Media omitted" not in draft and "encrypted" not in draft)
    picker = pg.locator("select").filter(has=pg.locator("option", has_text="Everyone"))
    check("A chat with two people asks whose messages are the client's", picker.count() == 1)
    picker.select_option(value="Me")
    check("Picking another person shows their messages instead", "What's your budget" in pg.input_value("#request"))
    picker.select_option(value="Priya Salon")
    check("…and back", "online booking" in pg.input_value("#request") and "What's your budget" not in pg.input_value("#request"))

    # --- An email file, dropped on the box
    pg.evaluate(
        """(eml) => {
        const dt = new DataTransfer();
        dt.items.add(new File([eml], 'lead.eml', { type: 'message/rfc822' }));
        const box = document.querySelector('#request').closest('.glass');
        box.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }));
        box.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    }""",
        EML,
    )
    pg.wait_for_function("document.querySelector('#request').value.startsWith('Website for our bakery')")
    d = pg.input_value("#request")
    check("A dropped email gives its subject and new text, without the quoted thread", d.startswith("Website for our bakery") and "What do you need" not in d, d)

    # --- A file it can't read
    with pg.expect_file_chooser() as fc:
        pg.click("button:has-text('Upload a chat or email')")
    fc.value.set_files(files=[{"name": "chat.zip", "mimeType": "application/zip", "buffer": b"PK\x03\x04"}])
    pg.wait_for_selector("p[role=alert]")
    check("A zip export explains how to get a .txt", "Without media" in pg.inner_text("p[role=alert]"))

    # --- Review the chat request
    pg.fill("#request", "hey can u make a website for my salon Glow Studio?\nwant online booking\nand show prices\nBudget ₹25,000. Need it live by 10 January 2027.")
    pg.click("text=Review this request")
    pg.wait_for_selector("#tab-review")
    pg.click("#tab-brief")

    # --- Calendar
    gcal = pg.locator("a:has-text('Add to Google Calendar')")
    check("A confirmed date offers Google Calendar", gcal.count() == 1 and "dates=20270110%2F20270111" in gcal.get_attribute("href"), gcal.get_attribute("href") if gcal.count() else "")
    with pg.expect_download() as dl:
        pg.click("button:has-text('.ics')")
    ics = open(dl.value.path()).read()
    check("…and an .ics file for Apple or Outlook", "DTSTART;VALUE=DATE:20270110" in ics and dl.value.suggested_filename.endswith(".ics"), dl.value.suggested_filename)

    # --- Printable brief
    pg.evaluate("() => { window.__printed = 0; window.print = () => { window.__printed++; }; }")
    pg.click("button:has-text('Print or save as PDF')")
    pg.wait_for_timeout(300)
    check("Print opens the browser's print dialog for the brief", pg.evaluate("() => window.__printed") == 1)
    text, pages = pdf_text(pg)
    check("The printed brief is a clean document: title, decisions, deliverables, questions, request", all(k in text for k in ["Project brief", "Glow Studio", "Agreed deliverables", "Open questions", "Original request"]), text[:300])
    check("…without the app around it", "Review this request" not in text and "Replies" not in text and "Message us" not in text)
    check("…on a sensible number of pages", 1 <= pages <= 3, str(pages))
    axe(pg, "Brief tab")

    # --- Brief history: an edit by the owner
    pg.click("#tab-review")
    card = pg.locator("li", has=pg.locator("text=Ask: Which pages do you need?")).filter(has=pg.locator("select")).first
    card.locator("select").select_option("confirmed")
    pg.fill("input[aria-label='Edit this point']", "Home, services, prices, booking")
    pg.click("button:has-text('Save')")
    pg.click("[role=radio]:has-text('Online store')")
    pg.wait_for_timeout(200)
    pg.click("#tab-brief")
    hist = pg.inner_text("section[aria-labelledby=changes-h]")
    check("What changed lists an edit by you, with before and after", "by you" in hist and "Home, services, prices, booking" in hist and "To be confirmed" in hist, hist[:300])
    check("…and a project type switch", "project type switched" in hist and "Online store" in hist)
    pg.click("[role=radio]:has-text('Website')")
    pg.wait_for_timeout(200)
    hist = pg.inner_text("section[aria-labelledby=changes-h]")
    check("…and a switch straight back cancels out instead of cluttering the list", "project type switched" not in hist, hist[:200])

    # --- Quote
    pg.click("#tab-quote")
    pg.click("button:has-text('Start a quote from the brief')")
    rows = pg.locator("#panel-quote table tbody tr")
    n = rows.count()
    check("The quote starts with lines from the confirmed scope, unpriced", n >= 2 and pg.locator("text=to add").count() == n, str(n))
    prices = pg.locator("input[aria-label$='price each in rupees']")
    prices.nth(0).fill("20000")
    prices.nth(1).fill("4000")
    for i in range(2, n):
        prices.nth(i).fill("1000")
    pg.locator("input[aria-label='Line 2: quantity']").fill("2")
    total = 20000 + 8000 + 1000 * (n - 2)
    tf = pg.inner_text("#panel-quote table tfoot")
    check("Amounts and the total add up", f"₹{total:,}" in tf, tf)
    budget = pg.inner_text("[aria-live=polite]:has-text('budget')") if pg.locator("[aria-live=polite]:has-text('budget')").count() else ""
    check("The quote is checked against the client's budget", ("over the client’s budget" in budget) == (total > 25000) and "budget" in budget, budget)
    pg.check("text=Add GST (18%)")
    tf = pg.inner_text("#panel-quote table tfoot")
    check("GST adds 18%", f"₹{round(total * 1.18):,}" in tf, tf)
    check("Open decisions are listed as not included", pg.locator("#panel-quote >> text=Not included until agreed").count() == 1)
    pg.fill("#quote-notes", "50% to start, 50% on delivery.")
    pg.evaluate("() => { window.__printed = 0; }")
    pg.click("button:has-text('Print or save as PDF')")
    pg.wait_for_timeout(300)
    pg.evaluate("() => document.documentElement.dataset.print = 'quote'")
    text, _ = pdf_text(pg)
    check("The printed quote shows lines, total, exclusions and terms", all(k in text for k in ["Quote", "Total", "Not included until agreed", "50% to start"]) and "Project brief" not in text, text[:300])
    pg.evaluate("() => delete document.documentElement.dataset.print")
    axe(pg, "Quote tab")
    pg.reload()
    pg.wait_for_selector("#tab-quote")
    pg.click("#tab-quote")
    check("The quote is still there after a reload", pg.locator("input[aria-label='Line 1: price each in rupees']").input_value() == "20000")

    # --- Scope-change checker from the Brief tab
    pg.click("#tab-brief")
    pg.click("button:has-text('Check a new message')")
    pg.wait_for_timeout(400)
    check("Check a new message opens the checker", pg.evaluate("() => document.activeElement && document.activeElement.id") == "scope-text")
    pg.fill("#scope-text", "Can you also add a blog? Budget can go to ₹35,000. Online booking is still a must.")
    pg.click("button:has-text('Check against the brief')")
    pg.wait_for_selector("section#scope-card ul li")
    sc = pg.inner_text("section#scope-card")
    check("A bigger budget shows as a change to the brief, with what it said", "Changes the brief" in sc and "₹25,000" in sc, sc[:400])
    check("A blog shows as a new ask outside the brief", "New ask, not in the brief" in sc and "blog" in sc.lower())
    check("Booking shows as already agreed", "Already in the brief" in sc)
    check("A reply to send explains the new ask needs a new quote", "updated quote" in sc)
    pg.locator("section#scope-card li", has_text="blog").locator("button:has-text('Add to the brief')").click()
    pg.wait_for_timeout(200)
    check("Adding the new ask updates the brief", any("blog" in (i.get("quote") or "").lower() for i in session(pg)["items"] if i["label"] == "confirmed"))
    pg.click("#tab-quote")
    check("…and the quote offers it as a new line to price", pg.locator("text=newly confirmed point").count() == 1)
    pg.click("#tab-brief")
    check("…and What changed records it as from the client", "from the client’s reply" in pg.inner_text("section[aria-labelledby=changes-h]"))

    # --- Answer link: reminder and alerts
    pg.click("#tab-replies")
    pg.click("button:has-text('Create answer link')")
    pg.wait_for_selector("#answer-url")
    url = pg.input_value("#answer-url")
    rem = pg.locator("h4:has-text('Send a reminder')").locator("xpath=..")
    check("A reminder is ready to send, with the link", url in rem.inner_text() and "gentle reminder" in rem.inner_text(), rem.inner_text()[:200])
    wa = rem.locator("a:has-text('Send on WhatsApp')").get_attribute("href")
    check("…by WhatsApp too", wa.startswith("https://wa.me/?text=") and "answer%23" in wa, wa)
    pg.click("button:has-text('Alert me when the client answers')")
    pg.wait_for_selector("text=Alerts are on")
    check("Alerts can be turned on", True)
    # Pretend the page is in the background and record notifications.
    pg.evaluate("""() => {
        window.__notes = [];
        const Real = window.Notification;
        function Fake(title, opts) { window.__notes.push(title + ' | ' + (opts && opts.body)); return { close() {} }; }
        Fake.permission = 'granted'; Fake.requestPermission = Real.requestPermission;
        window.Notification = Fake;
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    }""")
    client = b.new_context(viewport={"width": 390, "height": 844})
    cp = client.new_page()
    cp.goto(url)
    cp.reload()
    cp.wait_for_selector("form")
    cp.locator("ol > li textarea").first.fill("By 10 January 2027")
    cp.click("button[type=submit]")
    cp.wait_for_selector("text=your answers were sent")
    pg.click("button:has-text('Check for answers')")
    pg.wait_for_function("window.__notes.length > 0", timeout=10000)
    check("A notification arrives when the client answers while the page is in the background", "New answers from your client" in pg.evaluate("() => window.__notes[0]"))
    check("The tab title shows how many answers wait", pg.title().startswith("(1) "), pg.title())
    pg.evaluate("() => { delete document.visibilityState; }")
    pg.locator("section[aria-labelledby=proposals-h] button:has-text('Reject')").first.click()
    pg.wait_for_timeout(200)
    check("…and clears once they're handled", not pg.title().startswith("("), pg.title())
    pg.screenshot(path=f"{OUT}/replies.png", full_page=False)

    # --- Light theme
    lp = ctx.new_page()
    lp.on("pageerror", lambda e: errors.append("light: " + str(e)))
    lp.goto(BASE + "/")
    lp.wait_for_selector("#tab-review")
    lp.click("button[aria-label='Switch to the light theme']")
    check("The theme switch turns on the light theme", lp.evaluate("document.documentElement.dataset.theme") == "light")
    lp.reload()
    lp.wait_for_selector("#tab-review")
    check("…and it's remembered, applied before the page paints", lp.evaluate("document.documentElement.dataset.theme") == "light")
    lp.wait_for_timeout(1200)
    axe(lp, "review, light theme")
    lp.click("#tab-quote")
    axe(lp, "Quote tab, light theme")
    lp.screenshot(path=f"{OUT}/light.png")
    lp.click("button[aria-label='Switch to the dark theme']")
    check("…and back to dark", lp.evaluate("document.documentElement.dataset.theme") is None)

    check("No page errors", not errors, "; ".join(errors)[:300])
    b.close()

passed = sum(1 for _, ok in R if ok)
print(f"\n{passed}/{len(R)} passed")
sys.exit(0 if passed == len(R) else 1)
