"""
Checks the example cache. Needs:
  - a mock Groq server on 3999 (any server that answers chat/completions with BriefReady's JSON; we used a local stub)
  - python3 docs/testing/mock_upstash.py 3400
  - the app started with GROQ_API_KEY=test GROQ_BASE_URL=http://127.0.0.1:3999
    KV_REST_API_URL=http://127.0.0.1:3400 KV_REST_API_TOKEN=test-token PORT=3100
Pass the mock Groq log file as the first argument so AI calls can be counted.
"""
import sys
import requests

BASE, MOCK_REDIS, LOG = "http://localhost:3100", "http://127.0.0.1:3400", sys.argv[1]
BAKERY = "Hi! We need a modern website for our bakery, quickly please. It should show our menu and let people order cakes online. My nephew will send the photos. Budget is around ₹40,000."
R = []


def check(n, ok, d=""):
    R.append(("PASS " if ok else "FAIL ") + n + ("" if ok else f"   [{d}]"))


def ai_calls():
    try:
        return sum(1 for _ in open(LOG))
    except FileNotFoundError:
        return 0


def analyse(text, ip, **extra):
    return requests.post(f"{BASE}/api/analyse", json={"text": text, **extra}, headers={"X-Forwarded-For": ip}).json()


n0 = ai_calls()
first = analyse(BAKERY, "10.0.0.1")["result"]
check("First run of an example goes to the AI", first["mode"] == "ai" and ai_calls() == n0 + 1 and not first["stats"].get("cached"), first["stats"])
second = analyse(BAKERY, "10.0.0.2")["result"]
check("A second visitor gets the stored result without an AI call", second["stats"].get("cached") is True and ai_calls() == n0 + 1)
check("…with the same points", [i["statement"] for i in second["items"]] == [i["statement"] for i in first["items"]])
saved = analyse(BAKERY, "10.0.0.3", save=True)
check("A cached example can still be shared to the history", saved.get("entryId") and saved["result"]["stats"].get("cached"))

own = "We need a modern website for our yoga studio with class booking."
analyse(own, "10.0.0.4"); analyse(own, "10.0.0.5")
check("A visitor's own request is never cached", ai_calls() == n0 + 3)
keys = requests.get(f"{MOCK_REDIS}/__keys").json()
cache_keys = [k for k in keys if k.startswith("br:example:")]
check("Only the example is stored", len(cache_keys) == 1 and cache_keys[0].startswith("br:example:bakery:"), cache_keys)
check("Nothing typed by a visitor is stored when sharing is off", not any("yoga" in requests.post(MOCK_REDIS, json=["get", k], headers={"Authorization": "Bearer test-token"}).text for k in keys if not k.startswith("br:rl:")))

edited = analyse(BAKERY + " Also a blog.", "10.0.0.6")["result"]
check("An edited example is treated as the visitor's own text", not edited["stats"].get("cached"))

print("\n".join(R))
print(f"\n{sum(1 for x in R if x.startswith('PASS'))}/{len(R)} passed")
