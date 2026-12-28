// Where every Common Data Set answer goes on the page. The official file asks 1,089 questions, coded
// like 'C.125' (section C, question 1, item 25). This plan puts each one in exactly one place, under its
// official question number and a short plain name. tests/cds.test.cjs checks that none is missing or used twice.
//
// A cell names the answer it shows:
//   'C.125'            one answer
//   'C.116|X.applied'  the first of these that the college gave
//   'C.1402+C.1403'    answers read together: month + day, number + unit, "Other" + what it is
//   'C.126/C.125'      a share: the first divided by the second
//   'C.914~C.916'      a range: from the first to the second

export type Cell = string | null;
export type Row = {label: string; cells: Cell[]; total?: boolean; heading?: string};
export type Block = {
  id: string; // official question number
  title: string;
  kind: 'table' | 'list' | 'checks' | 'factors' | 'bars';
  columns?: string[];
  rows: Row[];
  largestFirst?: boolean; // rows have no order of their own, so the biggest share comes first
};
export type Group = {id: string; title: string; blocks: Block[]};

// 'B.401' + 3 → 'B.404'. Keeps the leading zeros of codes such as 'C.8G01'.
export function step(code: string, by: number): string {
  const match = /^(.*?)(\d+)$/.exec(code);
  if (!match) return code;
  return match[1] + String(Number(match[2]) + by).padStart(match[2].length, '0');
}

const row = (label: string, ...cells: Cell[]): Row => ({label, cells});
const total = (label: string, ...cells: Cell[]): Row => ({label, cells, total: true});
const under = (heading: string, item: Row): Row => ({...item, heading});
// One row per label. Column n starts at starts[n] and moves one item down with every row.
const grid = (labels: string[], ...starts: string[]): Row[] => labels.map((label, i) => ({label, cells: starts.map(start => step(start, i))}));
const lastIsTotal = (rows: Row[]): Row[] => rows.map((item, i) => (i === rows.length - 1 ? {...item, total: true} : item));

const RACES = [
  'International (nonresident)', 'Hispanic or Latino', 'Black or African American', 'White', 'American Indian or Alaska Native', 'Asian',
  'Native Hawaiian or Pacific Islander', 'Two or more races', 'Race unknown', 'All students',
];
const GRADUATION = [
  'Started', 'Left out of the count (death, military or mission service)', 'Students counted', 'Finished in four years or less',
  'Finished in the fifth year', 'Finished in the sixth year', 'Finished within six years', 'Six-year graduation rate',
];
// Rows are lines A–H of the official table; columns are the four student groups.
const graduation = (start: string): Row[] => GRADUATION.map((label, i) => ({
  label, cells: [0, 1, 2, 3].map(column => step(start, i * 4 + column)), total: i === GRADUATION.length - 1,
}));
const ACT_BANDS = ['30–36', '24–29', '18–23', '12–17', '6–11', 'Below 6', 'Total'];
const GPA_BANDS = ['4.0', '3.75–3.99', '3.50–3.74', '3.25–3.49', '3.00–3.24', '2.50–2.99', '2.00–2.49', '1.00–1.99', 'Below 1.0', 'Total'];
const SUBJECTS = [
  'All academic subjects', 'English', 'Mathematics', 'Science', 'Science with a lab', 'Foreign language', 'Social studies', 'History',
  'Academic electives', 'Computer science', 'Visual or performing arts', 'Other',
];
const FACTORS = [
  'Difficulty of school courses', 'Class rank', 'Grades (GPA)', 'Test scores', 'Application essay', 'Recommendations', 'Interview',
  'Extracurricular activities', 'Talent or ability', 'Character', 'First in the family to attend college', 'Alumni relatives',
  'Where you live', 'State residency', 'Religious affiliation', 'Volunteer work', 'Work experience', 'Interest shown in the college',
];
const AID_LINES = [
  'All students seeking a degree', 'Applied for need-based aid', 'Were found to have need', 'Got any aid', 'Got a need-based grant',
  'Got need-based loans or work', 'Got a grant not based on need', 'Had their full need met', 'Average share of need met',
  'Average aid package', 'Average need-based grant', 'Average need-based loans and work', 'Average need-based loan',
];
const MERIT_LINES = [
  'No need, but got a merit grant', 'Average merit grant', 'Got an athletic scholarship', 'Average athletic scholarship',
];
const FACULTY = [
  'All teachers', 'From minority groups', 'Women', 'Men', 'International (nonresident)', 'With a doctorate or other highest degree',
  'Highest degree is a master’s', 'Highest degree is a bachelor’s', 'Highest degree unknown', 'Teach only graduate students',
];
const FIELDS = [
  'Agriculture', 'Natural resources and conservation', 'Architecture', 'Area, ethnic and gender studies', 'Communication and journalism',
  'Communication technologies', 'Computer and information sciences', 'Personal and culinary services', 'Education', 'Engineering',
  'Engineering technologies', 'Foreign languages and linguistics', 'Family and consumer sciences', 'Law and legal studies', 'English',
  'Liberal arts and general studies', 'Library science', 'Biology and life sciences', 'Mathematics and statistics', 'Military science',
  'Interdisciplinary studies', 'Parks and recreation', 'Philosophy and religious studies', 'Theology', 'Physical sciences',
  'Science technologies', 'Psychology', 'Security and law enforcement', 'Public administration and social services', 'Social sciences',
  'Construction trades', 'Mechanic and repair technologies', 'Precision production', 'Transportation', 'Visual and performing arts',
  'Health professions', 'Business and marketing', 'History', 'Other', 'Total',
];

