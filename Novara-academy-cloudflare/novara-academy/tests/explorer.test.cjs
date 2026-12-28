// The menu of the University Explorer: one row of places for every list page, and the lists of the United States.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
function load(file,deps={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,URLSearchParams,Intl,require:name=>{const hit=Object.keys(deps).find(key=>name.endsWith(key));if(!hit)throw new Error('Unexpected import '+name);return deps[hit]}});return exports}
const colleges=load('app/colleges-lib.ts');
const world=load('app/world-lib.ts',{'/colleges-lib':colleges,'/leiden-fields':load('app/leiden-fields.ts')});
const menu=load('app/explorer-lib.ts',{'/colleges-lib':colleges,'/world-lib':world});
const paramsOf=href=>new URL(href,'https://novara.test').searchParams;

test('every place opens the list that lights up the same place',()=>{
  assert.equal(new Set(menu.PLACES.map(place=>place.key)).size,menu.PLACES.length);
  assert.equal(new Set(menu.PLACES.map(place=>place.label)).size,menu.PLACES.length);
  for(const place of menu.PLACES){
    if(place.key===world.US_COUNTRY){assert.equal(place.href,'/colleges');continue}
    assert.ok(place.href.startsWith('/universities'),place.label);
    assert.equal(menu.placeOf(world.parseWorldQuery(paramsOf(place.href))),place.key,place.label);
  }
  assert.equal(menu.placeOf(world.parseWorldQuery(paramsOf(menu.SAVED_HREF))),menu.SAVED);
  assert.equal(menu.placeOf(world.parseWorldQuery(paramsOf(menu.placeHref('DE')))),'DE');
  assert.equal(menu.placeHref(''),'/universities');
});

test('the lists of the United States light up their own tab',()=>{
  for(const list of menu.US_LISTS){
    if(list.key==='cds'){assert.equal(list.href,'/colleges/cds');continue}
    assert.equal(new URL(list.href,'https://novara.test').pathname,'/colleges');
    assert.equal(menu.usListOf(colleges.parseListQuery(paramsOf(list.href))),list.key);
  }
  assert.equal(menu.usListOf(colleges.parseListQuery(new URLSearchParams('state=MA'))),'all');
  assert.equal(menu.usListOf(colleges.parseListQuery(new URLSearchParams('state=MA&sel=under10'))),'top');
});

test('a country and a region cannot contradict each other',()=>{
  const query=world.parseWorldQuery(new URLSearchParams('country=UZ&region=europe'));
  assert.equal(query.country,'UZ');
  assert.equal(query.region,'');
  assert.doesNotMatch(world.buildWorldListUrl(query),/continent/);
  assert.equal(world.parseWorldQuery(new URLSearchParams('region=europe')).region,'europe');
});

test('titles name the place, also before the list of countries has loaded',()=>{
  assert.equal(menu.placeName(menu.EVERYWHERE),'Every country');
  assert.equal(menu.placeName('US'),'United States');
  assert.equal(menu.placeName('middle_east'),'Middle East');
  assert.equal(menu.placeName('DE'),'Germany');
  assert.equal(menu.placeName('TR',[{code:'TR',name:'Türkiye',count:1}]),'Turkey');
  assert.equal(menu.placeName('CI',[{code:'CI',name:'Ivory Coast',count:9}]),'Ivory Coast');
});
