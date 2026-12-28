// Rankings: the QS and Leiden tables, lists in their order put together from OpenAlex answers, and the places of US colleges.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const ts=require('typescript');
const seen=new Map();
const load=file=>{
  if(seen.has(file))return seen.get(file);
  const exports={};seen.set(file,exports);
  const {outputText}=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
  vm.runInNewContext(outputText,{exports,URL,URLSearchParams,Intl,Map,Set,DataView,require:name=>{
    if(!name.startsWith('.'))return {useState:()=>[],useEffect(){},useRef:()=>({}),jsx(){},jsxs(){},Fragment:null};
    const target=path.join(path.dirname(file),name);
    if(target.endsWith('.json'))return {__esModule:true,default:JSON.parse(fs.readFileSync(target,'utf8'))};
    return load(fs.existsSync(`${target}.ts`)?`${target}.ts`:`${target}.tsx`);
  }});
  return exports;
};
const plain=value=>JSON.parse(JSON.stringify(value));
const qs=load('app/qs.ts');const world=load('app/world-lib.ts');const {orderedPage}=load('app/world-order.ts');const qsPage=(query,ask)=>orderedPage(query,qs.QS_ORDER,ask);const leiden=load('app/leiden.ts');const {FIELDS,FIELD_KEYS,LEIDEN}=load('app/leiden-fields.ts');const arts=load('app/liberal-arts.ts');const us=load('app/us-standing.ts');const colleges=load('app/colleges-lib.ts');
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

test('the Leiden table is whole, every university is found once and every field is in order',()=>{
  const lines=plain(leiden.LEIDEN_LINES);
  assert.equal(lines.length,2963);
  assert.ok(lines.length<LEIDEN.universities);
  assert.equal(new Set(lines.map(line=>line.ror)).size,lines.length);
  const ids=lines.map(line=>line.college).filter(Boolean);
  assert.equal(new Set(ids).size,ids.length);
  for(const line of lines){
    assert.match(line.ror,/^0[a-z0-9]{8}$/,line.name);assert.match(line.country,/^[A-Z]{2}$/);
    assert.ok(line.ranks.all,line.name);
    for(const {share} of Object.values(line.ranks))assert.ok(share>0&&share<30,line.name);
  }
  for(const field of FIELD_KEYS){
    // Places go from 1 to the last without a gap, and a better place never has a smaller share.
    const placed=lines.filter(line=>line.ranks[field]?.place).sort((a,b)=>a.ranks[field].place-b.ranks[field].place);
    assert.deepEqual(placed.map(line=>line.ranks[field].place),placed.map((_,i)=>i+1),field);
    placed.forEach((line,i)=>{if(i)assert.ok(line.ranks[field].share<=placed[i-1].ranks[field].share,`${field} ${line.name}`)});
    assert.equal(FIELDS[field].of,placed.length,`${field}: app/leiden-fields.ts says another number`);
  }
});

test('both tables mean the same university by the same record, ID and country',()=>{
  const other=new Map(plain(leiden.LEIDEN_LINES).map(line=>[line.ror,line]));let both=0;
  for(const line of qs.QS_LINES){
    const same=other.get(line.ror);
    if(!same)continue;
    both++;assert.equal(same.country,line.country,line.name);assert.equal(same.college,line.college,line.name);
  }
  assert.ok(both>1300,String(both));
});

test('Leiden places are found by record and by College Scorecard ID, and lists follow the field',async()=>{
  const mit=plain(leiden.leidenRanks('https://ror.org/042nb2s44'));
  assert.deepEqual(mit,plain(leiden.leidenRanksOfCollege(166683)));
  assert.deepEqual([mit.all.place,mit.all.share,mit.social.place],[1,23,1]);
  // Rockefeller has the highest share and too few papers for a place.
  assert.deepEqual(plain(leiden.leidenPlace('https://ror.org/0420db125','all')),{place:null,share:29});
  assert.equal(leiden.leidenRanks('https://ror.org/000000000'),null);
  assert.equal(leiden.leidenRanksOfCollege(168342),null);
  const math=leiden.leidenOrder('math');const lines=plain(math.lines({country:'',region:''}));
  assert.equal(lines.length,FIELDS.math.of);assert.match(lines[0].name,/^Nanyang/);
  assert.equal(math.at(`https://ror.org/${lines[7].ror}`),7);assert.equal(math.at('https://ror.org/0420db125'),Infinity);
  assert.ok(plain(math.lines({country:'HK',region:''})).every(line=>line.country==='HK'));
  assert.ok(plain(math.lines({country:'',region:'asia'})).some(line=>line.country==='HK'));
  // Hong Kong: the ranked ones first, then everyone else.
  const hk=plain(math.lines({country:'HK',region:''}));const others=Array.from({length:20},(_,i)=>row(`1${String(i).padStart(8,'0')}`,900-i));
  const page=await orderedPage({...world.EMPTY_WORLD_QUERY,sort:'leiden',field:'math',country:'HK'},math,openAlex([...hk.map((line,i)=>row(line.ror,1000-i)),...others]));
  assert.deepEqual(plain(page.rows).slice(0,hk.length+1).map(r=>r.ror.slice(-9)),[...hk.map(line=>line.ror),others[0].ror.slice(-9)]);
  assert.deepEqual([page.total,page.ranked],[hk.length+20,hk.length]);
});

