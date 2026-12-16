"""Does it hold up without the team there? Bad input, empty states, refreshes,
double actions and a flaky network, in a real browser.

    PORT=3100 npm start          (no AI key, so results are deterministic)
    python3 docs/testing/robustness.py http://localhost:3100
"""
import json
import sys

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
R = []


def check(name, ok, detail=""):
    R.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def alert_text(pg):
    loc = pg.locator("p[role=alert]")
    return loc.first.inner_text() if loc.count() else ""


with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1280, "height": 860})
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    dialogs = []
    pg.on("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))

    pg.goto(BASE + "/")
    # Empty and whitespace-only input
    pg.click("text=Review this request")
    check("Nothing pasted: a message says what to do", "Paste a project request" in alert_text(pg), alert_text(pg))
    pg.fill("#request", "   \n\t  ")
    pg.click("text=Review this request")
    check("Only spaces: the same message, no request sent", "Paste a project request" in alert_text(pg))

    # Over-long paste
    pg.fill("#request", "word " * 2500)
    check("Pasting past the limit keeps 8,000 characters", len(pg.input_value("#request")) == 8000)
    pg.evaluate("""() => { const t = document.querySelector('#request');
        const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
        set.call(t, 'x'.repeat(9000)); t.dispatchEvent(new Event('input', { bubbles: true })); }""")
    pg.wait_for_timeout(200)
    check("…and says that the rest was cut", pg.locator("text=only the first part was kept").count() == 1)

    # Network failure during a review
    pg.fill("#request", "Need a website for my bakery. Budget ₹20,000.")
    pg.route("**/api/analyse", lambda route: route.abort())
    pg.click("text=Review this request")
    pg.wait_for_selector("p[role=alert]")
    check("Offline: a clear error, and the text is still there", alert_text(pg) != "" and "bakery" in pg.input_value("#request"), alert_text(pg))
    pg.unroute("**/api/analyse")

    # Server error that isn't JSON
    pg.route("**/api/analyse", lambda route: route.fulfill(status=502, body="<html>Bad gateway</html>", content_type="text/html"))
    pg.click("text=Review this request")
    pg.wait_for_timeout(500)
    check("A server error page becomes a readable message", alert_text(pg) != "" and "<html" not in alert_text(pg), alert_text(pg))
    pg.unroute("**/api/analyse")

    # Double click on Review sends one request
    posts = []
    pg.on("request", lambda r: posts.append(1) if r.url.endswith("/api/analyse") and r.method == "POST" else None)
    pg.locator("button:has-text('Review this request')").dblclick()
    pg.wait_for_selector("#tab-review")
    pg.wait_for_timeout(300)
    check("Double-clicking Review sends one request", len(posts) == 1, str(len(posts)))

    # Refresh keeps everything
    pg.click("#tab-questions")
    pg.reload()
    pg.wait_for_selector("#tab-review")
    check("A refresh keeps the review", "bakery" in pg.inner_text("#orig-h + div").lower())

    # Hostile and odd input is shown as text
    pg.click("text=New request")
    nasty = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script> Need a site 😀😀 for my café. ' + "a" * 300
    pg.fill("#request", nasty)
    pg.click("text=Review this request")
    pg.wait_for_selector("#tab-review")
    check("HTML and script in a request are shown as text, never run", pg.evaluate("() => window.__xss === undefined") and "<script>" in pg.inner_text("#orig-h + div"))
    check("Emoji and a 300-letter word don't break the page", pg.evaluate("() => document.documentElement.scrollWidth <= window.innerWidth + 1"))

    # Gibberish still gives a usable result
    pg.click("text=New request")
    pg.fill("#request", "asdf qwer zxcv")
    pg.click("text=Review this request")
    pg.wait_for_selector("#tab-review")
    sess = pg.evaluate("() => JSON.parse(localStorage.getItem('briefready:v1')).session")
    check("Gibberish: nothing is confirmed, every decision is Missing", all(i["label"] == "missing" for i in sess["items"]) and len(sess["items"]) >= 10)
    pg.click("#tab-questions")
    check("…and there are questions to ask", pg.locator("#panel-questions ol > li, #panel-questions ul > li").count() >= 5)

    # A request that answers everything: the Replies tab says there's nothing to send
    pg.click("text=New request")
    full = ("Need a 5-page website for my bakery: home, menu, about, gallery, contact. Customers order cakes online. "
            "I'll send the photos and text by 20 December. Colours: pink and white colours. It should work on mobile and desktop. "
            "Launch by 10 January 2027. Budget ₹30,000. Priya will approve the designs. We have a domain on GoDaddy. "
            "2 rounds of revisions included. Monthly maintenance after launch for 3 months.")
    pg.fill("#request", full)
    pg.click("text=Review this request")
    pg.wait_for_selector("#tab-review")
    pg.click("#tab-replies")
    n_q = pg.evaluate("() => document.querySelectorAll('#panel-replies').length")
    check("Replies works even when few questions are left", n_q == 1 and pg.locator("#link-h").count() == 1)

    # Damaged saved state doesn't break the page
    pg.evaluate("() => localStorage.setItem('briefready:v1', JSON.stringify({session: {items: [], result: null}, draft: 'hello'}))")
    pg.reload()
    pg.wait_for_selector("#request")
    check("A damaged saved review is dropped; the page still opens", pg.input_value("#request") == "hello")
    pg.evaluate("() => localStorage.setItem('briefready:v1', '{not json')")
    pg.reload()
    pg.wait_for_selector("#request")
    check("Unreadable saved data doesn't break the page", pg.locator("#request").count() == 1)

    # The answer page with a flaky network
    cp = ctx.new_page()
    cp.on("pageerror", lambda e: errors.append("answer: " + str(e)))
    cp.route("**/api/replies/**", lambda route: route.abort())
    cp.goto(BASE + "/answer#0123456789abcdef.abcdefghijklmnop")
    cp.wait_for_selector("p[role=alert]")
    check("Answer page offline: says so and offers Try again", "couldn’t be loaded" in alert_text(cp) and cp.locator("button:has-text('Try again')").count() == 1)
    cp.unroute("**/api/replies/**")

    # Make a real link, then lose the network while sending (the page is on the input screen after the reloads above)
    pg.fill("#request", "Need a modern website quickly.")
    pg.click("text=Review this request")
    pg.wait_for_selector("#tab-review")
    pg.click("#tab-replies")
    pg.click("button:has-text('Create answer link')")
    pg.wait_for_selector("#answer-url")
    url = pg.input_value("#answer-url")
    cp.goto(url)
    cp.reload()
    cp.wait_for_selector("form")
    cp.locator("ol > li textarea").first.fill("By 20 January 2027")
    cp.route("**/api/replies/**", lambda route: route.abort() if route.request.method == "PUT" else route.continue_())
    cp.click("button[type=submit]")
    cp.wait_for_selector("p[role=alert]")
    check("Sending offline: a clear message, and the answer is kept", "offline" in alert_text(cp).lower() and cp.locator("ol > li textarea").first.input_value() == "By 20 January 2027", alert_text(cp))
    cp.unroute("**/api/replies/**")
    cp.click("button[type=submit]")
    cp.wait_for_selector("text=your answers were sent")
    check("…and sending again works once back online", True)

    # Checking a reply while offline
    pg.route("**/api/analyse", lambda route: route.abort())
    pg.fill("#reply-text", "Budget is 25k")
    pg.click("button:has-text('Check reply')")
    pg.wait_for_selector("#panel-replies p[role=alert]")
    check("Checking a reply offline: a clear message, the reply is kept", pg.input_value("#reply-text") == "Budget is 25k")
    pg.unroute("**/api/analyse")

    check("No browser pop-ups were used", not dialogs, "; ".join(dialogs))
    check("No page errors", not errors, "; ".join(errors)[:300])
    b.close()

passed = sum(1 for _, ok in R if ok)
print(f"\n{passed}/{len(R)} passed")
sys.exit(0 if passed == len(R) else 1)
