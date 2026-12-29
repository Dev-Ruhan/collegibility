/*
 * scholarships.js — what each college in colleges.js offers first-year students, in short.
 *
 * Compiled in December 2026 from published information (college pages where available, otherwise current guides).
 * Awards, amounts and deadlines change every year, so the app always sends students to the college's own site to
 * confirm. A college without a reliable current source is marked "unchecked" instead of being guessed at.
 *
 * type: need      = aid is based on financial need; no merit scholarships
 *       few       = mostly need-based; merit scholarships are rare
 *       merit     = offers merit scholarships
 *       unchecked = not verified yet
 * awards: [name, what it is, who]   who: '' everyone, 'in' = residents of the college's state, 'out' = everyone else
 * url: the college's own page. Without one, the app opens a web search limited to `site`.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Scholarships = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CHECKED = 'December 2026';
  const AUTO = 'No separate application.';
  const regents = [['Regents Scholarship', 'The top award for new students, based on achievement.', '']];
  const c = (type, site, awards, note, url) => ({ type, site, awards: awards || [], note: note || '', url: url || '' });
  const need = (site) => c('need', site);

  const DATA = {
    harvard: need('harvard.edu'), yale: need('yale.edu'), princeton: need('princeton.edu'), mit: need('mit.edu'), stanford: need('stanford.edu'),
    columbia: need('columbia.edu'), upenn: need('upenn.edu'), brown: need('brown.edu'), dartmouth: need('dartmouth.edu'), cornell: need('cornell.edu'),
    caltech: need('caltech.edu'), georgetown: need('georgetown.edu'), williams: need('williams.edu'), amherst: need('amherst.edu'),
    swarthmore: need('swarthmore.edu'), pomona: need('pomona.edu'), wellesley: need('wellesley.edu'),
    northwestern: c('few', 'northwestern.edu'),
    tufts: c('few', 'tufts.edu', [], 'Merit aid comes mainly through National Merit and ROTC.'),
    cmu: c('few', 'cmu.edu', [], 'Some awards for drama and music students.'),
    nyu: c('few', 'nyu.edu'),

    duke: c('merit', 'duke.edu', [['Robertson Scholars Leadership Program', 'Full ride shared with UNC. Separate application, usually due in the fall.', ''], ['Duke merit scholarships', 'Cover tuition, fees, housing and meals. Most need no separate application.', '']]),
    uchicago: c('merit', 'uchicago.edu', [['Merit scholarships', 'Partial awards. ' + AUTO, '']]),
    jhu: c('merit', 'jhu.edu', [['Hodson Trust Scholarship', 'Goes to roughly 20 new students a year.', '']]),
    rice: c('merit', 'rice.edu', [['Merit scholarships', 'Every applicant is reviewed. ' + AUTO, '']]),
    vanderbilt: c('merit', 'vanderbilt.edu', [['Cornelius Vanderbilt Scholarship', 'Full tuition. Separate application, recently due December 1.', ''], ['Ingram Scholars Program', 'Full tuition and more for students committed to service. Separate application, recently due December 1.', '']], 'The Chancellor\u2019s Scholarship was retired for students applying for fall 2027.'),
    notredame: c('few', 'nd.edu', [], 'Older lists mention the Hesburgh-Yusko Scholars Program, which is ending.'),
    emory: c('merit', 'emory.edu', [['Emory Scholar Programs (includes Woodruff Scholars)', 'Partial to full awards. Opt in on the admission application, recently due November 15.', '']]),
    usc: c('merit', 'usc.edu', [['Trustee Scholarship', 'Full tuition. ' + AUTO + ' Early deadline, recently November 1.', ''], ['Presidential Scholarship', 'Half tuition. ' + AUTO + ' Early deadline, recently November 1.', '']]),
    bc: c('merit', 'bc.edu', [['Gabelli Presidential Scholars Program', 'Full tuition and summer programs for about 18 students. Apply by November 1.', '']]),
    bu: c('merit', 'bu.edu', [['Presidential Scholarship', 'Half tuition. Apply for admission by the early December deadline.', '']], 'Older lists mention the Trustee Scholarship, which BU no longer shows for first-year students.'),
    northeastern: c('merit', 'northeastern.edu', [['Merit scholarships', AUTO + ' Apply by the regular deadline.', '']]),
    wake: c('merit', 'wfu.edu', [['Nancy Susan Reynolds Scholarship', 'Full ride for up to five students a year.', ''], ['Stamps Scholarship', 'Full ride plus money for projects and study abroad.', ''], ['Carswell and Gordon Scholarships', 'Competitive awards. Early deadline, recently November 15.', '']]),
    rochester: c('merit', 'rochester.edu', [['Merit scholarships', 'Most admitted students get one, from small awards up to full tuition.', '']]),
    cwru: c('merit', 'case.edu', [['University Scholarship and other automatic awards', 'Nearly every student without financial need gets merit aid. ' + AUTO, ''], ['Competition awards', 'Extra scholarships with their own applications.', '']]),
    syracuse: c('merit', 'syracuse.edu', [['Merit scholarships', 'More than half of students without financial need get one.', '']]),
    fordham: c('merit', 'fordham.edu', [['Dean\u2019s Scholarship', 'A large partial-tuition award.', ''], ['Presidential Scholarship', 'For students near the very top of their class.', '']]),

    berkeley: c('merit', 'berkeley.edu', [['Regents\u2019 and Chancellor\u2019s Scholarship', 'Berkeley\u2019s top award for new students.', '']], '', 'https://financialaid.berkeley.edu/regents-and-chancellors-scholarship'),
    ucla: c('merit', 'ucla.edu', regents), ucsd: c('merit', 'ucsd.edu', regents), ucsb: c('merit', 'ucsb.edu', regents), uci: c('merit', 'uci.edu', regents), ucsc: c('merit', 'ucsc.edu', regents),
    ucd: c('merit', 'ucdavis.edu', regents, 'Davis has asked for a separate Regents application in the past, so check early.'),
    calpoly: c('few', 'calpoly.edu', [['Cal Poly Scholars', 'Support for incoming students, mainly based on need.', '']], 'Other awards come from individual colleges and departments.'),
    sdsu: c('merit', 'sdsu.edu', [['Presidential Scholars and Merit Scholars', 'Invitations go out between December and March.', ''], ['Weber Honors College scholarships', 'For students admitted to the honors college.', '']]),

    umich: c('merit', 'umich.edu', [['Regents Merit Scholarship', 'A small one-time award for Michigan high school graduates.', 'in'], ['Jean Fairfax Scholarship', 'Decided during admission.', '']], 'Michigan has no automatic merit scholarships. Need-based aid requires both the FAFSA and the CSS Profile.', 'https://finaid.umich.edu/major-financial-aid-programs'),
    uva: c('merit', 'virginia.edu', [['Jefferson Scholarship', 'Full ride for four years from the Jefferson Scholars Foundation. Ask your counselor in early fall about nomination.', '']], 'Few other merit scholarships are offered.'),
    unc: c('merit', 'unc.edu', [['Morehead-Cain Scholarship', 'Full ride with summer programs. Starts very early: recently due October 1.', ''], ['Robertson Scholars Leadership Program', 'Full ride shared with Duke. Separate application, usually due in the fall.', '']]),
    gatech: c('merit', 'gatech.edu', [['Stamps President\u2019s Scholarship', 'Full ride for about 50 students a year. ' + AUTO, ''], ['Gold Scholarship', 'Tuition, fees and books for Georgia residents, or an out-of-state tuition waiver. ' + AUTO, '']]),
    utaustin: c('merit', 'utexas.edu', [['Forty Acres Scholars Program', 'Full ride. Separate application.', '']]),
    uf: c('merit', 'ufl.edu', [['Presidential, Presidential Gold and Presidential Platinum Scholarships', 'Recently $5,000, $8,000 and $10,000 a year. ' + AUTO + ' UF calls its merit awards very limited.', 'in'], ['Out-of-state tuition awards', 'Lower the extra tuition that nonresidents pay.', 'out']], '', 'https://admissions.ufl.edu/cost-and-aid/scholarships'),
    uwmadison: c('unchecked', 'wisc.edu'),
    uiuc: c('merit', 'illinois.edu', [['Stamps Scholarship', 'Separate application.', ''], ['President\u2019s Award Program', 'For high-achieving Illinois residents.', 'in'], ['Illinois Achievement Scholarship', 'For nonresidents with financial need.', 'out']]),
    purdue: c('merit', 'purdue.edu', [['Trustees Scholarship', 'Recently $10,000 a year for Indiana residents and $16,000 for others. ' + AUTO + ' Firm November 1 deadline.', ''], ['Presidential Scholarship', 'Recently $4,000 a year for Indiana residents and $10,000 for others. ' + AUTO + ' Firm November 1 deadline.', '']]),
    osu: c('merit', 'osu.edu', [['Stamps Eminence Scholarship', 'Full ride. Separate application, recently due in early November.', ''], ['Maximus, Provost and Trustees Scholarships', 'Smaller yearly awards. Apply by November 1.', ''], ['National Buckeye Scholarship', 'Lowers out-of-state tuition. Apply by November 1.', 'out']], '', 'https://undergrad.osu.edu/cost-and-aid/merit-based-scholarships'),
    psu: c('merit', 'psu.edu', [['Schreyer Academic Excellence Scholarship', 'Recently $5,300 a year for everyone who enters Schreyer Honors College as a first-year student. Schreyer has its own application.', '']], 'Individual Penn State colleges, such as Engineering, have more.', 'https://www.shc.psu.edu/life/financial-support/'),
    tamu: c('merit', 'tamu.edu', [['President\u2019s Endowed, Lechner and McFadden Scholarships', 'Chosen by a full review, not by a fixed score.', ''], ['National Merit package', 'For National Merit students.', '']]),
    vt: c('merit', 'vt.edu', [['University, college and Honors scholarships', 'Many use one General Scholarship Application, recently due in January.', ''], ['Stamps Scholarship', 'A top award.', '']]),
    uw: c('unchecked', 'washington.edu'),
    umd: c('merit', 'umd.edu', [['Banneker/Key Scholarship', 'Up to a full ride for students invited to the Honors College. ' + AUTO + ' Apply by November 1.', ''], ['President\u2019s and Dean\u2019s Scholarships', 'Smaller awards. ' + AUTO + ' Apply by November 1.', '']]),
    rutgers: c('merit', 'rutgers.edu', [['Presidential Scholarship', 'For a small number of top students. Early deadline, recently December 1.', '']]),
    asu: c('merit', 'asu.edu', [['New American University Scholarship', 'Recently $1,000 to $9,000 a year for Arizona residents and $10,000 to $17,500 for others, based on grades. ' + AUTO, '']], '', 'https://tuition.asu.edu/new-american-university/first-year'),
    arizona: c('merit', 'arizona.edu', [['Arizona Tuition Award (Excellence and Distinction)', 'Based on grades. ' + AUTO, 'out'], ['Wildcat Tuition Award', 'For Arizona residents.', 'in']]),
    uga: c('merit', 'uga.edu', [['Foundation Fellowship', 'Full ride with travel. Separate application, due November 1.', ''], ['Academic scholarships', 'Thousands awarded during admission.', '']], '', 'https://osfa.uga.edu/types-of-aid/undergraduate/scholarships/academic-scholarships-2/'),
    clemson: c('merit', 'clemson.edu', [['First-year scholarships', 'From small awards to a full ride. ' + AUTO, '']]),
    ncstate: c('merit', 'ncsu.edu', [['Park Scholarship', 'Full ride with enrichment. Separate application, recently due November 1.', ''], ['University Merit Awards', AUTO, '']]),
    fsu: c('merit', 'fsu.edu', [['Vires Scholarship', 'Recently $16,000 over four years. ' + AUTO, 'in'], ['Presidential Scholars Program', 'Recently $42,000 over four years, plus an out-of-state waiver for nonresidents. Apply through the Honors Program.', ''], ['Stamps Scholars', 'Full ride for five students a year, chosen from Presidential Scholars.', '']], '', 'https://admissions.fsu.edu/first-year/scholarships'),
    ucf: c('merit', 'ucf.edu', [['Pegasus and Provost Scholarships', 'Recently $6,000 to $30,000 over four years for Florida residents and up to $50,400 for others. Finish your application, with test scores, by the Early Action deadlines (October 15 and November 15).', '']], '', 'https://www.ucf.edu/admissions/undergraduate/tuition-aid/'),
    usf: c('merit', 'usf.edu', [['USF Presidential Award', 'Recently up to about $4,000 a year.', 'in'], ['USF Scholars Gold Award', 'Recently up to about $2,000 a year.', 'in'], ['Green and Gold waiver awards', 'Recently $5,000 to $11,000 a year off out-of-state tuition. ' + AUTO, 'out']], 'Apply for admission by January 15.'),
    utd: c('merit', 'utdallas.edu', [['Academic Excellence Scholarship', 'Can reach full tuition. ' + AUTO + ' Nonresidents who win it pay in-state tuition.', ''], ['National Merit scholarships', 'UT Dallas is a major National Merit sponsor.', '']]),
    pitt: c('unchecked', 'pitt.edu'),
    msu: c('merit', 'msu.edu', [['Alumni Distinguished Scholarship', 'A top award chosen through a competition. Apply by November 1.', ''], ['Distinguished First-Year Scholarship', 'Apply by November 1.', '']]),
    iub: c('merit', 'iu.edu', [['Wells Scholars Program', 'Full ride. By nomination, recently due November 1.', ''], ['Indiana Excellence Scholarship', 'Apply for admission by November 1. ' + AUTO, 'in'], ['National Excellence Scholarship', 'Apply for admission by November 1. ' + AUTO, 'out']], '', 'https://scholarships.indiana.edu/future-scholars/iu-academic-scholarships.html'),
    txtech: c('merit', 'ttu.edu', [['Presidential Merit Scholarship', 'Recently up to $9,000 a year, set by grades and test scores. ' + AUTO, '']]),
    sc: c('merit', 'sc.edu', [['Top Scholars (Stamps, McNair, Horseshoe)', 'The largest awards. Recently due November 15.', ''], ['General merit scholarships', 'Apply by December 1. ' + AUTO, '']]),
    alabama: c('merit', 'ua.edu', [['Automatic merit scholarships', 'Set by a published chart of GPA and test scores. Recently about $6,000 to $28,000 a year for nonresidents. ' + AUTO, ''], ['Presidential Elite', 'For a perfect SAT or ACT with a 4.0 GPA. Covers tuition, first-year housing and more.', '']], 'Application and official scores were recently due in early December.'),
    utk: c('merit', 'utk.edu', [['Volunteer Scholarship', 'Set by grades and test scores. Recently $3,000 to $18,000 a year for nonresidents. ' + AUTO, ''], ['Haslam Leadership Scholars', 'Tuition, housing and study abroad for a small group.', '']]),
    uconn: c('merit', 'uconn.edu', [['Stamps Scholarship', 'A top award. Extra application, recently due in early November.', '']]),
    umass: c('merit', 'umass.edu', [['Chancellor\u2019s Award', 'Recently $10,000 to $18,000 a year for nonresidents. ' + AUTO, 'out'], ['Dean\u2019s and Flagship awards', 'Decided with admission. ' + AUTO, '']], '', 'https://www.umass.edu/admissions/scholarships')
  };

  // Programs run by a state for its own residents who stay in the state.
  const STATE = {
    FL: { name: 'Florida Bright Futures', search: 'Florida Bright Futures official requirements',
      text: 'Pays 100% of tuition (Florida Academic Scholars) or 75% (Medallion Scholars) at Florida public universities.',
      tiers: [['Florida Academic Scholars', { 2027: 1330, 2028: 1350 }, '3.50 GPA and 100 service or paid work hours'], ['Florida Medallion Scholars', { 2027: 1190, 2028: 1200 }, '3.00 GPA and 75 service hours or 100 paid work hours']],
      note: 'The GPA is weighted and worked out by the state, so it can differ from yours. The ACT and CLT count too.' },
    SC: { name: 'South Carolina LIFE Scholarship', search: 'South Carolina LIFE scholarship official requirements',
      text: 'Up to $5,000 a year for residents who meet two of three: 3.0 GPA, 1100 SAT, top 30% of the class.', tiers: [], note: '' }
  };

  const search = (q) => 'https://www.google.com/search?q=' + encodeURIComponent(q);
  const get = (college) => DATA[college.id] || { type: 'unchecked', site: '', awards: [], note: '', url: '' };
  /** The college's own page when known, otherwise a search of its site (or of the web for a college the student added). */
  function link(college) {
    const d = get(college);
    if (d.url) return { url: d.url, label: 'Open official page', direct: true };
    if (d.site) return { url: search('first-year scholarships site:' + d.site), label: 'Search ' + d.site, direct: false };
    return { url: search(college.name + ' first-year scholarships'), label: 'Search the web', direct: false };
  }
  /** 'yes', 'no', or 'unknown' when the student or college has no state set. */
  function applies(who, home, collegeState) {
    if (!who) return 'yes';
    if (!home || !collegeState) return 'unknown';
    return (who === 'in') === (home === collegeState) ? 'yes' : 'no';
  }

  return { CHECKED, DATA, STATE, get, link, search, applies };
});
