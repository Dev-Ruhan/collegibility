"""
Browser test for the website (dist/web) and the phone-app screens (mobile/www) at phone, tablet and desktop sizes.
Run:  node tools/build.mjs && python admit-compass/tests/e2e/run_web.py
The phone build runs here with Capacitor's browser stand-ins; it does not replace a check on a real phone.
"""
import functools, http.server, json, os, sys, tempfile, threading
from playwright.sync_api import sync_playwright

TOP = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
FIX = os.path.join(TOP, 'admit-compass', 'tests', 'fixtures')
SHOTS = os.environ.get('E2E_SHOTS', os.path.join(tempfile.gettempdir(), 'admit-web-shots'))
os.makedirs(SHOTS, exist_ok=True)
failures = []

def check(name, cond, detail=''):
    print(('PASS  ' if cond else 'FAIL  ') + name + (('  -> ' + str(detail)[:400]) if (detail != '' and not cond) else ''))
    if not cond: failures.append(name)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve(folder):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=os.path.join(TOP, *folder.split('/'))))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, f'http://localhost:{s.server_port}/'

OVERFLOW = "document.documentElement.scrollWidth - document.documentElement.clientWidth"
TABS = ['profile', 'sat', 'psat', 'grades', 'report', 'ap', 'activities', 'colleges', 'matches', 'scholarships']
GROUP = dict(profile='profile', sat='scores', psat='scores', grades='classes', report='classes', ap='classes', activities='activities', colleges='colleges', matches='colleges', scholarships='colleges')

def go(page, tab):
    if page.locator('#mobnav').is_visible():
        page.click(f'#mobnav [data-group={GROUP[tab]}]'); page.wait_for_timeout(200)
        if page.locator('#tab-' + tab).is_visible(): page.click('#tab-' + tab)
    else: page.click('#tab-' + tab)
    page.wait_for_selector(f'#tab-{tab}[aria-selected="true"]', state='attached'); page.wait_for_timeout(250)

def fill_in(page):
    page.select_option('select[aria-label="Home state"]', 'FL')
    page.fill('#panel input[type=number] >> nth=0', '3.85'); page.fill('#panel input[type=number] >> nth=1', '4.4')
    go(page, 'sat'); page.click('button:has-text("Add a sitting")')
    page.fill('input[aria-label="Test date"]', '2026-10')
    page.fill('input[aria-label="Reading & Writing"]', '690'); page.fill('input[aria-label="Math"]', '710')
    # the same score again from a PDF is not added twice; pasted text adds a second sitting
    page.set_input_files('#sat-file', os.path.join(FIX, 'sat-report-columns.pdf')); page.wait_for_selector('.satreview')
    check(f'{page.tag}: SAT report PDF is read', [page.input_value(f'input[aria-label="Imported {x}"]') for x in ('test date', 'Reading & Writing', 'Math')] == ['2025-10', '690', '710'])
    page.wait_for_timeout(500); page.screenshot(path=os.path.join(SHOTS, page.tag + '-satimport.png'), full_page=True)
    page.fill('input[aria-label="Imported Math"]', '720'); check(f'{page.tag}: the total follows a correction', page.inner_text('.satreview .computed') == '1410')
    page.click('button:has-text("Discard")')
    paste = lambda text: (page.click('.pastebox summary'), page.fill('.pastebox textarea', text), page.click('button:has-text("Read scores")'))
    paste('SAT October 3, 2026\nTotal Score\n1400\nReading and Writing\n690\nMath\n710'); page.click('button:has-text("Add this score")')
    check(f'{page.tag}: a score already listed is not added twice', page.locator('input[aria-label="Test date"]').count() == 1)
    paste('PSAT/NMSQT\nOctober 15, 2025\nTotal Score 1280\nReading and Writing 650\nMath 630'); page.click('button:has-text("Save as PSAT score")')
    page.wait_for_selector('#tab-psat[aria-selected="true"]', state='attached'); page.wait_for_timeout(250)
    check(f'{page.tag}: a PSAT report goes to the PSAT tab', '1280' in page.inner_text('.statrow'))
    go(page, 'sat'); paste('nothing useful'); check(f'{page.tag}: text without scores says so', 'No SAT scores were found' in page.inner_text('#panel'))
    go(page, 'ap')
    for c in ['AP Biology', 'AP Calculus AB', 'AP Statistics', 'AP Computer Science A']:
        page.select_option('#ap-select', c); page.select_option('select[aria-label="Year taken"]', '11'); page.fill('input[aria-label="Class grade"]', 'A')
        page.click('button:has-text("Add AP class")')
    go(page, 'report'); page.set_input_files('#pdf-file', os.path.join(FIX, 'report-chromium.pdf'))
    page.wait_for_selector('button.primary:has-text("classes")')
    page.wait_for_timeout(600); page.screenshot(path=os.path.join(SHOTS, page.tag + '-review.png'))
    page.click('button.primary:has-text("classes")'); page.wait_for_selector('#tab-grades[aria-selected="true"]', state='attached')
    go(page, 'activities'); page.fill('input[aria-label="Activity name"]', 'Robotics Club')
    page.select_option('select[aria-label="Role"]', 'leader'); page.select_option('select[aria-label="Level"]', 'state')
    for i in range(4): page.locator('.checks input').nth(i).check()
    page.click('button:has-text("Add activity")'); page.wait_for_selector('.act')
    go(page, 'colleges')
    for q in ['University of Florida', 'Georgia Institute', 'University of South Florida']:
        page.fill('#college-input', q); page.click(f'.suggest button:has-text("{q}")'); page.wait_for_selector(f'.detail h3:has-text("{q}")')

