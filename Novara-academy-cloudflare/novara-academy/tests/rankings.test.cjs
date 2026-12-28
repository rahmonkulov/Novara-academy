// Rankings: the QS table, lists in its order put together from OpenAlex answers, and the places of US colleges.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');
const seen=new Map();
const load=file=>{
  if(seen.has(file))return seen.get(file);
  const exports={};seen.set(file,exports);
  const {outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
  vm.runInNewContext(outputText,{exports,URL,URLSearchParams,Intl,Map,Set,require:name=>{
    if(!name.startsWith('.'))return {useState:()=>[],useEffect(){},useRef:()=>({}),jsx(){},jsxs(){},Fragment:null};
    const target=path.join(path.dirname(file),name);
    if(target.endsWith('.json'))return {__esModule:true,default:JSON.parse(fs.readFileSync(target,'utf8'))};
    return load(fs.existsSync(`${target}.ts`)?`${target}.ts`:`${target}.tsx`);
  }});
  return exports;
};
const plain=value=>JSON.parse(JSON.stringify(value));
const qs=load('app/qs.ts');const world=load('app/world-lib.ts');const {qsPage}=load('app/world-qs.ts');const us=load('app/us-standing.ts');const colleges=load('app/colleges-lib.ts');
const {showQs}=load('app/qs-credit.tsx');

test('the QS table is whole, in order, and every university is found once',()=>{
  assert.equal(qs.QS_LINES.length,1504);
  const start=rank=>Number(/\d+/.exec(rank)[0]);
  qs.QS_LINES.forEach((line,i)=>{
    assert.match(line.rank,/^=?\d+$|^\d+-\d+$|^1401\+$/,line.name);
    if(i)assert.ok(start(line.rank)>=start(qs.QS_LINES[i-1].rank),line.name);
    assert.match(line.country,/^[A-Z]{2}$/);
    if(line.ror)assert.match(line.ror,/^0[a-z0-9]{8}$/,line.name);
  });
  const records=qs.QS_LINES.map(line=>line.ror).filter(Boolean);
  assert.equal(new Set(records).size,records.length);
  assert.equal(records.length,1503,'Rutgers Newark has no record of its own');
  const ids=qs.QS_LINES.map(line=>line.college).filter(Boolean);
  assert.equal(new Set(ids).size,ids.length);
  assert.equal(ids.length,183);
  // A number stands alone, or all who share it have "=".
  const count={};for(const {rank} of qs.QS_LINES)count[rank]=(count[rank]||0)+1;
  for(const [rank,n] of Object.entries(count)){if(/^\d+$/.test(rank))assert.equal(n,1,rank);if(rank[0]==='=')assert.ok(n>1,rank)}
});

test('a rank is found by ROR record, by College Scorecard ID and under the old name of a university',()=>{
  assert.equal(qs.qsRank('https://ror.org/042nb2s44'),'1'); // MIT
  assert.equal(qs.qsRankOfCollege(166683),'1');
  assert.equal(qs.qsRankOfCollege(182670),'=270'); // Dartmouth
  assert.equal(qs.qsRankOfCollege(164465),null); // Amherst is not in the table
  assert.equal(qs.qsRank('https://ror.org/00892tw58'),qs.qsRank('https://ror.org/028g18b61')); // the University of Adelaide became Adelaide University
  assert.equal(qs.qsRank(undefined),null);
  assert.deepEqual(['=270','701-710','1401+','5'].map(showQs),['270','701–710','1401+','5']);
  for(const id of colleges.IVY_LEAGUE_IDS)assert.ok(qs.qsRankOfCollege(id),String(id));
});

test('the table is cut by country and region',()=>{
  const names=place=>plain(qs.qsLines({country:'',region:'',...place})).map(line=>line.name);
  assert.equal(names({country:'UZ'}).length,6);
  assert.match(names({country:'UZ'})[0],/^Tashkent Institute of Irrigation/);
  assert.equal(names({country:'HK'})[0],'The University of Hong Kong');
  assert.equal(names({}).length,1503);
  // The six continents have every line once, and the Middle East is part of them.
  const continents=['asia','europe','north_america','south_america','africa','oceania'].map(region=>names({region}).length);
  assert.equal(continents.reduce((a,b)=>a+b),1503);
  assert.ok(names({region:'middle_east'}).includes('KFUPM'));
  assert.ok(!names({region:'europe'}).includes('Farabi University'));
});

// A small OpenAlex: `all` are the universities of one country, the most cited first.
const row=(ror,cited,type='education')=>({id:`https://openalex.org/I${cited}`,ror:`https://ror.org/${ror}`,display_name:ror,cited_by_count:cited,type});
const openAlex=(all,log=[])=>async url=>{
  const p=new URL(url).searchParams;const filter=p.get('filter');log.push(filter);
  const per=Number(p.get('per_page'));const page=Number(p.get('page')||1);
  if(filter.startsWith('ror:')){const wanted=filter.slice(4).split('|');assert.ok(wanted.length<=100);return {results:all.filter(r=>wanted.includes(r.ror.slice(-9))).reverse()}}
  const list=all.filter(r=>r.type==='education').sort((a,b)=>b.cited_by_count-a.cited_by_count);
  return {meta:{count:list.length},results:list.slice((page-1)*per,page*per)};
};

test('a country shows what QS ranks first and then everyone else by research, each once, on any page',async()=>{
  for(const country of ['UZ','GB','FR','AM','KE']){
    const lines=plain(qs.qsLines({country,region:''}));
    // The ranked ones are spread over the list by research, one of them far down and one filed as a facility.
    const ranked=lines.map((line,i)=>row(line.ror,i===2?4:100000-i*1713,i===1?'facility':'education'));
    const others=Array.from({length:310},(_,i)=>row(`1${String(i).padStart(8,'0')}`,99000-i*300));
    const ask=openAlex([...ranked,...others]);
    const got=[];let answer;
    for(let page=0;page<40;page++){
      answer=await qsPage({...world.EMPTY_WORLD_QUERY,country,page},ask);
      assert.equal(answer.total,lines.length+310,`${country} total on page ${page}`);
      assert.equal(answer.ranked,lines.length);
      if(!answer.rows.length)break;
      got.push(...answer.rows.map(r=>r.ror.slice(-9)));
    }
    assert.deepEqual(got,[...lines.map(line=>line.ror),...others.map(r=>r.ror.slice(-9))],country);
  }
});

test('a country without a ranked university, the world and a search',async()=>{
  const others=Array.from({length:30},(_,i)=>row(`1${String(i).padStart(8,'0')}`,900-i));
  const none=await qsPage({...world.EMPTY_WORLD_QUERY,country:'TJ'},openAlex(others));
  assert.deepEqual([none.total,none.ranked,none.rows.length],[30,0,24]);
  const log=[];const lines=plain(qs.qsLines({country:'',region:''}));
  const everywhere=await qsPage({...world.EMPTY_WORLD_QUERY,page:1},openAlex(lines.map((line,i)=>row(line.ror,5000-i)),log));
  assert.deepEqual(plain(everywhere.rows).map(r=>r.ror.slice(-9)),lines.slice(24,48).map(line=>line.ror));
  assert.deepEqual([everywhere.total,everywhere.ranked,log.length],[1503,1503,1]);
  const [mit,oxford]=['042nb2s44','052gg0110'];
  const search=await qsPage({...world.EMPTY_WORLD_QUERY,q:'university'},openAlex([row('100000001',9),row(oxford,8),row('100000002',7),row(mit,6)]));
  assert.deepEqual(plain(search.rows).map(r=>r.ror.slice(-9)),[mit,oxford,'100000001','100000002']);
  assert.deepEqual([search.total,search.ranked,search.found],[4,2,4]);
});

test('US places count only colleges that report the number, and equal numbers share a place',()=>{
  const rows=[[1,'A',.05,.95,90000],[2,'B',.04,.9,null],[3,'C',.05,.97,70000],[4,'D',null,.5,120000]];
  const [a,b,d]=plain(us.standingOf(rows,[1,2,4,99]));
  assert.deepEqual([a.admit,a.graduate,a.earn],[{place:2,of:3,value:.05},{place:2,of:4,value:.95},{place:2,of:3,value:90000}]);
  assert.deepEqual([b.admit.place,b.earn,d.admit],[1,null,null]);
  assert.deepEqual([1,2,3,4,11,12,13,21,112,1022].map(us.ordinal),['1st','2nd','3rd','4th','11th','12th','13th','21st','112th','1,022nd']);
  // Dartmouth and Amherst need the explanation, Harvard and a college that is low everywhere do not.
  assert.deepEqual([['=270',12],[null,20],['5',2],['1001-1200',400]].map(([rank,place])=>us.differs(rank,{place,of:1389,value:.1})),[true,true,false,false]);
});

test('requests for US lists in the QS order keep the filters that the student chose',()=>{
  const query=colleges.parseListQuery(new URLSearchParams('sort=qs&state=NY&control=private&sel=under10'));
  const p=new URL(colleges.buildAmongUrl([190150,190415],query,0,'KEY')).searchParams;
  assert.deepEqual([p.get('id'),p.get('school.state'),p.get('school.ownership'),p.get('latest.admissions.admission_rate.overall__range'),p.get('per_page')],['190150,190415','NY','2','0..0.0999','100']);
  assert.equal(p.get('school.degrees_awarded.predominant'),null);
  // College Scorecard does not know the order, so any other request falls back to the usual one.
  assert.equal(new URL(colleges.buildListUrl(query,'KEY')).searchParams.get('sort'),'latest.admissions.admission_rate.overall:asc');
  assert.equal(new URL(world.buildWorldListUrl(world.EMPTY_WORLD_QUERY)).searchParams.get('sort'),'cited_by_count:desc');
});

test('names in the chart keep their order and never cover each other',()=>{
  const {spread}=load('app/rankings/slope-chart.tsx');
  const {rows}=JSON.parse(fs.readFileSync('app/rankings/ivy.json','utf8'));
  for(const key of ['qs','admit','graduate','earn']){
    const ranks=rows.map(r=>r[key]);const at=[...spread(ranks)];
    const order=ranks.map((_,i)=>i).sort((a,b)=>ranks[a]-ranks[b]);
    order.forEach((i,n)=>{if(n)assert.ok(at[i]-at[order[n-1]]>=29.99,`${key} ${i}`);assert.ok(at[i]>=20&&at[i]<=500,`${key} ${at[i]}`)});
  }
  for(const row of rows)assert.equal(Number(showQs(qs.qsRankOfCollege(row.id))),row.qs,row.name);
});
