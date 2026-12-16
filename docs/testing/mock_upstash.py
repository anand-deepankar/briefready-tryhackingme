"""
A small stand-in for Upstash Redis's REST API, for local tests only.
It speaks the same protocol as @upstash/redis (POST a command array to /,
or a list of them to /pipeline or /multi-exec) and implements just the
commands BriefReady uses. Usage: python3 mock_upstash.py 3400
"""
import json
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

TOKEN = "test-token"
DATA = {}      # key -> ("str", value) | ("hash", dict) | ("zset", dict member->score)
EXPIRES = {}   # key -> unix ms
LOCK = threading.Lock()
COUNTS = {}    # command -> times called


def now_ms():
    return int(time.time() * 1000)


def alive(key):
    exp = EXPIRES.get(key)
    if exp is not None and exp <= now_ms():
        DATA.pop(key, None)
        EXPIRES.pop(key, None)
    return key in DATA


def s(v):
    return v if isinstance(v, str) else json.dumps(v) if isinstance(v, (dict, list)) else str(v)


def run(cmd):
    name = str(cmd[0]).lower()
    a = [s(x) for x in cmd[1:]]
    COUNTS[name] = COUNTS.get(name, 0) + 1
    if name == "ping":
        return "PONG"
    if name == "get":
        return DATA[a[0]][1] if alive(a[0]) else None
    if name == "mget":
        return [DATA[k][1] if alive(k) else None for k in a]
    if name == "set":
        key, val, opts = a[0], a[1], [x.lower() for x in a[2:]]
        if "nx" in opts and alive(key):
            return None
        if "xx" in opts and not alive(key):
            return None
        DATA[key] = ("str", val)
        EXPIRES.pop(key, None)
        for i, o in enumerate(opts):
            if o == "ex":
                EXPIRES[key] = now_ms() + int(a[2 + i + 1]) * 1000
            if o == "px":
                EXPIRES[key] = now_ms() + int(a[2 + i + 1])
        return "OK"
    if name == "del":
        n = 0
        for k in a:
            if alive(k):
                DATA.pop(k)
                EXPIRES.pop(k, None)
                n += 1
        return n
    if name == "incr":
        cur = int(DATA[a[0]][1]) if alive(a[0]) else 0
        DATA[a[0]] = ("str", str(cur + 1))
        return cur + 1
    if name in ("pexpire", "expire"):
        if not alive(a[0]):
            return 0
        ms = int(a[1]) * (1 if name == "pexpire" else 1000)
        EXPIRES[a[0]] = now_ms() + ms
        return 1
    if name == "pttl":
        if not alive(a[0]):
            return -2
        return EXPIRES[a[0]] - now_ms() if a[0] in EXPIRES else -1
    if name == "hset":
        h = DATA[a[0]][1] if alive(a[0]) else {}
        added = 0
        for i in range(1, len(a), 2):
            added += a[i] not in h
            h[a[i]] = a[i + 1]
        DATA[a[0]] = ("hash", h)
        return added
    if name == "hget":
        return DATA[a[0]][1].get(a[1]) if alive(a[0]) else None
    if name == "hgetall":
        if not alive(a[0]):
            return []
        out = []
        for k, v in DATA[a[0]][1].items():
            out += [k, v]
        return out
    if name == "hdel":
        if not alive(a[0]):
            return 0
        h = DATA[a[0]][1]
        n = sum(1 for f in a[1:] if h.pop(f, None) is not None)
        return n
    if name == "zadd":
        z = DATA[a[0]][1] if alive(a[0]) else {}
        i, opts = 1, set()
        while a[i].lower() in ("nx", "xx", "gt", "lt", "ch", "incr"):
            opts.add(a[i].lower()); i += 1
        added = 0
        for j in range(i, len(a), 2):
            score, member = float(a[j]), a[j + 1]
            if "nx" in opts and member in z:
                continue
            added += member not in z
            z[member] = score
        DATA[a[0]] = ("zset", z)
        return added
    if name == "zcard":
        return len(DATA[a[0]][1]) if alive(a[0]) else 0
    if name == "zrem":
        if not alive(a[0]):
            return 0
        z = DATA[a[0]][1]
        return sum(1 for m in a[1:] if z.pop(m, None) is not None)
    if name == "zrange":
        if not alive(a[0]):
            return []
        opts = [x.lower() for x in a[3:]]
        items = sorted(DATA[a[0]][1].items(), key=lambda kv: (kv[1], kv[0]))
        if "rev" in opts:
            items = items[::-1]
        start, stop = int(a[1]), int(a[2])
        n = len(items)
        if start < 0: start += n
        if stop < 0: stop += n
        sel = items[max(start, 0): stop + 1]
        if "withscores" in opts:
            out = []
            for m, sc in sel:
                out += [m, str(int(sc)) if sc == int(sc) else str(sc)]
            return out
        return [m for m, _ in sel]
    raise ValueError(f"ERR command not mocked: {name}")


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def reply(self, obj, code=200):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/__counts":
            return self.reply(COUNTS)
        if self.path.startswith("/__ttl/"):
            key = self.path[len("/__ttl/"):]
            with LOCK:
                exp = EXPIRES.get(key) if alive(key) else None
                return self.reply(None if exp is None else round((exp - now_ms()) / 1000))
        if self.path == "/__keys":
            with LOCK:
                return self.reply(sorted(k for k in list(DATA) if alive(k)))
        self.reply({"error": "not found"}, 404)

    def do_POST(self):
        if self.headers.get("Authorization") != f"Bearer {TOKEN}":
            return self.reply({"error": "Unauthorized"}, 401)
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n) or b"[]")
        path = self.path.rstrip("/")
        with LOCK:
            if path in ("/pipeline", "/multi-exec"):
                out = []
                for c in body:
                    try:
                        out.append({"result": run(c)})
                    except Exception as e:  # noqa: BLE001
                        out.append({"error": str(e)})
                return self.reply(out)
            try:
                return self.reply({"result": run(body)})
            except Exception as e:  # noqa: BLE001
                return self.reply({"error": str(e)}, 400)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 3400
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()
