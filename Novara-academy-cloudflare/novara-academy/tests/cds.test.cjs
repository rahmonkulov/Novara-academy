// Common Data Set: the data files, the page plan, filters and sorting, and the loader on a real SQLite database.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const {DatabaseSync}=require('node:sqlite');const ts=require('typescript');

// Loads a TypeScript module with everything it imports. `fakes` replaces modules by the end of their name.
function loader({fakes={},globals={}}={}){
  const seen=new Map();
  const load=file=>{
    if(seen.has(file))return seen.get(file);
    const exports={};
    seen.set(file,exports);
    const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    vm.runInNewContext(code,{exports,URL,URLSearchParams,Request,Response,DOMException,AbortSignal,setTimeout,clearTimeout,console,...globals,require:name=>{
      const fake=Object.keys(fakes).find(key=>name.endsWith(key));
      if(fake)return fakes[fake];
      const [target,raw]=path.join(path.dirname(file),name).split('?');
      if(raw)return {__esModule:true,default:fs.readFileSync(target,'utf8')};
      if(target.endsWith('.json'))return {__esModule:true,default:JSON.parse(fs.readFileSync(target,'utf8'))};
      return load(`${target}.ts`);
    }});
    return exports;
  };
  return load;
}
const load=loader();
const lib=load('app/cds-lib.ts');
const layout=load('app/cds-layout.ts');
const read=name=>JSON.parse(fs.readFileSync(`app/cds-data/${name}.json`,'utf8'));
const plain=value=>JSON.parse(JSON.stringify(value));
const manifest=read('manifest');
const [colleges,documents,items,keyValues,notes]=['colleges','documents','items','key-values','notes'].map(read);
const answerFiles=manifest.answerParts.map((_,i)=>read(`answers-${i+1}`));
const answers=new Map(answerFiles.flat());
const items_=new Map(items.map(item=>[item[0],item]));
const blocks=layout.CDS_GROUPS.flatMap(group=>group.blocks);
const collegeRows=colleges.map(([id,name,short,aliases,city,state,ownership])=>{
  const file=documents.find(row=>row[1]===id);
  const values=Object.fromEntries(keyValues.filter(row=>row[1]===id).map(([code,,,number,text,page,status])=>[code,[number??text,page,status[0]]]));
  return {id,name,short,aliases,city,state,ownership,year:file[2],priceYear:file[6],values};
});

// --- The data files -------------------------------------------------------------------------------------------

test('every college has one file, and the counts in the manifest are right',()=>{
  assert.equal(colleges.length,manifest.colleges);
  assert.equal(new Set(colleges.map(row=>row[0])).size,colleges.length);
  assert.equal(new Set(colleges.map(row=>row[2])).size,colleges.length,'two colleges share a short name');
  assert.deepEqual(documents.map(row=>row[1]).sort(),colleges.map(row=>row[0]).sort());
  for(const [id,college,year,format,pageUrl,fileUrl,priceYear,readOn] of documents){
    assert.equal(id,college*10000+Number(year.slice(0,4)));
    assert.match(year,/^20\d\d-20\d\d$/);
    assert.ok(year<=manifest.newestYear);
    assert.ok(['xlsx','pdf_form','pdf_text','web_page'].includes(format));
    for(const url of [pageUrl,fileUrl])if(url)assert.equal(new URL(url).protocol.replace('http:','https:'),'https:');
    assert.ok(pageUrl||fileUrl,`${college} has no source link`);
    if(priceYear)assert.match(priceYear,/^20\d\d-20\d\d$/);
    assert.match(readOn,/^20\d\d-\d\d-\d\d$/);
  }
  assert.deepEqual(answerFiles.map(file=>file.map(([id])=>Math.floor(id/10000))),manifest.answerParts);
  assert.deepEqual([...answers.keys()].sort(),documents.map(row=>row[0]).sort());
  assert.equal(items.filter(item=>item[1]!=='X').length,manifest.questions);
  const given=[...answers.values()].flatMap(file=>Object.keys(file)).filter(code=>!code.startsWith('X.'));
  assert.equal(given.length,manifest.answers);
});

