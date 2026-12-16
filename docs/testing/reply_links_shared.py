"""
Answer links across several server instances (the way Vercel runs them), and
the answer-link API's guards. Needs:
  - python3 docs/testing/mock_upstash.py 3400
  - the same build started twice with OWNER_PASSWORD=test-owner-pass and
    KV_REST_API_URL=http://127.0.0.1:3400 KV_REST_API_TOKEN=test-token: A on 3100, B on 3101
"""
import requests

A, B = "http://localhost:3100", "http://localhost:3101"
MOCK = "http://127.0.0.1:3400"
R = []


def check(n, ok, d=""):
    R.append(("PASS " if ok else "FAIL ") + n + ("" if ok else f"   [{d}]"))


def ip(addr, **extra):
    return {"X-Forwarded-For": addr, **extra}


QUESTIONS = [
    {"id": "q-budget", "category": "budget", "text": "What budget range do you have in mind?", "english": None},
    {"id": "q-deadline", "category": "deadline", "text": "When does it need to be ready?", "english": None},
]

# Make a link on A
r = requests.post(f"{A}/api/replies", json={"title": "Questions about your website", "lang": "en", "questions": QUESTIONS}, headers=ip("10.1.0.1"))
check("A link is made", r.status_code == 201, r.text[:200])
link = r.json()
lid, owner, answer = link["id"], link["ownerKey"], link["answerKey"]
keys = requests.get(f"{MOCK}/__keys").json()
check("It is stored in the shared database", f"br:reply:{lid}" in keys, str(keys)[:200])
ttl = requests.get(f"{MOCK}/__ttl/br:reply:{lid}").json()
check("It expires after 30 days", ttl is not None and 29 * 86400 < ttl <= 30 * 86400, str(ttl))
raw = requests.post(MOCK, json=["get", f"br:reply:{lid}"], headers={"Authorization": "Bearer test-token"}).json()["result"]
check("Only hashes of the keys are stored", owner not in raw and answer not in raw)

# The client opens it on B
r = requests.get(f"{B}/api/replies/{lid}", headers=ip("10.1.0.2", **{"x-reply-key": answer}))
check("The client can open it on another instance", r.status_code == 200 and r.json()["link"]["role"] == "client")
check("Questions come back as sent", [q["id"] for q in r.json()["link"]["questions"]] == ["q-budget", "q-deadline"])
r = requests.get(f"{B}/api/replies/{lid}", headers=ip("10.1.0.2", **{"x-reply-key": "wrong-key-123"}))
check("A wrong key gets the same answer as no link", r.status_code == 404)
r = requests.get(f"{B}/api/replies/{lid}", headers=ip("10.1.0.2"))
check("No key gets nothing", r.status_code == 404)
r = requests.get(f"{B}/api/replies/0000000000000000", headers=ip("10.1.0.2", **{"x-reply-key": answer}))
check("An unknown link gets nothing", r.status_code == 404)

# Answers
H = ip("10.1.0.2", **{"x-reply-key": answer})
r = requests.put(f"{B}/api/replies/{lid}", json={"answers": {}, "note": " "}, headers=H)
check("Empty answers are refused with a message", r.status_code == 400 and "at least one" in r.json()["error"])
r = requests.put(f"{B}/api/replies/{lid}", json={"answers": {"q-budget": "x" * 1001}}, headers=H)
check("An over-long answer is refused", r.status_code == 400)
r = requests.put(f"{B}/api/replies/{lid}", json={"answers": {"q-budget": "25k, call me on 98765 43210", "q-unknown": "ignored"}, "note": "", "version": 0}, headers=H)
check("Answers are saved", r.status_code == 200 and r.json()["link"]["version"] == 1, r.text[:200])
saved = r.json()["link"]["answers"]
check("Unknown questions are ignored", list(saved) == ["q-budget"], str(saved))
check("Phone numbers in answers are hidden", "98765" not in saved["q-budget"], saved["q-budget"])
r = requests.put(f"{B}/api/replies/{lid}", json={"answers": {"q-budget": "30k"}, "version": 0}, headers=H)
check("A save from an out-of-date tab is refused, not silently merged", r.status_code == 409 and r.json()["link"]["version"] == 1)
r = requests.put(f"{B}/api/replies/{lid}", json={"answers": {"q-budget": "30k"}}, headers=ip("10.1.0.2", **{"x-reply-key": owner}))
check("The owner key can't answer as the client", r.status_code == 404)

# The freelancer reads on A
r = requests.get(f"{A}/api/replies/{lid}", headers=ip("10.1.0.1", **{"x-reply-key": owner}))
check("The freelancer sees the answers on the other instance", r.status_code == 200 and r.json()["link"]["role"] == "owner" and "25k" in r.json()["link"]["answers"]["q-budget"])
check("Keys never come back from the API", "KeyHash" not in r.text and owner not in r.text and answer not in r.text)
ttl2 = requests.get(f"{MOCK}/__ttl/br:reply:{lid}").json()
check("Answering doesn't extend the 30 days", ttl2 <= ttl, f"{ttl} -> {ttl2}")

