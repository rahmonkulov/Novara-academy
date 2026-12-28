// The liberal arts colleges of the United States with three official numbers: how many applicants get in, how many
// students graduate, and what they earn. College Scorecard changes them once or twice a year. To read them again, run
//   SCORECARD_API_KEY=your-key node scripts/liberal-arts.cjs
// It writes app/rankings-data/liberal-arts.json; app/liberal-arts.ts makes the order from these numbers. Then run
// scripts/home-facts.cjs. With the name of a file it reads saved answers of College Scorecard instead of asking.
const fs = require('node:fs');
const path = require('node:path');

const KEY = process.env.SCORECARD_API_KEY || 'DEMO_KEY';
const F = {
  admit: 'latest.admissions.admission_rate.overall',
  graduate: 'latest.completion.completion_rate_4yr_150nt',
  earn: 'latest.earnings.10_yrs_after_entry.median',
};
// 21: "Baccalaureate Colleges: Arts & Sciences Focus" in the Carnegie Classification, the official list of what US
// colleges are. The rest is the same as in the US list of the website: see buildListUrl in app/colleges-lib.ts.
const SAME = {
  'school.carnegie_basic': '21',
  'school.degrees_awarded.predominant': '3',
  'school.operating': '1',
  'school.ownership': '1,2',
  [`${F.admit}__range`]: '0..1',
  'latest.student.size__range': '300..2000000',
};

async function ask() {
  const rows = [];
  for (let page = 0; ; page++) {
    const params = new URLSearchParams({...SAME, api_key: KEY, per_page: '100', page: String(page), sort: 'id:asc', fields: ['id', 'school.name', 'school.school_url', ...Object.values(F)].join(',')});
    const response = await fetch(`https://api.data.gov/ed/collegescorecard/v1/schools?${params}`);
    if (!response.ok) throw new Error(`College Scorecard answered ${response.status}`);
    const {results, metadata} = await response.json();
    rows.push(...results);
    if (rows.length >= metadata.total || !results.length) return rows;
  }
}

async function main() {
  const file = process.argv[2];
  const rows = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : await ask();
  if (rows.length < 100) throw new Error(`Only ${rows.length} colleges, so the old file stays`);
  const website = url => (url ? new URL(/^https?:/.test(url) ? url : `https://${url}`).href : null);
  const colleges = rows.map(row => [row.id, row['school.name'], row[F.admit] ?? null, row[F.graduate] ?? null, row[F.earn] ?? null, website(row['school.school_url'])]).sort((a, b) => a[0] - b[0]);
  const date = new Date().toISOString().slice(0, 10);
  const out = path.join(__dirname, '..', 'app', 'rankings-data', 'liberal-arts.json');
  fs.writeFileSync(out, `{"date":"${date}","colleges":[\n${colleges.map(row => JSON.stringify(row)).join(',\n')}\n]}\n`);
  console.log(`${colleges.length} liberal arts colleges`);
}

main();