test('every answer has a known question, a value of the right type and a status',()=>{
  const numeric=new Set(['number','percent','money','month','day']);
  for(const [file,values] of answers)for(const [code,[value,page,status]] of Object.entries(values)){
    const item=items_.get(code);
    assert.ok(item,`${file} answers the unknown question ${code}`);
    assert.ok(['e','v','p','u','c'].includes(status));
    assert.equal(status==='c'||code.startsWith('X.'),code.startsWith('X.'),`${file} ${code}`);
    assert.ok(page===null||Number.isInteger(page)&&page>0);
    if(typeof value==='number'){
      assert.ok(numeric.has(item[5]),`${file} ${code} is a number, but ${item[5]} is expected`);
      if(item[5]==='percent')assert.ok(value>=0&&value<=103,`${file} ${code} = ${value}%`); // rounded totals and "need met" can pass 100 a little
      if(item[5]==='month')assert.ok(value>=1&&value<=12);
      if(item[5]==='day')assert.ok(value>=1&&value<=31);
    }else assert.ok(typeof value==='string'&&value.trim()===value&&value.length>0,`${file} ${code}`);
  }
});

test('the table values are the same as in the full files',()=>{
  const keys=new Set(items.filter(item=>item[6]).map(item=>item[0]));
  assert.equal(new Set(keyValues.map(row=>`${row[0]} ${row[1]}`)).size,keyValues.length);
  for(const [code,college,file,number,text,page,status] of keyValues){
    assert.ok(keys.has(code));
    assert.equal(Math.floor(file/10000),college);
    assert.deepEqual([number??text,page,status[0]],answers.get(file)[code],`${college} ${code}`);
  }
  for(const view of lib.CDS_VIEWS)for(const column of view.columns)for(const code of layout.cellCodes(column.cell))assert.ok(keys.has(code),`${view.id} shows ${code}, which is not in key-values.json`);
});

test('shares worked out from the files are right',()=>{
  const at=(id,code)=>answers.get(documents.find(row=>row[1]===id)[0])[code]?.[0];
  for(const [id] of colleges){
    const [applied,admitted,rate]=['C.125','C.126','X.intl_admit_rate'].map(code=>at(id,code));
    if(rate!=null)assert.ok(Math.abs(rate-100*admitted/applied)<0.01,`${id}: ${rate} from ${admitted} of ${applied}`);
    const [tuition,fees,living,cost]=['X.tuition_intl','X.fees_intl','X.food_housing','X.cost_intl'].map(code=>at(id,code));
    if(cost!=null&&fees!=null)assert.equal(cost,tuition+fees+living,`${id}`);
  }
});

test('mistakes in official files belong to a college we show',()=>{
  const known=new Set(colleges.map(row=>row[0]));
  for(const [college,question,says,problem] of notes){
    assert.ok(known.has(college));
    assert.match(question,/^[A-J]\d+$/);
    assert.ok(says&&problem&&!/[.]$/.test(says)&&!/[.]$/.test(problem),'the page adds the full stop');
  }
});

// --- The page plan --------------------------------------------------------------------------------------------

test('every question of the official form has exactly one place on the college page',()=>{
  const uses=new Map();
  for(const block of blocks)for(const row of block.rows)for(const cell of row.cells)if(cell&&!cell.includes('/'))for(const code of layout.cellCodes(cell))uses.set(code,(uses.get(code)??0)+1);
  const official=items.filter(item=>item[1]!=='X').map(item=>item[0]);
  assert.deepEqual(official.filter(code=>!uses.has(code)),[],'questions without a place');
  assert.deepEqual(official.filter(code=>uses.get(code)>1),[],'questions with two places');
  assert.deepEqual([...uses.keys()].filter(code=>!items_.has(code)),[],'codes that do not exist');
});

