"""End-to-end test of the client-reply loop (Round 3, improvement 1).
(Alerts are read as p[role=alert]: Next.js adds its own empty role=alert region for route announcements.)

Run against a production build with no AI key, so results are deterministic:
    PORT=3100 npm start
    python3 docs/testing/reply_loop.py http://localhost:3100 <path to axe.min.js> <screenshot dir>
"""
import json
import os
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
AXE = sys.argv[2] if len(sys.argv) > 2 else None
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/reply-loop"
os.makedirs(OUT, exist_ok=True)

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def axe(page, label):
    if not AXE:
        return
    page.add_script_tag(path=AXE)
    found = page.evaluate(
        "async () => (await axe.run(document, {runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa']})).violations.map(v => v.id + ':' + v.nodes.length)"
    )
    check(f"axe: no WCAG A/AA violations on {label}", not found, ", ".join(found))


REQUEST = "Need a modern website for my bakery quickly. Budget ₹15,000."

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    owner = browser.new_context(viewport={"width": 1366, "height": 900})
    page = owner.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(BASE + "/")
    page.fill("#request", REQUEST)
    page.click("text=Review this request")
    page.wait_for_selector("#tab-review")

    # Replies tab is there for the person reviewing.
    page.click("#tab-replies")
    check("Replies tab opens with the explanation", page.locator("text=Nothing changes until you accept it").count() == 1)
    axe(page, "Replies tab")

    # Double-clicking Create makes one link only.
    calls = []
    page.on("request", lambda r: calls.append(r.url) if r.url.endswith("/api/replies") and r.method == "POST" else None)
    btn = page.locator("button:has-text('Create answer link')")
    btn.dblclick()
    page.wait_for_selector("#answer-url")
    page.wait_for_timeout(400)
    check("Double-clicking Create makes one link", len(calls) == 1, str(len(calls)))
    url = page.input_value("#answer-url")
    check("Answer link carries its key after the #", "/answer#" in url and "." in url.split("#")[1], url)
    page.screenshot(path=f"{OUT}/01-replies-link.png", full_page=False)
    keys = page.evaluate("() => localStorage.getItem('briefready:reply-keys')")
    saved = page.evaluate("() => localStorage.getItem('briefready:v1')")
    check("Link keys stay out of the saved review", keys and json.loads(keys) and "ownerKey" not in saved and url.split(".")[-1] not in saved)

    # --- The client answers on another device -----------------------------------------
    client = browser.new_context(viewport={"width": 390, "height": 844})
    cp = client.new_page()
    cp.on("pageerror", lambda e: errors.append("client: " + str(e)))
    cp.goto(url)
    cp.wait_for_selector("form")
    n = cp.locator("ol > li").count()
    check("Answer page lists the questions", n >= 5, str(n))
    check("Answer page is not indexed", cp.locator("meta[name=robots][content*=noindex]").count() == 1)
    axe(cp, "answer page")
    labels = [cp.locator("ol > li label").nth(i).inner_text() for i in range(n)]

    def field_for(word):
        for i, t in enumerate(labels):
            if word.lower() in t.lower():
                return cp.locator("ol > li textarea").nth(i)
        return None

    deadline = field_for("quickly")
    style = field_for("modern")
    check("The vague words are asked about", deadline is not None and style is not None, " | ".join(labels))
    deadline.fill("Live by 20 January 2027")
    style.fill("Something premium")
    # "Not sure yet" chip on a question that isn't one of the two above
    other = next(i for i, t in enumerate(labels) if "quickly" not in t.lower() and "modern" not in t.lower())
    cp.locator("ol > li").nth(other).locator("button:has-text('Not sure yet')").click()
    cp.fill("#a-note", "We also need it to work on Android and iOS phones.")
    cp.screenshot(path=f"{OUT}/02-answer-page-mobile.png", full_page=True)
    puts = []
    cp.on("request", lambda r: puts.append(1) if r.method == "PUT" else None)
    cp.locator("button[type=submit]").dblclick()
    cp.wait_for_selector("text=your answers were sent")
    cp.wait_for_timeout(300)
    check("Double-clicking Send sends once", len(puts) == 1, str(len(puts)))
    check("After sending, the button offers an update", cp.locator("button:has-text('Update answers')").count() == 1)

    cp.reload()
    cp.wait_for_selector("form")
    di = next(i for i, t in enumerate(labels) if "quickly" in t.lower())
    check("Answers are still there after a reload", cp.locator("ol > li textarea").nth(di).input_value() == "Live by 20 January 2027")

    # An unsent change survives a reload on the client's device.
    cp.fill("#a-note", "Also a WhatsApp button please.")
    cp.reload()
    cp.wait_for_selector("form")
    check("Unsent changes survive a reload", cp.input_value("#a-note") == "Also a WhatsApp button please.")
    check("Unsent changes are flagged", cp.locator("text=haven’t been sent yet").count() == 1)
    cp.fill("#a-note", "We also need it to work on Android and iOS phones.")
    cp.click("button[type=submit]")
    cp.wait_for_selector("text=your answers were sent")

    # Bad links
    bad = client.new_page()
    bad.goto(BASE + "/answer#nothing")
    bad.wait_for_selector("p[role=alert]")
    check("A malformed link explains what to do", "Ask the person who sent it" in bad.inner_text("p[role=alert]"))
    wrong = url.rsplit(".", 1)[0] + ".wrongwrongwrongkey"
    bad.goto(wrong)
    bad.reload()
    bad.wait_for_selector("p[role=alert]")
    check("A wrong key is refused", "isn’t valid" in bad.inner_text("p[role=alert]"))

    # --- Back to the freelancer ------------------------------------------------------
    page.click("button:has-text('Check for answers')")
    page.wait_for_selector("#proposals-h")
    cards = page.locator("section[aria-labelledby=proposals-h] > ul > li")
    count = cards.count()
    check("Answers arrive as proposals", count >= 3, str(count))
    text = page.inner_text("section[aria-labelledby=proposals-h]")
    check("A clear answer is proposed as Confirmed with its quote", "Live by 20 January 2027" in text)
    check("A vague answer is proposed as Unclear", "Still vague" in text and "premium" in text)
    check("‘Not sure yet’ is shown as still open", "Still open" in text)
    check("The note adds platforms", "Android" in text)
    page.screenshot(path=f"{OUT}/03-proposals.png", full_page=False)
    axe(page, "proposals")

    before_items = page.evaluate("() => JSON.parse(localStorage.getItem('briefready:v1')).session.items.length")
    # Accept the deadline
    card = page.locator("section[aria-labelledby=proposals-h] > ul > li", has_text="20 January 2027")
    card.locator("button:has-text('Accept')").click()
    page.wait_for_timeout(200)
    sess = page.evaluate("() => JSON.parse(localStorage.getItem('briefready:v1')).session")
    d = [i for i in sess["items"] if i["category"] == "deadline"]
    check("Accepting makes the deadline Confirmed from the reply", len(d) == 1 and d[0]["label"] == "confirmed" and d[0]["source"] == "reply", json.dumps(d)[:200])
    page.click("#tab-brief")
    brief_text = page.inner_text("#panel-brief") + page.evaluate("() => [...document.querySelectorAll('#panel-brief textarea')].map(t => t.value).join(' ')")
    check("The brief shows the new deadline", "20 January 2027" in brief_text, brief_text[:300])
    page.click("#tab-questions")
    check("The deadline question is gone", "quickly" not in page.inner_text("#panel-questions").lower())
    page.click("#tab-review")
    check("The review marks it as from the client’s reply", page.locator("text=From the client’s reply").count() >= 1)

    # Reject the vague style answer; nothing changes
    page.click("#tab-replies")
    card = page.locator("section[aria-labelledby=proposals-h] > ul > li", has_text="premium")
    items_before = page.evaluate("() => JSON.stringify(JSON.parse(localStorage.getItem('briefready:v1')).session.items)")
    card.locator("button:has-text('Reject')").click()
    page.wait_for_timeout(200)
    items_after = page.evaluate("() => JSON.stringify(JSON.parse(localStorage.getItem('briefready:v1')).session.items)")
    check("Rejecting changes nothing in the review", items_before == items_after)

    # Reload: pending proposals persist, rejected and accepted ones don't come back
    page.reload()
    page.wait_for_selector("#tab-replies")
    page.click("#tab-replies")
    page.click("button:has-text('Check for answers')")
    page.wait_for_timeout(800)
    text2 = page.inner_text("#panel-replies")
    check("Accepted and rejected answers don't come back after a reload", "20 January 2027" not in text2.split("Answer link")[0] and "premium" not in text2.split("Answer link")[0])
    check("Undecided proposals are still waiting after a reload", "Android" in text2)

    # Accept all clear answers
    if page.locator("button:has-text('Accept all')").count():
        page.click("button:has-text('Accept all')")
    else:
        for b in page.locator("section[aria-labelledby=proposals-h] > ul > li button:has-text('Accept')").all():
            b.click()
    page.wait_for_timeout(200)
    sess = page.evaluate("() => JSON.parse(localStorage.getItem('briefready:v1')).session")
    plats = [i for i in sess["items"] if i["category"] == "platforms" and i["label"] == "confirmed"]
    check("Accepting the note’s point confirms the platforms", len(plats) == 1, json.dumps(plats)[:200])

    # Paste a numbered reply
    page.fill("#reply-text", "1. 25k is fine\n2. Home, menu, about and contact\n3. You decide")
    page.click("button:has-text('Check reply')")
    page.wait_for_selector("text=found. Review")
    t3 = page.inner_text("section[aria-labelledby=proposals-h]")
    check("A pasted numbered reply is matched to the questions", "25k" in t3 or "25,000" in t3, t3[:300])
    page.click("button:has-text('Check reply')")
    check("Checking an empty reply asks for text", page.locator("text=Paste the client’s reply first").count() == 1)
    page.screenshot(path=f"{OUT}/04-paste.png", full_page=False)

    # Delete link: the client page stops working
    page.click("button:has-text('Delete link and answers')")
    page.wait_for_selector("button:has-text('Create answer link')")
    cp.reload()
    cp.wait_for_selector("p[role=alert]")
    check("A deleted link stops working for the client", "isn’t valid" in cp.inner_text("p[role=alert]"))

    # --- Hinglish ---------------------------------------------------------------
    page.click("text=New request")
    page.fill("#request", "Mujhe apne restaurant ke liye ek website chahiye. Design thoda premium lagna chahiye. Jaldi chahiye.")
    page.click("text=Review this request")
    page.wait_for_selector("#tab-review")
    page.click("#tab-replies")
    page.click("button:has-text('Create answer link')")
    page.wait_for_selector("#answer-url")
    hurl = page.input_value("#answer-url")
    cp.goto(hurl)
    cp.reload()
    cp.wait_for_selector("form")
    body = cp.inner_text("form")
    check("A Hinglish client gets the page in Hinglish", "Aapke project ke baare mein kuch sawaal" in body and "Abhi pata nahi" in body, body[:200])
    check("English is shown under each question for the freelancer’s reference", cp.locator("ol > li label span[lang=en]").count() >= 3)
    cp.screenshot(path=f"{OUT}/05-answer-hinglish.png", full_page=True)
    first = cp.locator("ol > li textarea").first
    first.fill("Agle mahine ki 10 tareekh tak")
    cp.locator("ol > li").nth(1).locator("button:has-text('Aap decide karo')").click()
    cp.click("button[type=submit]")
    cp.wait_for_selector("text=Shukriya")
    page.click("button:has-text('Check for answers')")
    page.wait_for_selector("#proposals-h")
    t4 = page.inner_text("section[aria-labelledby=proposals-h]")
    check("‘Aap decide karo’ is read as left to the freelancer", "left this to you" in t4, t4[:300])

    check("No page errors", not errors, "; ".join(errors))
    browser.close()

passed = sum(1 for r in results if r[1])
print(f"\n{passed}/{len(results)} passed")
sys.exit(0 if passed == len(results) else 1)