test('every ranked country belongs to one continent',()=>{
  const {countriesOf}=load('app/continents.ts');
  const all=['asia','europe','north_america','south_america','africa','oceania'].flatMap(region=>plain(countriesOf({country:'',region})));
  assert.equal(new Set(all).size,all.length);
  for(const line of [...qs.QS_LINES,...leiden.LEIDEN_LINES])assert.ok(all.includes(line.country),line.country);
});

test('the field is part of the address only in the Leiden order',()=>{
  const read=text=>plain(world.parseWorldQuery(new URLSearchParams(text)));
  assert.deepEqual([read('sort=leiden&field=math').field,read('sort=leiden').field,read('field=math').field,read('sort=leiden&field=magic').field],['math','all','all','all']);
  assert.equal(world.worldQueryToSearch(read('sort=leiden&field=math&country=HK')),'country=HK&sort=leiden&field=math');
  assert.equal(world.worldQueryToSearch(read('sort=leiden&field=all')),'sort=leiden');
});

test('the first ten of each field on /rankings are those of the table',()=>{
  const top=JSON.parse(fs.readFileSync('app/rankings/fields.json','utf8'));
  assert.deepEqual(Object.keys(top).sort(),[...FIELD_KEYS].sort());
  for(const [field,rows] of Object.entries(top)){
    const lines=plain(leiden.leidenOrder(field).lines({country:'',region:''})).slice(0,10);
    assert.deepEqual(rows.map(r=>[r.name,r.country,r.share]),lines.map(line=>[line.name,line.country,line.ranks[field].share]),field);
    rows.forEach((r,i)=>{assert.match(r.href,lines[i].college?new RegExp(`^/colleges/${lines[i].college}$`):/^\/universities\/I\d+$/);assert.match(r.website,/^https?:\/\//)});
  }
});

test('liberal arts colleges stand in order by the average of three places',()=>{
  const {colleges:rows}=JSON.parse(fs.readFileSync('app/rankings-data/liberal-arts.json','utf8'));
  const list=plain(arts.ARTS);
  assert.equal(rows.length,192);assert.equal(list.length,rows.filter(r=>r[2]!=null&&r[3]!=null&&r[4]!=null).length);
  const sum=college=>college.admit.place+college.graduate.place+college.earn.place;
  list.forEach((college,i)=>{if(!i)return assert.equal(college.place,1);const before=list[i-1];assert.ok(sum(college)>=sum(before));assert.equal(college.place,sum(college)===sum(before)?before.place:i+1,college.name)});
  const top=list.slice(0,15).map(college=>college.name).join();
  for(const name of ['Williams College','Amherst College','Pomona College','Swarthmore College','Bowdoin College'])assert.ok(top.includes(name),name);
  // By hand: A, B and C each have the places 1, 2 and 3 in some order, D is last in all, E keeps its pay to itself.
  const five=plain(us.overall([[1,'A',.1,.8,60000],[2,'B',.2,.95,50000],[3,'C',.3,.9,70000],[4,'D',.4,.7,40000],[5,'E',.01,.99,null]]));
  assert.deepEqual(five.map(c=>[c.name,c.place]),[['A',1],['B',1],['C',1],['D',4]]);
  assert.deepEqual(plain(arts.artsPlace(168342)),{place:2,of:187,graduate:.9525,earn:95954});
  assert.equal(arts.artsPlace(164155).place,null,'the Naval Academy does not publish pay');
  assert.equal(arts.artsPlace(166027),null,'Harvard is not a liberal arts college');
  assert.deepEqual(plain(arts.inArtsOrder([{id:164155,name:'Navy'},{id:165015,name:'Unknown'},{id:168342,name:'Williams'}])).map(c=>c.name),['Williams','Navy','Unknown']);
});

test('the liberal arts list keeps its own order and its filters in the address and in the request',()=>{
  const read=text=>plain(colleges.parseListQuery(new URLSearchParams(text)));
  assert.deepEqual([read('list=arts').sort,read('list=arts&sort=qs').sort,read('sort=arts').sort,read('list=arts&sort=name').sort],['arts','arts','selective','name']);
  assert.equal(colleges.queryToSearch(read('list=arts&state=ME')),'state=ME&list=arts');
  assert.equal(colleges.apiSearch(read('list=arts&state=ME'),[]),'state=ME&list=arts');
  assert.equal(colleges.apiSearch(read('list=ivy'),[]).startsWith('ids='),true);
  const p=new URL(colleges.buildListUrl(read('list=arts&state=ME&sort=name'),'KEY')).searchParams;
  assert.deepEqual([p.get('school.carnegie_basic'),p.get('school.state'),p.get('sort')],['21','ME','school.name:asc']);
  assert.equal(new URL(colleges.buildListUrl(read('state=ME'),'KEY')).searchParams.get('school.carnegie_basic'),null);
});

test('icons: the website of a university becomes a few addresses of two icon services and its own, and nothing else gets through',()=>{
  const icons=load('app/site-icons.ts');
  assert.deepEqual(['https://www2.oakwood.edu/','http://www.tsinghua.edu.cn/en/','https://u-tokyo.ac.jp','ftp://x','',null,'https://localhost/','https://127.0.0.1/'].map(icons.hostOf),['oakwood.edu','tsinghua.edu.cn','u-tokyo.ac.jp','','','','','']);
  assert.deepEqual(['web.mit.edu','eng.hit.edu.cn','ox.ac.uk','ethz.ch','univ-paris1.fr','manchester.unh.edu'].map(icons.baseOf),['mit.edu','hit.edu.cn','ox.ac.uk','ethz.ch','univ-paris1.fr','unh.edu']);
  assert.deepEqual(['stanford.edu','a','evil.com/x','x.edu:80','../x.edu','X.EDU','-a.edu',null].map(value=>icons.parseHost(value)),['stanford.edu',null,null,null,null,null,null,null]);
  const sizes=host=>plain(icons.iconSources(host)).map(urls=>urls.length);
  assert.deepEqual([sizes('stanford.edu'),sizes('web.mit.edu')],[[3,2,2],[6,4,4]]);
  assert.deepEqual(plain(icons.iconSources('stanford.edu')).map(urls=>[...new Set(urls.map(url=>new URL(url).host))]),[['t3.gstatic.com'],['icons.duckduckgo.com'],['stanford.edu','www.stanford.edu']]);
  const png=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,128,0,0,0,128,8]);
  assert.deepEqual([icons.iconWidth(png),icons.iconWidth(Uint8Array.from([255,216])),icons.isIcon('image/png; charset=x'),icons.isIcon('image/svg+xml'),icons.isIcon('text/html'),icons.isIcon(null)],[128,1,true,false,false,false]);
});

test('icons: the route asks the next source when one has nothing, keeps the answer, and a kept answer can still get headers',async()=>{
  const {outputText}=ts.transpileModule(fs.readFileSync('app/api/icon/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const kept=new Map();const asked=[];const exports={};let has='icons.duckduckgo.com';
  const png='data:image/png;base64,'+Buffer.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,64,0,0,0,64,8]).toString('base64');
  // Like Cloudflare, the cache gives answers with locked headers: so does fetch.
  const cache={match:async key=>kept.has(key.url)?fetch(kept.get(key.url)):undefined,put:async(key,answer)=>{kept.set(key.url,answer.ok?png:'data:text/plain,none')}};
  vm.runInNewContext(outputText,{exports,require:()=>load('app/site-icons.ts'),URL,Request,Response,Uint8Array,AbortSignal,caches:{default:cache},
    fetch:async url=>{const {host}=new URL(url);asked.push(host);return host===has?fetch(png):new Response('no',{status:404,headers:{'Content-Type':'image/png'}})}});
  const get=site=>exports.GET(new Request(`https://novara.test/api/icon?site=${site}`));
  let answer=await get('stanford.edu');
  assert.deepEqual([answer.status,answer.headers.get('content-type'),[...new Set(asked)]],[200,'image/png',['t3.gstatic.com','icons.duckduckgo.com']]);
  assert.equal((await answer.arrayBuffer()).byteLength,25);
  asked.length=0;answer=await get('stanford.edu');
  assert.equal(asked.length,0,'the kept icon is used');
  assert.doesNotThrow(()=>answer.headers.set('X-Test','1'));
  has='';answer=await get('nothing.uz');
  assert.deepEqual([answer.status,answer.headers.get('cache-control')],[404,'public, max-age=3600']);
  assert.equal((await get('evil.com/x')).status,400);
});