export const CDS_GROUPS: Group[] = [
  {
    id: 'admission',
    title: 'Admission',
    blocks: [
      {
        id: 'C1', title: 'First-year applicants', kind: 'table', columns: ['Applied', 'Admitted', 'Enrolled', 'Admit rate'],
        rows: [
          under('Where they live', row('International', 'C.125', 'C.126', 'C.127', 'C.126/C.125')),
          row('In the college’s state', 'C.119', 'C.120', 'C.121', 'C.120/C.119'),
          row('Other US states', 'C.122', 'C.123', 'C.124', 'C.123/C.122'),
          row('Home not known', 'C.128', 'C.129', 'C.130', 'C.129/C.128'),
          under('Sex', row('Women', 'C.102', 'C.105', 'C.108', 'C.105/C.102')),
          row('Men', 'C.101', 'C.104', 'C.107', 'C.104/C.101'),
          row('Sex not known', 'C.103', 'C.106', 'C.109', 'C.106/C.103'),
          total('All first-year applicants', 'C.116|X.applied', 'C.117|X.admitted', 'C.118|X.enrolled', 'X.admit_rate'),
        ],
      },
      {
        id: 'C1', title: 'First-years who enrolled', kind: 'table', columns: ['Full-time', 'Part-time'],
        rows: [row('Women', 'C.112', 'C.113'), row('Men', 'C.110', 'C.111'), row('Sex not known', 'C.114', 'C.115')],
      },
      {
        id: 'C2', title: 'Waiting list', kind: 'list',
        rows: [
          row('Has a waiting list', 'C.201'), row('Offered a place on it', 'C.202'), row('Accepted a place on it', 'C.203'),
          row('Admitted from it', 'C.204'), row('Share admitted from it', 'X.waitlist_rate'), row('The list is ranked', 'C.205'),
          row('Students are told their rank', 'C.206'), row('School counselors are told the rank', 'C.207'),
        ],
      },
      {
        id: 'C3–C4', title: 'School background', kind: 'list',
        rows: [row('High school diploma', 'C.301'), row('College-preparatory program', 'C.401')],
      },
      {
        id: 'C5', title: 'Years of each subject in high school', kind: 'table', columns: ['Required', 'Recommended'],
        rows: grid(SUBJECTS, 'C.501', 'C.513'),
      },
      {
        id: 'C6', title: 'Open admission', kind: 'list',
        rows: [row('Admits all students who finished school', 'C.601'), row('Admits most students, but', 'C.602'), row('The college adds', 'C.603+C.604')],
      },
      {
        id: 'C7', title: 'What matters in the decision', kind: 'factors',
        rows: [...grid(FACTORS, 'C.701'), row('The college adds', 'C.719')],
      },
      {
        id: 'C13', title: 'Application fee', kind: 'list',
        rows: [
          row('Charges a fee', 'C.1301'), row('Fee', 'C.1302'), row('Can be waived for financial need', 'C.1303'),
          row('Fee when applying online', 'C.1304'), row('Online fee can be waived for need', 'C.1305'),
        ],
      },
      {
        id: 'C14–C16', title: 'Regular deadlines', kind: 'list',
        rows: [
          row('Has a closing date', 'C.1401'), row('Closing date for fall', 'C.1402+C.1403'), row('Priority date', 'C.1404+C.1405'),
          row('Also admits for terms other than fall', 'C.1501'), row('Decisions sent as they are made', 'C.1601'),
          row('Rolling decisions start', 'C.1602+C.1603'), row('Decisions sent by a set date', 'C.1604'), row('Decisions sent by', 'C.1605+C.1606'),
          row('Another plan for decisions', 'C.1607+C.1608'),
        ],
      },
      {
        id: 'C17', title: 'Your answer and housing deposit', kind: 'list',
        rows: [
          row('Has a reply date', 'C.1701'), row('Reply by', 'C.1702+C.1703'), row('No set reply date', 'C.1704'),
          row('Reply by May 1, or within this many weeks', 'C.1705'), row('Weeks to reply if notified later', 'C.1706'),
          row('Another reply rule', 'C.1707+C.1708'), row('Housing deposit due', 'C.1709+C.1710'), row('Housing deposit', 'C.1711'),
          row('Deposit returned if you do not enroll', 'C.1712'),
        ],
      },
      {
        id: 'C18–C19', title: 'Gap year and early entry', kind: 'list',
        rows: [
          row('Admitted students can start later', 'C.1801'), row('Longest delay', 'C.1802'),
          row('Can enroll full-time before finishing high school', 'C.1901'),
        ],
      },
      {
        id: 'C21', title: 'Early decision (binding)', kind: 'list',
        rows: [
          row('Offers early decision', 'C.2101'), row('First closing date', 'C.2102+C.2103'), row('First decision date', 'C.2104+C.2105'),
          row('Second closing date', 'C.2106+C.2107'), row('Second decision date', 'C.2108+C.2109'), row('Applied early decision', 'C.2110'),
          row('Admitted early decision', 'C.2111'), row('Early decision admit rate', 'X.ed_admit_rate'), row('The college adds', 'C.2112'),
        ],
      },
      {
        id: 'C22', title: 'Early action (not binding)', kind: 'list',
        rows: [
          row('Offers early action', 'C.2201'), row('Closing date', 'C.2202+C.2203'), row('Decision date', 'C.2204+C.2205'),
          row('Restricts other early applications', 'C.2206'),
        ],
      },
    ],
  },
  {
    id: 'tests',
    title: 'Tests and grades',
    blocks: [
      {
        id: 'C8', title: 'SAT and ACT policy', kind: 'list',
        rows: [
          row('Uses SAT or ACT scores in admission', 'C.801'), row('SAT or ACT', 'C.802'), row('ACT only', 'C.803'), row('SAT only', 'C.804'),
          row('Scores also used for academic advising', 'C.8D'), row('Scores must arrive by', 'C.8E01+C.8E02'), row('The college adds', 'C.8F'),
        ],
      },
      {
        id: 'C8', title: 'Tests used for class placement', kind: 'checks',
        rows: [...grid(['SAT', 'ACT', 'AP', 'CLEP', 'The college’s own exam'], 'C.8G01'), row('State exam', 'C.8G06+C.8G07')],
      },
      {
        id: 'C9', title: 'First-years who sent scores', kind: 'table', columns: ['Share', 'Students'],
        rows: [row('SAT', 'C.901', 'C.903'), row('ACT', 'C.902', 'C.904')],
      },
      {
        id: 'C9', title: 'Scores of first-years', kind: 'table', columns: ['25th percentile', 'Middle', '75th percentile'],
        rows: [
          ['SAT total', 'C.905'], ['SAT reading and writing', 'C.908'], ['SAT math', 'C.911'], ['ACT total', 'C.914'], ['ACT math', 'C.917'],
          ['ACT English', 'C.920'], ['ACT writing', 'C.923'], ['ACT science', 'C.926'], ['ACT reading', 'C.929'],
        ].map(([label, start]) => row(label, start, step(start, 1), step(start, 2))),
      },
      {
        id: 'C9', title: 'SAT total, share of first-years', kind: 'bars',
        rows: lastIsTotal(grid(['1400–1600', '1200–1399', '1000–1199', '800–999', '600–799', '400–599', 'Total'], 'C.946')),
      },
      {
        id: 'C9', title: 'SAT sections, share of first-years', kind: 'table', columns: ['Reading and writing', 'Math'],
        rows: lastIsTotal(grid(['700–800', '600–699', '500–599', '400–499', '300–399', '200–299', 'Total'], 'C.932', 'C.939')),
      },
      {
        id: 'C9', title: 'ACT, share of first-years', kind: 'table', columns: ['Total score', 'English', 'Math', 'Reading', 'Science'],
        rows: lastIsTotal(grid(ACT_BANDS, 'C.953', 'C.960', 'C.967', 'C.974', 'C.981')),
      },
      {
        id: 'C10', title: 'Class rank in high school', kind: 'bars',
        rows: grid(['Top tenth', 'Top quarter', 'Top half', 'Bottom half', 'Bottom quarter', 'First-years who sent a class rank'], 'C.1001'),
      },
      {
        id: 'C11', title: 'High school GPA, share of first-years', kind: 'table', columns: ['Sent test scores', 'Did not send', 'All'],
        rows: lastIsTotal(grid(GPA_BANDS, 'C.1101', 'C.1111', 'C.1121')),
      },
      {
        id: 'C12', title: 'Average GPA', kind: 'list',
        rows: [row('Average high school GPA', 'C.1201'), row('First-years who sent a GPA', 'C.1202')],
      },
    ],
  },
  {
    id: 'costs',
    title: 'Costs',
    blocks: [
      {
        id: 'G0', title: 'About these prices', kind: 'list',
        rows: [
          row('Net price calculator', 'G.001'), row('This year’s prices were not ready', 'G.002'), row('Final prices expected', 'G.003'),
        ],
      },
      {
        id: 'G1', title: 'Price for a year', kind: 'table', columns: ['First-years', 'All undergraduates'],
        rows: [
          row('Tuition, private college', 'G.101', 'G.102'), row('Tuition, international students', 'G.106', 'G.110'),
          row('Tuition, other US states', 'G.105', 'G.109'), row('Tuition, in state', 'G.104', 'G.108'), row('Tuition, in district', 'G.103', 'G.107'),
          row('Required fees', 'G.111', 'G.115'), row('Food and housing', 'G.112', 'G.116'), row('Housing only', 'G.113', 'G.117'),
          row('Food only', 'G.114', 'G.118'), row('One price for tuition, food and housing', 'G.119', null), row('Other', 'G.120', null),
        ],
      },
      {
        id: 'G2–G4', title: 'Tuition rules', kind: 'list',
        rows: [
          row('Fewest credits per term at full tuition', 'G.201'), row('Most credits per term at full tuition', 'G.202'),
          row('Price changes by year of study', 'G.301'), row('Price changes by program', 'G.401'), row('Students who pay more than the price above', 'G.402'),
        ],
      },
      {
        id: 'G5', title: 'Other costs for a year', kind: 'table', columns: ['Living on campus', 'Living at home', 'Renting off campus'],
        rows: [
          row('Books and supplies', 'G.501', 'G.504', 'G.508'), row('Housing', null, null, 'G.509'), row('Food', null, 'G.505', 'G.510'),
          row('Food and housing together', null, null, 'G.511'), row('Transportation', 'G.502', 'G.506', 'G.512'),
          row('Other expenses', 'G.503', 'G.507', 'G.513'),
        ],
      },
      {
        id: 'G6', title: 'Price of one credit', kind: 'list',
        rows: [
          row('Private college', 'G.601'), row('International students', 'G.605'), row('Other US states', 'G.604'), row('In state', 'G.603'),
          row('In district', 'G.602'),
        ],
      },
    ],
  },
  {
    id: 'aid',
    title: 'Financial aid',
    blocks: [
      {
        id: 'H6', title: 'College aid for international students', kind: 'list',
        rows: [
          row('Need-based grants', 'H.601'), row('Merit grants (not based on need)', 'H.602'), row('No college aid', 'H.603'),
          row('International students who got aid', 'H.604'), row('Average award', 'H.605'), row('All awards together', 'H.606'),
          row('Share of international students with aid', 'X.intl_aided_share'),
        ],
      },
      {
        id: 'H7', title: 'Forms for international students', kind: 'checks',
        rows: [row('The college’s own form', 'H.701'), row('CSS Profile', 'H.702'), row('Other', 'H.703+H.704')],
      },
      {
        id: 'H8', title: 'Forms for US students', kind: 'checks',
        rows: [
          ...grid(['FAFSA', 'The college’s own form', 'CSS Profile', 'State form', 'Noncustodial Profile', 'Business or farm form'], 'H.801'),
          row('Other', 'H.807+H.808'),
        ],
      },
      {
        id: 'H9–H11', title: 'Aid dates', kind: 'list',
        rows: [
          row('Has a priority date for forms', 'H.901'), row('Priority date', 'H.902+H.903'), row('Has a deadline for forms', 'H.904'),
          row('Deadline', 'H.905+H.906'), row('No deadline, forms read as they arrive', 'H.907'), row('Aid decisions on a set date', 'H.1001'),
          row('Aid decisions around', 'H.1002+H.1003'), row('Aid decisions as they are made', 'H.1004'), row('Rolling decisions start', 'H.1005+H.1006'),
          row('Reply to the aid offer by', 'H.1101+H.1102'), row('Or within this many weeks', 'H.1103'),
        ],
      },
      {
        id: 'H1', title: 'Aid given in one year, all undergraduates', kind: 'table', columns: ['Based on need', 'Not based on need'],
        rows: [
          under('Grants and scholarships', row('US government', 'H.105', 'H.117')), row('States', 'H.106', 'H.118'),
          row('The college itself', 'H.107', 'H.119'), row('Outside organizations', 'H.108', 'H.120'), total('All grants', 'H.109', 'H.121'),
          under('Loans and work', row('Student loans', 'H.110', 'H.122')), row('Federal Work-Study', 'H.111', null),
          row('Other campus work', 'H.112', 'H.123'), total('All loans and work', 'H.113', 'H.124'),
          under('Other', row('Parent loans', 'H.114', 'H.125')), row('Tuition waivers', 'H.115', 'H.126'), row('Athletic awards', 'H.116', 'H.127'),
        ],
      },
      {
        id: 'H1', title: 'How need is worked out', kind: 'list',
        rows: [
          row('Year of these aid numbers', 'H.101'), row('Federal method', 'H.102'), row('The college’s own method', 'H.103'), row('Both methods', 'H.104'),
        ],
      },
      {
        id: 'H2', title: 'Who gets aid (US students and permanent residents)', kind: 'table',
        columns: ['First-years, full-time', 'All undergraduates, full-time', 'Part-time'],
        rows: grid(AID_LINES, 'H.201', 'H.214', 'H.227'),
      },
      {
        id: 'H2A', title: 'Merit and athletic grants', kind: 'table',
        columns: ['First-years, full-time', 'All undergraduates, full-time', 'Part-time'],
        rows: grid(MERIT_LINES, 'H.2A01', 'H.2A05', 'H.2A09'),
      },
      {
        id: 'H4–H5', title: 'Loans of the last graduating class', kind: 'table', columns: ['Students', 'Share of class', 'Average per borrower'],
        rows: [
          row('Graduates who started here', 'H.401', null, null),
          ...grid(['Any loan', 'Federal loans', 'Loans from the college', 'State loans', 'Private loans'], 'H.501', 'H.506', 'H.511'),
        ],
      },
      {
        id: 'H12', title: 'Loans offered', kind: 'checks',
        rows: [
          ...grid(['Direct Subsidized', 'Direct Unsubsidized', 'Direct PLUS', 'Federal Nursing', 'State loans', 'Loans from the college'], 'H.1201'),
          row('Other', 'H.1207+H.1208'),
        ],
      },
      {
        id: 'H13', title: 'Need-based grants offered', kind: 'checks',
        rows: [
          ...grid(['Pell Grant', 'Federal SEOG', 'State grants', 'Private scholarships', 'Grants from the college', 'United Negro College Fund', 'Federal Nursing Scholarship'], 'H.1301'),
          row('Other', 'H.1308+H.1309'),
        ],
      },
      {
        id: 'H14', title: 'What college grants look at', kind: 'table', columns: ['Merit grants', 'Need-based grants'],
        rows: [
          row('Academics', 'H.1401', 'H.1411'), row('Alumni relatives', 'H.1402', 'H.1412'), row('Art', 'H.1403', 'H.1413'),
          row('Athletics', 'H.1404', 'H.1414'), row('Job skills', 'H.1405', 'H.1415'), row('ROTC', 'H.1406', null),
          row('Leadership', 'H.1407', 'H.1416'), row('Music or drama', 'H.1408', 'H.1417'), row('Religious affiliation', 'H.1409', 'H.1418'),
          row('State or district residency', 'H.1410', 'H.1419'),
        ],
      },
      {id: 'H15', title: 'New aid programs', kind: 'list', rows: [row('The college says', 'H.1501')]},
    ],
  },
  {
    id: 'students',
    title: 'Students',
    blocks: [
      {
        id: 'B2', title: 'International students and race', kind: 'table',
        columns: ['First-years', 'Undergraduates seeking a degree', 'All undergraduates'],
        rows: lastIsTotal(grid(RACES, 'B.201', 'B.211', 'B.221')),
      },
      {
        id: 'B22', title: 'First-years who came back for a second year', kind: 'list',
        rows: [row('Started the year before', 'B.2201'), row('Came back', 'B.2202'), row('Retention rate', 'B.2203')],
      },
      {
        id: 'B4–B11', title: 'Graduation, students who started in {fall-6}', kind: 'table',
        columns: ['Pell Grant', 'Subsidized loan, no Pell', 'Neither', 'All students'], rows: graduation('B.401'),
      },
      {
        id: 'B4–B11', title: 'Graduation, students who started in {fall-7}', kind: 'table',
        columns: ['Pell Grant', 'Subsidized loan, no Pell', 'Neither', 'All students'], rows: graduation('B.501'),
      },
      {
        id: 'B1', title: 'Undergraduates', kind: 'table',
        columns: ['Full-time men', 'Full-time women', 'Full-time, sex unknown', 'Part-time men', 'Part-time women', 'Part-time, sex unknown'],
        rows: grid(
          ['First-time first-years', 'Other first-years', 'Other students seeking a degree', 'All seeking a degree', 'Credit courses, no degree', 'All undergraduates'],
          'B.101', 'B.126', 'B.151', 'B.107', 'B.132', 'B.157',
        ).map((item, i) => (i === 3 || i === 5 ? {...item, total: true} : item)),
      },
      {
        id: 'B1', title: 'Graduate students', kind: 'table',
        columns: ['Full-time men', 'Full-time women', 'Full-time, sex unknown', 'Part-time men', 'Part-time women', 'Part-time, sex unknown'],
        rows: lastIsTotal(grid(
          ['First-time, seeking a degree', 'Other students seeking a degree', 'Credit courses, no degree', 'All graduate students'],
          'B.114', 'B.139', 'B.164', 'B.118', 'B.143', 'B.168',
        )),
      },
      {
        id: 'B1', title: 'All students', kind: 'table', columns: ['Men', 'Women', 'Sex unknown', 'All'],
        rows: [
          row('Undergraduates', 'B.113', 'B.138', 'B.163', 'B.176'), row('Graduate students', 'B.122', 'B.147', 'B.172', 'B.177'),
          row('Full-time', 'B.123', 'B.148', 'B.173', null), row('Part-time', 'B.124', 'B.149', 'B.174', null),
          total('Everyone', 'B.125', 'B.150', 'B.175', 'B.178'),
        ],
      },
      {
        id: 'B3', title: 'Degrees given in one year', kind: 'list',
        rows: grid(
          ['Certificates and diplomas', 'Associate', 'Bachelor’s', 'Certificates after a bachelor’s', 'Master’s', 'Certificates after a master’s', 'Doctorates, research', 'Doctorates, professional', 'Doctorates, other'],
          'B.301',
        ),
      },
      {
        id: 'B12–B21', title: 'Two-year programs', kind: 'table', columns: ['Started in {fall-3}', 'Started in {fall-4}'],
        rows: [
          row('Started', 'B.1201', 'B.1202'), row('Left out of the count', 'B.1301', 'B.1302'), row('Students counted', 'B.1401', 'B.1402'),
          row('Finished a program under two years', 'B.1501', 'B.1502'), row('Finished it within 150% of normal time', 'B.1601', 'B.1602'),
          row('Finished a two- to four-year program', 'B.1701', 'B.1702'), row('Finished that within 150% of normal time', 'B.1801', 'B.1802'),
          row('Moved to another college', 'B.1901', 'B.1902'), row('Moved to a two-year college', 'B.2001', 'B.2002'),
          row('Moved to a four-year college', 'B.2101', 'B.2102'),
        ],
      },
    ],
  },
  {
    id: 'teaching',
    title: 'Teaching',
    blocks: [
      {
        id: 'I2', title: 'Students for each teacher', kind: 'list',
        rows: [row('Students per teacher', 'I.201'), row('Students counted', 'I.202'), row('Teachers counted', 'I.203')],
      },
      {
        id: 'I3', title: 'Class sizes', kind: 'table', columns: ['Classes', 'Labs and discussion groups'],
        rows: lastIsTotal(grid(
          ['2–9 students', '10–19 students', '20–29 students', '30–39 students', '40–49 students', '50–99 students', '100 or more students', 'Total'],
          'I.301', 'I.309',
        )),
      },
      {
        id: 'I3', title: 'Small and large classes', kind: 'bars',
        rows: [row('Under 20 students', 'X.class_under_20'), row('50 or more students', 'X.class_50_plus')],
      },
      {id: 'I1', title: 'Teachers', kind: 'table', columns: ['Full-time', 'Part-time', 'All'], rows: grid(FACULTY, 'I.101', 'I.111', 'I.121')},
    ],
  },
  {
    id: 'majors',
    title: 'Majors',
    blocks: [
      {
        id: 'J1', title: 'Degrees by field, share of the year’s degrees', kind: 'table', largestFirst: true, columns: ['Bachelor’s', 'Associate', 'Certificates and diplomas'],
        rows: lastIsTotal(grid(FIELDS, 'J.181', 'J.141', 'J.101')),
      },
    ],
  },
  {
    id: 'campus',
    title: 'Campus life',
    blocks: [
      {
        id: 'F1', title: 'Student life', kind: 'table', columns: ['First-years', 'All undergraduates'],
        rows: grid(
          ['From another US state', 'Men in fraternities', 'Women in sororities', 'Live in college housing', 'Live off campus or commute', 'Aged 25 or older', 'Average age, full-time students', 'Average age, all students'],
          'F.101', 'F.109',
        ),
      },
      {
        id: 'F2', title: 'Activities', kind: 'checks',
        rows: grid(
          ['Campus ministries', 'Choral groups', 'Concert band', 'Dance', 'Drama or theater', 'International student organization', 'Jazz band', 'Literary magazine', 'Marching band', 'Model UN', 'Music ensembles', 'Musical theater', 'Opera', 'Pep band', 'Radio station', 'Student government', 'Student newspaper', 'Student film society', 'Symphony orchestra', 'Television station', 'Yearbook'],
          'F.201',
        ),
      },
      {
        id: 'F4', title: 'Housing', kind: 'checks',
        rows: [
          ...grid(
            ['Coed halls', 'Men’s halls', 'Women’s halls', 'Apartments for married students', 'Apartments for single students', 'Housing for disabled students', 'Housing for international students', 'Fraternity or sorority housing', 'Cooperative housing', 'Theme housing', 'Wellness housing', 'Living and learning communities'],
            'F.401',
          ),
          row('Other', 'F.413+F.414'),
        ],
      },
      {
        id: 'F3', title: 'Military training (ROTC)', kind: 'list',
        rows: [
          row('Army', 'F.301'), row('Army, partner college', 'F.302'), row('Navy', 'F.303'), row('Navy, marine option', 'F.304'),
          row('Navy, partner college', 'F.305'), row('Air Force', 'F.306'), row('Air Force, partner college', 'F.307'),
        ],
      },
    ],
  },
  {
    id: 'programs',
    title: 'Programs',
    blocks: [
      {
        id: 'E1', title: 'Ways to study', kind: 'checks',
        rows: [
          ...grid(
            ['Accelerated program', 'Program for students with intellectual disabilities', 'Classes at other colleges', 'Distance learning', 'Double major', 'Dual enrollment', 'English as a second language', 'US exchange program', 'External degree', 'Honors program', 'Independent study', 'Internships', 'Liberal arts and career combination', 'Design your own major', 'Study abroad', 'Teacher certification', 'Undergraduate research', 'Weekend college'],
            'E.101',
          ),
          row('Other', 'E.119+E.120'),
        ],
      },
      {
        id: 'E3', title: 'Subjects everyone must take', kind: 'checks',
        rows: [
          ...grid(
            ['Arts', 'Computer literacy', 'English', 'Foreign languages', 'History', 'Physical education', 'Humanities', 'Intensive writing', 'Mathematics', 'Philosophy', 'Sciences', 'Social science'],
            'E.301',
          ),
          row('Other', 'E.313+E.314'),
        ],
      },
    ],
  },
  {
    id: 'transfer',
    title: 'Transfer',
    blocks: [
      {
        id: 'D1', title: 'Transfer students', kind: 'list',
        rows: [row('Takes transfer students', 'D.101'), row('Accepts credits from other colleges', 'D.102')],
      },
      {
        id: 'D2', title: 'Transfer applicants', kind: 'table', columns: ['Applied', 'Admitted', 'Enrolled', 'Admit rate'],
        rows: [
          row('Women', 'D.202', 'D.206', 'D.210', 'D.206/D.202'), row('Men', 'D.201', 'D.205', 'D.209', 'D.205/D.201'),
          row('Sex not known', 'D.203', 'D.207', 'D.211', 'D.207/D.203'), total('All transfer applicants', 'D.204', 'D.208', 'D.212', 'D.208/D.204'),
        ],
      },
      {id: 'D3', title: 'When transfers can start', kind: 'checks', rows: grid(['Fall', 'Winter', 'Spring', 'Summer'], 'D.301')},
      {
        id: 'D4–D8', title: 'What transfers need', kind: 'list',
        rows: [
          row('Must have a minimum number of credits', 'D.401'), row('Minimum', 'D.402+D.403'),
          ...grid(['High school transcript', 'College transcript', 'Essay', 'Interview', 'Test scores', 'Statement of good standing'], 'D.501'),
          row('Minimum high school GPA', 'D.601'), row('Minimum college GPA', 'D.701'), row('Other requirements', 'D.801'),
        ],
      },
      {
        id: 'D9', title: 'Transfer dates', kind: 'table', columns: ['Priority date', 'Closing date', 'Decision by', 'Reply by', 'Rolling'],
        rows: ['Fall', 'Winter', 'Spring', 'Summer'].map((term, i) => {
          const date = (start: string) => `${step(start, i * 2)}+${step(start, i * 2 + 1)}`;
          return row(term, date('D.901'), date('D.909'), date('D.917'), date('D.925'), step('D.933', i));
        }),
      },
      {
        id: 'D10–D17', title: 'Credit rules', kind: 'list',
        rows: [
          row('Open admission covers transfers', 'D.1001'), row('More requirements', 'D.1101'), row('Lowest grade that transfers', 'D.1201'),
          row('Most credits from a two-year college', 'D.1301+D.1302'), row('Most credits from a four-year college', 'D.1401+D.1402'),
          row('Fewest credits here for an associate degree', 'D.1501+D.1502'), row('Fewest credits here for a bachelor’s degree', 'D.1601+D.1602'),
          row('Other credit rules', 'D.1701'),
        ],
      },
      {
        id: 'D18–D22', title: 'Credit for military training', kind: 'list',
        rows: [
          row('Accepts American Council on Education (ACE)', 'D.1801'), row('Accepts CLEP', 'D.1802'), row('Accepts DSST', 'D.1803'),
          row('Most credits from ACE', 'D.1901+D.1902'), row('Most credits from CLEP and DSST', 'D.2001+D.2002'), row('Rules are on the website', 'D.2101'),
          row('Where to find the rules', 'D.2102'), row('Other rules', 'D.2201'),
        ],
      },
    ],
  },
  {
    id: 'about',
    title: 'About the college',
    blocks: [
      {
        id: 'A1', title: 'Contact', kind: 'list',
        rows: [
          row('Name', 'A.101'), row('Address', 'A.102'), row('Address, line 2', 'A.103'), row('Address, line 3', 'A.104'), row('City', 'A.105'),
          row('State', 'A.106'), row('Zip code', 'A.107'), row('Country', 'A.108'), row('Phone', 'A.109+A.110+A.111'), row('Website', 'A.112'),
          row('Email', 'A.113'),
        ],
      },
      {
        id: 'A1', title: 'Admissions office', kind: 'list',
        rows: [
          row('Address', 'A.114'), row('Address, line 2', 'A.115'), row('Address, line 3', 'A.116'), row('City', 'A.117'), row('State', 'A.118'),
          row('Zip code', 'A.119'), row('Country', 'A.120'), row('Phone', 'A.121+A.122+A.123'), row('Toll-free phone', 'A.124+A.125+A.126'),
          row('Email', 'A.127'), row('Online application', 'A.128'), row('Mail applications to', 'A.129'),
        ],
      },
      {
        id: 'A2–A6', title: 'Type of college', kind: 'list',
        rows: [
          row('Control', 'A.201'), row('Students', 'A.301'), row('Calendar', 'A.401'), row('Calendar differs by program', 'A.402'),
          row('Other calendar', 'A.403'), row('Diversity, equity and inclusion office', 'A.601'),
        ],
      },
      {
        id: 'A5', title: 'Degrees offered', kind: 'checks',
        rows: grid(
          ['Certificate', 'Diploma', 'Associate', 'Transfer associate', 'Terminal associate', 'Bachelor’s', 'Certificate after a bachelor’s', 'Master’s', 'Certificate after a master’s', 'Doctorate, research', 'Doctorate, professional', 'Doctorate, other'],
          'A.501',
        ),
      },
    ],
  },
];

