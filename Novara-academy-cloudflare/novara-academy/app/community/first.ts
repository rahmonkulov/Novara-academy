// Communities. Every university has one, at /c/ and its number. The ones that open first also have a short address,
// /c/hku, and are in the list on the left for everyone. Pure functions, shared by the server, the pages and the tests.
import type {Place} from './places';
import {placeKey} from './rules';

export type First = {key: string; slug: string; short: string; name: string; sign: string; city: string; country: string; website: string};

const HK = 'Hong Kong';
const CN = 'China';
const first = (key: string, slug: string, short: string, name: string, sign: string, city: string, country: string, site: string): First =>
  ({key, slug, short, name, sign, city, country, website: `https://${site}/`});

export const FIRST: readonly First[] = [
  first('I889458895', 'hku', 'HKU', 'The University of Hong Kong', 'HKU', HK, HK, 'www.hku.hk'),
  first('I177725633', 'cuhk', 'CUHK', 'The Chinese University of Hong Kong', 'CUHK', HK, HK, 'www.cuhk.edu.hk'),
  first('I200769079', 'hkust', 'HKUST', 'The Hong Kong University of Science and Technology', 'HKUST', HK, HK, 'hkust.edu.hk'),
  first('I14243506', 'polyu', 'PolyU', 'The Hong Kong Polytechnic University', 'PolyU', HK, HK, 'www.polyu.edu.hk'),
  first('I168719708', 'cityu', 'CityUHK', 'City University of Hong Kong', 'CityU', HK, HK, 'www.cityu.edu.hk'),
  first('I141568987', 'hkbu', 'HKBU', 'Hong Kong Baptist University', 'HKBU', HK, HK, 'www.hkbu.edu.hk'),
  first('I165488957', 'lingnan', 'Lingnan', 'Lingnan University', 'LU', HK, HK, 'www.ln.edu.hk'),
  first('I4210086892', 'eduhk', 'EdUHK', 'The Education University of Hong Kong', 'EdUHK', HK, HK, 'www.eduhk.hk'),
  first('I4210116924', 'cuhk-shenzhen', 'CUHK-Shenzhen', 'The Chinese University of Hong Kong, Shenzhen', 'CUHK', 'Shenzhen', CN, 'www.cuhk.edu.cn'),
  first('I4405261251', 'hkust-gz', 'HKUST(GZ)', 'The Hong Kong University of Science and Technology (Guangzhou)', 'HKUST', 'Guangzhou', CN, 'www.hkust-gz.edu.cn'),
  first('I4405263171', 'cityu-dongguan', 'CityUHK (Dongguan)', 'City University of Hong Kong (Dongguan)', 'CityU', 'Dongguan', CN, 'www.cityu-dg.edu.cn'),
  first('I12615008', 'bnbu', 'BNBU', 'Beijing Normal-Hong Kong Baptist University', 'BNBU', 'Zhuhai', CN, 'www.bnbu.edu.cn'),
  first('I69356397', 'xjtlu', 'XJTLU', 'Xi’an Jiaotong-Liverpool University', 'XJTLU', 'Suzhou', CN, 'www.xjtlu.edu.cn'),
  first('I13591777', 'nottingham-ningbo', 'Nottingham Ningbo', 'University of Nottingham Ningbo China', 'UNNC', 'Ningbo', CN, 'www.nottingham.edu.cn'),
  first('I258800397', 'nyu-shanghai', 'NYU Shanghai', 'New York University Shanghai', 'NYU', 'Shanghai', CN, 'shanghai.nyu.edu'),
  first('I4210159968', 'duke-kunshan', 'Duke Kunshan', 'Duke Kunshan University', 'DKU', 'Kunshan', CN, 'dukekunshan.edu.cn'),
  first('I99065089', 'tsinghua', 'Tsinghua', 'Tsinghua University', 'THU', 'Beijing', CN, 'www.tsinghua.edu.cn'),
  first('I20231570', 'peking', 'Peking University', 'Peking University', 'PKU', 'Beijing', CN, 'www.pku.edu.cn'),
  first('I24943067', 'fudan', 'Fudan', 'Fudan University', 'FDU', 'Shanghai', CN, 'www.fudan.edu.cn'),
  first('I183067930', 'sjtu', 'Shanghai Jiao Tong', 'Shanghai Jiao Tong University', 'SJTU', 'Shanghai', CN, 'www.sjtu.edu.cn'),
  first('I76130692', 'zhejiang', 'Zhejiang', 'Zhejiang University', 'ZJU', 'Hangzhou', CN, 'www.zju.edu.cn'),
];
// "Mainland China" is what universities on both sides call it.
export const FIRST_GROUPS: readonly [label: string, places: readonly First[]][] = ([[HK, HK], [CN, 'Mainland China']] as const).map(([country, label]) => [label, FIRST.filter(place => place.country === country)]);

const byKey = new Map(FIRST.map(place => [place.key, place]));
const bySlug = new Map(FIRST.map(place => [place.slug, place.key]));
export const firstOf = (key: string): First | undefined => byKey.get(key);
export function firstPlace(key: string): Place | null {
  const first = byKey.get(key);
  return first ? {key, name: first.name, sign: first.sign, country: first.country, website: first.website} : null;
}

// Questions that are not about one university have a community too. In the database their place is ''.
export const ABROAD: Place = {key: 'abroad', name: 'Studying abroad', sign: '', country: '', website: ''};

// 'hku', 'I889458895' and 'us-166683' → the number of the university. null for anything else.
export const keyOf = (address: unknown): string | null =>
  address === ABROAD.key ? ABROAD.key : (typeof address === 'string' && bySlug.get(address.toLowerCase())) || placeKey(address);
export const shortOf = (place: {key: string; name: string}): string => byKey.get(place.key)?.short ?? place.name;
export const communityHref = (key: string): string => `/c/${byKey.get(key)?.slug ?? key}`;
