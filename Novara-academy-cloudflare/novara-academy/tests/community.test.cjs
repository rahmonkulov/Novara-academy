// The community: accounts, posts, answers, votes, reports, universities and leaving, on a real SQLite database.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const {DatabaseSync}=require('node:sqlite');const ts=require('typescript');
const webcrypto=globalThis.crypto;

// Loads a TypeScript module with everything it imports. `fakes` replaces modules by the end of their name.
function loader({fakes={},globals={}}={}){
  const seen=new Map();
  const load=file=>{
    if(seen.has(file))return seen.get(file);
    const exports={};
    seen.set(file,exports);
    const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    vm.runInNewContext(code,{exports,URL,URLSearchParams,Request,Response,AbortSignal,TextEncoder,TextDecoder,atob,btoa,crypto:webcrypto,setTimeout,clearTimeout,console,...globals,require:name=>{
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
const plain=value=>JSON.parse(JSON.stringify(value));
const rules=loader()('app/community/rules.ts');
const places=loader()('app/community/first.ts');
const address=loader()('app/community/address.ts');
const format=loader()('app/community/format.ts');

// --- Rules ----------------------------------------------------------------------------------------------------

test('a US university has one community, whichever of its two pages a student is on',()=>{
  assert.deepEqual([166683,'us-166683','I63966007','I172675005','us-1','I1','x',null].map(rules.placeKey),['us-166683','us-166683','us-166683','I172675005',null,null,null,null]);
  assert.deepEqual(['us-166683','I172675005'].map(rules.placeHref),['/colleges/166683','/universities/I172675005']);
  const ids=JSON.parse(fs.readFileSync('app/community/us-ids.json','utf8'));
  assert.equal(new Set(Object.values(ids)).size,Object.keys(ids).length);
  assert.ok(Object.keys(ids).length>=290);
});

test('names: letters of any language, and nothing that sounds like a university or like us',()=>{
  for(const name of ['Aziza','Oʻtkir','Гулнора','李明','Ali Baba','sam_07'])assert.equal(rules.nameProblem(name),'',name);
  for(const name of ['A','a'.repeat(25),'Novara team','CUHK Admissions Official','Harvard University','admin1','Админ','清华大学','<b>x</b>',' x',''])assert.notEqual(rules.nameProblem(name),'',name);
  assert.equal(rules.nameKey('Ali Baba'),rules.nameKey('ali_BABA'));
});

test('text keeps its lines and loses invisible characters',()=>{
  assert.equal(rules.cleanText('  a\r\n\r\n\r\n\r\nb \u202e\u200bc\t d  '),'a\n\nb c  d');
  assert.equal(rules.cleanLine(' two\n words '),'two words');
  assert.equal(rules.cleanText('👨‍👩‍👧'),'👨‍👩‍👧');
  assert.equal(rules.cleanText(5),'');
});

test('links are found, and nothing but links',()=>{
  assert.deepEqual(plain(rules.pieces('See https://www.cuhk.edu.cn/en/, or (http://x.uz/a?b=1).')),[{text:'See '},{text:'cuhk.edu.cn/en',href:'https://www.cuhk.edu.cn/en/'},{text:', or ('},{text:'x.uz/a?b=1',href:'http://x.uz/a?b=1'},{text:').'}]);
  assert.deepEqual(plain(rules.pieces('javascript:alert(1) https://localhost/x')),[{text:'javascript:alert(1) https://localhost/x'}]);
  assert.deepEqual(['javascript:alert(1)','ftp://x.uz','https://x.uz','x.uz','https://user:pw@x.uz/'].map(rules.cleanLink),['','','https://x.uz/','','']);
  const shown=href=>plain(rules.linkParts(href));
  assert.deepEqual(shown('https://www.cuhk.edu.cn/'),{site:'cuhk.edu.cn',page:''});
  assert.deepEqual(shown('https://x.uz/%D1%82%D0%B5%D1%81%D1%82?a=1'),{site:'x.uz',page:'/тест'});
  assert.deepEqual(shown('https://x.uz/%zz%E0%A4%A'),{site:'x.uz',page:'/%zz%E0%A4%A'},'broken signs must not break the list');
  assert.deepEqual(shown('https://x.uz/%E2%80%AEgnp.exe'),{site:'x.uz',page:'/%E2%80%AEgnp.exe'},'nothing turns the direction of the text');
  assert.deepEqual(['my t.me/abc','a www.x.uz','see x.uz','IELTS 6.5'].map(rules.hasLink),[true,true,false,false]);
  assert.deepEqual(['write me: a.b@gmail.com','tg @someone','+998 90 123 45 67','IELTS 6.5, SAT 1450, 2026/2027'].map(rules.hasContact),[true,true,true,false]);
});

test('votes, answers and time decide what is popular',()=>{
  const day=86400;
  assert.ok(rules.hotOf(0,0,10*day)>rules.hotOf(3,0,8*day));
  assert.ok(rules.hotOf(20,0,8*day)>rules.hotOf(0,0,10*day));
  assert.ok(rules.hotOf(0,4,10*day)>rules.hotOf(1,0,10*day));
  assert.ok(rules.hotOf(-4,6,10*day)<rules.hotOf(0,0,10*day),'answers do not lift what people vote down');
  assert.ok(rules.hotOf(-9,0,10*day)<rules.hotOf(0,0,8.5*day),'it sinks below older posts');
  assert.deepEqual([-3,0,7].map(rules.shown),[0,0,7]);
});

test('each community has one address, and the first ones a short one',()=>{
  assert.equal(new Set(places.FIRST.flatMap(place=>[place.key,place.slug])).size,places.FIRST.length*2);
  assert.ok(places.FIRST.every(place=>rules.placeKey(place.key)===place.key&&/^[a-z][a-z-]+$/.test(place.slug)&&new URL(place.website).protocol==='https:'));
  assert.deepEqual(plain(places.FIRST_GROUPS.map(([label,list])=>[label,list.length])),[['Hong Kong',8],['Mainland China',13]]);
  assert.deepEqual(['hku','HKU','I889458895','us-166683','I63966007','nothing','',undefined,7].map(places.keyOf),['I889458895','I889458895','I889458895','us-166683','us-166683',null,null,null,null]);
  assert.deepEqual(['I889458895','I1234567'].map(places.communityHref),['/c/hku','/c/I1234567']);
  assert.equal(places.shortOf({key:'I889458895',name:'x'}),'HKU');assert.equal(places.shortOf({key:'I1234567',name:'Some University'}),'Some University');
});

test('every screen has one address, with only what is not usual in it',()=>{
  const same=href=>{const route=address.routeOf(href);return route&&address.hrefOf(route)};
  for(const href of ['/community','/community?tab=mine','/community?tab=news','/community?sort=open','/community?sort=top&t=week&topic=visa','/community?tab=news&sort=hot','/c','/c/hku','/c/hku?tab=news','/c/us-166683?sort=new','/c/abroad','/community/p000000001','/community/search?q=ielts+6.5&in=hku','/community/ask?place=hku&title=Is+it+hard%3F&topic=tests','/u/aziza','/u/aziza?show=saved','/inbox'])assert.equal(same(href),href);
  assert.deepEqual(['/community?tab=all&sort=hot','/community?tab=open','/community?q=ielts','/community?tab=news&sort=new&t=week','/c/I889458895?sort=hot','/c/hku/','/u/Ali_Baba','/community/ask?place=&topic=x'].map(same),['/community','/community?sort=open','/community/search?q=ielts','/community?tab=news','/c/hku','/c/hku','/u/alibaba','/community/ask']);
  assert.deepEqual(['/','/universities/I1','/community/p1','/community/other','/c/nowhere','/c/hku/x','/u/%E0%A4%A','/u/','/inbox/x','/account'].map(address.routeOf),Array(10).fill(null));
  assert.equal(address.hrefOf(address.routeOf('/community/search?q='+encodeURIComponent('  two   words '+'x'.repeat(80)))).length,'/community/search?q='.length+60);
});

test('text: bold, italic, lists and quotes, and everything else stays as it is',()=>{
  const {blocksOf,inlineOf,plainOf}=format;
  assert.deepEqual(plain(blocksOf('Two lines\nof text\n\n- one\n- two\n1. first\n2) second\n> a word\n> of others\nAnd on')),[{kind:'text',lines:['Two lines','of text']},{kind:'list',ordered:false,items:['one','two']},{kind:'list',ordered:true,items:['first','second']},{kind:'quote',lines:['a word','of others']},{kind:'text',lines:['And on']}]);
  assert.deepEqual(plain(inlineOf('I got **6.5 overall** and *not* 7, see https://x.uz/a.')),[{text:'I got '},{text:'6.5 overall',bold:true},{text:' and '},{text:'not',italic:true},{text:' 7, see '},{text:'x.uz/a',href:'https://x.uz/a'},{text:'.'}]);
  for(const text of ['5 * 3 * 2','a*b*c','** nothing **','snake_case_name','-5 degrees','<b>x</b>','2027 *'])assert.deepEqual(plain(inlineOf(text)),[{text}],text);
  assert.deepEqual(plain(blocksOf('-5 degrees\n2027. A year')).map(block=>block.kind),['text']);
  assert.equal(plainOf('**Yes.** I *think*:\n\n- one\n- two\n> old'),'Yes. I think:\none\ntwo\nold');
});

test('a work email belongs to the website of the university',()=>{
  assert.equal(rules.sameUniversity('office@admissions.cuhk.edu.cn','https://www.cuhk.edu.cn/en'),true);
  assert.equal(rules.sameUniversity('a@mit.edu','http://web.mit.edu/'),true);
  assert.equal(rules.sameUniversity('a@gmail.com','https://www.cuhk.edu.cn/en'),false);
  assert.equal(rules.sameUniversity('a@evil-cuhk.edu.cn','https://www.cuhk.edu.cn/en'),false);
  assert.deepEqual(['ugadmin@ust.hk','a@connect.ust.hk','a@connect.hku.hk'].map(mail=>rules.sameUniversity(mail,'https://hkust.edu.hk/')),[true,true,false]);
  assert.deepEqual(['a@b.uz','a b@c.uz','a@b','@c.uz','a@b.uz\nx','a?bcc=x@b.uz'].map(rules.isEmail),[true,false,false,false,false,false]);
  assert.deepEqual(['2027-01-15','2027-02-30','15.01.2027','1999-01-01'].map(rules.parseDay),['2027-01-15','','','']);
  assert.equal(rules.showDay('2027-01-15'),'Friday, January 15, 2027');
});

// --- A copy of the site ----------------------------------------------------------------------------------------

function fakeD1(sql=new DatabaseSync(':memory:')){
  const statement=(query,args=[])=>{
    const numbered=/\?\d/.test(query);
    const run=()=>sql.prepare(numbered?query.replace(/\?(\d+)/g,':p$1'):query).all(...(numbered?[Object.fromEntries(args.map((value,i)=>[`p${i+1}`,value]))]:args));
    return {bind:(...values)=>statement(query,values),run:async()=>({results:run()}),all:async()=>({results:run()}),first:async()=>run()[0]??null,now:run};
  };
  return {sql,prepare:query=>statement(query),async batch(statements){
    sql.exec('BEGIN');
    try{const results=statements.map(item=>({results:item.now()}));sql.exec('COMMIT');return results}catch(error){sql.exec('ROLLBACK');throw error}
  }};
}
const CLIENT='123-test.apps.googleusercontent.com';
const base64=value=>Buffer.from(typeof value==='string'?value:JSON.stringify(value)).toString('base64url');
const newKey=async kid=>{const pair=await webcrypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);return {kid,pair,jwk:{...await webcrypto.subtle.exportKey('jwk',pair.publicKey),kid}}};
const keys=Promise.all([newKey('one'),newKey('two')]);
const SECOND=1000;const DAY=86400*SECOND;const START=Date.UTC(2026,11,28,10);
const CUHK='I172675005';

async function site(){
  const [one,two]=await keys;
  const clock={at:START};const db=fakeD1();const asked=[];const google={keys:[one.jwk]};
  class Clock extends Date{constructor(...args){super(...(args.length?args:[clock.at]))}static now(){return clock.at}}
  const fetcher=async url=>{
    asked.push(String(url));
    if(String(url).startsWith('https://www.googleapis.com/oauth2/v3/certs'))return Response.json({keys:google.keys},{headers:{'Cache-Control':'public, max-age=20000'}});
    if(String(url).includes('openalex.org'))return Response.json({id:'https://openalex.org/'+CUHK,display_name:'Chinese University of Hong Kong, Shenzhen',display_name_acronyms:['CUHKSZ'],homepage_url:'https://www.cuhk.edu.cn/en',geo:{city:'Shenzhen',country:'China',country_code:'CN'}});
    if(String(url).includes('collegescorecard'))return Response.json({results:[{id:166683,'school.name':'Massachusetts Institute of Technology','school.school_url':'web.mit.edu/'}]});
    throw new Error('no '+url);
  };
  const load=loader({fakes:{'cloudflare:workers':{env:{DATA_DB:db}},'/google-id':{GOOGLE_CLIENT_ID:CLIENT}},globals:{Date:Clock,fetch:fetcher,console:{error(...args){asked.push(args)}}}});
  const community=load('app/api/community/route.ts');const auth=load('app/api/auth/route.ts');
  const note=async(user,{key=one,head={},...claims}={})=>{
    const body=`${base64({alg:'RS256',kid:key.kid,...head})}.${base64({iss:'https://accounts.google.com',aud:CLIENT,exp:Math.floor(clock.at/1000)+3600,email_verified:true,...user,...claims})}`;
    return `${body}.${Buffer.from(await webcrypto.subtle.sign('RSASSA-PKCS1-v1_5',key.pair.privateKey,new TextEncoder().encode(body))).toString('base64url')}`;
  };
  const send=async(route,method,url,{body,cookie,origin='https://novara.test',ip='1.1.1.1'}={})=>{
    const response=await route[method](new Request('https://novara.test'+url,{method,headers:{'cf-connecting-ip':ip,...(origin&&method!=='GET'&&{origin}),...(cookie&&{cookie})},...(body!==undefined&&{body:typeof body==='string'?body:JSON.stringify(body)})}));
    return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie'),cache:response.headers.get('cache-control')};
  };
  const signIn=(credential,name,more)=>send(auth,'POST','/api/auth',{body:{credential,...(name!==undefined&&{name})},...more});
  // Reads something. 'sort=new&place=I1' is a list and 'id=p1' a post: both come as the screen that shows them.
  const read=async(search,more)=>{
    if(/^(me|notes|office|desk|corner|rail|at)=/.test(search))return send(community,'GET','/api/community?'+search,more);
    const {id,by,place,page,places,...rest}=Object.fromEntries(new URLSearchParams(search));
    const at=id?`/community/${id}`:by?`/u/${by}?${new URLSearchParams(rest)}`:rest.q?`/community/search?${new URLSearchParams({...rest,...(place&&{in:place})})}`:`${place?`/c/${place}`:'/community'}?${new URLSearchParams(rest)}`;
    const answer=await send(community,'GET','/api/community?'+new URLSearchParams({at,...(page&&{page}),...(places&&{places})}),more);
    if(id)return {...answer,status:answer.body.thread?200:404,body:answer.body.thread};
    return {...answer,body:answer.body.feed??answer.body};
  };
  // Someone with an account. `person.do` sends an action, `person.get` reads something.
  const join=async(name,email=`${name.toLowerCase()}@gmail.com`,given=name)=>{
    const credential=await note({sub:`google-${email}`,email,given_name:given});
    const {status,cookie,body}=await signIn(credential,name,{ip:email});
    assert.equal(status,200,JSON.stringify(body));
    const own=cookie.split(';')[0];
    return {name,cookie:own,do:(what,input={})=>send(community,'POST','/api/community',{body:{do:what,...input},cookie:own}),get:search=>read(search,{cookie:own})};
  };
  const visitor={do:(what,input={},more)=>send(community,'POST','/api/community',{body:{do:what,...input},...more}),get:search=>read(search)};
  const post=async(person,more={})=>{const {status,body}=await person.do('post',{title:'Is IELTS 6.5 enough for this one?',text:'I have 6.5.',...more});assert.equal(status,200,JSON.stringify(body));return body.id};
  const answer=async(person,id,text='Yes, it was enough for me.',more={})=>{const {status,body}=await person.do('answer',{post:id,text,...more});assert.equal(status,200,JSON.stringify(body));return body.id};
  return {clock,db,asked,google,one,two,note,signIn,send,auth,community,load,join,visitor,post,answer,rows:query=>db.sql.prepare(query).all()};
}
const OWNER='abduraimrahmonkulov0@gmail.com';

// --- Accounts --------------------------------------------------------------------------------------------------

test('only a fresh note from Google for this site signs anyone in',async()=>{
  const s=await site();const user={sub:'7',email:'a@gmail.com',given_name:'Aziza'};
  const status=async note=>(await s.signIn(note,'Aziza')).status;
  assert.equal(await status(await s.note(user,{aud:'another-site'})),401);
  assert.equal(await status(await s.note(user,{iss:'https://evil.example'})),401);
  assert.equal(await status(await s.note(user,{exp:Math.floor(s.clock.at/1000)-60})),401);
  assert.equal(await status(await s.note(user,{head:{alg:'none'}})),401);
  assert.equal(await status(await s.note(user,{key:{...s.two,kid:'one'}})),401,'signed with another key');
  assert.equal(await status(await s.note({...user,sub:''})),401);
  assert.equal(await status('x.y.z'),401);
  assert.equal(await status(undefined),401);
  const [head,,signature]=(await s.note(user)).split('.');
  assert.equal(await status(`${head}.${base64({iss:'https://accounts.google.com',aud:CLIENT,exp:9e9,sub:'8'})}.${signature}`),401,'changed text');
  assert.equal(s.rows('SELECT * FROM people').length,0);
  assert.equal(await status(await s.note(user)),200);
  // Google changed its keys: they are read again.
  const before=s.asked.length;s.google.keys=[s.two.jwk];
  assert.equal(await status(await s.note(user,{key:s.two})),200);
  assert.equal(s.asked.length,before+1);
});

test('a new person chooses a name first, and nothing is kept before that',async()=>{
  const s=await site();const note=await s.note({sub:'7',email:'Aziza.K@gmail.com',given_name:'Aziza'});
  let answer=await s.signIn(note);
  assert.deepEqual([answer.status,answer.body,answer.cookie],[200,{suggestion:'Aziza'},null]);
  assert.equal(s.rows('SELECT * FROM people').length+s.rows('SELECT * FROM sessions').length,0);
  assert.equal((await s.signIn(await s.note({sub:'9',given_name:'Admin'}))).body.suggestion,'');
  answer=await s.signIn(note,'  Aziza ');
  assert.match(answer.cookie,/^__Host-novara=[a-z0-9]{40}; Path=\/; Max-Age=15552000; HttpOnly; Secure; SameSite=Lax$/);
  // No email, no name from Google and no key of the session in the database.
  const kept=JSON.stringify([...s.rows('SELECT * FROM people'),...s.rows('SELECT * FROM sessions')]);
  assert.ok(!/gmail|"7"/.test(kept)&&!kept.includes(answer.cookie.slice(14,54)),kept);
  assert.equal((await s.signIn(await s.note({sub:'8'}),'aziza')).status,409,'the name is taken');
  assert.equal((await s.signIn(await s.note({sub:'8'}),'Harvard University')).status,400);
  assert.equal((await s.signIn(note)).body.ok,true,'the second time no name is needed');
  assert.equal(s.rows('SELECT * FROM people').length,1);
});

test('signing out ends the session, and another site cannot use it',async()=>{
  const s=await site();const aziza=await s.join('Aziza');
  assert.equal((await aziza.get('me=1')).body.name,'Aziza');
  assert.equal((await s.send(s.community,'POST','/api/community',{body:{do:'seen'},cookie:aziza.cookie,origin:'https://evil.example'})).status,403);
  assert.equal((await s.send(s.community,'POST','/api/community',{body:{do:'seen'},cookie:aziza.cookie,origin:''})).status,403);
  assert.equal((await s.signIn('x','y',{origin:'https://evil.example'})).status,403);
  const {cookie}=await s.send(s.auth,'DELETE','/api/auth',{cookie:aziza.cookie});
  assert.match(cookie,/Max-Age=0/);
  assert.equal((await aziza.get('me=1')).body,null);
  assert.equal((await aziza.do('seen')).status,401);
  const again=await s.join('Aziza');s.clock.at+=181*DAY;
  assert.equal((await again.get('me=1')).body,null,'a session ends after half a year');
});

test('renaming keeps the rules of names',async()=>{
  const s=await site();const aziza=await s.join('Aziza');await s.join('Bekzod');
  assert.equal((await aziza.do('rename',{name:'bekzod'})).status,409);
  assert.equal((await aziza.do('rename',{name:'Novara'})).status,400);
  assert.equal((await aziza.do('rename',{name:'AZIZA'})).status,200,'her own name in other letters');
  assert.equal((await aziza.get('me=1')).body.name,'AZIZA');
});

// --- Posts -----------------------------------------------------------------------------------------------------

test('a question goes to the feed and to the page of the university',async()=>{
  const s=await site();const aziza=await s.join('Aziza');
  assert.equal((await s.visitor.do('post',{title:'Is IELTS 6.5 enough?'})).status,401);
  const id=await s.post(aziza,{place:CUHK,topic:'tests'});
  const {posts,more}=(await s.visitor.get('sort=new')).body;
  assert.equal(more,false);
  assert.deepEqual(posts.map(({id,kind,topic,title,text,author,official,mine,vote,score,answers,place})=>({id,kind,topic,title,text,author,official,mine,vote,score,answers,place})),[{id,kind:'question',topic:'tests',title:'Is IELTS 6.5 enough for this one?',text:'I have 6.5.',author:'Aziza',official:false,mine:false,vote:0,score:0,answers:0,place:{key:CUHK,name:'Chinese University of Hong Kong, Shenzhen',sign:'CUHKSZ',country:'China',website:'https://www.cuhk.edu.cn/en'}}]);
  assert.equal((await aziza.get('sort=new')).body.posts[0].mine,true);
  assert.equal((await s.visitor.get('corner='+CUHK)).body.count,1);
  assert.equal((await s.visitor.get(`sort=new&topic=money`)).body.posts.length,0);
  assert.equal((await s.visitor.get('sort=new&place=I139264467')).body.posts.length,0);
  await s.post(aziza,{title:'A second question about it',place:CUHK});
  assert.equal(s.asked.filter(url=>String(url).includes(CUHK)).length,1,'the university is looked up once');
  assert.equal((await s.visitor.get('sort=new')).cache,'no-store');
});

test('US universities: a post from either page lands in one place',async()=>{
  const s=await site();const aziza=await s.join('Aziza');
  await s.post(aziza,{place:'I63966007',title:'From the page in the world list'});await s.post(aziza,{place:'us-166683',title:'From the page of the college'});
  const {posts,count}=(await s.visitor.get('corner=I63966007')).body;
  assert.equal(count,2);
  assert.deepEqual([...new Set(posts.map(post=>post.place.name))],['Massachusetts Institute of Technology']);
});

test('what cannot be posted',async()=>{
  const s=await site();const aziza=await s.join('Aziza');
  const status=async input=>(await aziza.do('post',{title:'A title that is long enough',...input})).status;
  assert.equal(await status({title:'Hello'}),400);
  assert.equal(await status({title:'x'.repeat(141)}),400);
  assert.equal(await status({text:'x'.repeat(5001)}),400);
  assert.equal(await status({place:'nowhere'}),400);
  assert.equal(await status({kind:'news',place:CUHK,text:'We moved the deadline'}),403);
  assert.equal(await status({text:'Buy at https://spam.example'}),400,'a new account cannot add links');
  s.clock.at+=DAY+SECOND;
  assert.equal(await status({text:'Read https://cuhk.edu.cn'}),200);
  assert.equal(await status({}),400,'the same title twice in a day');
  for(const n of [2,3,4,5,6])assert.equal(await status({title:`Another title, number ${n}`}),200);
  assert.equal(await status({title:'One more than a day allows'}),429);
  s.clock.at+=DAY;
  assert.equal(await status({title:'One more than a day allows'}),200);
  assert.equal((await s.send(s.community,'POST','/api/community',{body:'x'.repeat(40001),cookie:aziza.cookie})).status,413);
  assert.equal((await s.send(s.community,'POST','/api/community',{body:'{',cookie:aziza.cookie})).status,400);
  assert.equal((await aziza.do('constructor')).status,400);
});

test('the lists: hot, new, top, news, my communities, open questions and search',async()=>{
  const s=await site();const [aziza,bekzod,sam]=[await s.join('Aziza'),await s.join('Bekzod'),await s.join('Sam')];
  const old=await s.post(aziza,{title:'The older question, with votes',place:CUHK});s.clock.at+=3600*SECOND;
  const fresh=await s.post(bekzod,{title:'The newer question, without votes',place:'us-166683'});const talk=await s.post(bekzod,{kind:'talk',title:'How I chose between two offers'});
  await sam.do('vote',{id:old,value:1});await bekzod.do('vote',{id:old,value:1});await s.answer(sam,fresh);
  const ids=async(search,person=s.visitor)=>(await person.get(search)).body.posts.map(post=>post.id);
  assert.equal((await ids(''))[0],old);
  assert.equal((await ids('sort=top'))[0],old);
  assert.deepEqual((await ids('sort=new')).at(-1),old);
  assert.deepEqual(await ids('q=OLDER+votes'),[old],'all words, in any case');
  assert.deepEqual(await ids('q=question&place=us-166683'),[fresh]);
  assert.deepEqual([await ids('q=older+banana'),await ids('q=%25'),await ids('q=_')],[[],[],[]],'signs of SQL are only signs');
  assert.deepEqual(await ids('tab=open'),[old]);
  assert.deepEqual(await ids('tab=news'),[]);
  assert.deepEqual(await ids(`tab=mine&sort=new&places=${CUHK},I63966007`),[fresh,old],'a visitor sends the list along');
  assert.deepEqual(await ids('tab=mine',sam),[]);
  await sam.do('star',{pages:['I63966007'],on:true});
  assert.deepEqual(await ids('tab=mine',sam),[fresh],'the star of the world page counts for the college page');
  assert.deepEqual((await ids('by=bekzod')).sort(),[fresh,talk].sort());
  // "For you" starts with the communities of the reader, "Top" can look at the last days only.
  assert.deepEqual([(await ids(''))[0],(await ids('',sam))[0]],[old,fresh]);
  s.clock.at+=8*DAY;const late=await s.post(aziza,{title:'A question of today'});
  assert.deepEqual([await ids('sort=top&t=week'),(await ids('sort=top&t=month')).length,(await ids('sort=top')).length],[[late],4,4]);
});

test('a poll: nobody sees the numbers before choosing, and a choice stays',async()=>{
  const s=await site();const [aziza,bekzod,sam]=[await s.join('Aziza'),await s.join('Bekzod'),await s.join('Sam')];
  const status=async options=>(await aziza.do('post',{kind:'poll',title:'Which one would you choose?',options})).status;
  assert.deepEqual([await status(undefined),await status(['HKU',' ']),await status(['HKU','hku']),await status(['a','b','c','d','e','f','g']),await status(['x'.repeat(81),'y'])],Array(5).fill(400));
  const id=await s.post(aziza,{kind:'poll',title:'HKU or HKUST for economics?',options:[' HKU ','HKUST','Neither'],days:7});
  const poll=async person=>(await person.get('id='+id)).body.post.poll;const closes=START/1000+7*86400;
  assert.deepEqual(await poll(s.visitor),{options:['HKU','HKUST','Neither'],closes,mine:-1,total:0,counts:null});
  assert.equal((await s.visitor.do('choose',{id,choice:0})).status,401);
  assert.deepEqual((await bekzod.do('choose',{id,choice:1})).body,{options:['HKU','HKUST','Neither'],closes,mine:1,total:1,counts:[0,1,0]});
  await bekzod.do('choose',{id,choice:0});await sam.do('choose',{id,choice:0});
  assert.deepEqual([(await poll(bekzod)).counts,(await poll(bekzod)).mine],[[1,1,0],1],'the first choice stays');
  assert.deepEqual([(await poll(aziza)).total,(await poll(aziza)).counts],[2,null],'also its author has to choose first');
  assert.deepEqual(await Promise.all([3,-1,0.5,'0',undefined].map(async choice=>(await aziza.do('choose',{id,choice})).status)),Array(5).fill(400));
  assert.equal((await aziza.do('choose',{id:await s.post(aziza,{title:'Only a question here'}),choice:0})).status,400);
  s.clock.at+=8*DAY;assert.deepEqual((await poll(s.visitor)).counts,[1,1,0],'afterwards everyone sees them');
  assert.equal((await aziza.do('choose',{id,choice:0})).status,400);
  await bekzod.do('leave');assert.deepEqual((await poll(s.visitor)).counts,[1,0,0]);
});

test('posts are kept for later, a link can be shared, and general questions have a community',async()=>{
  const s=await site();const [aziza,bekzod]=[await s.join('Aziza'),await s.join('Bekzod')];const ids=async(person,search)=>(await person.get(search)).body.posts.map(post=>post.id);
  const one=await s.post(aziza,{title:'The first question here',place:CUHK});s.clock.at+=SECOND;const two=await s.post(aziza,{title:'The second question here'});
  await bekzod.do('save',{id:two,on:true});s.clock.at+=SECOND;await bekzod.do('save',{id:one,on:true});await bekzod.do('save',{id:one,on:true});
  assert.deepEqual([await ids(bekzod,'by=bekzod&show=saved'),await ids(aziza,'by=bekzod&show=saved'),await ids(s.visitor,'by=bekzod&show=saved')],[[one,two],[],[]],'what was kept last comes first, and only its owner sees it');
  assert.deepEqual((await bekzod.get('sort=new')).body.posts.map(post=>post.saved),[true,true]);
  await bekzod.do('save',{id:one,on:false});assert.deepEqual(await ids(bekzod,'by=bekzod&show=saved'),[two]);
  assert.equal((await bekzod.do('save',{id:await s.answer(bekzod,one),on:true})).status,400);
  assert.deepEqual([await ids(s.visitor,'place=abroad'),(await s.visitor.get('rail=abroad')).body.room.posts],[[two],1]);
  const link='https://www.cuhk.edu.cn/en/page';
  assert.equal((await aziza.do('post',{kind:'talk',title:'The new list of tests',link})).status,400,'not on the first day');
  s.clock.at+=DAY;const shared=await s.post(aziza,{kind:'talk',title:'The new list of tests',link});
  assert.equal((await s.visitor.get('id='+shared)).body.post.link,link);
  assert.equal((await aziza.do('post',{kind:'talk',title:'Something with a bad link',link:'javascript:alert(1)'})).status,400);
});

test('a long list comes in pages, each post once',async()=>{
  const s=await site();const people=[];for(let i=0;i<5;i++)people.push(await s.join(`Person${i}`));
  for(let i=0;i<25;i++)await s.post(people[i%5],{title:`Question number ${i} of many`});
  const [first,second]=[(await s.visitor.get('sort=new&page=0')).body,(await s.visitor.get('sort=new&page=1')).body];
  assert.deepEqual([first.posts.length,first.more,second.posts.length,second.more],[20,true,5,false]);
  assert.equal(new Set([...first.posts,...second.posts].map(post=>post.id)).size,25);
});

test('one vote for each person, up or down, none for oneself',async()=>{
  const s=await site();const [aziza,bekzod,sam]=[await s.join('Aziza'),await s.join('Bekzod'),await s.join('Sam')];const id=await s.post(aziza);
  const vote=async(person,value,item=id)=>{const {status,body}=await person.do('vote',{id:item,value});return status===200?body.score:status};
  assert.equal(await vote(aziza,1),400);
  assert.deepEqual([await vote(bekzod,1),await vote(bekzod,1),await vote(sam,1)],[1,1,2]);
  assert.deepEqual([(await bekzod.get('id='+id)).body.post.vote,(await aziza.get('id='+id)).body.post.vote],[1,0]);
  assert.equal(await vote(bekzod,-1),0,'from up to down is two steps');
  assert.equal(await vote(sam,-1),0,'nobody sees a number below 0');
  assert.equal(s.rows('SELECT score FROM posts')[0].score,-2);
  assert.deepEqual([(await sam.get('id='+id)).body.post.vote,(await s.visitor.get('')).body.posts[0].score],[-1,0]);
  assert.deepEqual([await vote(sam,0),await vote(bekzod,'1')],[0,0]);assert.equal(s.rows('SELECT * FROM votes').length,0,'only 1 and -1 are votes');
  assert.equal(await vote(bekzod,1,'p"; DROP'),404);
  // What many vote down sinks in the list, and an answer is folded.
  const other=await s.post(bekzod,{title:'A post of the same minute'});await vote(sam,-1);await vote(bekzod,-1);
  assert.deepEqual((await s.visitor.get('')).body.posts.map(post=>post.id),[other,id]);
  const reply=await s.answer(aziza,other);for(const name of ['Lola','Mira','Jasur'])await vote(await s.join(name),-1,reply);
  assert.deepEqual((await s.visitor.get('id='+other)).body.answers.map(({score,folded})=>[score,folded]),[[0,true]]);
});

test('answers, replies to answers, and who is told',async()=>{
  const s=await site();const [aziza,bekzod,sam]=[await s.join('Aziza'),await s.join('Bekzod'),await s.join('Sam')];
  const id=await s.post(aziza);const other=await s.post(aziza,{title:'Another question from me'});s.clock.at+=5*SECOND;
  const first=await s.answer(bekzod,id);s.clock.at+=5*SECOND;
  await s.answer(sam,id,'For which programme?',{parent:first});await s.answer(aziza,id,'Thank you!',{parent:first});
  assert.equal((await sam.do('answer',{post:other,text:'x y',parent:first})).status,404,'an answer to another post');
  assert.equal((await sam.do('answer',{post:'pzzzzzzzzz',text:'x y'})).status,404);
  assert.equal((await sam.do('answer',{post:id,text:' '})).status,400);
  const {post,answers}=(await s.visitor.get('id='+id)).body;
  assert.equal(post.answers,3);
  assert.deepEqual(answers.map(({author,parent})=>[author,parent]),[['Bekzod',''],['Sam',first],['Aziza',first]]);
  assert.deepEqual([(await aziza.get('me=1')).body.unread,(await bekzod.get('me=1')).body.unread,(await sam.get('me=1')).body.unread],[1,2,0]);
  const {notes}=(await bekzod.get('notes=1')).body;
  assert.deepEqual(notes.map(({kind,author,text,fresh})=>[kind,author,text,fresh]).sort(),[['answer','Aziza','Thank you!',1],['answer','Sam','For which programme?',1]]);
  s.clock.at+=5*SECOND;await bekzod.do('seen');
  assert.equal((await bekzod.get('me=1')).body.unread,0);
});

test('only the author changes a text, and deleting keeps the answers of others',async()=>{
  const s=await site();const [aziza,bekzod]=[await s.join('Aziza'),await s.join('Bekzod')];const id=await s.post(aziza);const reply=await s.answer(bekzod,id);
  assert.equal((await bekzod.do('edit',{id,title:'Something else here',text:''})).status,403);
  assert.equal((await aziza.do('edit',{id,title:'Is IELTS 6.5 enough for CUHK?',text:'Now 7.0.'})).status,200);
  assert.equal((await bekzod.do('edit',{id:reply,text:'Changed.'})).status,200);
  let thread=(await s.visitor.get('id='+id)).body;
  assert.deepEqual([thread.post.title,thread.post.text,thread.post.edited>0,thread.answers[0].text],['Is IELTS 6.5 enough for CUHK?','Now 7.0.',true,'Changed.']);
  assert.equal((await bekzod.do('remove',{id})).status,403);
  assert.equal((await aziza.do('remove',{id})).status,200);
  thread=(await s.visitor.get('id='+id)).body;
  assert.deepEqual([thread.post.status,thread.post.title,thread.post.author,thread.answers.length],['gone','','',1]);
  assert.equal((await s.visitor.get('sort=new')).body.posts.length,0);
  assert.equal((await bekzod.do('answer',{post:id,text:'More'})).status,404);
  await bekzod.do('remove',{id:reply});
  assert.equal((await s.visitor.get('id='+id)).status,404,'nothing is left to read');
});

test('a community counts its members, and tells them what the university says',async()=>{
  const s=await site();const [aziza,bekzod,mei]=[await s.join('Aziza'),await s.join('Bekzod'),await s.join('Mei')];const HKU='I889458895';
  const load=s.load('app/community/places.ts');const people=s.load('app/community/people.ts');const posts=s.load('app/community/posts.ts');
  const reader=async person=>people.personOf(s.db,person.cookie.split('=')[1]);
  await aziza.do('star',{pages:[HKU,CUHK],on:true});await bekzod.do('star',{pages:[HKU],on:true});await bekzod.do('star',{pages:['I63966007','us-166683'],on:true});
  assert.equal(s.asked.filter(url=>String(url).includes('openalex')).length,1,'names of the first communities are known, others are looked up once');
  const list=await load.readCommunities(s.db,await reader(bekzod));
  const mit=list.find(community=>community.key==='us-166683');assert.deepEqual([list.length,list[0].short,list[0].members,list[0].joined,mit.name,mit.members,mit.joined],[23,'HKU',2,true,'Massachusetts Institute of Technology',1,true],'both pages of MIT are one membership');
  assert.deepEqual([(await load.readCommunities(s.db,null)).length,(await load.readCommunities(s.db,null)).some(community=>community.joined)],[23,false],'a visitor sees the first ones and those with members');
  s.db.sql.prepare("INSERT INTO officials SELECT id,?,'Admissions',1 FROM people WHERE name='Mei'").run(HKU);
  const page=await load.readCommunity(s.db,HKU,await reader(aziza));
  assert.deepEqual([page.name,page.members,page.open,page.joined,plain(page.jobs)],['The University of Hong Kong',2,true,true,['Admissions']]);

  s.clock.at+=5*SECOND;const news=await s.post(mei,{kind:'news',place:HKU,title:'A new programme opens',text:'In September.'});
  assert.deepEqual([(await aziza.get('me=1')).body.unread,(await mei.get('me=1')).body.unread],[1,0]);
  const {notes}=(await aziza.get('notes=1')).body;assert.deepEqual(notes.map(({kind,post,place,fresh})=>[kind,post,place,fresh]),[['news',news,'HKU',1],['light',HKU,'HKU',0]]);
  s.clock.at+=5*SECOND;await aziza.do('seen');assert.equal((await aziza.get('me=1')).body.unread,0);
  await bekzod.do('star',{pages:[HKU],on:false});assert.equal((await bekzod.get('me=1')).body.unread,0,'who left is not told');

  // The pinned post stands on top of its community, and only there.
  const question=await s.post(aziza,{place:HKU,title:'How long does the visa take?'});await bekzod.do('vote',{id:question,value:1});
  const ids=async search=>(await s.visitor.get(search)).body.posts.map(post=>post.id);
  assert.deepEqual(await ids('place='+HKU),[question,news]);
  assert.equal((await aziza.do('pin',{id:news,on:true})).status,403);assert.equal((await mei.do('pin',{id:news,on:true})).status,200);
  assert.deepEqual([await ids('place='+HKU),await ids(''),(await s.visitor.get('id='+news)).body.post.pinned],[[news,question],[question,news],true]);
  assert.deepEqual(await ids('sort=new&place='+HKU),(await ids('sort=new')));
  await mei.do('pin',{id:news,on:false});assert.deepEqual(await ids('place='+HKU),[question,news]);
  assert.equal((await mei.do('pin',{id:await s.post(mei,{title:'About no university at all'}),on:true})).status,400);

  // The page with a name: what someone wrote as a person, not for a university.
  await s.answer(bekzod,question,'Four weeks.');await s.answer(mei,question,'It takes four weeks.',{official:true});
  const profile=async name=>people.readProfile(s.db,name);
  assert.deepEqual([(await profile('AZIZA')).points,(await profile('aziza')).posts,(await profile('mei')).posts,(await profile('mei')).answers],[1,1,1,0]);
  assert.equal((await aziza.get('me=1')).body.points,1);assert.equal(await profile('nobody'),null);
  assert.deepEqual((await posts.readAnswersBy(s.db,(await profile('bekzod')).id)).map(row=>[row.text,row.place]),[['Four weeks.','HKU']]);
  assert.deepEqual((await posts.readFeed(s.db,{tab:'by',author:(await profile('mei')).id},null)).posts.map(post=>post.title),['About no university at all']);
});

test('three reports hide a post until the owner looks at it',async()=>{
  const s=await site();const people=[];for(const name of ['Aziza','Bekzod','Sam','Lola'])people.push(await s.join(name));const [aziza,...others]=people;const owner=await s.join('Abduraim',OWNER);
  const id=await s.post(aziza,{text:'Bad words'});
  assert.equal((await others[0].do('report',{id})).status,400,'a reason is needed');
  await others[0].do('report',{id,reason:'Rude'});await others[0].do('report',{id,reason:'Rude again'});await others[1].do('report',{id,reason:'Rude'});
  assert.equal((await s.visitor.get('sort=new')).body.posts.length,1,'the same person counts once');
  await others[2].do('report',{id,reason:'Rude'});
  assert.equal((await s.visitor.get('sort=new')).body.posts.length,0);
  assert.deepEqual([(await s.visitor.get('id='+id)).body.post.status,(await s.visitor.get('id='+id)).body.post.text],['held','']);
  assert.equal((await aziza.get('id='+id)).body.post.text,'Bad words','the author still sees it');
  assert.equal((await owner.get('me=1')).body.waiting,1);
  const {reports}=(await owner.get('desk=1')).body;
  assert.deepEqual([reports[0].item,reports[0].count,reports[0].text,reports[0].author],[id,3,'Bad words','Aziza']);
  assert.equal((await aziza.get('desk=1')).status,403);assert.equal((await aziza.do('judge',{id,verdict:'keep'})).status,403);
  assert.equal((await owner.do('judge',{id,verdict:'keep'})).status,200);
  assert.equal((await s.visitor.get('sort=new')).body.posts.length,1);
  const reply=await s.answer(others[0],id,'Even worse words');await owner.do('report',{id:reply,reason:'Spam'});
  assert.equal((await owner.do('judge',{id:reply,verdict:'ban'})).status,200);
  assert.equal((await others[0].get('me=1')).body,null,'a closed account is signed out');
  assert.equal((await s.signIn(await s.note({sub:'google-bekzod@gmail.com',email:'bekzod@gmail.com'}))).status,403);
  assert.deepEqual([(await s.visitor.get('id='+id)).body.post.answers,(await owner.get('desk=1')).body.reports.length],[0,0]);
  // Someone who leaves takes the reports about their posts along, so none stays that nobody can decide.
  await others[1].do('report',{id,reason:'Rude'});assert.equal((await owner.get('me=1')).body.waiting,1);
  await aziza.do('leave');assert.equal((await owner.get('me=1')).body.waiting,0);
});

test('the tables are made once, and a new one is added to those that are there',async()=>{
  const s=await site();await s.visitor.get('sort=new');
  const names=()=>s.rows("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").map(row=>row.name).sort();const all=names();
  assert.equal(all.length,30);
  s.db.sql.exec('DROP TABLE messages');
  const load=loader({fakes:{'cloudflare:workers':{env:{DATA_DB:s.db}}}});assert.equal((await load('app/api/community/route.ts').GET(new Request('https://novara.test/api/community?at=/community'))).status,200,'nothing asks for the tables while they are there');
  assert.ok(!names().includes('messages'));await load('app/api/community/route.ts').POST(new Request('https://novara.test/api/community',{method:'POST',headers:{origin:'https://novara.test'},body:'{"do":"message","text":"Hello there"}'}));
  assert.deepEqual(names(),all);
  // Reading makes them too when one is missing.
  s.db.sql.exec('DROP TABLE saves');const fresh=loader({fakes:{'cloudflare:workers':{env:{DATA_DB:s.db}}}});assert.equal((await fresh('app/api/community/route.ts').GET(new Request('https://novara.test/api/community?at=/c/hku'))).status,200);assert.deepEqual(names(),all);
  // A database of the first version gets the columns that came later, and keeps its votes.
  const old=new DatabaseSync(':memory:');old.exec("CREATE TABLE votes (person TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY (person, item)) WITHOUT ROWID;INSERT INTO votes VALUES ('a','p1');CREATE TABLE places (id TEXT PRIMARY KEY, name TEXT NOT NULL, about TEXT NOT NULL DEFAULT '') WITHOUT ROWID");
  const again=()=>loader({fakes:{'cloudflare:workers':{env:{DATA_DB:fakeD1(old)}}}})('app/community/db.ts').ready(fakeD1(old));await again();await again();
  assert.deepEqual(plain(old.prepare('SELECT * FROM votes').all()),[{person:'a',item:'p1',value:1}]);
  assert.equal(old.prepare("SELECT count(*) AS n FROM pragma_table_info('places') WHERE name='pinned'").get().n,1);
});

// --- Universities -----------------------------------------------------------------------------------------------

test('a university asks for its page, the owner says yes, and then it speaks for itself',async()=>{
  const s=await site();const owner=await s.join('Abduraim',OWNER);const mei=await s.join('Mei','mei.lin@cuhk.edu.cn');const aziza=await s.join('Aziza');
  assert.equal((await owner.get('me=1')).body.admin,true);assert.equal((await mei.get('me=1')).body.admin,false);
  const ask={place:CUHK,name:'Mei Lin',job:'International admissions',email:'Mei.Lin@cuhk.edu.cn'};
  assert.equal((await mei.do('claim',{...ask,email:'mei'})).status,400);assert.equal((await mei.do('claim',{...ask,name:''})).status,400);
  let made=(await mei.do('claim',ask)).body;
  assert.deepEqual([made.byGoogle,made.same],[true,true]);assert.match(made.code,/^NOVARA-[A-Z2-9]{6}$/);
  made=(await aziza.do('claim',{...ask,name:'Not Mei Lin'})).body;assert.equal(made.byGoogle,false,'her own Google account has another email');
  assert.equal((await mei.do('post',{kind:'news',place:CUHK,title:'Applications are open now',text:'Apply until June.'})).status,403,'not before the yes');
  const {claims}=(await owner.get('desk=1')).body;
  assert.deepEqual(claims.map(({name,email,byGoogle,same})=>[name,email,byGoogle,same]),[['Mei Lin','mei.lin@cuhk.edu.cn',1,true],['Not Mei Lin','mei.lin@cuhk.edu.cn',0,true]]);
  assert.equal((await mei.do('decide',{id:claims[0].id,yes:true})).status,403);
  await owner.do('decide',{id:claims[0].id,yes:true});await owner.do('decide',{id:claims[1].id,yes:false});
  assert.equal((await owner.do('decide',{id:claims[0].id,yes:true})).status,404,'once only');
  assert.deepEqual((await mei.get('me=1')).body.offices.map(({place,job})=>[place,job]),[[CUHK,'International admissions']]);
  assert.deepEqual((await aziza.get('me=1')).body.claims.map(row=>row.status),['no']);

  const question=await s.post(aziza,{place:CUHK});await aziza.do('star',{pages:[CUHK],on:true});
  assert.equal((await aziza.get('office='+CUHK)).status,403);
  let office=(await mei.get('office='+CUHK)).body;
  assert.deepEqual([office.saved,office.questions,office.answered,office.waiting.map(post=>post.id),office.people.map(row=>row.name)],[1,1,0,[question],['Mei']]);
  await s.answer(mei,question,'Yes, 6.5 is the minimum.',{official:true});
  office=(await mei.get('office='+CUHK)).body;assert.deepEqual([office.answered,office.waiting.length],[1,0]);
  const thread=(await s.visitor.get('id='+question)).body;
  assert.deepEqual([thread.post.answered,thread.answers[0].official,thread.answers[0].job],[true,true,'International admissions']);

  assert.equal((await mei.do('post',{kind:'deadline',place:CUHK,title:'The deadline has moved',text:'You have more time.'})).status,400,'a deadline has a date');
  assert.equal((await mei.do('post',{kind:'news',place:'us-166683',title:'News of another university',text:'No.'})).status,403);
  assert.equal((await mei.do('post',{kind:'news',place:CUHK,title:'With a broken link in it',text:'See',link:'cuhk'})).status,400);
  const news=await s.post(mei,{kind:'deadline',place:CUHK,title:'The deadline has moved',text:'You have more time: https://www.cuhk.edu.cn',day:'2027-01-15',link:'https://www.cuhk.edu.cn/en'});
  assert.deepEqual((await s.visitor.get('tab=news')).body.posts.map(({id,official,day,job,link})=>[id,official,day,job,link]),[[news,true,'2027-01-15','International admissions','https://www.cuhk.edu.cn/en']]);
  // As a person she can still ask and answer without the light.
  const own=await s.post(mei,{place:CUHK,title:'What do students like here?'});assert.equal((await s.visitor.get('id='+own)).body.post.official,false);

  assert.equal((await mei.do('page',{place:CUHK,about:'We teach in English.',apply:'https://apply.cuhk.edu.cn',contact:'intl@cuhk.edu.cn'})).status,200);
  assert.equal((await aziza.do('page',{place:CUHK,about:'Hacked'})).status,403);assert.equal((await mei.do('page',{place:CUHK,apply:'javascript:alert(1)'})).status,400);
  const corner=(await s.visitor.get('corner='+CUHK)).body;
  assert.deepEqual([corner.open,corner.saved,corner.about,corner.apply,corner.contact],[true,1,'We teach in English.','https://apply.cuhk.edu.cn/','intl@cuhk.edu.cn']);

  await owner.do('dismiss',{place:CUHK,name:'Mei'});
  assert.equal((await mei.get('office='+CUHK)).status,403);assert.equal((await s.visitor.get('corner='+CUHK)).body.open,false);
  assert.equal((await s.visitor.get('id='+news)).body.post.official,true,'what the university said stays its word');
});

// Someone opens a personal link, as a new visitor or with the account that `person` has.
const open=(s,invite,{name='Mei Lin',job='Undergraduate admissions',person,...more}={})=>s.send(s.auth,'POST','/api/auth',{body:{invite,name,job},...(person&&{cookie:person.cookie}),...more});
const LINGNAN='I165488957';

test('a personal link turns the light on once, without Google and without waiting',async()=>{
  const s=await site();const owner=await s.join('Abduraim',OWNER);const aziza=await s.join('Aziza');await aziza.do('star',{pages:[LINGNAN],on:true});
  const make=async()=>{const {status,body}=await owner.do('invite',{place:LINGNAN,email:'UGadm@LN.edu.hk'});assert.equal(status,200,JSON.stringify(body));return body.path.split('/').pop()};
  assert.equal((await aziza.do('invite',{place:LINGNAN,email:'ugadm@ln.edu.hk'})).status,403);
  assert.deepEqual([(await owner.do('invite',{place:'x',email:'a@ln.edu.hk'})).status,(await owner.do('invite',{place:LINGNAN,email:'ln.edu.hk'})).status],[400,400]);
  const [first,second]=[await make(),await make()];
  assert.match(first,/^[a-z2-9]{24}$/);assert.ok(!JSON.stringify(s.rows('SELECT * FROM invites')).includes(first),'the link itself is not kept');
  const {readInvite}=s.load('app/community/invites.ts');
  assert.equal((await readInvite(s.db,first)).name,'Lingnan University');assert.equal(await readInvite(s.db,'nonsense'),null);
  assert.equal(s.rows('SELECT * FROM officials').length,0,'reading the link changes nothing');

  assert.equal((await open(s,first,{job:''})).status,400);assert.equal((await open(s,first,{name:'Lingnan University'})).status,400);assert.equal((await open(s,first,{person:owner})).status,400,'the owner cannot use it up');
  assert.equal((await open(s,first,{origin:'https://evil.test'})).status,403);
  const lit=async()=>(await s.visitor.get('at=/c')).body.rooms.find(room=>room.key===LINGNAN).open;assert.equal(await lit(),false);
  s.clock.at+=5*SECOND;const {status,body,cookie}=await open(s,first);
  assert.equal(await lit(),true,'the list says so at once');
  assert.equal(status,200,JSON.stringify(body));assert.equal(body.place,LINGNAN);assert.match(body.key,/^([a-z2-9]{4}-){3}[a-z2-9]{4}$/);
  const mei=cookie.split(';')[0];const get=(search,own=mei)=>s.send(s.community,'GET','/api/community?'+search,{cookie:own});const act=(what,input={},own=mei)=>s.send(s.community,'POST','/api/community',{body:{do:what,...input},cookie:own});
  const me=(await get('me=1')).body;assert.deepEqual([me.name,me.admin,me.keyed,me.offices.map(({place,job})=>[place,job])],['Mei Lin',false,true,[[LINGNAN,'Undergraduate admissions']]]);
  assert.equal((await act('post',{kind:'news',place:LINGNAN,title:'Applications are open now',text:'Apply until June.'})).status,200);
  assert.deepEqual([(await open(s,first,{name:'Eve'})).status,(await open(s,second,{name:'Eve'})).status],[410,410],'once, and the other link to the same office is gone');
  assert.deepEqual([s.rows('SELECT * FROM officials').length,s.rows("SELECT * FROM people WHERE name='Eve'").length,s.rows('SELECT DISTINCT person FROM sessions').length],[1,0,3]);
  const invited=(await owner.get('desk=1')).body.invites;assert.deepEqual(invited.map(({place,email,university,used,created})=>[place,email,university,used>=created]),[[LINGNAN,'ugadm@ln.edu.hk','Lingnan University',true]]);

  // Members and the owner hear that the university is here; she herself does not.
  const notes=async(person,kind='light')=>(await person.get('notes=1')).body.notes.filter(note=>note.kind===kind).map(({post,place,fresh})=>[post,place,fresh]);
  assert.deepEqual([await notes(aziza),await notes(owner),await notes({get})],[[[LINGNAN,'Lingnan',1]],[[LINGNAN,'Lingnan',1]],[]]);
  s.clock.at+=DAY;await owner.do('seen');s.clock.at+=DAY;const late=await owner.do('invite',{place:CUHK,email:'intl@cuhk.edu.cn'});await open(s,late.body.path.split('/').pop(),{name:'Mei Lin'});
  assert.equal((await owner.get('me=1')).body.unread,1);assert.equal((await aziza.get('me=1')).body.unread,2,'the light and the news of the one she joined');assert.deepEqual(await notes(owner),[[CUHK,'Chinese University of Hong Kong, Shenzhen',1],[LINGNAN,'Lingnan',0]]);
  assert.match(s.rows(`SELECT w.name FROM officials o JOIN people w ON w.id=o.person WHERE o.place='${CUHK}'`)[0].name,/^Mei Lin \d\d$/,'a name that is taken gets a number');
});

test('the key brings someone back, and a new one replaces it',async()=>{
  const s=await site();const owner=await s.join('Abduraim',OWNER);
  const {path}=(await owner.do('invite',{place:LINGNAN,email:'ugadm@ln.edu.hk'})).body;const {body:{key},cookie}=await open(s,path.split('/').pop());
  assert.ok(!JSON.stringify(s.rows('SELECT * FROM people')).includes(key.replace(/-/g,'')),'the key is not kept');
  const enter=typed=>s.send(s.auth,'POST','/api/auth',{body:{key:typed}});const me=async own=>(await s.send(s.community,'GET','/api/community?me=1',{cookie:own.split(';')[0]})).body;
  await s.send(s.auth,'DELETE','/api/auth',{cookie:cookie.split(';')[0]});assert.equal(await me(cookie),null);
  assert.deepEqual([(await enter('aaaa-bbbb-cccc-dddd')).status,(await enter('')).status,(await enter(7)).status,(await enter('x'.repeat(500))).status],[401,401,401,401]);
  const back=await enter(' '+key.toUpperCase().replace(/-/g,' '));assert.equal(back.status,200);assert.equal((await me(back.cookie)).name,'Mei Lin');
  const own=back.cookie.split(';')[0];const fresh=await s.send(s.community,'POST','/api/community',{body:{do:'new-key'},cookie:own});assert.equal(fresh.status,200);
  assert.deepEqual([(await enter(key)).status,(await enter(fresh.body.key)).status],[401,200]);assert.ok(await me(back.cookie),'she stays signed in');
  assert.equal((await owner.do('new-key')).status,400,'who comes with Google has no key');assert.equal((await owner.get('me=1')).body.keyed,false);
  s.db.sql.exec("UPDATE people SET banned=1 WHERE name='Mei Lin'");assert.equal((await enter(fresh.body.key)).status,403);
});

test('links end, can be stopped, and colleagues get their own',async()=>{
  const s=await site();const owner=await s.join('Abduraim',OWNER);const mei=await s.join('Mei','mei@ln.edu.hk');
  const code=async(person,input)=>{const {status,body}=await person.do('invite',input);assert.equal(status,200,JSON.stringify(body));return body.path.split('/').pop()};
  const [stopped,old]=[await code(owner,{place:LINGNAN,email:'a@ln.edu.hk'}),await code(owner,{place:LINGNAN,email:'b@ln.edu.hk'})];
  assert.equal((await mei.do('take-back',{place:LINGNAN,email:'a@ln.edu.hk'})).status,403);await owner.do('take-back',{place:LINGNAN,email:'a@ln.edu.hk'});assert.equal((await open(s,stopped)).status,410);
  s.clock.at+=91*DAY;assert.equal((await open(s,old)).status,410);assert.equal((await owner.get('desk=1')).body.invites.length,1);

  // With an account and a request that waits: the link settles it, and she keeps her Google account.
  await mei.do('claim',{place:LINGNAN,name:'Mei Lin',job:'Admissions',email:'mei@ln.edu.hk'});
  const {body,cookie}=await open(s,await code(owner,{place:LINGNAN,email:'b@ln.edu.hk'}),{person:mei});
  assert.deepEqual([body,cookie],[{ok:true,place:LINGNAN},null]);assert.deepEqual([(await mei.get('me=1')).body.offices.length,(await owner.get('desk=1')).body.claims.length],[1,0]);
  const links=await code(mei,{place:LINGNAN,email:'ignored@gmail.com'});assert.equal((await owner.get('desk=1')).body.invites.length,1,'a link for a colleague is not in the list of the owner');
  assert.equal((await mei.do('invite',{place:CUHK})).status,403,'only for her own university');
  s.clock.at+=5*SECOND;assert.equal((await open(s,links,{name:'Kwok',job:'Scholarships'})).status,200);assert.deepEqual((await mei.get('office='+LINGNAN)).body.people.map(({name,job})=>[name,job]),[['Mei','Undergraduate admissions'],['Kwok','Scholarships']]);
  for(let i=0;i<9;i++)await code(mei,{place:LINGNAN});assert.equal((await mei.do('invite',{place:LINGNAN})).status,429);
  await mei.do('leave');assert.equal(s.rows("SELECT * FROM invites WHERE used>0 AND email<>''").length,0,'who leaves is in no link');
});

test('the invitation: every university gets its own address, and Gmail gets the whole text',()=>{
  const letter=loader()('app/admin/letter.ts');const lingnan=places.firstPlace(LINGNAN);
  const usual=letter.usualLetter(lingnan,'Abduraim');assert.ok(usual.text.includes('/c/lingnan')&&usual.text.includes(letter.LINK)&&usual.text.startsWith('Dear admissions team at Lingnan University,'));assert.match(usual.subject,/Lingnan/);
  const ready={place:LINGNAN,email:'UGadm@LN.edu.hk',subject:'Oʻzbekiston & “Lingnan”',text:'Salom 👋\n\n[personal link]\n100% free + easy',from:'me@gmail.com'};
  assert.deepEqual(plain(letter.readLetter(letter.letterHash(ready))),ready);assert.match(letter.letterHash(ready),/^#letter=[\w-]+$/);
  assert.deepEqual(['','#x','#letter=','#letter=%%%','#letter=abc'].map(letter.readLetter),[null,null,null,null,null]);
  const url=new URL(letter.gmailWith(ready,'https://novara.test/join/abc',ready.from));
  assert.deepEqual([url.host,url.pathname,...['view','to','su','body'].map(key=>url.searchParams.get(key))],['mail.google.com','/mail/u/me@gmail.com/','cm','UGadm@LN.edu.hk',ready.subject,'Salom 👋\n\nhttps://novara.test/join/abc\n100% free + easy']);
  assert.ok(!url.href.includes('+'),'a plus sign can be read as a space');
  assert.equal(new URL(letter.gmailWith(ready,'x','')).pathname,'/mail/');
  assert.equal(new URL(letter.gmailWith(ready,'x','a/../b?c@gmail.com')).pathname,'/mail/u/a%2F..%2Fb%3Fc@gmail.com/','an odd address stays in its place');
});

test('reports do not hide what a university says',async()=>{
  const s=await site();const owner=await s.join('Abduraim',OWNER);const mei=await s.join('Mei','mei@cuhk.edu.cn');
  await mei.do('claim',{place:CUHK,name:'Mei Lin',job:'Admissions',email:'mei@cuhk.edu.cn'});await owner.do('decide',{id:(await owner.get('desk=1')).body.claims[0].id,yes:true});
  const id=await s.post(mei,{kind:'change',place:CUHK,title:'The fee is higher from now on',text:'It is 600 now.'});
  for(const name of ['Aa','Bb','Cc'])await(await s.join(name)).do('report',{id,reason:'I do not like it'});
  assert.equal((await s.visitor.get('tab=news')).body.posts.length,1);
  assert.equal((await owner.get('me=1')).body.waiting,1);
});

// --- My list, letters, leaving ----------------------------------------------------------------------------------

test('My list goes with the account, newest first, sixty at most',async()=>{
  const s=await site();const aziza=await s.join('Aziza');
  await aziza.do('star',{pages:[CUHK,'us-166683','bad',7],on:true});s.clock.at+=SECOND;await aziza.do('star',{pages:['I63966007'],on:true});
  assert.deepEqual((await aziza.get('me=1')).body.pages,['I63966007',CUHK,'us-166683']);
  await aziza.do('star',{pages:[CUHK],on:false});
  assert.deepEqual((await aziza.get('me=1')).body.pages,['I63966007','us-166683']);
  s.clock.at+=SECOND;await aziza.do('star',{pages:Array.from({length:70},(_,i)=>`I${1000+i}`),on:true});
  const {pages}=(await aziza.get('me=1')).body;assert.deepEqual([pages.length,pages[0],pages.at(-1)],[60,'I1000','I1059']);
});

test('anyone can write to the owner, but not all day',async()=>{
  const s=await site();const owner=await s.join('Abduraim',OWNER);
  for(const n of [1,2,3])assert.equal((await s.visitor.do('message',{email:'a@b.uz',text:`Letter ${n}`})).status,200);
  assert.equal((await s.visitor.do('message',{text:'Letter 4'})).status,429);
  assert.equal((await s.visitor.do('message',{email:'nobody',text:'Letter 4'},{ip:'2.2.2.2'})).status,400);
  const {messages}=(await owner.get('desk=1')).body;assert.equal(messages.length,3);
  await owner.do('close-message',{id:messages[0].id});assert.equal((await owner.get('desk=1')).body.messages.length,2);
  assert.ok(!JSON.stringify(s.rows('SELECT * FROM uses')).includes('1.1.1.1'),'no address is kept');
});

test('leaving takes everything of a person away and leaves the others alone',async()=>{
  const s=await site();const [aziza,bekzod]=[await s.join('Aziza'),await s.join('Bekzod')];
  const answered=await s.post(aziza);const alone=await s.post(aziza,{title:'A question nobody answered'});const other=await s.post(bekzod,{title:'The question of someone else'});
  await s.answer(bekzod,answered);await s.answer(aziza,other,'My advice is this.');await aziza.do('vote',{id:other,value:1});await aziza.do('star',{pages:[CUHK],on:true});await aziza.do('claim',{place:CUHK,name:'Aziza K',job:'Assistant',email:'aziza@cuhk.edu.cn'});
  const poll=await s.post(aziza,{kind:'poll',title:'Where do aziza and others apply?',options:['With aziza','Without']});await bekzod.do('choose',{id:poll,choice:0});await bekzod.do('save',{id:poll,on:true});await aziza.do('save',{id:other,on:true});
  const answer=await aziza.do('leave');
  assert.equal(answer.status,200);assert.match(answer.cookie,/Max-Age=0/);
  const everything=['people','sessions','claims','officials','invites','posts','answers','votes','reports','stars','polls','ballots','saves'].map(table=>JSON.stringify(s.rows(`SELECT * FROM ${table}`))).join();
  assert.ok(!/Aziza|aziza|IELTS|advice|nobody answered/.test(everything),everything);
  assert.equal((await s.visitor.get('id='+alone)).status,404);
  assert.deepEqual([(await s.visitor.get('id='+answered)).body.post.status,(await s.visitor.get('id='+answered)).body.answers.length],['gone',1]);
  const thread=(await s.visitor.get('id='+other)).body;assert.deepEqual([thread.post.score,thread.post.answers,thread.answers[0]?.text],[0,0,'']);
  await s.join('Aziza');assert.equal(s.rows('SELECT * FROM people').length,2,'the name is free again');
});

// The browser keeps every screen that was read. One post can be on many of them.
test('the newest of a post counts on every screen',async()=>{
  const clock={at:1000};const answers=[];const waiting=[];
  class Clock extends Date{static now(){return clock.at}}
  const react={createContext:()=>({}),useContext:()=>({}),useEffect(){},useSyncExternalStore:(watch,get)=>get()};
  const store=loader({fakes:{react,'/load-json':{loadJson:()=>answers.length?Promise.resolve(answers.shift()):new Promise(done=>waiting.push(done))},'/site-chrome':{savedPages:()=>[]},'/me':{knownName:()=>'Aziza'}},globals:{Date:Clock,AbortController}})('app/community/hub/store.ts');
  const post={id:'p000000001',title:'Old title',text:'Short',status:'ok',score:5,answers:0,answered:false,pinned:false,edited:0,vote:0,saved:false,poll:null};
  const list=more=>({at:'home',feed:{posts:[{...post,...more}],more:false}});const page=more=>({at:'post',thread:{post:{...post,text:'The whole text',...more},answers:[]}});
  const seen=()=>{const {title,text,score,vote,saved,answers}=store.usePost(post);return [title,text,score,vote,saved,answers]};
  answers.push(list());await store.look('/community');
  clock.at+=10;store.change(post.id,{vote:1,score:6});store.change(post.id,{saved:true});
  assert.deepEqual(seen(),['Old title','Short',6,1,true,0]);
  // A finger on the post loads its page: the list keeps the vote, gets what is new, and its own short text stays.
  clock.at+=10;answers.push(page({title:'New title',vote:1,score:9,saved:true,answers:2}));await store.look('/community/'+post.id);
  assert.deepEqual(seen(),['New title','Short',9,1,true,2]);
  // An answer that was on its way before the vote was taken back does not bring the vote back.
  clock.at+=10;const late=store.look('/community?sort=new');clock.at+=10;store.change(post.id,{vote:0,score:8});
  waiting[0](list({vote:1,score:9,saved:true}));await late;
  assert.deepEqual(seen().slice(2,4),[8,0]);
  store.forgetScreens();assert.deepEqual(seen(),['Old title','Short',5,0,false,0],'another person starts from what the server says');
});

// Cloudflare stops the work of a visitor who leaves, and the promises of that work never end.
test('nobody waits for the work of a visitor who left',async()=>{
  const s=await site();const {prepare,batch}=s.db;const never=()=>new Promise(()=>{});const stopped={bind:()=>stopped,run:never,all:never,first:never};
  const screens=['/community','/c','/c/hku','/community/p000000001','/u/someone'];
  Object.assign(s.db,{prepare:()=>stopped,batch:never});
  for(const at of screens)void s.visitor.get('at='+at);
  await new Promise(done=>setTimeout(done,30));
  Object.assign(s.db,{prepare,batch});
  for(const at of screens){
    let timer;const late=new Promise(done=>{timer=setTimeout(done,3000,{status:'still waiting'})});
    const {status}=await Promise.race([s.visitor.get('at='+at),late]);clearTimeout(timer);
    assert.equal(status,200,at);
  }
});

test('without its database the community says so',async()=>{
  const load=loader({fakes:{'cloudflare:workers':{env:{}},'/google-id':{GOOGLE_CLIENT_ID:''}}});
  const route=load('app/api/community/route.ts');const auth=load('app/api/auth/route.ts');
  assert.equal((await route.GET(new Request('https://novara.test/api/community?me=1'))).status,503);
  assert.equal((await auth.POST(new Request('https://novara.test/api/auth',{method:'POST',headers:{origin:'https://novara.test'},body:'{}'}))).status,503);
});
