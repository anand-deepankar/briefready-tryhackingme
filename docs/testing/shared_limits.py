"""
Checks that rate limits and the shared history work across several server
instances, the way Vercel runs them. Needs:
  - python3 docs/testing/mock_upstash.py 3400       (stand-in for Upstash Redis)
  - the same build started three times with OWNER_PASSWORD=test-owner-pass:
      A on 3100 and B on 3101 with KV_REST_API_URL=http://127.0.0.1:3400 KV_REST_API_TOKEN=test-token
      C on 3102 with KV_REST_API_URL=http://127.0.0.1:3499 (nothing listening: Redis down)
"""
import requests

A, B, C = "http://localhost:3100", "http://localhost:3101", "http://localhost:3102"
MOCK = "http://127.0.0.1:3400"
PW = "test-owner-pass"
R = []


def check(n, ok, d=""):
    R.append(("PASS " if ok else "FAIL ") + n + ("" if ok else f"   [{d}]"))


def ip(addr):
    return {"X-Forwarded-For": addr}


def signin(base, password, addr):
    return requests.post(f"{base}/api/owner", json={"password": password}, headers=ip(addr))


# --- Both instances use the shared store
for name, base in (("A", A), ("B", B)):
    check(f"Server {name} reports shared storage", requests.get(f"{base}/api/requests").json().get("storage") == "shared")

# --- Wrong passwords are counted across instances
attacker = "203.0.113.5"
codes = [signin(A, "nope", attacker).status_code for _ in range(3)] + [signin(B, "nope", attacker).status_code for _ in range(2)]
check("Five wrong passwords split across two servers are all refused", codes == [401] * 5, codes)
check("The sixth try is blocked on server A", signin(A, "nope", attacker).status_code == 429)
check("…and on server B, even with the right password", signin(B, PW, attacker).status_code == 429)
check("Another address can still sign in", signin(B, PW, "203.0.113.9").status_code == 200)
good = "203.0.113.20"
oks = [signin(A, PW, good).status_code for _ in range(7)]
check("Correct passwords don't count towards the limit", oks == [200] * 7, oks)

# --- Analyses: 30 per 10 minutes per address, across instances
user = "198.51.100.7"
st = []
for i in range(30):
    base = A if i % 2 == 0 else B
    st.append(requests.post(f"{base}/api/analyse", json={"text": f"Need a logo for cafe number {i}", "save": False}, headers=ip(user)).status_code)
check("30 analyses split across servers all go through", st == [200] * 30, st)
check("The 31st is limited, whichever server gets it", requests.post(f"{B}/api/analyse", json={"text": "one more"}, headers=ip(user)).status_code == 429)
check("Other people aren't affected", requests.post(f"{A}/api/analyse", json={"text": "Need a website"}, headers=ip("198.51.100.8")).status_code == 200)

# --- Messages: 15 per 10 minutes per address, across instances
sender = "192.0.2.44"
ms = []
for i in range(15):
    base = A if i < 8 else B
    ms.append(requests.post(f"{base}/api/messages", json={"name": f"Spam {i}", "contact": "s@x.com", "text": "hi"}, headers=ip(sender)).status_code)
check("15 messages split across servers go through", all(c == 200 for c in ms), ms)
check("The 16th is limited", requests.post(f"{A}/api/messages", json={"name": "x", "contact": "s@x.com", "text": "hi"}, headers=ip(sender)).status_code == 429)

# --- No IP addresses are stored
keys = requests.get(f"{MOCK}/__keys").json()
rl = [k for k in keys if k.startswith("br:rl:")]
check("Rate-limit counters are kept in Redis", len(rl) >= 4, keys)
check("No IP address appears in any key", not any(a in k for k in keys for a in (attacker, user, sender, "203.0.113")), rl)

# --- Shared history works across instances, with personal details hidden
r = requests.post(f"{A}/api/analyse", headers=ip("192.0.2.80"), json={
    "save": True,
    "text": "Hi, I'm Priya from Glow Studio. Need a salon website with booking. Budget ₹30,000. Call 98765 43210. Address: 14, 2nd Cross, Indiranagar, Bengaluru 560038.",
})
entry = r.json().get("entryId")
check("A shared request saves on server A", r.ok and entry, r.text[:200])
lst = requests.get(f"{B}/api/requests").json()
check("Server B lists it", any(e["id"] == entry for e in lst.get("entries", lst.get("requests", []))), str(lst)[:300])
saved = requests.get(f"{B}/api/requests/{entry}").json()
blob = str(saved)
check("Saved copy has the phone, name and address hidden",
      "98765" not in blob and "Priya" not in blob and "Indiranagar" not in blob and "[address hidden]" in blob, blob[:400])
owner = signin(A, PW, "192.0.2.81")
cookie = {"Cookie": "br_owner=" + owner.cookies.get("br_owner", "")}
d = requests.delete(f"{B}/api/requests/{entry}", headers={**cookie, **ip("192.0.2.81")})
check("The owner signed in on A can delete it on B", d.ok, d.status_code)
check("It's gone from A too", requests.get(f"{A}/api/requests/{entry}").status_code == 404)

# --- Redis down: the site keeps working and still limits sign-ins locally
r = requests.post(f"{C}/api/analyse", json={"text": "Need a website for my bakery", "save": True}, headers=ip("192.0.2.90"))
check("With Redis unreachable, analysis still works", r.ok and r.json().get("result"), r.status_code)
codes = [signin(C, "nope", "192.0.2.91").status_code for _ in range(6)]
check("…and wrong passwords are still limited on that server", codes[:5] == [401] * 5 and codes[5] == 429, codes)

print("\n".join(R))
print(f"\n{sum(1 for x in R if x.startswith('PASS'))}/{len(R)} passed")
