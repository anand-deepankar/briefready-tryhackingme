"""The demo owner account: shown on the site so anyone can try the owner's side,
and kept in a sandbox so it can't touch real requests or read real messages.

    OWNER_PASSWORD=test-owner-pass PORT=3100 npm start
    python3 docs/testing/demo_account.py http://localhost:3100 <path to axe.min.js>
"""
import sys

import requests
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3100"
AXE = sys.argv[2] if len(sys.argv) > 2 else None
R = []
n_ip = [0]


def check(name, ok, detail=""):
    R.append((name, bool(ok)))
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))


def ip(**extra):
    n_ip[0] += 1
    return {"X-Forwarded-For": f"10.7.{n_ip[0] // 250}.{n_ip[0] % 250}", **extra}


def sign_in(password):
    r = requests.post(f"{BASE}/api/owner", json={"password": password}, headers=ip())
    return r, r.headers.get("set-cookie", "")


def cookie(set_cookie):
    return set_cookie.split(";")[0]


def save(c, text):
    r = requests.post(f"{BASE}/api/analyse", json={"text": text, "save": True}, headers=ip(Cookie=c))
    return r.json()


info = requests.get(f"{BASE}/api/owner", headers=ip()).json()
check("The site offers a demo account and says its password", info.get("demo", {}).get("password") == "briefready-demo" and info.get("role") is None, str(info))

r, sc = sign_in("test-owner-pass")
O = cookie(sc)
check("The owner signs in as the owner", r.json().get("role") == "owner")
r, sc = sign_in("briefready-demo")
D = cookie(sc)
check("The demo password signs in as the demo owner, not the owner", r.json() == {"owner": False, "role": "demo"}, r.text)
check("The demo cookie is httpOnly, SameSite=Strict and lasts a day", "HttpOnly" in sc and "SameSite=strict" in sc.replace("Strict", "strict") and "Max-Age=86400" in sc, sc)
check("The site knows who's signed in", requests.get(f"{BASE}/api/owner", headers=ip(Cookie=D)).json().get("role") == "demo")

# A real request, saved by the owner
real = save(O, "Need a website for my gym. Budget ₹40,000.")["entryId"]
edits = {"items": [], "briefEdits": {}, "checklist": {"edits": {}, "done": {}, "removed": [], "custom": []}, "questions": {"edits": {}, "removed": [], "custom": [], "order": None}, "progress": {"dueAt": None}}
check("The demo owner can't change a real request", requests.put(f"{BASE}/api/requests/{real}", json=edits, headers=ip(Cookie=D)).status_code == 403)
check("…or delete it", requests.delete(f"{BASE}/api/requests/{real}", headers=ip(Cookie=D)).status_code == 403)
rr = requests.post(f"{BASE}/api/analyse", json={"text": "Changed", "replaceId": real}, headers=ip(Cookie=D))
check("…or re-analyse it", rr.status_code == 403)
g = requests.get(f"{BASE}/api/requests/{real}", headers=ip(Cookie=D)).json()
check("…and opens it read-only", g.get("owner") is False)

