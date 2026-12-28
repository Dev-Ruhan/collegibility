/*
 * colleges.js — approximate admissions profiles for a starter set of U.S. colleges.
 *
 * IMPORTANT: these are rounded, approximate figures meant to reflect recent admitted classes
 * (roughly the 2023-24 cycle) as published in Common Data Sets / school profiles. They were NOT fetched live,
 * they change every year, and individual numbers may be off. Always check the college's own Common Data Set
 * (Section C) before relying on a number. Students can add or edit colleges inside the app.
 *
 * Fields: accept = overall acceptance rate (0-1); sat25/sat75 = middle-50% total SAT of enrolled students;
 * gpa = typical unweighted GPA of admitted students (colleges rarely publish this precisely);
 * blind = true when the school does not consider SAT/ACT at all (University of California, CSU).
 * Test-optional/required policies change often and are not tracked here: check each school.
 */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CollegeData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // [id, name, state, control, accept, sat25, sat75, gpa, blind]
  const ROWS = [
    ['harvard', 'Harvard University', 'MA', 'Private', 0.036, 1500, 1580, 3.95],
    ['yale', 'Yale University', 'CT', 'Private', 0.045, 1500, 1580, 3.95],
    ['princeton', 'Princeton University', 'NJ', 'Private', 0.046, 1510, 1580, 3.95],
    ['mit', 'Massachusetts Institute of Technology', 'MA', 'Private', 0.045, 1520, 1580, 3.95],
    ['stanford', 'Stanford University', 'CA', 'Private', 0.036, 1500, 1570, 3.95],
    ['columbia', 'Columbia University', 'NY', 'Private', 0.039, 1510, 1560, 3.95],
    ['upenn', 'University of Pennsylvania', 'PA', 'Private', 0.059, 1500, 1560, 3.9],
    ['brown', 'Brown University', 'RI', 'Private', 0.052, 1510, 1560, 3.9],
    ['dartmouth', 'Dartmouth College', 'NH', 'Private', 0.054, 1500, 1560, 3.9],
    ['cornell', 'Cornell University', 'NY', 'Private', 0.075, 1480, 1560, 3.9],
    ['duke', 'Duke University', 'NC', 'Private', 0.051, 1510, 1560, 3.9],
    ['uchicago', 'University of Chicago', 'IL', 'Private', 0.048, 1510, 1560, 3.9],
    ['northwestern', 'Northwestern University', 'IL', 'Private', 0.077, 1510, 1560, 3.9],
    ['jhu', 'Johns Hopkins University', 'MD', 'Private', 0.065, 1530, 1570, 3.9],
    ['caltech', 'California Institute of Technology', 'CA', 'Private', 0.027, 1530, 1580, 3.95],
    ['rice', 'Rice University', 'TX', 'Private', 0.077, 1530, 1570, 3.9],
    ['vanderbilt', 'Vanderbilt University', 'TN', 'Private', 0.056, 1500, 1570, 3.9],
    ['cmu', 'Carnegie Mellon University', 'PA', 'Private', 0.11, 1510, 1560, 3.85],
    ['notredame', 'University of Notre Dame', 'IN', 'Private', 0.12, 1500, 1560, 3.9],
    ['georgetown', 'Georgetown University', 'DC', 'Private', 0.12, 1450, 1550, 3.85],
    ['emory', 'Emory University', 'GA', 'Private', 0.11, 1470, 1550, 3.85],
    ['usc', 'University of Southern California', 'CA', 'Private', 0.10, 1450, 1540, 3.85],
    ['tufts', 'Tufts University', 'MA', 'Private', 0.10, 1500, 1560, 3.9],
    ['bc', 'Boston College', 'MA', 'Private', 0.15, 1400, 1540, 3.9],
    ['bu', 'Boston University', 'MA', 'Private', 0.11, 1390, 1530, 3.8],
    ['nyu', 'New York University', 'NY', 'Private', 0.08, 1470, 1550, 3.7],
    ['northeastern', 'Northeastern University', 'MA', 'Private', 0.07, 1480, 1550, 3.9],
    ['wake', 'Wake Forest University', 'NC', 'Private', 0.21, 1380, 1520, 3.8],
    ['rochester', 'University of Rochester', 'NY', 'Private', 0.39, 1380, 1540, 3.8],
    ['cwru', 'Case Western Reserve University', 'OH', 'Private', 0.27, 1430, 1540, 3.9],
    ['syracuse', 'Syracuse University', 'NY', 'Private', 0.43, 1220, 1400, 3.6],
    ['fordham', 'Fordham University', 'NY', 'Private', 0.54, 1260, 1440, 3.6],
    ['williams', 'Williams College', 'MA', 'Private', 0.08, 1480, 1560, 3.9],
    ['amherst', 'Amherst College', 'MA', 'Private', 0.09, 1500, 1560, 3.9],
    ['swarthmore', 'Swarthmore College', 'PA', 'Private', 0.07, 1490, 1560, 3.9],
    ['pomona', 'Pomona College', 'CA', 'Private', 0.07, 1490, 1560, 3.9],
    ['wellesley', 'Wellesley College', 'MA', 'Private', 0.14, 1470, 1550, 3.9],

    ['berkeley', 'University of California, Berkeley', 'CA', 'Public', 0.11, null, null, 3.9, true],
    ['ucla', 'University of California, Los Angeles', 'CA', 'Public', 0.09, null, null, 3.9, true],
    ['ucsd', 'University of California, San Diego', 'CA', 'Public', 0.24, null, null, 3.85, true],
    ['ucsb', 'University of California, Santa Barbara', 'CA', 'Public', 0.26, null, null, 3.85, true],
    ['uci', 'University of California, Irvine', 'CA', 'Public', 0.21, null, null, 3.85, true],
    ['ucd', 'University of California, Davis', 'CA', 'Public', 0.37, null, null, 3.8, true],
    ['ucsc', 'University of California, Santa Cruz', 'CA', 'Public', 0.47, null, null, 3.7, true],
    ['calpoly', 'Cal Poly San Luis Obispo', 'CA', 'Public', 0.29, null, null, 3.8, true],
    ['sdsu', 'San Diego State University', 'CA', 'Public', 0.35, null, null, 3.7, true],

    ['umich', 'University of Michigan', 'MI', 'Public', 0.18, 1350, 1530, 3.9],
    ['uva', 'University of Virginia', 'VA', 'Public', 0.19, 1370, 1540, 3.9],
    ['unc', 'University of North Carolina at Chapel Hill', 'NC', 'Public', 0.17, 1330, 1520, 3.9],
    ['gatech', 'Georgia Institute of Technology', 'GA', 'Public', 0.17, 1370, 1550, 3.9],
    ['utaustin', 'University of Texas at Austin', 'TX', 'Public', 0.29, 1230, 1500, 3.8],
    ['uf', 'University of Florida', 'FL', 'Public', 0.24, 1330, 1500, 3.9],
    ['uwmadison', 'University of Wisconsin-Madison', 'WI', 'Public', 0.43, 1350, 1500, 3.8],
    ['uiuc', 'University of Illinois Urbana-Champaign', 'IL', 'Public', 0.45, 1310, 1500, 3.8],
    ['purdue', 'Purdue University', 'IN', 'Public', 0.53, 1200, 1440, 3.7],
    ['osu', 'Ohio State University', 'OH', 'Public', 0.53, 1290, 1460, 3.8],
    ['psu', 'Penn State University Park', 'PA', 'Public', 0.55, 1210, 1400, 3.7],
    ['tamu', 'Texas A&M University', 'TX', 'Public', 0.63, 1150, 1380, 3.6],
    ['vt', 'Virginia Tech', 'VA', 'Public', 0.57, 1180, 1390, 3.7],
    ['uw', 'University of Washington', 'WA', 'Public', 0.48, 1290, 1470, 3.8],
    ['umd', 'University of Maryland, College Park', 'MD', 'Public', 0.44, 1330, 1510, 3.9],
    ['rutgers', 'Rutgers University-New Brunswick', 'NJ', 'Public', 0.66, 1240, 1450, 3.6],
    ['asu', 'Arizona State University', 'AZ', 'Public', 0.88, 1120, 1330, 3.5],
    ['arizona', 'University of Arizona', 'AZ', 'Public', 0.85, 1060, 1300, 3.4],
    ['uga', 'University of Georgia', 'GA', 'Public', 0.37, 1290, 1470, 3.9],
    ['clemson', 'Clemson University', 'SC', 'Public', 0.43, 1280, 1450, 3.8],
    ['ncstate', 'North Carolina State University', 'NC', 'Public', 0.47, 1260, 1440, 3.8],
    ['fsu', 'Florida State University', 'FL', 'Public', 0.25, 1270, 1400, 3.8],
    ['ucf', 'University of Central Florida', 'FL', 'Public', 0.41, 1210, 1370, 3.8],
    ['usf', 'University of South Florida', 'FL', 'Public', 0.44, 1190, 1350, 3.8],
    ['utd', 'University of Texas at Dallas', 'TX', 'Public', 0.80, 1220, 1440, 3.6],
    ['pitt', 'University of Pittsburgh', 'PA', 'Public', 0.49, 1270, 1450, 3.8],
    ['msu', 'Michigan State University', 'MI', 'Public', 0.88, 1130, 1340, 3.5],
    ['iub', 'Indiana University Bloomington', 'IN', 'Public', 0.82, 1140, 1370, 3.6],
    ['txtech', 'Texas Tech University', 'TX', 'Public', 0.68, 1100, 1280, 3.5],
    ['sc', 'University of South Carolina', 'SC', 'Public', 0.65, 1190, 1370, 3.7],
    ['alabama', 'University of Alabama', 'AL', 'Public', 0.79, 1080, 1300, 3.6],
    ['utk', 'University of Tennessee, Knoxville', 'TN', 'Public', 0.70, 1170, 1360, 3.7],
    ['uconn', 'University of Connecticut', 'CT', 'Public', 0.55, 1260, 1450, 3.7],
    ['umass', 'University of Massachusetts Amherst', 'MA', 'Public', 0.58, 1260, 1450, 3.7]
  ];

  const COLLEGES = ROWS.map(([id, name, state, control, accept, sat25, sat75, gpa, blind]) => ({
    id, name, state, control, accept, sat25, sat75, gpa, blind: Boolean(blind), custom: false
  }));

  const US_STATES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC', 'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];

  return { COLLEGES, US_STATES };
});
