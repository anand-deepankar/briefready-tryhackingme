"""
Browser checks for the shared request history: viewers can open saved requests
read-only and review new ones; only the owner (password) can change or delete.
Also tries the API directly as a viewer. Run against a fresh local build started
with OWNER_PASSWORD=test-owner-pass.
"""
import re
from playwright.sync_api import sync_playwright

BASE = "http://localhost:3100"
PW = "test-owner-pass"
R = []

def check(name, ok, detail=""):
    R.append(("PASS " if ok else "FAIL ") + name + ("" if ok else f"   [{detail}]"))

def review(pg, text, share=True):
    pg.goto(BASE); pg.wait_for_timeout(500)
    if pg.locator("button:has-text('New request')").count():
        pg.click("button:has-text('New request')"); pg.wait_for_selector("#request")
    pg.fill("#request", text)
    box = pg.locator("input[type=checkbox]").first
    if box.is_checked() != share:
        box.click()
    pg.click("text=Review this request")
    pg.wait_for_selector("text=Draft: review before sending")
    pg.wait_for_timeout(300)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    errs = []

    # --- Visitor A submits two requests (one shared, one private)
    A = b.new_context(viewport={"width": 1366, "height": 900}); a = A.new_page(); a.on("pageerror", lambda e: errs.append(str(e)))
    a.goto(BASE); a.wait_for_timeout(500)
    check("Sharing is off until the visitor ticks the box", not a.locator("label:has-text('Add this request to the shared history') input").is_checked())
    r = a.request.post(f"{BASE}/api/analyse", data={"text": "API caller with no save flag: need a logo for my cafe"})
    check("The API doesn't save a request unless asked to", r.ok and r.json().get("entryId") is None, r.text()[:200])
    review(a, "Hi! We need a modern website for our bakery, quickly please. It should show our menu and let people order cakes online. My nephew will send the photos. Budget is around ₹40,000.")
    check("Visitor A's new review says it was saved to the shared history", a.locator("text=Saved to the shared history").count() == 1)
    check("Visitor A can still edit their own fresh review", a.locator("select[aria-label='Change label']").count() > 0)
    check("Project sketch appears under the results", a.locator("#sketch-h").count() == 1)
    check("Sketch is a website with the confirmed Menu and ordering features",
          a.locator("section:has(#sketch-h)").get_by_text("Menu", exact=True).count() >= 1 and a.locator("section:has(#sketch-h)").get_by_text("Online ordering").count() >= 1)
    check("Sketch marks Pages and Budget/Deadline as to be confirmed",
          a.locator("section:has(#sketch-h)").get_by_text("Pages: to be confirmed").count() >= 1 and a.locator("section:has(#sketch-h)").get_by_text("Deadline: to be confirmed").count() == 1)
    review(a, "need logo asap", share=False)
    check("Unshared request says it isn't saved", a.locator("text=Not saved to the shared history").count() == 1)

    # --- Visitor B (new user) opens the history
    B = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True); bp = B.new_page(); bp.on("pageerror", lambda e: errs.append(str(e)))
    bp.goto(BASE); bp.wait_for_timeout(300)
    bp.click("text=Previous requests")
    bp.wait_for_selector("[role=dialog]")
    bp.wait_for_timeout(400)
    titles = bp.locator("[role=dialog] li p.truncate").all_inner_texts()
    check("History lists the shared request only", len(titles) == 1 and "bakery" in titles[0].lower(), str(titles))
    check("Viewer sees no delete buttons", bp.locator("[role=dialog] button:has-text('Delete')").count() == 0)
    bp.locator("[role=dialog] li button").first.click()
    bp.wait_for_selector("text=You’re viewing a saved request")
    check("Viewer sees the saved request read-only (no label menus)", bp.locator("select[aria-label='Change label']").count() == 0)
    check("Viewer has no 'Add a point' or 'Edit request'", bp.locator("text=Add a point yourself").count() == 0 and bp.locator("button:has-text('Edit request')").count() == 0)
    bp.locator("[role=tab]", has_text="Brief").click()
    ro = bp.locator("textarea[aria-label='Budget in the brief']").get_attribute("readonly")
    check("Brief fields are read-only for the viewer", ro is not None)
    bp.locator("[role=tab]", has_text="Questions").click()
    check("Viewer can't add questions", bp.locator("input[aria-label='New question']").is_hidden())
    check("Viewer can still copy", bp.locator("text=Copy as email").count() == 1)

    # --- Direct API attempts by a non-owner
    entry_id = bp.evaluate("JSON.parse(localStorage.getItem('briefready:v1')).entryId")
    r1 = bp.request.put(f"{BASE}/api/requests/{entry_id}", data={"items": [], "briefEdits": {}, "checklist": {"edits": {}, "done": {}, "removed": [], "custom": []}, "questions": {"edits": {}, "removed": [], "custom": [], "order": None}})
    r2 = bp.request.delete(f"{BASE}/api/requests/{entry_id}")
    r3 = bp.request.post(f"{BASE}/api/analyse", data={"text": "hack", "replaceId": entry_id})
    check("API refuses a viewer's edit, delete and replace (403)", r1.status == 403 and r2.status == 403 and r3.status == 403, f"{r1.status} {r2.status} {r3.status}")

    # --- Owner signs in
    O = b.new_context(viewport={"width": 1366, "height": 900}); o = O.new_page(); o.on("pageerror", lambda e: errs.append(str(e)))
    o.goto(BASE); o.wait_for_timeout(300)
    o.click("text=Previous requests"); o.wait_for_selector("[role=dialog]"); o.wait_for_timeout(300)
    o.fill("#owner-pw", "wrong"); o.click("form:has(#owner-pw) button[type=submit]"); o.wait_for_timeout(300)
    check("Wrong password is refused with a message", o.locator("text=That password isn’t right.").count() == 1)
    o.fill("#owner-pw", PW); o.click("form:has(#owner-pw) button[type=submit]"); o.wait_for_timeout(500)
    check("Owner signs in", o.get_by_text("Signed in as the owner", exact=True).count() == 1)
    cookie = [c for c in O.cookies() if c["name"] == "br_owner"]
    check("Owner cookie is httpOnly and SameSite=Strict", bool(cookie) and cookie[0]["httpOnly"] and cookie[0]["sameSite"] == "Strict", str(cookie))
    o.locator("[role=dialog] li button").first.click()
    o.wait_for_selector("text=Owner: your changes save")
    check("Owner can edit the saved request", o.locator("select[aria-label='Change label']").count() > 0)
    card = o.locator("li", has=o.locator("p", has_text=re.compile(r"Pages$"))).filter(has=o.locator("select")).first
    card.locator("select").select_option("confirmed")
    o.fill("input[aria-label='Edit this point']", "5 pages: Home, Menu, Order, About, Contact")
    o.click("button:has-text('Save')")
    o.wait_for_selector("text=Saved.", timeout=8000)
    check("Owner's change is saved to the server", o.locator("text=Saved.").count() == 1)
    check("Sketch updates: Pages no longer open", o.locator("section:has(#sketch-h)").get_by_text("Pages: to be confirmed").count() == 0)

    # --- Viewer B reopens and sees the owner's change
    bp.goto(BASE); bp.wait_for_timeout(300)
    bp.click("text=Previous requests"); bp.wait_for_selector("[role=dialog]"); bp.wait_for_timeout(400)
    check("History shows 'Updated by owner'", bp.locator("[role=dialog] >> text=Updated by owner").count() == 1)
    bp.locator("[role=dialog] li button").first.click(); bp.wait_for_selector("text=You’re viewing a saved request")
    try:
        bp.wait_for_selector("text=5 pages: Home, Menu, Order, About, Contact", timeout=8000)
    except Exception:
        pass
    n_text = bp.locator("text=5 pages: Home, Menu, Order, About, Contact").count(); n_sel = bp.locator("select[aria-label='Change label']").count()
    check("Viewer sees the owner's update, still read-only", n_text >= 1 and n_sel == 0, f"text={n_text} selects={n_sel}")

    # --- Owner deletes
    o.click("text=Previous requests"); o.wait_for_selector("[role=dialog]"); o.wait_for_timeout(300)
    o.locator("[role=dialog] button:has-text('Delete…')").first.click()
    o.locator("[role=dialog] button:has-text('Delete')").last.click()
    o.wait_for_timeout(500)
    check("Owner can delete a request", o.locator("text=No requests yet").count() == 1)
    o.click("text=Sign out"); o.wait_for_timeout(300)
    check("Owner can sign out", o.locator("#owner-pw").count() == 1)

    # --- Login throttling
    T = b.new_context(); t = T.new_page()
    codes = [t.request.post(f"{BASE}/api/owner", data={"password": "x"}).status for _ in range(6)]
    check("Repeated wrong passwords get blocked (429)", codes[-1] == 429, str(codes))
    r = t.request.post(f"{BASE}/api/owner", data={"password": PW})
    check("Once blocked, even the right password waits out the 15 minutes", r.status == 429, str(r.status))

    # --- Sketch for an app and a design request
    S = b.new_context(viewport={"width": 1366, "height": 900}); s = S.new_page()
    review(s, "We are a dental clinic in Pune. Need an Android and iOS app where patients can book appointments and get reminders. Launch before 15 March 2027.", share=False)
    check("App request gets phone-screen sketch", s.locator("section:has(#sketch-h) >> text=Platforms: Android and iOS").count() == 1)
    s.screenshot(path="/tmp/sketch-app.png", full_page=True)
    review(s, "Mujhe apne cafe ke liye ek logo aur menu card design chahiye, kuch modern aur premium sa.", share=False)
    check("Design request gets logo and menu card artboards", s.locator("section:has(#sketch-h) >> text=Menu card design").count() >= 1 and s.locator("section:has(#sketch-h) >> text=Logo").count() >= 1)
    s.screenshot(path="/tmp/sketch-design.png", full_page=True)
    review(s, "Hi! We need a modern website for our bakery, quickly please. It should show our menu and let people order cakes online. My nephew will send the photos. Budget is around ₹40,000.", share=False)
    s.locator("#sketch-h").scroll_into_view_if_needed(); s.wait_for_timeout(300)
    s.screenshot(path="/tmp/sketch-web.png")
    s.click("text=Previous requests"); s.wait_for_selector("[role=dialog]"); s.wait_for_timeout(300)
    s.screenshot(path="/tmp/history-modal.png")

    check("No JavaScript errors", not errs, "; ".join(errs)[:200])
    b.close()

print("\n".join(R))
print(sum(r.startswith("PASS") for r in R), "/", len(R))