# A demo request
d = save(D, "Need a logo for my cafe Brew Lane. Budget ₹10,000.")
demo_id = d["entryId"]
check("A request saved by the demo owner is marked as a demo request", d.get("demo") is True)
listing = requests.get(f"{BASE}/api/requests", headers=ip(Cookie=D)).json()
by_id = {e["id"]: e for e in listing["entries"]}
check("The history shows which requests are demo ones", by_id[demo_id].get("demo") is True and not by_id[real].get("demo"))
check("The demo owner can open a demo request with editing rights", requests.get(f"{BASE}/api/requests/{demo_id}", headers=ip(Cookie=D)).json().get("owner") is True)
check("…change it", requests.put(f"{BASE}/api/requests/{demo_id}", json={**edits, "progress": {"dueAt": 1893456000000}}, headers=ip(Cookie=D)).status_code == 200)
rr = requests.post(f"{BASE}/api/analyse", json={"text": "Need a logo for my cafe Brew Lane in PNG and SVG. Budget ₹12,000.", "replaceId": demo_id}, headers=ip(Cookie=D))
check("…re-analyse it", rr.status_code == 200 and rr.json().get("entryId") == demo_id)
check("…and it stays a demo request", requests.get(f"{BASE}/api/requests/{demo_id}", headers=ip()).json()["entry"].get("demo") is True)
anon = requests.get(f"{BASE}/api/requests/{demo_id}", headers=ip()).json()
check("Visitors still open a demo request read-only", anon.get("owner") is False)
check("The real owner can change demo requests too", requests.put(f"{BASE}/api/requests/{demo_id}", json=edits, headers=ip(Cookie=O)).status_code == 200)
check("The demo owner can delete a demo request", requests.delete(f"{BASE}/api/requests/{demo_id}", headers=ip(Cookie=D)).status_code == 200)
plain = save("", "Need a website for my bakery.")
check("A visitor's own shared request is not a demo request", plain.get("demo") is False and requests.delete(f"{BASE}/api/requests/{plain['entryId']}", headers=ip(Cookie=D)).status_code == 403)

# Messages: the demo inbox never shows real clients' messages
demo2 = save(D, "Need an Android app for my tuition class.")["entryId"]
def thread(extra):
    return requests.post(f"{BASE}/api/messages", json={"name": "Client", "contact": "client@example.com", "text": "Hello", **extra}, headers=ip()).json()["threadId"]
t_real = thread({})
t_demo = thread({"demo": True})
t_about = thread({"entryId": demo2})
inbox = requests.get(f"{BASE}/api/messages", headers=ip(Cookie=D)).json()["threads"]
ids = {t["id"] for t in inbox}
check("The demo inbox shows demo messages and messages about demo requests", t_demo in ids and t_about in ids, str(ids))
check("…and never a real client's message", t_real not in ids)
check("The demo owner can't open a real conversation", requests.get(f"{BASE}/api/messages/{t_real}", headers=ip(Cookie=D)).status_code == 404)
check("…reply to it", requests.post(f"{BASE}/api/messages/{t_real}", json={"text": "hi"}, headers=ip(Cookie=D)).status_code == 404)
check("…or delete it", requests.delete(f"{BASE}/api/messages/{t_real}", headers=ip(Cookie=D)).status_code == 404)
check("The demo owner can reply in the demo inbox", requests.post(f"{BASE}/api/messages/{t_demo}", json={"text": "Thanks, replying from the demo"}, headers=ip(Cookie=D)).status_code == 200)
owner_inbox = {t["id"]: t for t in requests.get(f"{BASE}/api/messages", headers=ip(Cookie=O)).json()["threads"]}
check("The real owner sees every conversation, with demo ones marked", {t_real, t_demo, t_about} <= set(owner_inbox) and owner_inbox[t_demo].get("demo") and not owner_inbox[t_real].get("demo"))

# Answer links: the owner's key-free access is the real owner's only
link = requests.post(f"{BASE}/api/replies", json={"title": "t", "lang": "en", "questions": [{"id": "q-budget", "category": "budget", "text": "Budget?", "english": None}]}, headers=ip()).json()
check("The demo owner can't read someone's answer link without its key", requests.get(f"{BASE}/api/replies/{link['id']}", headers=ip(Cookie=D)).status_code == 404)

# Demo requests don't pile up
for i in range(27):
    save(D, f"Need a website for shop number {i}.")
demo_count = sum(1 for e in requests.get(f"{BASE}/api/requests", headers=ip()).json()["entries"] if e.get("demo"))
check("Only the newest 25 demo requests are kept", demo_count == 25, str(demo_count))
check("…and real requests are never pruned", any(e["id"] == real for e in requests.get(f"{BASE}/api/requests", headers=ip()).json()["entries"]))

