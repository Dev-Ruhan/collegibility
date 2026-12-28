"""
End-to-end test: loads the real unpacked extension in Chromium (Playwright) and drives the app like a student.
Run:  pip install playwright && playwright install chromium && python tests/e2e/run_e2e.py
Screenshots go to $E2E_SHOTS (default: <tmp>/admit-shots).
"""
import os, shutil, sys, tempfile
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FIX = os.path.join(ROOT, 'tests', 'fixtures')
SHOTS = os.environ.get('E2E_SHOTS', os.path.join(tempfile.gettempdir(), 'admit-shots'))
os.makedirs(SHOTS, exist_ok=True)
failures = []

def check(name, cond, detail=''):
    print(('PASS  ' if cond else 'FAIL  ') + name + (('  -> ' + str(detail)[:300]) if (detail != '' and not cond) else ''))
    if not cond: failures.append(name)

def main():
    tmp = tempfile.mkdtemp(prefix='admit-e2e-')
    ext = os.path.join(tmp, 'ext')
    shutil.copytree(ROOT, ext, ignore=shutil.ignore_patterns('tests', 'scripts', 'node_modules', '.git', 'package.json'))
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(os.path.join(tmp, 'profile'), channel='chromium', headless=True,
            args=[f'--disable-extensions-except={ext}', f'--load-extension={ext}'], viewport={'width': 1280, 'height': 1250})
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
        ext_id = sw.url.split('/')[2]
        check('extension loads with a service worker and a 32-char id', len(ext_id) == 32, sw.url)
        manifest = sw.evaluate('chrome.runtime.getManifest()')
        check('only the "storage" permission and no host permissions', manifest['permissions'] == ['storage'] and 'host_permissions' not in manifest, manifest)

        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        reqs = []
        page.on('request', lambda r: reqs.append(r.url) if not r.url.startswith(('chrome-extension://', 'data:', 'blob:')) else None)
        page.goto(f'chrome-extension://{ext_id}/app.html')
        page.wait_for_selector('#tab-profile[aria-selected="true"]')
        check('app opens on the Profile tab', 'Profile & GPA' in page.inner_text('#panel'))
        tabs = page.eval_on_selector_all('[role=tab]', 'els => els.map(e => e.textContent.replace("\u2713","").trim())')
        check('all requested tabs exist', all(t in tabs for t in ['SAT', 'PSAT', 'Grades', 'Report card (PDF)', 'AP classes', 'Activities', 'Preferred colleges', 'My matches']), tabs)

        # Profile
        page.select_option('select[aria-label="Home state"]', 'TX')
        page.fill('input[type=number] >> nth=0', '3.85')
        check('GPA shows in the summary strip', '3.85' in page.inner_text('#summary'))

        # SAT
        page.click('#tab-sat'); page.wait_for_selector('#tab-sat[aria-selected="true"]')
        page.click('button:has-text("Add a sitting")')
        page.fill('input[aria-label="Reading & Writing"]', '740'); page.fill('input[aria-label="Math"]', '760')
        check('SAT total is added up (1500)', page.inner_text('.computed') == '1500', page.inner_text('#panel')[:200])
        page.click('button:has-text("Add a sitting")')
        page.locator('input[aria-label="Reading & Writing"]').nth(1).fill('760'); page.locator('input[aria-label="Math"]').nth(1).fill('740')
        check('superscore of two sittings is 1520', '1520' in page.inner_text('.statrow'), page.inner_text('.statrow'))
        page.fill('input[aria-label="Reading & Writing"] >> nth=0', '900')
        check('invalid section score shows a warning', 'Sections are 200' in page.inner_text('#panel'))
        page.fill('input[aria-label="Reading & Writing"] >> nth=0', '740')

        # PSAT
        page.click('#tab-psat'); page.wait_for_selector('#tab-psat[aria-selected="true"]')
        page.fill('input[type=number] >> nth=3', '1300')  # total
        check('PSAT projection shown (1350)', '1350' in page.inner_text('.statrow'), page.inner_text('.statrow'))

        # AP classes dropdown
        page.click('#tab-ap'); page.wait_for_selector('#ap-select')
        opts = page.eval_on_selector_all('#ap-select option', 'els => els.map(e => e.textContent)')
        check('AP dropdown lists all courses (38+ plus Other)', len(opts) >= 40 and 'AP Calculus BC' in opts and 'AP Seminar' in opts and 'AP Precalculus' in opts, len(opts))
        page.select_option('#ap-select', 'AP Calculus BC'); page.select_option('select[aria-label="Year taken"]', '11')
        page.fill('input[aria-label="Class grade"]', 'A'); page.select_option('select[aria-label="AP exam score"]', '5')
        page.click('button:has-text("Add AP class")')
        page.wait_for_selector('td.strong:has-text("AP Calculus BC")')
        check('AP class is added to the list', True)
        page.select_option('#ap-select', '__other__'); page.fill('input[aria-label="Other AP course name"]', 'AP Cybersecurity')
        page.select_option('select[aria-label="Year taken"]', '12'); page.click('button:has-text("Add AP class")')
        page.wait_for_selector('td.strong:has-text("AP Cybersecurity")')
        check('"Other AP course" can be typed in', True)
        page.select_option('#ap-select', 'AP Calculus BC'); page.select_option('select[aria-label="Year taken"]', '11'); page.click('button:has-text("Add AP class")')
        check('duplicate AP class is rejected', page.locator('td.strong:has-text("AP Calculus BC")').count() == 1)
        check('AP count in summary is 2', page.locator('#summary .chip', has_text='AP classes').inner_text().split('\n')[1].strip() == '2', page.inner_text('#summary'))
        page.screenshot(path=os.path.join(SHOTS, 'ap.png'), full_page=True)

        # Report card PDF
        page.click('#tab-report'); page.wait_for_selector('#pdf-file', state='attached')
        page.set_input_files('#pdf-file', os.path.join(FIX, 'report-chromium.pdf'))
        page.wait_for_selector('.card table.grid tbody tr', timeout=15000)
        rows = page.locator('.card table.grid tbody tr').count()
        check('PDF: 7 classes found for review', rows == 7, rows)
        check('PDF: AP U.S. History recognised as AP United States History', page.locator('input[aria-label="Course name"][value="AP United States History"]').count() == 1 or 'AP United States History' in page.eval_on_selector_all('input[aria-label="Course name"]', 'els => els.map(e => e.value)'))
        page.wait_for_timeout(900); page.screenshot(path=os.path.join(SHOTS, 'report.png'))
        page.locator('input[aria-label="Course name"]').nth(6).fill('PE Fitness')   # student fixes a name
        page.locator('input[type=checkbox]').nth(2).uncheck()                       # skip one row
        check('import button reflects the selection', 'Import 6 classes' in page.inner_text('#panel'))
        page.click('button:has-text("Import 6 classes")')
        page.wait_for_selector('#tab-grades[aria-selected="true"]'); page.wait_for_selector('table.grid tbody tr')
        names = page.eval_on_selector_all('input[aria-label="Course name"]', 'els => els.map(e => e.value)')
        check('Grades tab has the imported classes plus the 2 APs', len(names) == 8 and 'PE Fitness' in names and 'English 11 Honors' not in names, names)
        check('GPA is calculated from grades (27 points over 7 classes = 3.86)', '3.86' in page.inner_text('.statrow'), page.inner_text('.statrow'))
        page.screenshot(path=os.path.join(SHOTS, 'grades.png'), full_page=True)
        page.click('#tab-report'); page.set_input_files('#pdf-file', os.path.join(FIX, 'scanned-like.pdf'))
        page.wait_for_selector('.warn:has-text("scanned")', timeout=10000)
        check('scanned PDF gets a clear message', True)
        page.set_input_files('#pdf-file', {'name': 'notes.pdf', 'mimeType': 'application/pdf', 'buffer': b'not really a pdf'})
        page.wait_for_selector('.status:has-text("does not look like a PDF")', timeout=10000)
        check('a fake PDF is rejected safely', True)

        # Activities
        page.click('#tab-activities'); page.wait_for_selector('input[aria-label="Activity name"]')
        page.fill('input[aria-label="Activity name"]', 'Robotics Club')
        page.select_option('select[aria-label="Activity type"]', 'club'); page.select_option('select[aria-label="Role"]', 'leader'); page.select_option('select[aria-label="Level"]', 'state')
        for i in range(4): page.locator('.checks input[type=checkbox]').nth(i).check()
        page.locator('input[type=number]').nth(0).fill('6'); page.locator('input[type=number]').nth(1).fill('34')
        page.click('button:has-text("Add activity")'); page.wait_for_selector('.act')
        page.select_option('select[aria-label="Activity type"]', 'nonprofit'); page.fill('input[aria-label="Activity name"]', 'Food Bank')
        page.click('button:has-text("Add activity")'); page.wait_for_selector('.act >> nth=1')
        txt = page.inner_text('#panel')
        check('activities grouped by type with points', 'Club or organisation' in txt and 'Nonprofit or volunteering' in txt and 'pts' in txt)
        page.click('.act >> nth=1 >> button:has-text("Edit")'); page.fill('input[aria-label="Activity name"]', 'Community Food Bank')
        page.click('button:has-text("Save changes")'); page.wait_for_selector('strong:has-text("Community Food Bank")')
        check('an activity can be edited', True)

        # Preferred colleges + standards
        page.click('#tab-colleges'); page.wait_for_selector('#college-input')
        page.fill('#college-input', 'University of Michigan'); page.click('button:has-text("Add"):not(:has-text("college"))')
        page.wait_for_selector('.detail h3:has-text("University of Michigan")')
        d = page.inner_text('.detail')
        check('standards panel shows next to the chosen college', 'Standards check' in d and 'SAT' in d and 'GPA' in d and 'Course rigor' in d and 'Activities' in d, d[:400])
        check('SAT range bar drawn with your score marker', page.locator('.satbar .range').count() == 1 and page.locator('.satbar .me').count() == 1)
        check('overall verdict and chance are shown', page.locator('.verdict').count() == 1 and 'Estimated chance' in d)
        page.fill('#college-input', 'Massachusetts Institute'); page.press('#college-input', 'Enter')
        page.wait_for_selector('.detail h3:has-text("Massachusetts Institute of Technology")')
        check('Enter key adds a college and focuses it', page.locator('.colrow').count() == 2)
        check('each preferred college shows a standards badge and chance chip', page.locator('.colrow .badge').count() >= 4, page.inner_text('.collist'))
        page.click('.colrow >> nth=0 >> .colmain'); page.wait_for_selector('.detail h3:has-text("University of Michigan")')
        check('clicking a college switches the detail panel', True)
        page.click('summary:has-text("isn\u2019t in the list")')
        page.fill('details input[type=text] >> nth=0', 'Local State College'); page.select_option('details select[aria-label="State"]', 'TX')
        page.locator('details input[type=number]').nth(0).fill('60'); page.locator('details input[type=number]').nth(1).fill('3.3')
        page.locator('details input[type=number]').nth(2).fill('1050'); page.locator('details input[type=number]').nth(3).fill('1250')
        page.click('button:has-text("Add college")'); page.wait_for_selector('.detail h3:has-text("Local State College")')
        check('a custom college can be added and evaluated', 'Estimated chance' in page.inner_text('.detail'))
        page.evaluate('window.scrollTo(0,0)'); page.wait_for_timeout(900); page.screenshot(path=os.path.join(SHOTS, 'colleges.png'))
        page.click('button:has-text("Delete this custom college")'); page.wait_for_timeout(300)
        check('custom college can be deleted', page.locator('.colrow').count() == 2)

        # Matches
        page.click('#tab-matches'); page.wait_for_selector('.catgroup')
        heads = page.eval_on_selector_all('.catgroup h3', 'els => els.map(e => e.textContent.replace(/\\s+/g," ").trim())')
        check('matches grouped into categories', len(heads) >= 3, heads)
        mt = page.inner_text('#panel')
        check('Arizona State is in the list; Harvard is a Reach or Long shot', 'Arizona State University' in mt and ('Harvard University' in mt))
        def group_of(name):
            return page.eval_on_selector_all('.catgroup', "(els, n) => { const g = els.find(e => e.innerText.includes(n)); return g ? g.querySelector('h3').textContent.replace(/\\s+/g,' ').trim() : null }", name)
        check('Harvard is not Likely or Target', group_of('Harvard University').startswith(('Reach', 'Long shot')), group_of('Harvard University'))
        page.fill('input[type=search]', 'texas'); page.wait_for_timeout(200)
        names = page.eval_on_selector_all('.match .mmain strong', 'els => els.map(e => e.textContent)')
        check('search filters the list', names and all('texas' in n.lower() for n in names), names)
        page.fill('input[type=search]', ''); page.select_option('select[aria-label="Type"]', 'Public'); page.wait_for_timeout(200)
        check('type filter works', 'Harvard University' not in page.inner_text('.results'))
        page.select_option('select[aria-label="Type"]', ''); page.check('text=Only where I meet standards'); page.wait_for_timeout(200)
        meets = page.eval_on_selector_all('.match .badge', 'els => els.map(e => e.textContent.trim())')
        check('"only where I meet standards" shows only those', meets and all('Meets standards' in m for m in meets) if meets else True, meets[:3])
        page.uncheck('text=Only where I meet standards')
        before = page.locator('.match button.on').count()
        page.locator('.match button:has-text("Add to my list")').first.click(); page.wait_for_timeout(200)
        check('a match can be added to the preferred list', page.locator('.match button.on').count() == before + 1, (before, page.locator('.match button.on').count()))
        page.evaluate('window.scrollTo(0,0)'); page.wait_for_timeout(900); page.screenshot(path=os.path.join(SHOTS, 'matches.png'))

        # persistence, keyboard, theme, export, erase
        page.reload(); page.wait_for_selector('#tab-matches[aria-selected="true"]')
        page.click('#tab-grades'); page.wait_for_selector('table.grid tbody tr')
        check('data persists after reload', page.locator('table.grid tbody tr').count() == 8)
        page.click('#tab-profile'); page.wait_for_selector('#panel h2:has-text("Profile & GPA")')
        check('GPA persists after reload', page.input_value('input[type=number] >> nth=0') == '3.85', page.input_value('input[type=number] >> nth=0'))
        page.focus('#tab-profile'); page.keyboard.press('ArrowDown'); page.wait_for_selector('#tab-sat[aria-selected="true"]')
        check('arrow keys move between tabs', True)
        page.click('#btn-theme'); page.click('#btn-theme')
        check('theme can be switched to dark', page.evaluate("document.documentElement.dataset.theme") == 'dark')
        page.click('#tab-colleges'); page.wait_for_timeout(1000); page.screenshot(path=os.path.join(SHOTS, 'colleges-dark.png'))
        with page.expect_download() as dl:
            page.click('#btn-export')
        path = dl.value.path()
        import json
        data = json.load(open(path))
        check('export is a JSON profile with all sections', data['v'] == 1 and len(data['courses']) == 8 and len(data['activities']) == 2 and data['student']['state'] == 'TX', list(data))
        page.click('#btn-reset'); page.click('#btn-reset'); page.wait_for_selector('#tab-profile[aria-selected="true"]'); page.wait_for_timeout(300)
        check('erase wipes the profile', page.input_value('input[type=number] >> nth=0') == '' and page.inner_text('#summary').count('\u2014') >= 2)
        page.set_input_files('#import-file', path); page.wait_for_selector('.toast.show')
        page.click('#tab-grades'); page.wait_for_selector('table.grid tbody tr')
        check('import restores the exported profile', page.locator('table.grid tbody tr').count() == 8)
        page.set_input_files('#import-file', {'name': 'bad.json', 'mimeType': 'application/json', 'buffer': b'{"hello": 1}'}); page.wait_for_timeout(300)
        check('importing a wrong file is rejected', 'not a Collegibility profile' in page.inner_text('#toast'))

        check('no network requests were made by the app', not reqs, reqs[:5])
        check('no console or page errors', not errors, errors[:5])
        ctx.close()

    print(f"\n{'ALL E2E CHECKS PASSED' if not failures else str(len(failures)) + ' FAILED: ' + ', '.join(failures)}")
    print('Screenshots:', SHOTS)
    return 1 if failures else 0

if __name__ == '__main__':
    sys.exit(main())