test('tables have a title for every column, and rows have their own names',()=>{
  for(const block of blocks){
    const names=block.rows.map(row=>row.label);
    assert.equal(new Set(names).size,names.length,`${block.id} ${block.title}`);
    for(const row of block.rows)assert.equal(row.cells.length,block.columns?.length??1,`${block.id} ${row.label}`);
    if(block.columns)assert.equal(new Set(block.columns).size,block.columns.length,`${block.id} columns`);
  }
});

test('any code of a line leads to that line',()=>{
  const asks=layout.CDS_QUESTIONS.map(question=>question.ask);
  assert.equal(new Set(asks).size,asks.length);
  assert.equal(new Set(layout.CDS_QUESTIONS.map(question=>`${question.block.id} ${question.name}`)).size,asks.length);
  assert.equal(layout.findQuestion('C.126').ask,layout.findQuestion('C.125').ask);
  assert.equal(layout.findQuestion('Z.1'),null);
  assert.equal(layout.forYear('Started in {fall-6}','2025-2026'),'Started in fall 2019');
  assert.equal(layout.step('C.8G01',2),'C.8G03');
});

test('percent, money and month questions are the ones in the data',()=>{
  for(const [code,,,,,type] of items)assert.equal(lib.kindOf(code),['percent','money','month'].includes(type)?type:'number',code);
});

// --- How answers are written ----------------------------------------------------------------------------------

test('answers are written the way people read them',()=>{
  const show=(cell,values)=>lib.showCell(cell,Object.fromEntries(Object.entries(values).map(([code,value])=>[code,[value,7,'e']])))?.text??null;
  assert.equal(lib.formatAnswer('H.605',63559.4),'$63,559');
  assert.equal(lib.formatAnswer('X.admit_rate',4.77),'4.8%');
  assert.equal(lib.formatAnswer('X.admit_rate',55.6),'56%');
  assert.equal(lib.formatAnswer('X.admit_rate',99.7),'99.7%');
  assert.equal(lib.formatAnswer('X.sat75',1510),'1510');
  assert.equal(lib.formatAnswer('C.125',12345),'12,345');
  assert.equal(show('C.1402+C.1403',{'C.1402':1,'C.1403':15}),'January 15');
  assert.equal(show('C.1402+C.1403',{'C.1402':1}),'January');
  assert.equal(show('C.126/C.125',{'C.126':130,'C.125':1581}),'8.2%');
  assert.equal(show('C.126/C.125',{'C.126':130}),null);
  assert.equal(show('X.sat25~X.sat75',{'X.sat25':1210,'X.sat75':1360}),'1210–1360');
  assert.equal(show('C.116|X.applied',{'X.applied':50}),'50');
  assert.equal(show('H.703+H.704',{'H.703':'Yes','H.704':'ISFAA'}),'ISFAA');
  assert.equal(show('H.703+H.704',{'H.703':'Yes'}),'Yes');
  assert.equal(show(null,{}),null);
  assert.equal(lib.showCell('C.126/C.125',{'C.126':[1,3,'u'],'C.125':[2,3,'e']}).unsure,true);
  assert.equal(lib.shortYear('2025-2026'),'2025–26');
  assert.equal(lib.entryYear('2025-2026'),2027);
});

test('links open the right page and never run code',()=>{
  assert.equal(lib.sourceLink({fileUrl:'https://a.edu/cds.pdf',pageUrl:null},16),'https://a.edu/cds.pdf#page=16');
  assert.equal(lib.sourceLink({fileUrl:'https://a.edu/cds.xlsx',pageUrl:null},16),'https://a.edu/cds.xlsx');
  assert.equal(lib.sourceLink({fileUrl:null,pageUrl:'https://a.edu/data'},null),'https://a.edu/data');
  assert.equal(lib.sourceLink({fileUrl:'javascript:alert(1)',pageUrl:null},1),null);
  assert.equal(lib.answerLink('admission@yale.edu'),'mailto:admission@yale.edu');
  assert.ok(lib.answerLink('www.admission.ucla.edu/veterans.htm').startsWith('https://www.admission.ucla.edu/'));
  assert.equal(lib.answerLink('javascript:alert(1)'),null);
  assert.equal(lib.answerLink('See www.yale.edu for more'),null);
  assert.equal(lib.answerLink('3.5'),null);
});

