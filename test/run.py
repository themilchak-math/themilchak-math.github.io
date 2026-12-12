"""전체 화면 자동 점검 (가짜 Firebase — 실제 서버·학생 데이터에 절대 접속하지 않음)

  python test/run.py            # 관리자 PC 전 메뉴 + 폰 앱(원장·학부모·학생) 전 탭
  python test/run.py --shots    # 화면마다 사진도 test/out/ 에 저장

- 이 저장소 폴더를 로컬 웹서버로 띄우고, PC에 깔린 Edge(없으면 Chrome)를 Playwright로 연다.
- gstatic firebase-app/auth/firestore 주소는 test/mockfb.js로 바꿔 끼운다(데이터는 test/seed.json, 가짜 이름).
- 그 밖의 바깥 주소(알림 워커, GitHub, R2 등)는 보내지 않고 빈 응답으로 막는다. 글꼴·KaTeX 같은 공개 CDN만 허용.
- 화면마다 콘솔 오류·스크립트 오류·빈 화면을 모아 test/out/report.json, 끝에 요약. 오류가 있으면 종료 코드 1.
준비: pip install playwright (브라우저는 PC의 Edge를 씀, 따로 받지 않음)
"""
import http.server, json, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)
SHOTS = '--shots' in sys.argv
ALLOW = ('cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com')
MOCK = open(os.path.join(ROOT, 'test', 'mockfb.js'), encoding='utf-8').read()
SEED = json.load(open(os.path.join(ROOT, 'test', 'seed.json'), encoding='utf-8'))