// Every code named in a cell, in reading order.
export function cellCodes(cell: Cell): string[] {
  return cell ? cell.split(/[|+/~]/) : [];
}

export type Question = {ask: string; block: Block; group: Group; row: Row; name: string};

// One entry per row, for "look up any question". `ask` is the first official code in the row, so links stay valid.
export const CDS_QUESTIONS: Question[] = CDS_GROUPS.flatMap(group => group.blocks.flatMap(block => block.rows.flatMap(item => {
  const ask = item.cells.flatMap(cellCodes)[0];
  return ask ? [{ask, block, group, row: item, name: questionName(block, item)}] : [];
})));

function questionName(block: Block, item: Row): string {
  return block.rows.length === 1 && block.title === item.label ? block.title : `${block.title}: ${item.label}`;
}

export function findQuestion(ask: string): Question | null {
  return CDS_QUESTIONS.find(question => question.ask === ask) ?? CDS_QUESTIONS.find(question => question.row.cells.flatMap(cellCodes).includes(ask)) ?? null;
}

// Some titles name a class year that depends on the file: {fall-6} in a 2025–26 file is "fall 2019".
export function forYear(text: string, year: string): string {
  const start = Number.parseInt(year, 10);
  return text.replace(/\{fall-(\d+)\}/g, (_, back) => (Number.isFinite(start) ? `fall ${start - Number(back)}` : `the fall ${back} years earlier`));
}