// --- Search, filters and sorting ------------------------------------------------------------------------------

test('table queries keep only known values and survive a round trip',()=>{
  const query=lib.parseCdsQuery(new URLSearchParams('q=<b>yale&aid=all&rate=25&tests=optional&cost=1&control=private&mine=1&view=costs&sort=aid&dir=up'));
  assert.deepEqual(plain(query),{q:'byale',aid:'',rate:'25',tests:'optional',cost:'',control:'private',mine:true,view:'costs',sort:'cost',dir:'asc'});
  assert.equal(lib.cdsQueryToSearch(lib.EMPTY_CDS_QUERY).toString(),'');
  assert.deepEqual(plain(lib.parseCdsQuery(new URLSearchParams(''))),plain(lib.EMPTY_CDS_QUERY));
  for(const view of lib.CDS_VIEWS)for(const column of [...view.columns.map(item=>item.key),lib.NAME_SORT])for(const dir of ['asc','desc']){
    const one={...lib.EMPTY_CDS_QUERY,q:'new york',aid:'half',view:view.id,sort:column,dir};
    assert.deepEqual(plain(lib.parseCdsQuery(lib.cdsQueryToSearch(one))),plain(one));
  }
});

test('the address of the page keeps the table, a question and side by side apart',()=>{
  const back=search=>lib.cdsPageToSearch(lib.parseCdsPage(new URLSearchParams(search)));
  assert.equal(back(''),'');
  assert.deepEqual(plain(lib.parseCdsPage(new URLSearchParams(''))),plain(lib.EMPTY_CDS_PAGE));
  for(const search of ['ask=','ask=C.125','mine=1&side=1','q=new+york&aid=half&view=costs&sort=fees&dir=desc'])assert.equal(back(search),search);
  assert.equal(back('ask=C.125&view=costs'),'ask=C.125');
  assert.equal(lib.cleanCdsSearch('  new   <york '),'new york');
});

test('colleges are found by nickname, city and state',()=>{
  const find=q=>lib.filterColleges(collegeRows,{...lib.EMPTY_CDS_QUERY,q},[]).map(college=>college.short);
  assert.deepEqual(find('washu'),['Washington University in St. Louis']);
  assert.deepEqual(find('st louis'),['Washington University in St. Louis']);
  assert.deepEqual(find('MIT'),['MIT']);
  assert.deepEqual(find('penn state'),['Penn State']);
  assert.ok(find('massachusetts').includes('Harvard University'));
  assert.ok(find('MA').includes('Harvard University'));
  assert.deepEqual(find('zzz'),[]);
  assert.equal(find('').length,colleges.length);
});

test('filters use the numbers of international students',()=>{
  const filter=(patch,saved=[])=>lib.filterColleges(collegeRows,{...lib.EMPTY_CDS_QUERY,...patch},saved);
  const value=(college,code)=>college.values[code]?.[0];
  assert.ok(filter({aid:'half'}).length>10&&filter({aid:'half'}).every(college=>value(college,'X.intl_aided_share')>=50));
  assert.ok(filter({aid:'need'}).every(college=>/need/i.test(value(college,'X.intl_aid'))));
  assert.ok(filter({aid:'any'}).every(college=>value(college,'X.intl_aid')!=='None'));
  assert.ok(filter({rate:'50'}).every(college=>value(college,'X.intl_admit_rate')>=50));
  assert.ok(filter({cost:'70000'}).every(college=>value(college,'X.cost_intl')<70000));
  assert.ok(filter({tests:'required'}).every(college=>value(college,'X.test_policy').startsWith('Required')&&value(college,'X.test_policy')!=='Required for some'));
  assert.ok(filter({tests:'unused'}).some(college=>college.short==='UCLA'));
  assert.equal(filter({control:'public'}).length+filter({control:'private'}).length,colleges.length);
  assert.deepEqual(filter({mine:true},[166683,130794]).map(college=>college.id).sort(),[130794,166683]);
});