def check_years(browser):
    """A transcript import sorts classes by year and repairs an earlier import that put everything in grade 11."""
    server, url = serve('dist/web'); page = browser.new_context(viewport=dict(width=390, height=844), device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    page.goto(url); page.wait_for_selector('body.ready'); page.wait_for_timeout(500)
    page.evaluate("""() => { const c = (n, g) => ({ id: n, name: n, level: 'Regular', grade: g, year: '11', credits: '1', exam: '' });
      return Platform.storage.set({ v: 1, courses: [c('English 9', 'A'), c('Biology', 'B+')], ui: { tab: 'report' } }); }""")
    page.reload(); page.wait_for_selector('body.ready')
    page.set_input_files('#pdf-file', os.path.join(FIX, 'transcript-years.pdf')); page.wait_for_selector('button.primary:has-text("classes")')
    check('transcript: each class shows its own year', 'grade 9 (4), grade 10 (4), grade 11 (3)' in page.inner_text('#panel'), page.inner_text('#panel')[:900])
    check('transcript: wrong years from before are pointed out', page.locator('text=will be corrected').count() == 2)
    page.wait_for_timeout(700); page.screenshot(path=os.path.join(SHOTS, 'years-review.png'))
    page.click('button.primary:has-text("classes")'); page.wait_for_timeout(700)
    years = {}
    for y in page.eval_on_selector_all('select[aria-label="Grade level of class"]', 'els => els.map(e => e.value)'): years[y] = years.get(y, 0) + 1
    check('transcript: no duplicates and nothing left in the wrong year', years == {'9': 4, '10': 4, '11': 3}, years)
    page.click('#tab-report'); page.wait_for_timeout(300)
    page.set_input_files('#pdf-file', os.path.join(FIX, 'transcript-years.pdf')); page.wait_for_selector('text=Import 0 classes')
    check('transcript: importing the same file again changes nothing', page.locator('button.primary').is_disabled())
    page.context.close(); server.shutdown()

def run(browser, folder, tag, size, phone, scale=2):
    server, url = serve(folder)
    native = folder != 'dist/web'
    ctx = browser.new_context(viewport=dict(width=size[0], height=size[1]), device_scale_factor=scale, is_mobile=phone, has_touch=phone)
    ctx.add_init_script("navigator.share = async (d) => { window.__shared = d; }; navigator.canShare = () => true;")
    page = ctx.new_page(); page.tag = tag
    errors, outside = [], []
    page.on('pageerror', lambda e: errors.append(str(e))); page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('request', lambda r: outside.append(r.url) if not r.url.startswith((url, 'data:', 'blob:')) else None)
    page.goto(url); page.wait_for_selector('body.ready')
    check(f'{tag}: starts as {"native" if native else "web"}', page.evaluate('Platform.kind') == ('native' if native else 'web'))
    fill_in(page)
    check(f'{tag}: no stray null or undefined on screen', not any(w in page.inner_text('#panel').split() for w in ('null', 'undefined')))
    go(page, 'scholarships'); t = page.inner_text('#panel')
    check(f'{tag}: scholarships show every preferred college', page.locator('.school').count() == 3 and all(x in t for x in ('University of Florida', 'Georgia Institute of Technology', 'University of South Florida')), t[:300])
    check(f'{tag}: scholarships use the home state', 'Florida Bright Futures' in t and 'Your SAT is high enough (1400)' in t and page.locator('.notforyou').count() == 2, page.locator('.notforyou').count())
    check(f'{tag}: outside links open separately', page.eval_on_selector_all('#panel a', "a => a.length > 5 && a.every(x => x.target === '_blank' && x.rel.includes('noopener') && x.href.startsWith('https://'))"))
    small = {}
    for t in TABS:
        go(page, t)
        check(f'{tag}: {t} fits the screen width', page.evaluate(OVERFLOW) <= 0, page.evaluate(OVERFLOW))
        if phone and size[0] < 700:
            bad = page.eval_on_selector_all('#panel button, #panel input:not([type=checkbox]):not(.sr), #panel select, #mobnav button', "els => els.filter(e => e.offsetParent && e.getBoundingClientRect().height < 40).map(e => (e.textContent || e.ariaLabel) + ' ' + Math.round(e.getBoundingClientRect().height))")
            if bad: small[t] = bad
        page.wait_for_timeout(900); page.screenshot(path=os.path.join(SHOTS, f'{tag}-{t}.png'))
    if phone and size[0] < 700: check(f'{tag}: buttons and fields are big enough to tap', not small, small)
    page.wait_for_timeout(400); page.reload(); page.wait_for_selector('body.ready')
    check(f'{tag}: data is still there after a restart', '3.85' in page.inner_text('#summary') and '1400' in page.inner_text('#summary'), page.inner_text('#summary'))
    if page.locator('#btn-menu').is_visible():
        page.click('#btn-menu'); page.wait_for_timeout(250); page.screenshot(path=os.path.join(SHOTS, f'{tag}-menu.png'))
    if native:
        page.click('#btn-export'); page.wait_for_selector('.toast.show')
        check(f'{tag}: export opens the share sheet with a file', page.evaluate('Boolean(window.__shared && window.__shared.files && window.__shared.files.length)') or 'exported' in page.inner_text('#toast'), page.inner_text('#toast'))
        data = json.loads(page.evaluate("localStorage.getItem('CapacitorStorage.profile')"))
    else:
        with page.expect_download() as d: page.click('#btn-export')
        data = json.load(open(d.value.path()))
    check(f'{tag}: saved profile is complete', len(data['courses']) >= 8 and len(data['colleges']) == 3 and len(data['activities']) == 1, data)
    if page.locator('#btn-menu').is_visible() and not page.locator('#btn-theme').is_visible(): page.click('#btn-menu')
    page.click('#btn-theme'); page.click('#btn-theme')
    go(page, 'colleges'); page.wait_for_timeout(900); page.screenshot(path=os.path.join(SHOTS, f'{tag}-dark.png'))
    page.click('.foot a:has-text("Privacy")'); page.wait_for_selector('h2:has-text("Privacy policy")')
    check(f'{tag}: privacy page opens and fits', page.evaluate(OVERFLOW) <= 0)
    page.screenshot(path=os.path.join(SHOTS, f'{tag}-privacy.png'))
    page.click('[data-back]'); page.wait_for_selector('body.ready')
    check(f'{tag}: back returns to the app', page.locator('#panel h2').count() == 1)
    if not native:
        page.wait_for_function('navigator.serviceWorker.controller !== null', timeout=8000)
        server.shutdown(); server.server_close(); page.reload(); page.wait_for_selector('body.ready', timeout=8000)
        check(f'{tag}: works with no connection', '3.85' in page.inner_text('#summary'))
    check(f'{tag}: nothing is sent to another site', not outside, outside)
    check(f'{tag}: no errors', not errors, errors)
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    check_years(b)
    run(b, 'dist/web', 'web-phone', (390, 844), True)
    run(b, 'dist/web', 'web-desktop', (1440, 900), False, 1)
    if os.path.isdir(os.path.join(TOP, 'mobile', 'www', 'vendor')):
        run(b, 'mobile/www', 'app-small', (360, 640), True)
        run(b, 'mobile/www', 'app-tablet', (820, 1180), True, 1)
    b.close()
print('\n' + ('ALL WEB AND PHONE CHECKS PASSED' if not failures else f'{len(failures)} FAILED: ' + '; '.join(failures)))
print('Screenshots:', SHOTS)
sys.exit(1 if failures else 0)
