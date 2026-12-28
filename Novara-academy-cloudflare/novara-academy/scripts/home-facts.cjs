// The facts on the home page that come from the Common Data Sets. After new files in app/cds-data run
//   node scripts/home-facts.cjs
// It writes app/home/facts.json, so the home page and /rankings do not read the whole database to show a few numbers.
// tests/home.test.cjs fails when the file is out of date.
const fs = require('node:fs');
const path = require('node:path');

const app = path.join(__dirname, '..', 'app');
const read = name => JSON.parse(fs.readFileSync(path.join(app, 'cds-data', `${name}.json`), 'utf8'));
const round = value => Math.round(value * 10) / 10;

function homeFacts() {
  const manifest = read('manifest');
  const names = new Map(read('colleges').map(([id, , short]) => [id, short]));
  const values = new Map();
  for (const [code, id, , number] of read('key-values')) values.set(id, {...values.get(id), [code]: number});
  const all = [...values].map(([id, value]) => ({id, name: names.get(id), value}));

  // Share admitted: everyone against international students.
  const rates = all.filter(({value}) => value['X.admit_rate'] && value['X.intl_admit_rate'])
    .map(({id, name, value}) => ({id, name, all: round(value['X.admit_rate']), international: round(value['X.intl_admit_rate'])}));
  const gap = rates.reduce((best, item) => (item.all - item.international > best.all - best.international ? item : best));

  // Colleges that pay for most of their international students: more than half get aid, and it averages 85,000 dollars or more.
  const payers = all.filter(({value}) => value['H.605'] >= 85_000 && value['X.intl_aided_share'] > 50 && value['X.cost_intl'])
    .map(({id, name, value}) => ({id, name, aid: Math.round(value['H.605']), price: Math.round(value['X.cost_intl']), share: Math.round(value['X.intl_aided_share']), students: value['H.604']}))
    .sort((a, b) => b.students - a.students);

  // How many colleges give aid to more than half of their international students: liberal arts colleges, and all others.
  const arts = new Set(JSON.parse(fs.readFileSync(path.join(app, 'rankings-data', 'liberal-arts.json'), 'utf8')).colleges.map(([id]) => id));
  const generous = inArts => {
    const shares = all.filter(({id, value}) => arts.has(id) === inArts && value['X.intl_aided_share'] != null).map(({value}) => value['X.intl_aided_share']);
    return [shares.filter(share => share > 50).length, shares.length];
  };

  return {
    colleges: manifest.colleges,
    answers: manifest.answers,
    rates: rates.map(item => [item.all, item.international]),
    lower: rates.filter(item => item.international < item.all).length,
    gap,
    payers,
    generous: {arts: generous(true), others: generous(false)},
  };
}

module.exports = {homeFacts};
if (require.main === module) {
  const facts = homeFacts();
  fs.writeFileSync(path.join(app, 'home', 'facts.json'), JSON.stringify(facts).replace(/,"(answers|rates|lower|gap|payers|generous)"/g, ',\n"$1"').replace(/\},\{/g, '},\n{') + '\n');
  console.log(`${facts.rates.length} colleges with both rates, ${facts.lower} lower for international students, ${facts.payers.length} that pay`);
}