test('sorting puts November before January and colleges without an answer last',()=>{
  const sorted=(sort,dir)=>lib.sortColleges(collegeRows,sort,dir);
  const dates=sorted('date','asc').map(college=>lib.showCell('C.1402+C.1403',college.values)?.text).filter(Boolean);
  assert.ok(dates.findIndex(date=>date.startsWith('November'))<dates.findIndex(date=>date.startsWith('January')));
  assert.ok(dates.lastIndexOf('January 1')<dates.indexOf('January 15'));
  for(const dir of ['asc','desc']){
    const rates=plain(sorted('intl',dir).map(college=>college.values['X.intl_admit_rate']?.[0]??null));
    const given=rates.filter(rate=>rate!=null);
    assert.deepEqual(rates.slice(0,given.length),given);
    assert.deepEqual(given,[...given].sort((a,b)=>dir==='asc'?a-b:b-a));
  }
  assert.equal(sorted('name','asc')[0].short,'American University');
  const shown=text=>({text,value:text,page:1,unsure:false});
  assert.ok(lib.sortKey('C.705',shown('Very important'))>lib.sortKey('C.705',shown('Important')));
  assert.ok(lib.sortKey('C.705',shown('Important'))>lib.sortKey('C.705',shown('Considered')));
  assert.equal(lib.startsDown('C.705',[null,shown('Important')]),true);
  assert.equal(lib.startsDown('C.1402+C.1403',[{text:'January 1',value:101,page:1,unsure:false}]),false);
});

test('the findings next to the chart count what they say',()=>{
  const college=(id,all,international,share)=>({...collegeRows[0],id,values:{'X.admit_rate':[all,1,'c'],...(international==null?{}:{'X.intl_admit_rate':[international,1,'c']}),...(share==null?{}:{'X.intl_aided_share':[share,1,'c']})}});
  const found=lib.findingsOf([college(1,50,10,95),college(2,20,25,90),college(3,30,20,10),college(4,40,null,null)]);
  assert.deepEqual([found.withRates,found.lower,found.gap.college.id,found.withAidShare,found.almostAll],[3,2,1,3,2]);
  assert.equal(lib.findingsOf([]).gap,null);
  assert.equal(lib.ratePoints([college(1,50,10,1),college(4,40,null,null)]).length,1);
});

// --- The database ---------------------------------------------------------------------------------------------