def serve():
    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(s, *a, **k): super().__init__(*a, directory=ROOT, **k)
        def log_message(s, *a): pass
        def end_headers(s): s.send_header('Cache-Control', 'no-store'); super().end_headers()
    H.extensions_map = dict(H.extensions_map, **{'.js': 'text/javascript', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json'})
    socketserver.ThreadingTCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv.server_address[1]


PROBLEMS, BLOCKED = [], set()


def route(r):
    u = r.request.url
    if 'gstatic.com/firebasejs/' in u:
        return r.fulfill(status=200, content_type='text/javascript', body=MOCK)
    host = u.split('/')[2] if '://' in u else ''
    if host.startswith('127.0.0.1') or host == 'localhost' or any(host.endswith(a) for a in ALLOW) or u.startswith('data:') or u.startswith('blob:'):
        return r.continue_()
    BLOCKED.add(host)
    return r.fulfill(status=200, content_type='application/json', body='{}')


def watch(page, where):
    st = {'where': where}
    def con(m):
        if m.type == 'error':
            t = m.text
            if 'Failed to load resource' in t:  # 막은 바깥 주소
                return
            PROBLEMS.append({'at': st['where'], 'kind': 'console', 'msg': t[:400]})
    page.on('console', con)
    page.on('pageerror', lambda e: '__test_reject__' in str(e) or PROBLEMS.append({'at': st['where'], 'kind': 'pageerror', 'msg': (str(e) or repr(e))[:400]}))
    page.on('dialog', lambda d: d.dismiss())
    return st


def fresh(ctx, base, user, path):
    """새 탭: 가짜 DB를 시드로 채우고 로그인 사용자 지정 후 열기"""
    page = ctx.new_page()
    page.goto(base + '/test/blank.html')
    page.evaluate('([d,u])=>{localStorage.clear();localStorage.setItem("__mockdb",JSON.stringify(d));if(u)localStorage.setItem("__mockuser",JSON.stringify(u))}', [SEED['db'], user])
    st = watch(page, path)
    page.goto(base + path)
    return page, st


def settle(page, ms=700):
    try: page.wait_for_load_state('networkidle', timeout=4000)
    except Exception: pass
    page.wait_for_timeout(ms)


def shot(page, name):
    if SHOTS: page.screenshot(path=os.path.join(OUT, name + '.png'), full_page=False)


def blank_check(page, where, sel='body'):
    n = page.evaluate('s=>{const e=document.querySelector(s);return e?e.innerText.trim().length:0}', sel)
    if n < 20: PROBLEMS.append({'at': where, 'kind': 'blank', 'msg': f'화면 글자 {n}자'})
    if page.evaluate('()=>/undefined|NaN|\\[object Object\\]/.test(document.body.innerText)'):
        m = page.evaluate('()=>{const t=document.body.innerText;const i=t.search(/undefined|NaN|\\[object Object\\]/);return t.slice(Math.max(0,i-40),i+30)}')
        PROBLEMS.append({'at': where, 'kind': 'text', 'msg': '화면에 이상한 글자: …' + m.replace('\n', ' ') + '…'})


def err_toast(page, where):
    """잡히지 않은 저장 실패(권한 거부)가 화면 알림으로 뜨는지"""
    page.evaluate('()=>{Promise.reject(Object.assign(new Error("__test_reject__"),{code:"permission-denied"}))}')
    page.wait_for_timeout(500)
    if '권한이 없어' not in page.evaluate('()=>document.body.innerText'):
        PROBLEMS.append({'at': where, 'kind': 'errtoast', 'msg': '저장 실패가 화면에 안 뜸'})
    page.wait_for_timeout(3200)


def admin(ctx, base, label, user):
    page, st = fresh(ctx, base, user, '/admin.html')
    page.wait_for_selector('[data-a="go"]', timeout=15000); settle(page, 1500)
    err_toast(page, f'{label} PC')
    pages = page.evaluate('()=>[...new Set([...document.querySelectorAll("[data-a=go][data-v]")].map(b=>b.dataset.v))]')
    seen = 0
    for v in pages:
        st['where'] = f'{label} PC · {v}'
        b = page.locator(f'[data-a="go"][data-v="{v}"]:visible').first
        if not b.count():
            page.evaluate('v=>{const b=document.querySelector(`[data-a=go][data-v="${v}"]`);b&&b.click()}', v)
        else:
            b.click()
        settle(page); blank_check(page, st['where']); shot(page, f'admin-{label}-{v}'); seen += 1
        # 화면 안의 탭(.seg 버튼)도 한 번씩
        for i in range(page.locator('.seg button').count()):
            try:
                t = page.locator('.seg button').nth(i); nm = (t.inner_text() or '').strip()[:12]
                if not t.is_visible(): continue
                st['where'] = f'{label} PC · {v} › {nm}'; t.evaluate('b=>b.click()'); settle(page, 400); blank_check(page, st['where'])
            except Exception as e:
                PROBLEMS.append({'at': st['where'], 'kind': 'click', 'msg': str(e)[:200]})
    page.close()
    return seen


def phone(ctx_phone, base, label, user):
    page, st = fresh(ctx_phone, base, user, '/index.html?stay=1')
    settle(page, 2500); st['where'] = f'{label} 앱 · 첫 화면'; blank_check(page, st['where']); shot(page, f'app-{label}-home')
    if label == '원장': err_toast(page, f'{label} 앱')
    tabs = page.evaluate('()=>[...new Set([...document.querySelectorAll("[data-tab],[data-a=tab][data-v]")].map(b=>b.dataset.tab||b.dataset.v))]')
    for t in tabs:
        st['where'] = f'{label} 앱 · {t}'
        page.evaluate('t=>{const b=document.querySelector(`[data-tab="${t}"]`)||document.querySelector(`[data-a=tab][data-v="${t}"]`);b&&b.click()}', t)
        settle(page, 600); blank_check(page, st['where']); shot(page, f'app-{label}-{t}')
    page.close()
    return 1 + len(tabs)


def browser(p):
    for ch in ('msedge', 'chrome'):
        try: return p.chromium.launch(channel=ch, headless=True)
        except Exception: pass
    raise SystemExit('Edge/Chrome을 못 찾음')


def main():
    port = serve(); base = f'http://127.0.0.1:{port}'
    with sync_playwright() as p:
        br = browser(p)
        pc = br.new_context(viewport={'width': 1440, 'height': 900}, locale='ko-KR', timezone_id='Asia/Seoul', service_workers='block')
        mob = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='ko-KR', timezone_id='Asia/Seoul', service_workers='block')
        for c in (pc, mob): c.route('**/*', route)
        n = 0
        for who in SEED['admin_users']: n += admin(pc, base, who['label'], who['user'])
        for who in SEED['app_users']: n += phone(mob, base, who['label'], who['user'])
        br.close()
    json.dump({'screens': n, 'problems': PROBLEMS, 'blocked_hosts': sorted(BLOCKED)}, open(os.path.join(OUT, 'report.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'화면 {n}개 점검 · 문제 {len(PROBLEMS)}건 · 막은 바깥 주소: {", ".join(sorted(BLOCKED)) or "없음"}')
    for x in PROBLEMS[:60]: print(f"- [{x['kind']}] {x['at']}: {x['msg']}")
    sys.exit(1 if PROBLEMS else 0)


if __name__ == '__main__':
    main()