# --- In the browser: the credentials are on the site, and the demo works end to end
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1366, "height": 900})
    pg = ctx.new_page()
    errors = []
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "/")
    pg.wait_for_selector("#request")
    pg.wait_for_selector("text=Testing BriefReady? Use the demo owner account")
    box = pg.locator("text=Testing BriefReady? Use the demo owner account")
    check("The start page shows the demo account and its password", box.count() == 1 and pg.locator("code:has-text('briefready-demo')").count() >= 1)
    if AXE:
        pg.wait_for_timeout(1500)
        pg.add_script_tag(path=AXE)
        found = pg.evaluate("async () => (await axe.run(document, {runOnly: ['wcag2a','wcag2aa']})).violations.map(v => v.id)")
        check("axe: no WCAG A/AA issues on the start page with the demo box", not found, str(found))
    pg.click("button:has-text('Sign in as the demo owner')")
    pg.wait_for_selector("text=Signed in as the demo owner.")
    check("One click signs in as the demo owner", True)
    pg.fill("#request", "Need a website for my yoga studio with class booking. Budget ₹20,000.")
    pg.check("text=Add this request to the shared history")
    pg.click("text=Review this request")
    pg.wait_for_selector("#tab-review")
    check("A saved demo request says changes save to it", pg.locator("text=Demo owner: your changes save to this demo request").count() == 1)
    pg.click("#tab-checklist")
    pg.locator("#panel-checklist input[type=checkbox]").first.check()
    pg.wait_for_selector("text=Saved.", timeout=8000)
    check("…and they do save", True)
    pg.click("button[aria-controls=message-panel]")
    pg.wait_for_selector("text=Demo inbox")
    check("The message button opens the demo inbox, with a link to test as a client", pg.locator("#message-panel code:has-text('/?demo')").count() == 1)
    pg.keyboard.press("Escape")
    pg.click("text=Previous requests")
    pg.wait_for_selector("#history-h")
    pg.wait_for_selector("[role=dialog] li:has-text('yoga')")
    first = pg.locator("#history-h").locator("xpath=ancestor::div[@role='dialog']").locator("li", has_text="yoga").first
    check("In the history the demo request is marked Demo and can be deleted", first.locator("text=Demo").count() >= 1 and first.locator("button:has-text('Delete')").count() == 1)
    gym = pg.locator("li", has_text="gym").first
    check("…while real requests can't", gym.count() == 1 and gym.locator("button:has-text('Delete')").count() == 0)
    pg.keyboard.press("Escape")

    # A client in a private window, in demo mode
    cctx = b.new_context(viewport={"width": 390, "height": 844})
    cp = cctx.new_page()
    cp.on("pageerror", lambda e: errors.append("client: " + str(e)))
    cp.goto(BASE + "/?demo")
    cp.wait_for_selector("button[aria-controls=message-panel]")
    cp.click("button[aria-controls=message-panel]")
    cp.wait_for_selector("text=Demo mode: your messages go to the demo inbox")
    check("Opening /?demo puts a client in demo mode, and says so", True)
    panel = cp.locator("#message-panel")
    panel.locator("input").nth(0).fill("Demo Client")
    panel.locator("input").nth(1).fill("demo@example.com")
    panel.locator("textarea").fill("Is booking included?")
    panel.locator("button[type=submit]").click()
    cp.wait_for_selector("text=Is booking included?")
    pg.reload()
    pg.wait_for_selector("#tab-review")
    pg.click("button[aria-controls=message-panel]")
    pg.wait_for_selector("text=Demo Client", timeout=15000)
    check("The demo client's message arrives in the demo inbox", True)
    pg.click("text=Previous requests")
    pg.wait_for_selector("text=Signed in as the demo owner")
    pg.click("button:has-text('Sign out')")
    pg.wait_for_selector("button:has-text('Sign in as the demo owner')")
    check("Signing out shows the demo sign-in again", True)
    check("No page errors", not errors, "; ".join(errors)[:300])
    b.close()

passed = sum(1 for _, ok in R if ok)
print(f"\n{passed}/{len(R)} passed")
sys.exit(0 if passed == len(R) else 1)
