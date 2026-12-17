"""
Browser check for live progress: a viewer follows a saved project while the owner,
in another browser, ticks checkpoints and sets a delivery date. The viewer's page
must update on its own (no reload). Run against a local build started with
OWNER_PASSWORD=test-owner-pass.
"""
import time
from playwright.sync_api import sync_playwright
BASE="http://localhost:3100"; PW="test-owner-pass"; R=[]
def check(n, ok, d=""): R.append(("PASS " if ok else "FAIL ")+n+("" if ok else f"   [{d}]"))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    A=b.new_context(viewport={"width":1366,"height":900}); a=A.new_page()
    a.goto(BASE); a.wait_for_timeout(400)
    a.fill("#request","Hi! We need a modern website for our bakery, quickly please. It should show our menu and let people order cakes online. My nephew will send the photos. Budget is around ₹40,000.")
    a.check("label:has-text('Add this request to the shared history') input"); a.click("text=Review this request"); a.wait_for_selector("#progress-h")
    check("Progress panel shows on a fresh review", a.locator("#progress-h").count()==1)
    check("Fresh review starts at 0%", a.locator("[role=progressbar]").get_attribute("aria-valuenow")=="0")
    # viewer opens it
    V=b.new_context(viewport={"width":390,"height":844}, is_mobile=True); v=V.new_page(); errs=[]; v.on("pageerror", lambda e: errs.append(str(e)))
    v.goto(BASE); v.wait_for_timeout(400); v.click("text=Previous requests"); v.wait_for_selector("[role=dialog] li"); v.wait_for_timeout(300)
    v.locator("[role=dialog] li button").first.click(); v.wait_for_selector("text=You’re viewing a saved request")
    check("Viewer sees 'delivery date hasn't been set'", v.locator("text=The delivery date hasn’t been set yet").count()==1)
    check("Viewer sees the Live badge", v.locator("text=Live").count()>=1)
    v.click("text=See checkpoints")
    check("Viewer's checkpoint boxes are disabled", v.locator("#checkpoints input[type=checkbox]").first.is_disabled())
    # owner updates
    O=b.new_context(viewport={"width":1366,"height":900}); o=O.new_page()
    o.goto(BASE); o.wait_for_timeout(400); o.click("text=Previous requests"); o.wait_for_selector("[role=dialog]")
    o.fill("#owner-pw",PW); o.click("form:has(#owner-pw) button[type=submit]"); o.wait_for_timeout(500)
    o.locator("[role=dialog] li button").first.click(); o.wait_for_selector("text=Owner: your changes save")
    due = time.localtime(time.time()+2*86400+5*3600+120)
    o.fill("#due-at", time.strftime("%Y-%m-%dT%H:%M", due))
    o.click("text=Tick off checkpoints")
    boxes=o.locator("#checkpoints input[type=checkbox]"); total=boxes.count()
    boxes.nth(0).check(); boxes.nth(1).check()
    o.wait_for_selector("text=Saved.", timeout=8000)
    pct=round(200/total)
    check("Owner sees the countdown", o.locator("text=Sit tight: your website is coming in 2 days 5 hours").count()==1, o.locator("#progress-h + p").inner_text())
    check("Owner's progress bar moves", o.locator("[role=progressbar]").get_attribute("aria-valuenow")==str(pct))
    # viewer updates live (no reload)
    t0=time.time(); ok=False
    while time.time()-t0<25:
        if v.locator("[role=progressbar]").get_attribute("aria-valuenow")==str(pct): ok=True; break
        v.wait_for_timeout(1000)
    check(f"Viewer's page updates live without reload (in {round(time.time()-t0)}s)", ok)
    check("Viewer sees the countdown message", v.locator("text=Sit tight: your website is coming in 2 days 5 hours").count()==1, v.locator("#progress-h + p").inner_text())
    v.screenshot(path="/tmp/live-viewer.png")
    # history list shows progress
    v.click("text=Previous requests"); v.wait_for_selector("[role=dialog] li"); v.wait_for_timeout(400)
    check("History list shows % done and time left", v.locator(f"[role=dialog] >> text={pct}% done, ready in 2 days").count()==1)
    v.keyboard.press("Escape")
    # overdue + all done
    o.fill("#due-at", time.strftime("%Y-%m-%dT%H:%M", time.localtime(time.time()-3600)))
    o.wait_for_timeout(300)
    check("Past date shows a clear 'passed' message", o.locator("text=The expected date has passed").count()==1)
    for i in range(total): boxes.nth(i).check()
    o.wait_for_timeout(300)
    check("All checkpoints ticked shows 'All done'", o.locator("text=All done. Your website is complete.").count()==1)
    o.wait_for_selector("text=Saved.", timeout=8000)
    o.locator("#progress-h").scroll_into_view_if_needed(); o.screenshot(path="/tmp/live-owner.png")
    check("No JavaScript errors", not errs, ";".join(errs)[:200])
    b.close()
print("\n".join(R)); print(sum(r.startswith("PASS") for r in R),"/",len(R))