// The parts of Cloudflare D1 that the loader uses, on a real SQLite database in memory.
function fakeD1(sql=new DatabaseSync(':memory:')){
  const statement=(query,args=[])=>{
    const numbered=/\?\d/.test(query);
    const run=()=>sql.prepare(numbered?query.replace(/\?(\d+)/g,':p$1'):query).all(...(numbered?[Object.fromEntries(args.map((value,i)=>[`p${i+1}`,value]))]:args));
    return {bind:(...values)=>statement(query,values),run:async()=>({results:run()}),all:async()=>({results:run()}),first:async()=>run()[0]??null,now:run};
  };
  return {
    sql,
    prepare:query=>statement(query),
    async batch(statements){
      sql.exec('BEGIN');
      try{
        const results=statements.map(item=>({results:item.now()}));
        sql.exec('COMMIT');
        return results;
      }catch(error){
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
// One Worker instance: its own memory, the shared database. `version` pretends that the data files changed.
function worker(db,version){
  const fakes={'cloudflare:workers':{env:{DATA_DB:db}},...(version?{'/manifest.json':{__esModule:true,default:{...manifest,version}}}:{})};
  const route=loader({fakes,globals:{console:{error(){}}}})('app/api/cds/route.ts');
  return async search=>{
    const response=await route.GET(new Request(`https://novara.test/api/cds${search}`));
    return {status:response.status,cache:response.headers.get('cache-control'),body:await response.json()};
  };
}
const count=(db,table)=>db.sql.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
async function untilReady(ask,search){
  for(let tries=1;tries<=10;tries++){
    const answer=await ask(search);
    if(answer.status!==202)return {...answer,tries};
    assert.equal(answer.cache,'no-store');
    assert.equal(answer.body.loading,true);
  }
  throw new Error('The database never became ready.');
}

test('the first visitors fill the database, a few parts at a time',async()=>{
  const db=fakeD1();
  const ask=worker(db);
  const yale=await ask('?college=130794');
  assert.equal(yale.status,200);
  assert.equal(yale.body.file.short,'Yale University');
  assert.deepEqual(yale.body.file.answers,answers.get(1307942025));
  assert.equal(count(db,'cds_colleges'),colleges.length);
  assert.ok(count(db,'cds_answers')<colleges.length,'one college needs only its own part');
  const list=await untilReady(ask,'');
  assert.equal(list.body.colleges.length,colleges.length);
  assert.deepEqual(plain(list.body.colleges.map(college=>({...college,values:null})).sort((a,b)=>a.id-b.id)),plain(collegeRows.map(college=>({...college,values:null})).sort((a,b)=>a.id-b.id)));
  assert.deepEqual(list.body.colleges.find(college=>college.id===130794).values,plain(collegeRows.find(college=>college.id===130794).values));
  const question=await untilReady(ask,'?codes=C.125,H.605');
  assert.ok(question.tries>1,'answers of all colleges take several requests');
  assert.equal(question.body.rows.length,colleges.length);
  assert.deepEqual(question.body.items.map(item=>item.code),['C.125','H.605']);
  for(const {id,answers:given} of question.body.rows)assert.deepEqual(given['C.125'],answers.get(documents.find(row=>row[1]===id)[0])['C.125']??null);
  assert.equal(count(db,'cds_answers'),colleges.length);
  assert.equal(count(db,'cds_key_values'),keyValues.length);
  assert.equal(count(db,'cds_notes'),notes.length);
  // A new Worker instance finds everything in place.
  assert.equal((await worker(db)('?codes=A.101')).status,200);
});

test('new data, or a new table layout, replaces the old rows',async()=>{
  const db=fakeD1();
  await untilReady(worker(db),'?codes=C.125');
  db.sql.exec("UPDATE cds_colleges SET name='Old name'; ALTER TABLE cds_documents DROP COLUMN remark");
  const ask=worker(db,'newer');
  const list=await untilReady(ask,'');
  assert.ok(list.body.colleges.every(college=>college.name!=='Old name'));
  assert.equal(count(db,'cds_answers'),0,'answers of the old version are gone');
  assert.equal((await untilReady(ask,'?codes=C.125')).body.rows.length,colleges.length);
  assert.equal(count(db,'cds_key_values'),keyValues.length);
});

test('two visitors never load the same part, and a load that died is taken over',async()=>{
  const db=fakeD1();
  await untilReady(worker(db),'');
  db.sql.exec(`UPDATE cds_parts SET loaded=0, started=${Math.floor(Date.now()/1000)} WHERE name='key-values'`);
  assert.equal((await worker(db)('')).status,202,'someone else is loading');
  db.sql.exec(`UPDATE cds_parts SET started=started-60 WHERE name='key-values'`);
  assert.equal((await worker(db)('')).status,200);
  assert.equal(count(db,'cds_key_values'),keyValues.length);
});

test('missing rows are loaded again instead of shown as empty',async()=>{
  const db=fakeD1();
  const ask=worker(db);
  const [first,second]=manifest.answerParts[0]; // two colleges of the same part
  await untilReady(ask,`?college=${first}`);
  db.sql.exec('DELETE FROM cds_colleges; DELETE FROM cds_parts');
  assert.equal((await ask(`?college=${second}`)).status,202);
  assert.equal((await untilReady(ask,`?college=${second}`)).body.file.id,second);
});

test('bad requests and a missing database get a clear answer',async()=>{
  const ask=worker(fakeD1());
  assert.equal((await ask('?college=abc')).status,400);
  assert.deepEqual((await ask('?college=999999')).body,{file:null});
  assert.equal((await ask('?codes=')).status,400);
  assert.equal((await ask("?codes=X.nothing,C.125') --")).status,400);
  assert.equal((await worker(undefined)('')).status,503);
  assert.equal((await worker({prepare(){throw new Error('down')}})('')).status,502);
});

test('pages wait while the database fills up',async()=>{
  const quick={setTimeout:done=>setTimeout(done,0)};
  const {loadCds}=loader({globals:quick})('app/cds-load.ts');
  let calls=0;
  const fetcher=async()=>++calls<3?Response.json({loading:true},{status:202}):Response.json({colleges:[]});
  assert.deepEqual(plain(await loadCds('/api/cds',new AbortController().signal,fetcher)),{colleges:[]});
  assert.equal(calls,3);
  await assert.rejects(loadCds('/api/cds',new AbortController().signal,async()=>Response.json({loading:true},{status:202})),/still being prepared/);
  const stopped=new AbortController();
  stopped.abort();
  await assert.rejects(loadCds('/api/cds',stopped.signal,fetcher),/Aborted/);
});

test('prices are for international students, and the lower price for Americans stands next to them',()=>{
  const {pricesOf}=load('app/prices.ts');
  const college=new Map(documents.map(([id,collegeId])=>[id,collegeId]));
  const ownership=new Map(colleges.map(([id,,,,,,type])=>[id,type]));
  const all=new Map();
  for(let part=1;part<=8;part++)for(const [id,answers] of read(`answers-${part}`))all.set(college.get(id),answers);
  const purdue=pricesOf(all.get(243780));
  assert.deepEqual(plain(purdue.lines.map(line=>[line.label,line.international,line.american])),[['Tuition',31830,28520],['Required fees',274,274],['Food and housing',16734,16734]]);
  assert.deepEqual([purdue.paid.international,purdue.paid.american,purdue.total.international,purdue.total.american,purdue.twoPrices],[48838,45528,52698,49388,true]);
  let shown=0;
  for(const [id,answers] of all){
    const prices=pricesOf(answers);
    if(!prices)continue;
    shown++;
    if(answers['X.cost_intl'])assert.equal(Math.round(prices.paid.international),Math.round(answers['X.cost_intl'][0]),String(id));
    if(ownership.get(id)!==1)assert.equal(prices.twoPrices,false,`${id} is private`);
    if(prices.twoPrices)assert.ok(prices.paid.international>prices.paid.american,`${id}: nobody pays less than an American from another state`);
    if(prices.total)assert.ok(prices.total.international>prices.paid.international);
  }
  assert.ok(shown>=100);
});

test('a price has the right year: 16 colleges put the 2025–26 price under a 2026–27 heading, and USC an even older one',()=>{
  // Compared with the 2025–26 tuition and fees that every college reports to the US government (College Scorecard, 28 December 2026).
  const {pricesOf}=load('app/prices.ts');
  const year=new Map(documents.map(row=>[row[1],row[6]]));
  for(const id of [115409,121257,130697,134130,160755,161004,163286,164465,164988,173902,182670,190099,216287,228778,236948,243744])assert.equal(year.get(id),'2025-2026',String(id));
  for(const id of [110635,121345,130590,199120,212911,123961,243780])assert.equal(year.get(id),'2026-2027',String(id));
  const usc=answers.get(1239612025);
  const {lines,paid,total}=pricesOf(usc);
  assert.deepEqual([lines[0].international,lines[1].international,paid.international,total],[75384,1952,99288,null]);
  assert.equal(usc['G.101'][1],null,'the number is not on a page of the file');
  assert.ok(notes.some(([id,question])=>id===123961&&question==='G1'));
});
