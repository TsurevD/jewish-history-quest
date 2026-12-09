#!/usr/bin/env python3
"""
Smoke/e2e test for the static GitHub Pages app (app/ + assets/).

Serves the repo root over HTTP (same layout as the Pages artifact: /app/, /assets/),
opens /app/ in headless Chromium on a phone and a desktop viewport and checks:
  * no JS errors, no failed same-origin requests (images, bundles);
  * header counters reflect the full verified base (1 200 / 3 600);
  * marathon deck loads all riddles and answering works;
  * database tab paginates, search filters, person modal opens;
  * collection "all" view paginates;
  * no horizontal page overflow on the phone viewport.

Usage: python scripts/test_pages_app.py [--shots DIR] [--port 8765]
Requires: pip install playwright && playwright install chromium
"""

import argparse
import functools
import http.server
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def serve(port):
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def expected_counts():
    persons = json.loads((ROOT / "data" / "all_persons.json").read_text(encoding="utf-8"))
    pub = {p["id"] for p in persons if p.get("verification_status") == "Подтверждено"}
    quiz = json.loads((ROOT / "data" / "all_quiz.json").read_text(encoding="utf-8"))
    riddles = sum(len(e["riddles"]) for e in quiz if e["person_id"] in pub)
    return len(pub), riddles