# Delete
r = requests.delete(f"{A}/api/replies/{lid}", headers=ip("10.1.0.2", **{"x-reply-key": answer}))
check("The client can't delete the link", r.status_code == 404)
r = requests.delete(f"{B}/api/replies/{lid}", headers=ip("10.1.0.1", **{"x-reply-key": owner}))
check("The freelancer can delete it", r.status_code == 200)
r = requests.get(f"{A}/api/replies/{lid}", headers=ip("10.1.0.2", **{"x-reply-key": answer}))
check("A deleted link is gone everywhere", r.status_code == 404)

# Bad input on create
r = requests.post(f"{A}/api/replies", json={"title": "x", "lang": "en", "questions": []}, headers=ip("10.1.0.9"))
check("A link needs at least one question", r.status_code == 400)
r = requests.post(f"{A}/api/replies", data="not json", headers=ip("10.1.0.9", **{"Content-Type": "application/json"}))
check("Broken JSON is refused politely", r.status_code == 400 and "error" in r.json())
r = requests.post(f"{A}/api/replies", json={"title": "x", "lang": "fr", "questions": QUESTIONS}, headers=ip("10.1.0.9"))
check("Unknown languages are refused", r.status_code == 400)

# Limit: 10 links per 10 minutes per address, shared by both instances
codes = [requests.post(f"{A if i % 2 else B}/api/replies", json={"title": "t", "lang": "en", "questions": QUESTIONS}, headers=ip("10.1.0.50")).status_code for i in range(11)]
check("Link-making is limited across instances (10, then 429)", codes[:10] == [201] * 10 and codes[10] == 429, str(codes))

# Pasted replies
r = requests.post(f"{A}/api/analyse", json={"kind": "reply", "text": ""}, headers=ip("10.1.0.60"))
check("An empty pasted reply asks for text", r.status_code == 400 and "reply" in r.json()["error"])
r = requests.post(f"{A}/api/analyse", json={"kind": "reply", "text": "x" * 6001}, headers=ip("10.1.0.60"))
check("An over-long pasted reply is refused", r.status_code == 413)
r = requests.post(f"{A}/api/analyse", json={"kind": "reply", "text": "Budget is 25k. Need it by 20 January 2027.", "asked": ["What budget?", 5]}, headers=ip("10.1.0.60"))
items = r.json().get("result", {}).get("items", [])
check("A pasted reply is checked and never saved to the history", r.status_code == 200 and "entryId" not in r.json() and any(i["category"] == "budget" for i in items), r.text[:200])

# The owner's saved project keeps its replies and pending answers
r = requests.post(f"{A}/api/owner", json={"password": "test-owner-pass"}, headers=ip("10.1.0.70"))
cookie = r.headers.get("set-cookie", "").split(";")[0]
r = requests.post(f"{A}/api/analyse", json={"text": "Need a website for my salon. Budget 20k.", "save": True}, headers=ip("10.1.0.70", Cookie=cookie))
entry = r.json()["entryId"]
res = r.json()["result"]
long_reply = "Q: What is your budget?\nA: " + ("We discussed this at length. " * 200)
edits = {
    "items": res["items"],
    "briefEdits": {},
    "checklist": {"edits": {}, "done": {}, "removed": [], "custom": []},
    "questions": {"edits": {}, "removed": [], "custom": [], "order": None},
    "progress": {"dueAt": None},
    "projectType": None,
    "questionLang": None,
    "replies": [{"id": "link-abc", "via": "link", "at": 1, "text": long_reply[:6000]}],
    "pendingProposals": [{"key": "link-abc:budget:x1", "replyId": "link-abc", "category": "budget", "label": "confirmed", "statement": "Budget: ₹25,000", "quote": "25k", "reason": "Answered clearly in the client’s reply.", "question": "What is your budget?"}],
    "handledProposals": ["link-abc:deadline:y2"],
    "replyLink": {"id": "0123456789abcdef", "createdAt": 1, "questions": 7},
    "quote": {"lines": [{"id": "ql1", "text": "Website", "qty": 1, "rate": 20000, "from": None}], "gst": True, "notes": "50% upfront"},
    "changes": [{"at": 1, "category": "budget", "label": "Budget", "from": "To be confirmed", "to": "Budget: ₹25,000", "via": "reply"}],
}
r = requests.put(f"{A}/api/requests/{entry}", json=edits, headers=ip("10.1.0.70", Cookie=cookie))
check("The owner's autosave accepts replies and pending answers", r.status_code == 200, r.text[:200])
got = requests.get(f"{B}/api/requests/{entry}", headers=ip("10.1.0.70", Cookie=cookie)).json()["entry"]["session"]
check("They are kept with the saved project", got.get("pendingProposals", [{}])[0].get("statement") == "Budget: ₹25,000" and got.get("replyLink", {}).get("id") == "0123456789abcdef")
pub = requests.get(f"{B}/api/requests/{entry}", headers=ip("10.1.0.71")).json()["entry"]["session"]
check("Viewers of the shared history never see the client's raw replies, the link or the quote", not any(k in pub for k in ("replies", "pendingProposals", "handledProposals", "replyLink", "quote")) and "items" in pub)
check("…but they do see what changed in the brief", pub.get("changes", [{}])[0].get("to") == "Budget: ₹25,000")
check("The owner keeps the quote", got.get("quote", {}).get("lines", [{}])[0].get("rate") == 20000)

print("\n".join(R))
print(sum(x.startswith("PASS") for x in R), "/", len(R))
