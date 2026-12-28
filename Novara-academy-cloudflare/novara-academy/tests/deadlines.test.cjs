// Closing dates: every date is a real day of this season, belongs to a college we have, and is counted right.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
function load(file,deps={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,Date,URL,URLSearchParams,Intl,require:name=>{const hit=Object.keys(deps).find(key=>name.endsWith(key));if(!hit)throw new Error('Unexpected import '+name);return deps[hit]}});return exports}
const data=load('app/deadlines-data.ts');
const {ADMISSIONS}=load('app/admissions-data.ts');
const scholarships=load('app/government-scholarships.ts');
const lib=load('app/deadlines.ts');
const season=load('app/season.ts',{'/deadlines-data':data,'/deadlines':lib});
const source=load('app/all-deadlines.ts',{'/admissions-data':{ADMISSIONS},'/deadlines-data':data,'/season':season,'/government-scholarships':scholarships});
const colleges=JSON.parse(fs.readFileSync('app/cds-data/colleges.json','utf8'));
const all=source.allDeadlines();
const plain=value=>JSON.parse(JSON.stringify(value));
const find=(name,date)=>all.find(item=>item.name===name&&item.date===date);

test('every row belongs to one of our colleges, once, with this season’s real days',()=>{
  const known=new Map(colleges.map(([id,,short,,city,state])=>[id,[short,city,state]]));
  assert.equal(new Set(data.COLLEGE_DATES.map(([id])=>id)).size,data.COLLEGE_DATES.length);
  for(const [id,name,city,state,lat,lng,dates,fee,waiver] of data.COLLEGE_DATES){
    assert.deepEqual([name,city,state],known.get(id),name);
    assert.ok(lat>18&&lat<50&&lng>-125&&lng<-66,name);
    assert.ok(Object.keys(dates).length,name);
    for(const [code,day] of Object.entries(dates)){
      assert.ok(code in season.PLAN_NAMES,name+' '+code);
      if(day==='rolling')continue;
      assert.match(day,/^\d\d-\d\d$/,name);
      assert.ok(lib.isDay(season.seasonDate(day)),name+' '+day);
    }
    // The first plan closes before the second, and both before or with the regular one.
    const at=code=>dates[code]&&dates[code]!=='rolling'?season.seasonDate(dates[code]):null;
    if(at('ed')&&at('ed2'))assert.ok(at('ed')<at('ed2'),name);
    if(at('ea')&&at('rd'))assert.ok(at('ea')<at('rd'),name);
    assert.ok(Number.isInteger(fee)&&fee>=0&&fee<=100,name);
    assert.ok(['yes','us','no',''].includes(waiver),name);
  }
});

