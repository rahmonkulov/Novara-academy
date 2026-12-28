// The home page: its numbers are the ones in the data files, the map is whole, and search finds what students type.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
const {homeFacts}=require('../scripts/home-facts.cjs');
function load(file,deps={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,URL,URLSearchParams,Intl,require:name=>{const hit=Object.keys(deps).find(key=>name.endsWith(key));if(hit)return deps[hit];if(/^react|^next|^lucide/.test(name))return {};throw new Error('Unexpected import '+name)}});return exports}
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const colleges=load('app/colleges-lib.ts');
const world=load('app/world-lib.ts',{'/colleges-lib':colleges,'/leiden-fields':load('app/leiden-fields.ts')});
const menu=load('app/explorer-lib.ts',{'/colleges-lib':colleges,'/world-lib':world});
const search=load('app/university-search.tsx',{'/qs-credit':{},'/explorer-lib':menu,'/load-json':{},'/world-lib':world});
const sky=load('app/home/night-sky.ts');

test('the facts on the home page are up to date (run: node scripts/home-facts.cjs)',()=>{
  const facts=homeFacts();
  assert.deepEqual(read('app/home/facts.json'),facts);
  assert.ok(facts.rates.length>=80&&facts.lower>facts.rates.length/2);
  assert.ok(facts.payers.length>=3&&facts.payers.every(payer=>payer.aid<=payer.price&&payer.share>50));
});

test('every light has a place on the map and a name',()=>{
  const file=read('public/lights.json'),names=read('public/light-names.json').map(text=>text.split('|'));
  const lights=sky.readLights(file);
  assert.equal(names.length,file.countries.length);
  file.steps.forEach((steps,i)=>assert.equal(steps.length,names[i].length*3,file.countries[i]));
  assert.ok(lights.x.length>7000);
  assert.equal(lights.many.reduce((sum,many)=>sum+many,0),24450);
  assert.ok(lights.x.every(x=>Math.abs(x)<=sky.WORLD_WIDTH/2+0.01)&&lights.y.every(y=>Math.abs(y)<1.32));
  const uz=file.countries.indexOf('UZ'),tashkent=lights.first[uz]+names[uz].indexOf('Tashkent');
  assert.equal(lights.country[tashkent],uz);
  const [x,y]=sky.project(41.3,69.2);
  assert.ok(Math.abs(lights.x[tashkent]-x)<0.01&&Math.abs(lights.y[tashkent]-y)<0.01);
});

test('north is up, east is right, and the map is cut where nobody lives',()=>{
  const [london,tokyo,sydney,alaska,chukotka]=[[51.5,-0.1],[35.7,139.7],[-33.9,151.2],[64.8,-147.7],[64.7,177.5]].map(place=>sky.project(...place));
  assert.ok(london[0]<tokyo[0]&&tokyo[0]<sydney[0]&&sydney[1]<0&&london[1]>tokyo[1]);
  assert.ok(alaska[0]<-1.3&&chukotka[0]>1.3&&sky.project(0,11)[0]===0);
});

test('a phone shows the place that closes next, a computer the whole world',()=>{
  const wide=sky.viewOf(1536,776,-1.2);
  assert.ok(!wide.pans&&wide.left-2.7*wide.scale<60&&wide.left+2.7*wide.scale>1480);
  for(const look of [-2.6,-1.2,0.9,2.6]){
    const view=sky.viewOf(390,844,look);
    assert.ok(view.pans&&view.left-2.62*view.scale<=0.01&&view.left+2.62*view.scale>=389.99,'no empty edge');
  }
  assert.ok(Math.abs(sky.viewOf(390,844,-1.2).left-1.2*sky.viewOf(390,844,-1.2).scale-195)<1);
});

test('search finds a university by its name, its short name or a word in it',()=>{
  const known=[['MIT','Massachusetts Institute of Technology MIT'],['UCLA','University of California-Los Angeles UC Los Angeles'],['Harvard University','Harvard University'],['Harvey Mudd College','Harvey Mudd College HMC'],['KAIST','Korea Advanced Institute of Science and Technology'],['University of Hong Kong','HKU']]
    .map(([name,aka])=>({href:'/'+name,name,aka,place:''}));
  const names=text=>JSON.parse(JSON.stringify(search.searchKnown(known,text).map(item=>item.name)));
  assert.deepEqual(names('har'),['Harvard University','Harvey Mudd College']);
  assert.deepEqual(names('massach'),['MIT']);
  assert.deepEqual(names('los angeles'),['UCLA']);
  assert.deepEqual(names('hku'),['University of Hong Kong']);
  assert.deepEqual(names('hong kong'),['Hong Kong','University of Hong Kong']);
  assert.deepEqual(names('uzb'),['Uzbekistan']);
  assert.deepEqual(names('m'),[]);
  assert.deepEqual(names('zzz'),[]);
});
