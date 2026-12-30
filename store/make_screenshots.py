"""Makes the store images from the real app with sample data. Run after `npm run build` and `npm ci` in mobile/."""
import functools, http.server, json, os, threading
from playwright.sync_api import sync_playwright
TOP = os.path.abspath(os.path.join(os.path.dirname(__file__), '..')); OUT = os.path.join(TOP, 'store', 'screenshots')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve(d):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.join(TOP, d)))
    threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://localhost:{s.server_port}/'
C = lambda n, l, g, y, e='': dict(id=n[:12], name=n, level=l, grade=g, year=y, credits='1', exam=e)
P = dict(v=1, student=dict(state='FL', grade='12', gpaUW='3.88', gpaW='4.52'),
  sat=[dict(id='a', date='2026-03', ebrw='700', math='710', total=''), dict(id='b', date='2026-08', ebrw='690', math='740', total='')], psat={},
  courses=[C('AP Biology','AP','A','11','4'), C('AP Calculus AB','AP','A-','11','5'), C('AP United States History','AP','B+','11','4'), C('AP Statistics','AP','A','12'), C('AP Computer Science A','AP','A','12'), C('English 11 Honors','Honors','A','11'), C('Spanish 3','Regular','A','11'), C('Chemistry Honors','Honors','A-','10')],
  activities=[dict(id='r', kind='club', name='Robotics Club', role='leader', level='state', years=[9,10,11,12], hours='6', weeks='34'), dict(id='f', kind='nonprofit', name='Food bank volunteer', role='contributor', level='local', years=[10,11,12], hours='3', weeks='40'), dict(id='s', kind='extracurricular', name='Varsity soccer', role='member', level='regional', years=[10,11,12], hours='10', weeks='16')],
  colleges=['ufl', 'gatech', 'usf'], customColleges=[], ui=dict(theme='light', tab='matches', year=''))
SHOTS = ['matches', 'college', 'colleges', 'grades', 'activities', 'sat', 'scholarships']
def shoot(b, url, folder, size, scale, mobile=True):
    os.makedirs(os.path.join(OUT, folder), exist_ok=True)
    x = b.new_context(viewport=dict(width=size[0], height=size[1]), device_scale_factor=scale, is_mobile=mobile, has_touch=mobile, reduced_motion='reduce'); g = x.new_page(); g.goto(url)
    ids = g.evaluate("CollegeData.COLLEGES.filter(c => /^(University of Florida|Georgia Institute of Technology|University of South Florida)$/.test(c.name)).map(c => c.id)"); P['colleges'] = ids; assert len(ids) == 3
    g.wait_for_timeout(500)  # let the first automatic save finish
    g.evaluate("async p => { await Platform.storage.set(p); }", P); g.reload(); g.wait_for_selector('body.ready')
    for i, t in enumerate(SHOTS, 1):
        tab = 'colleges' if t == 'college' else t
        g.evaluate("t => document.getElementById('tab-' + t).click()", tab); g.wait_for_timeout(250)
        if t == 'matches' and size[0] < 700: g.evaluate("window.scrollTo(0, document.querySelector('.results').offsetTop - 90)")
        if t == 'college': g.evaluate("window.scrollTo(0, document.querySelector('.detail').getBoundingClientRect().top + scrollY - 90)")
        g.wait_for_timeout(200); g.screenshot(path=os.path.join(OUT, folder, f'{i}-{t}.png'))
    x.close()
with sync_playwright() as p:
    b = p.chromium.launch(); app = serve('mobile/www')
    shoot(b, app, 'app-store-iphone-6.9', (440, 956), 3); shoot(b, app, 'app-store-ipad-13', (1032, 1376), 2)
    shoot(b, app, 'google-play-phone', (432, 768), 2.5); shoot(b, app, 'google-play-tablet', (810, 1440), 2)
    shoot(b, serve('dist/web'), 'chrome-web-store', (1280, 800), 1, False)
    g = b.new_page(viewport=dict(width=1024, height=500)); icon = open(os.path.join(TOP, 'assets', 'foreground.svg')).read()
    g.set_content(f'<body style="margin:0;width:1024px;height:500px;background:linear-gradient(120deg,#4f46e5,#8b5cd6 60%,#ec4f6c);color:#fff;font-family:Inter,sans-serif;display:flex;align-items:center"><div style="width:400px;height:400px;margin:0 -20px 0 20px">{icon.replace("<svg ", "<svg width=400 height=400 ")}</div><div><div style="font-size:68px;font-weight:750;letter-spacing:-1px">Collegibility</div><div style="font-size:29px;line-height:1.35;margin-top:12px;max-width:520px">See where your grades and scores<br>could get you in</div></div>')
    g.screenshot(path=os.path.join(OUT, 'google-play-feature-1024x500.png')); b.close()