def run(page, base, label, shots, failures, n_persons, n_riddles):
    errors, bad = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("requestfailed", lambda r: bad.append(f"{r.url} ({r.failure})") if r.url.startswith(base) else None)
    page.on("response", lambda r: bad.append(f"{r.url} -> {r.status}") if r.url.startswith(base) and r.status >= 400 else None)

    def check(cond, msg):
        if not cond:
            failures.append(f"[{label}] {msg}")
        print(f"  {'OK  ' if cond else 'FAIL'} {msg}")

    page.goto(f"{base}/app/", wait_until="load")
    page.wait_for_function("window.BATCH_RIDDLES && window.BATCH_RIDDLES.length > 0", timeout=30000)
    page.wait_for_timeout(300)

    check(page.locator("#bootLoader").count() == 0, "boot loader removed")
    check(page.inner_text("#dbCountBadge") == str(n_persons), f"dbCountBadge == {n_persons}")
    rc = int(page.inner_text("#riddleCountBadge"))
    check(rc >= n_riddles, f"riddleCountBadge {rc} >= {n_riddles}")
    shot = lambda name: shots and page.screenshot(path=str(Path(shots) / f"{label}_{name}.png"), full_page=False)
    shot("01_quiznight")

    def no_overflow(where):
        sw = page.evaluate("document.documentElement.scrollWidth")
        iw = page.viewport_size["width"]  # innerWidth grows with overflow on mobile; use device width
        culprits = [] if sw <= iw + 1 else page.evaluate(
            """(w) => [...document.querySelectorAll('body *')]
                .filter(e => e.offsetParent !== null && e.getBoundingClientRect().right > w + 1)
                .slice(0, 4).map(e => e.tagName + '.' + e.className + '#' + e.id + ' r=' + Math.round(e.getBoundingClientRect().right))""",
            iw)
        check(sw <= iw + 1, f"no horizontal overflow on {where} (scrollWidth {sw} <= {iw}) {culprits}")

    no_overflow("quiz night")

    # Solo marathon
    page.click(".tab[data-tab=solo]")
    page.select_option("#soloDeckSelect", "marathon")
    page.wait_for_timeout(200)
    prog = page.inner_text("#soloProgress")
    check(prog.endswith(f"/ {n_riddles}"), f"marathon pool size {prog}")
    opt_label = page.inner_text("#soloDeckSelect option[value=marathon]")
    check(str(n_riddles) in opt_label, f"marathon option label: {opt_label}")
    page.locator("#soloCard [data-idx]").first.click()
    page.wait_for_timeout(200)
    txt = page.inner_text("#soloCard")
    check("разбор" in txt.lower() and page.is_visible("#soloNextBtn"), "answer + explanation revealed after click")
    shot("02_solo")
    no_overflow("solo")

    # QUIZ NIGHT solo deck: label must match the real deck size, and every
    # answered card (some carry long unbroken source URLs) must fit the screen.
    page.select_option("#soloDeckSelect", "quiz_night")
    page.wait_for_timeout(150)
    qn_total = int(page.inner_text("#soloProgress").split("/")[-1])
    qn_label = page.inner_text("#soloDeckSelect option[value=quiz_night]")
    check(f"({qn_total} " in qn_label, f"quiz night option label matches deck size {qn_total}: {qn_label}")
    worst = 0
    for _ in range(qn_total):
        page.evaluate("document.querySelector('#soloCard [data-idx]')?.click()")
        worst = max(worst, page.evaluate("document.documentElement.scrollWidth"))
        if not page.evaluate("!!document.getElementById('soloNextBtn')"):
            break
        page.evaluate("document.getElementById('soloNextBtn').click()")
    vw = page.viewport_size["width"]
    check(worst <= vw + 1, f"no horizontal overflow on any answered quiz night solo card (worst {worst} <= {vw})")

    # Database
    page.click(".tab[data-tab=database]")
    cards = page.locator("#dbGrid .db-card").count()
    check(cards == 48, f"db first page renders 48 cards (got {cards})")
    check(page.is_visible("#dbMoreBtn"), "db 'show more' visible")
    page.click("#dbMoreBtn")
    cards2 = page.locator("#dbGrid .db-card").count()
    check(cards2 == 96, f"db after 'show more' renders 96 (got {cards2})")
    shot("03_db")
    no_overflow("database")
    page.fill("#dbSearch", "Аткинс")
    page.wait_for_timeout(500)
    found = page.locator("#dbGrid .db-card").count()
    check(found >= 1, f"search 'Аткинс' finds {found}")
    check(not page.is_visible("#dbMoreBtn"), "'show more' hidden for small result")
    page.fill("#dbSearch", "zzzzqqq")
    page.wait_for_timeout(500)
    check("Ничего не найдено" in page.inner_text("#dbGrid"), "empty search shows message")
    page.fill("#dbSearch", "Аткинс")
    page.wait_for_timeout(500)
    page.locator("#dbGrid .db-card").first.click()
    page.wait_for_timeout(300)
    check(page.is_visible("#personModal"), "person modal opens")
    check("Аткинс" in page.inner_text("#modalBody"), "modal shows the person")
    shot("04_modal")
    no_overflow("modal")
    page.click("#modalCloseBtn")

    # Collection (modes) — 'all' view paginated
    page.click(".tab[data-tab=modes]")
    btn = page.locator("#modesNav [data-m=collection]")
    if btn.count():
        btn.first.click()
        page.click("#cvAll")
        n = page.locator(".collect-card").count()
        check(n == 60, f"collection 'all' first page 60 (got {n})")
        page.click("#cvMore")
        n2 = page.locator(".collect-card").count()
        check(n2 == 120, f"collection after more 120 (got {n2})")
        shot("05_collection")
        no_overflow("collection")
    else:
        check(False, "collection mode button found")

    check(not errors, f"no JS errors {errors[:3]}")
    check(not bad, f"no failed same-origin requests {bad[:5]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots", default=None)
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()
    if args.shots:
        Path(args.shots).mkdir(parents=True, exist_ok=True)
    n_persons, n_riddles = expected_counts()
    httpd = serve(args.port)
    base = f"http://127.0.0.1:{args.port}"
    failures = []
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            for label, ctx_args in [
                ("phone", dict(viewport={"width": 375, "height": 812}, device_scale_factor=2, is_mobile=True, has_touch=True)),
                ("small", dict(viewport={"width": 320, "height": 640}, is_mobile=True, has_touch=True)),
                ("desktop", dict(viewport={"width": 1366, "height": 900})),
            ]:
                print(f"== {label}")
                ctx = browser.new_context(**ctx_args)
                run(ctx.new_page(), base, label, args.shots, failures, n_persons, n_riddles)
                ctx.close()
            browser.close()
    finally:
        httpd.shutdown()
    print(f"\n{len(failures)} failure(s)")
    for f in failures:
        print("  " + f)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