test('all entries are unique, in order, and open a page of this site',()=>{
  assert.equal(new Set(all.map(item=>item.id)).size,all.length);
  for(const [i,item] of all.entries()){
    assert.ok(lib.isDay(item.date),item.id);
    if(i)assert.ok(all[i-1].date<=item.date,item.id);
    assert.ok(item.name&&item.city&&/^[A-Z]{2}$/.test(item.country)&&item.plan,item.id);
    assert.match(lib.pageOf(item),/^\/(colleges\/\d+|universities\/I\d+|scholarships#[a-z-]+)$/);
  }
  // Every hand-checked university with dates is on the list.
  for(const [id,info] of Object.entries(ADMISSIONS))assert.equal(all.filter(item=>item.ref===id).length,(info.dates??[]).length,id);
  assert.equal(all.filter(item=>item.kind==='scholarship').length,scholarships.GOVERNMENT_SCHOLARSHIPS.filter(item=>item.closes).length);
});

test('the universities that are invited first find their own facts next to the talk',()=>{
  const {factsOf}=load('app/community/facts.ts',{'/admissions-data':{ADMISSIONS},'/deadlines':lib});
  const cell=(id,label)=>factsOf(id,'2026-12-28').rows.find(row=>row[0]===label)?.slice(1);
  for(const id of ['I165488957','I14243506','I168719708','I4210086892','I4210159968','I258800397','I141568987'])assert.ok(cell(id,'Next deadline'),id);
  assert.deepEqual(plain(cell('I14243506','Next deadline')),['February 11','Main round, in 45 days']);
  assert.deepEqual(plain(cell('I14243506','IELTS')),['6.0 or more']);
  assert.deepEqual(plain(cell('I165488957','Applying costs')),['HK$200']);
  assert.deepEqual(plain(cell('I258800397','Applying costs')),['US$85']);
  assert.deepEqual(plain(cell('I157485424','Applying costs')),['US$80']);
  assert.deepEqual(plain(cell('I4210159968','Applying costs')),['Free']);
  assert.equal(cell('I141568987','Applying costs'),undefined);
  assert.equal(factsOf('I999','2026-12-28'),null);
});

test('the dates that the Common Data Set has wrong are right here',()=>{
  assert.ok(find('Georgetown University','2027-01-01'));
  assert.ok(!find('Georgetown University','2027-01-10'));
  assert.ok(find('Dartmouth College','2027-01-01'));
  assert.ok(find('Johns Hopkins University','2027-01-02'));
  assert.ok(find('MIT','2027-01-04'));
  assert.equal(find('Stipendium Hungaricum','2027-02-01').expected,undefined);
  assert.equal(all.find(item=>item.ref==='turkiye').expected,true);
});

test('plans that close together are one entry, and only a binding plan is called binding',()=>{
  const nyu=all.filter(item=>item.name==='New York University'&&item.date>'2026-12-28');
  assert.deepEqual(plain(nyu.map(item=>[item.date,item.plan,item.binding===true])),[['2027-01-01','Early Decision II',true],['2027-01-05','Regular Decision',false]]);
  assert.equal(find('Rice University','2027-01-04').plan,'Early Decision II and Regular Decision');
  assert.equal(find('Rice University','2027-01-04').binding,undefined);
});

test('days are counted by the calendar, not by hours',()=>{
  assert.equal(lib.daysUntil('2027-01-01','2026-12-28'),4);
  assert.equal(lib.daysUntil('2027-03-31','2027-03-01'),30);
  assert.equal(lib.inDays(0),'today');assert.equal(lib.inDays(1),'tomorrow');assert.equal(lib.inDays(4),'in 4 days');assert.equal(lib.inDays(-1),'closed');
  assert.equal(lib.addDays('2026-12-31',1),'2027-01-01');
  assert.equal(lib.localDay(new Date(2026,11,31,23,59)),'2026-12-31');
  assert.equal(lib.longDay('2027-01-01'),'Friday, January 1');
  assert.ok(lib.upcoming(all,'2027-01-01').some(item=>item.date==='2027-01-01'));
  assert.ok(!lib.upcoming(all,'2027-01-02').some(item=>item.date==='2027-01-01'));
  assert.equal(lib.isDay('2027-02-30'),false);
});

test('the tour shows different places, in order of closing',()=>{
  for(const today of ['2026-12-28','2026-12-29','2027-01-05','2027-02-10']){
    const stops=lib.tour(all,today);
    assert.ok(stops.length>=3,today);
    assert.ok(stops.every((stop,i)=>stop.date>=today&&(!i||stops[i-1].date<stop.date)),today);
    assert.equal(new Set(stops.map(stop=>stop.ref)).size,stops.length,today);
  }
  assert.ok(new Set(lib.tour(all,'2026-12-28').map(stop=>stop.country)).size>=5);
  assert.notEqual(lib.tour(all,'2026-12-28',1)[1].name,lib.tour(all,'2026-12-28')[1].name);
  assert.deepEqual(plain(lib.tour(all,'2030-01-01')),[]);
});

test('my list is matched by the kind of university',()=>{
  const saved={colleges:[166027],universities:['I157485424']};
  assert.deepEqual(plain(lib.upcoming(all,'2026-12-28').filter(item=>lib.isSaved(item,saved)).map(item=>item.name)),['Harvard University','KAIST']);
});

test('calendar entries last one day and remind twice',()=>{
  const item=find('Harvard University','2027-01-01');
  const url=new URL(lib.googleCalendarUrl(item,'https://novara.test'));
  assert.equal(url.searchParams.get('dates'),'20270101/20270102');
  assert.match(url.searchParams.get('text'),/Harvard University: Regular Decision closes/);
  const file=lib.calendarFile([item],'https://novara.test',new Date('2026-12-28T08:00:00Z'));
  assert.ok(file.includes('\r\nDTSTART;VALUE=DATE:20270101\r\nDTEND;VALUE=DATE:20270102\r\n'));
  assert.ok(file.includes('DTSTAMP:20261228T080000Z'));
  assert.equal(file.match(/BEGIN:VALARM/g).length,2);
  assert.ok(file.split('\r\n').every(line=>!line.includes('\n')));
});

test('a college page gets its own dates, also without a closing date',()=>{
  assert.deepEqual(plain(season.collegeSeason(131496)),{plans:[{code:'ea',date:'2026-11-01'},{code:'rd',date:'2027-01-01'}],fee:80,waiver:'yes'});
  assert.equal(season.collegeSeason(214777).plans.find(plan=>plan.code==='rd').date,null);
  assert.equal(season.collegeSeason(1),null);
});

test('old closing dates in the Common Data Set are replaced, and the page says so',()=>{
  const file={'C.1402':[1,5,'e'],'C.1403':[10,5,'e'],'C.2202':[11,6,'e'],'C.2203':[1,6,'e'],'X.admit_rate':[13,null,'c']};
  const now=plain(season.withSeason(131496,file)); // Georgetown
  assert.deepEqual([now['C.1402'][0],now['C.1403'][0],now['C.2202'][0],now['C.2203'][0]],[1,1,11,1]);
  assert.deepEqual(now['X.admit_rate'],[13,null,'c']);
  assert.deepEqual(plain(season.seasonNotes(131496,file)),[{question:'C14',says:'It says January 10',problem:'This season Regular Decision closes on January 1 (Common App, December 4, 2026)'}]);
  // A plan that the college does not offer this season has no date, and a college without a row keeps its file.
  assert.equal(season.withSeason(131496,{'C.2102':[11,1,'e'],'C.2103':[1,1,'e']})['C.2102'],undefined);
  assert.equal(season.withSeason(110635,file),file);
  assert.deepEqual(plain(season.seasonNotes(110635,file)),[]);
  assert.ok(season.isSeasonDate('C.1402+C.1403')&&!season.isSeasonDate('H.902+H.903')&&!season.isSeasonDate(null));
});

test('no file shows a later closing date than the real one',()=>{
  const documents=new Map(JSON.parse(fs.readFileSync('app/cds-data/documents.json','utf8')).map(([id,college])=>[id,college]));
  let wrong=0;
  for(let part=1;part<=8;part++)for(const [document,answers] of JSON.parse(fs.readFileSync(`app/cds-data/answers-${part}.json`,'utf8'))){
    const college=documents.get(document),plan=season.collegeSeason(college)?.plans.find(item=>item.code==='rd');
    if(!plan?.date)continue;
    const now=season.withSeason(college,answers);
    assert.equal(season.seasonDate([now['C.1402'][0],now['C.1403'][0]].map(n=>String(n).padStart(2,'0')).join('-')),plan.date);
    wrong+=season.seasonNotes(college,answers).filter(note=>note.question==='C14').length;
  }
  assert.ok(wrong>=20,`${wrong} files have an old date`);
});
