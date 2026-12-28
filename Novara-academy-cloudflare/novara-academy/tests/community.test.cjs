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
    vm.runInNewContext(code,{exports,URL,URLSearchParams,Request,Response,AbortSignal,TextEncoder,TextDecoder,atob,crypto:webcrypto,setTimeout,clearTimeout,console,...globals,require:name=>{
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
  assert.deepEqual(['my t.me/abc','a www.x.uz','see x.uz','IELTS 6.5'].map(rules.hasLink),[true,true,false,false]);
  assert.deepEqual(['write me: a.b@gmail.com','tg @someone','+998 90 123 45 67','IELTS 6.5, SAT 1450, 2026/2027'].map(rules.hasContact),[true,true,true,false]);
});

test('votes, answers and time decide what is popular',()=>{
  const day=86400;
  assert.ok(rules.hotOf(0,0,10*day)>rules.hotOf(3,0,8*day));
  assert.ok(rules.hotOf(20,0,8*day)>rules.hotOf(0,0,10*day));
  assert.ok(rules.hotOf(0,4,10*day)>rules.hotOf(1,0,10*day));
});

test('a work email belongs to the website of the university',()=>{
  assert.equal(rules.sameUniversity('office@admissions.cuhk.edu.cn','https://www.cuhk.edu.cn/en'),true);
  assert.equal(rules.sameUniversity('a@mit.edu','http://web.mit.edu/'),true);
  assert.equal(rules.sameUniversity('a@gmail.com','https://www.cuhk.edu.cn/en'),false);
  assert.equal(rules.sameUniversity('a@evil-cuhk.edu.cn','https://www.cuhk.edu.cn/en'),false);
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
  // Someone with an account. `person.do` sends an action, `person.get` reads something.
  const join=async(name,email=`${name.toLowerCase()}@gmail.com`,given=name)=>{
    const credential=await note({sub:`google-${email}`,email,given_name:given});
    const {status,cookie,body}=await signIn(credential,name,{ip:email});
    assert.equal(status,200,JSON.stringify(body));
    const own=cookie.split(';')[0];
    return {name,cookie:own,do:(what,input={})=>send(community,'POST','/api/community',{body:{do:what,...input},cookie:own}),get:search=>send(community,'GET','/api/community?'+search,{cookie:own})};
  };
  const visitor={do:(what,input={},more)=>send(community,'POST','/api/community',{body:{do:what,...input},...more}),get:search=>send(community,'GET','/api/community?'+search)};
  const post=async(person,more={})=>{const {status,body}=await person.do('post',{title:'Is IELTS 6.5 enough for this one?',text:'I have 6.5.',...more});assert.equal(status,200,JSON.stringify(body));return body.id};
  const answer=async(person,id,text='Yes, it was enough for me.',more={})=>{const {status,body}=await person.do('answer',{post:id,text,...more});assert.equal(status,200,JSON.stringify(body));return body.id};
  return {clock,db,asked,google,one,two,note,signIn,send,auth,community,join,visitor,post,answer,rows:query=>db.sql.prepare(query).all()};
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
  const {posts,more}=(await s.visitor.get('tab=new')).body;
  assert.equal(more,false);
  assert.deepEqual(posts.map(({id,kind,topic,title,text,author,official,mine,voted,score,answers,place})=>({id,kind,topic,title,text,author,official,mine,voted,score,answers,place})),[{id,kind:'question',topic:'tests',title:'Is IELTS 6.5 enough for this one?',text:'I have 6.5.',author:'Aziza',official:false,mine:false,voted:false,score:0,answers:0,place:{key:CUHK,name:'Chinese University of Hong Kong, Shenzhen',sign:'CUHKSZ',country:'China',website:'https://www.cuhk.edu.cn/en'}}]);
  assert.equal((await aziza.get('tab=new')).body.posts[0].mine,true);
  assert.equal((await s.visitor.get('corner='+CUHK)).body.count,1);
  assert.equal((await s.visitor.get(`tab=new&topic=money`)).body.posts.length,0);
  assert.equal((await s.visitor.get('tab=new&place=I139264467')).body.posts.length,0);
  await s.post(aziza,{title:'A second question about it',place:CUHK});
  assert.equal(s.asked.filter(url=>String(url).includes('openalex')).length,1,'the university is looked up once');
  assert.equal((await s.visitor.get('tab=new')).cache,'no-store');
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

test('the lists: popular, new, news, my list and questions without an answer',async()=>{
  const s=await site();const [aziza,bekzod,sam]=[await s.join('Aziza'),await s.join('Bekzod'),await s.join('Sam')];
  const old=await s.post(aziza,{title:'The older question, with votes',place:CUHK});s.clock.at+=3600*SECOND;
  const fresh=await s.post(bekzod,{title:'The newer question, without votes',place:'us-166683'});const talk=await s.post(bekzod,{kind:'talk',title:'How I chose between two offers'});
  await sam.do('vote',{id:old,on:true});await bekzod.do('vote',{id:old,on:true});await s.answer(sam,fresh);
  const ids=async(search,person=s.visitor)=>(await person.get(search)).body.posts.map(post=>post.id);
  assert.equal((await ids('tab=popular'))[0],old);
  assert.deepEqual((await ids('tab=new')).at(-1),old);
  assert.deepEqual(await ids('tab=open'),[old]);
  assert.deepEqual(await ids('tab=news'),[]);
  assert.deepEqual(await ids(`tab=mine&places=${CUHK},I63966007`),[fresh,old],'a visitor sends the list along');
  assert.deepEqual(await ids('tab=mine',sam),[]);
  await sam.do('star',{pages:['I63966007'],on:true});
  assert.deepEqual(await ids('tab=mine',sam),[fresh],'the star of the world page counts for the college page');
  assert.deepEqual((await ids('own=1',bekzod)).sort(),[fresh,talk].sort());
  assert.equal((await s.visitor.get('own=1')).status,401);
});

test('a long list comes in pages, each post once',async()=>{
  const s=await site();const people=[];for(let i=0;i<5;i++)people.push(await s.join(`Person${i}`));
  for(let i=0;i<25;i++)await s.post(people[i%5],{title:`Question number ${i} of many`});
  const [first,second]=[(await s.visitor.get('tab=new&page=0')).body,(await s.visitor.get('tab=new&page=1')).body];
  assert.deepEqual([first.posts.length,first.more,second.posts.length,second.more],[20,true,5,false]);
  assert.equal(new Set([...first.posts,...second.posts].map(post=>post.id)).size,25);
});

test('one vote for each person, none for oneself',async()=>{
  const s=await site();const [aziza,bekzod]=[await s.join('Aziza'),await s.join('Bekzod')];const id=await s.post(aziza);
  assert.equal((await aziza.do('vote',{id,on:true})).status,400);
  assert.equal((await bekzod.do('vote',{id,on:true})).body.score,1);
  assert.equal((await bekzod.do('vote',{id,on:true})).body.score,1);
  assert.equal((await bekzod.get('id='+id)).body.post.voted,true);
  assert.equal((await aziza.get('id='+id)).body.post.voted,false);
  assert.equal((await bekzod.do('vote',{id,on:false})).body.score,0);
  assert.equal((await bekzod.do('vote',{id:'p"; DROP',on:true})).status,404);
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
  const {replies}=(await bekzod.get('replies=1')).body;
  assert.deepEqual(replies.map(({author,text,fresh})=>[author,text,fresh]).sort(),[['Aziza','Thank you!',1],['Sam','For which programme?',1]]);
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
  assert.equal((await s.visitor.get('tab=new')).body.posts.length,0);
  assert.equal((await bekzod.do('answer',{post:id,text:'More'})).status,404);
  await bekzod.do('remove',{id:reply});
  assert.equal((await s.visitor.get('id='+id)).status,404,'nothing is left to read');
});

test('three reports hide a post until the owner looks at it',async()=>{
  const s=await site();const people=[];for(const name of ['Aziza','Bekzod','Sam','Lola'])people.push(await s.join(name));const [aziza,...others]=people;const owner=await s.join('Abduraim',OWNER);
  const id=await s.post(aziza,{text:'Bad words'});
  assert.equal((await others[0].do('report',{id})).status,400,'a reason is needed');
  await others[0].do('report',{id,reason:'Rude'});await others[0].do('report',{id,reason:'Rude again'});await others[1].do('report',{id,reason:'Rude'});
  assert.equal((await s.visitor.get('tab=new')).body.posts.length,1,'the same person counts once');
  await others[2].do('report',{id,reason:'Rude'});
  assert.equal((await s.visitor.get('tab=new')).body.posts.length,0);
  assert.deepEqual([(await s.visitor.get('id='+id)).body.post.status,(await s.visitor.get('id='+id)).body.post.text],['held','']);
  assert.equal((await aziza.get('id='+id)).body.post.text,'Bad words','the author still sees it');
  assert.equal((await owner.get('me=1')).body.waiting,1);
  const {reports}=(await owner.get('desk=1')).body;
  assert.deepEqual([reports[0].item,reports[0].count,reports[0].text,reports[0].author],[id,3,'Bad words','Aziza']);
  assert.equal((await aziza.get('desk=1')).status,403);assert.equal((await aziza.do('judge',{id,verdict:'keep'})).status,403);
  assert.equal((await owner.do('judge',{id,verdict:'keep'})).status,200);
  assert.equal((await s.visitor.get('tab=new')).body.posts.length,1);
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
  const s=await site();await s.visitor.get('tab=new');
  const names=()=>s.rows("SELECT name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").map(row=>row.name).sort();const all=names();
  assert.equal(all.length,25);
  s.db.sql.exec('DROP TABLE messages');
  const load=loader({fakes:{'cloudflare:workers':{env:{DATA_DB:s.db}}}});assert.equal((await load('app/api/community/route.ts').GET(new Request('https://novara.test/api/community?tab=new'))).status,200);
  assert.deepEqual(names(),all);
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
  await s.answer(bekzod,answered);await s.answer(aziza,other,'My advice is this.');await aziza.do('vote',{id:other,on:true});await aziza.do('star',{pages:[CUHK],on:true});await aziza.do('claim',{place:CUHK,name:'Aziza K',job:'Assistant',email:'aziza@cuhk.edu.cn'});
  const answer=await aziza.do('leave');
  assert.equal(answer.status,200);assert.match(answer.cookie,/Max-Age=0/);
  const everything=['people','sessions','claims','officials','posts','answers','votes','reports','stars'].map(table=>JSON.stringify(s.rows(`SELECT * FROM ${table}`))).join();
  assert.ok(!/Aziza|aziza|IELTS|advice|nobody answered/.test(everything),everything);
  assert.equal((await s.visitor.get('id='+alone)).status,404);
  assert.deepEqual([(await s.visitor.get('id='+answered)).body.post.status,(await s.visitor.get('id='+answered)).body.answers.length],['gone',1]);
  const thread=(await s.visitor.get('id='+other)).body;assert.deepEqual([thread.post.score,thread.post.answers,thread.answers[0]?.text],[0,0,'']);
  await s.join('Aziza');assert.equal(s.rows('SELECT * FROM people').length,2,'the name is free again');
});

test('without its database the community says so',async()=>{
  const load=loader({fakes:{'cloudflare:workers':{env:{}},'/google-id':{GOOGLE_CLIENT_ID:''}}});
  const route=load('app/api/community/route.ts');const auth=load('app/api/auth/route.ts');
  assert.equal((await route.GET(new Request('https://novara.test/api/community?me=1'))).status,503);
  assert.equal((await auth.POST(new Request('https://novara.test/api/auth',{method:'POST',headers:{origin:'https://novara.test'},body:'{}'}))).status,503);
});
