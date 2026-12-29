"""Generates sample report-card PDFs (fictional student) for tests/fixtures using ReportLab and Chromium.
Run: python scripts/make-fixtures.py   (needs: pip install reportlab playwright && playwright install chromium)"""
import os
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

OUT = os.path.join(os.path.dirname(__file__), '..', 'tests', 'fixtures')
os.makedirs(OUT, exist_ok=True)

ROWS = [  # course, teacher, S1, S2, Final
    ('AP Calculus AB', 'Nguyen, T.', 'A', 'A-', '94'),
    ('AP U.S. History', 'Brooks, L.', 'B+', 'A-', '91'),
    ('English 11 Honors', 'Patel, S.', 'A', 'A', 'A'),
    ('Chemistry Honors', 'Romano, D.', 'B', 'B+', 'B+'),
    ('Spanish III', 'Garcia, M.', 'A-', 'A', 'A'),
    ('AP Computer Science Principles', 'Kim, J.', 'A', 'A', 'A'),
    ('Physical Education', 'Walker, R.', 'A', 'A', 'A'),
]

# 1) ReportLab (simple Helvetica fonts, WinAnsi)
c = canvas.Canvas(os.path.join(OUT, 'report-reportlab.pdf'), pagesize=letter)
c.setFont('Helvetica-Bold', 16); c.drawString(72, 740, 'Westview High School  -  Report Card')
c.setFont('Helvetica', 10)
c.drawString(72, 718, 'Student: Jordan Lee      Student ID: 123456      Grade Level: 11      School Year: 2025-2026')
y = 680
c.setFont('Helvetica-Bold', 10)
for x, t in ((72, 'Course'), (270, 'Teacher'), (370, 'S1'), (410, 'S2'), (460, 'Final')): c.drawString(x, y, t)
c.setFont('Helvetica', 10)
for course, teacher, s1, s2, fin in ROWS:
    y -= 20
    for x, t in ((72, course), (270, teacher), (370, s1), (410, s2), (460, fin)): c.drawString(x, y, t)
y -= 36
c.drawString(72, y, 'Cumulative GPA (unweighted): 3.82     Total Credits: 7.0     Days Absent: 2')
c.save()

# 2) Chromium print-to-PDF (Skia: Type0/Identity-H fonts with ToUnicode maps, compressed streams)
html = """<html><body style="font-family:Arial,Helvetica,sans-serif;margin:48px">
<h2>Westview High School &mdash; Report Card</h2>
<p>Student: Jordan Lee &nbsp;&nbsp; Student ID: 123456 &nbsp;&nbsp; Grade Level: 11</p>
<table style="border-collapse:collapse;width:100%;font-size:13px" border="1" cellpadding="6">
<tr><th>Per</th><th align="left">Course</th><th align="left">Teacher</th><th>S1</th><th>S2</th><th>Final</th></tr>
""" + ''.join(f"<tr><td align='center'>{i+1}</td><td>{r[0]}</td><td>{r[1]}</td><td align='center'>{r[2]}</td><td align='center'>{r[3]}</td><td align='center'>{r[4]}</td></tr>" for i, r in enumerate(ROWS)) + """
</table><p>Cumulative GPA (unweighted): 3.82 &nbsp; Total Credits: 7.0</p></body></html>"""
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.set_content(html)
    pg.pdf(path=os.path.join(OUT, 'report-chromium.pdf'), format='Letter'); b.close()

# 3) Image-only PDF (no text) to test the scanned-PDF message
from reportlab.lib.utils import ImageReader
from PIL import Image
img = Image.new('RGB', (200, 100), 'white')
c = canvas.Canvas(os.path.join(OUT, 'scanned-like.pdf'), pagesize=letter)
c.drawImage(ImageReader(img), 72, 600, 300, 150); c.save()
print('fixtures written:', os.listdir(OUT))

# 4) A transcript with several school years and the student's current grade at the top
YEARS = [('Grade 9', '2023-2024', [('English 9', 'A'), ('Biology', 'B+'), ('Geometry', 'A-'), ('Band', 'A')]),
         ('Grade 10', '2024-2025', [('English 10', 'A-'), ('Chemistry Honors', 'B+'), ('Algebra II', 'B'), ('Band', 'A')]),
         ('Grade 11', '2025-2026', [('AP English Language', 'A'), ('AP Biology', 'A-'), ('Precalculus', 'B+')])]
html = '<html><body style="font-family:Arial;margin:48px"><h2>Westview High School Transcript</h2><p>Student: Jordan Lee &nbsp;&nbsp; Student ID: 123456 &nbsp;&nbsp; Current Grade: 11</p>' + ''.join(
    f'<h4>{g} &nbsp;&nbsp; {y}</h4><table style="width:100%;font-size:13px" border="1" cellpadding="5"><tr><th align="left">Course</th><th>Final</th><th>Credit</th></tr>' + ''.join(f'<tr><td>{n}</td><td align="center">{m}</td><td align="center">1.0</td></tr>' for n, m in rows) + '</table>' for g, y, rows in YEARS) + '<p>Cumulative GPA: 3.61</p></body></html>'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(); pg.set_content(html)
    pg.pdf(path=os.path.join(OUT, 'transcript-years.pdf'), format='Letter'); b.close()

# 5) Made-up SAT score reports in two layouts (the wording and numbers around the scores imitate a typical report)
box = lambda t, s, rng, avg, lo: f'<div style="flex:1;border:1px solid #999;padding:14px"><b>{t}</b><div style="font-size:34px">{s}</div><div>{lo}</div><div>Score Range: {rng}</div><div>Average Score (All Testers): {avg}</div></div>'
T, R, M = ('Your Total Score', 1400, '1360&ndash;1440', 1030, '400&ndash;1600'), ('Reading and Writing', 690, '660&ndash;720', 520, '200&ndash;800'), ('Math', 710, '680&ndash;740', 510, '200&ndash;800')
head = '<h2>SAT Score Report</h2><p>Name: Jordan Lee &nbsp; Grade: 11 &nbsp; Test date: October 4, 2025 &nbsp; Report created December 1, 2025</p>'
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page()
    for name, style in (('sat-report.pdf', 'display:block'), ('sat-report-columns.pdf', 'display:flex;gap:10px')):
        pg.set_content(f'<html><body style="font-family:Arial;margin:48px">{head}{box(*T)}<h3>Section Scores</h3><div style="{style}">{box(*R)}{box(*M)}</div><h3>Knowledge and Skills</h3><p>Craft and Structure, 28% of section, 13-15 questions</p></body></html>')
        pg.pdf(path=os.path.join(OUT, name), format='Letter')
    b.close()
