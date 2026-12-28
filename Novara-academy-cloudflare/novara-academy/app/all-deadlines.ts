// Collects the closing dates from the three places where they are kept: deadlines-data.ts (US colleges),
// admissions-data.ts (universities checked by hand) and government-scholarships.ts. For the server: the pages send
// the browser only the dates that are still ahead.
import {ADMISSIONS} from './admissions-data';
import {COLLEGE_DATES, type PlanCode} from './deadlines-data';
import type {Deadline} from './deadlines';
import {GOVERNMENT_SCHOLARSHIPS} from './government-scholarships';
import {PLAN_NAMES, seasonDate} from './season';

// The hand-checked universities as they are called on the deadlines page, and where their light is on the map.
// `aka`: what students type in the search box.
export const UNIVERSITIES: Record<string, {name: string; aka: string; city: string; country: string; at: [number, number]; fee?: number}> = {
  I200769079: {name: 'HKUST', aka: 'Hong Kong University of Science and Technology', city: 'Hong Kong', country: 'HK', at: [22.3, 114.2]},
  I177725633: {name: 'CUHK', aka: 'The Chinese University of Hong Kong', city: 'Hong Kong', country: 'HK', at: [22.3, 114.2]},
  I4210116924: {name: 'CUHK-Shenzhen', aka: 'The Chinese University of Hong Kong, Shenzhen', city: 'Shenzhen', country: 'CN', at: [22.5, 114.1], fee: 0},
  I889458895: {name: 'University of Hong Kong', aka: 'HKU', city: 'Hong Kong', country: 'HK', at: [22.3, 114.2]},
  I168719708: {name: 'City University of Hong Kong', aka: 'CityU', city: 'Hong Kong', country: 'HK', at: [22.3, 114.2]},
  I4405263171: {name: 'CityU (Dongguan)', aka: 'City University of Hong Kong Dongguan', city: 'Dongguan', country: 'CN', at: [23, 113.7]},
  I12615008: {name: 'BNBU', aka: 'Beijing Normal-Hong Kong Baptist University', city: 'Zhuhai', country: 'CN', at: [22.3, 113.6], fee: 0},
  I4405261251: {name: 'HKUST (Guangzhou)', aka: 'Hong Kong University of Science and Technology Guangzhou', city: 'Guangzhou', country: 'CN', at: [23.1, 113.3]},
  I14243506: {name: 'PolyU', aka: 'The Hong Kong Polytechnic University', city: 'Hong Kong', country: 'HK', at: [22.3, 114.2]},
  I141568987: {name: 'HKBU', aka: 'Hong Kong Baptist University', city: 'Hong Kong', country: 'HK', at: [22.3, 114.2]},
  I165488957: {name: 'Lingnan University', aka: 'Lingnan LU', city: 'Hong Kong', country: 'HK', at: [22.4, 114]},
  I4210086892: {name: 'EdUHK', aka: 'The Education University of Hong Kong', city: 'Hong Kong', country: 'HK', at: [22.5, 114.2]},
  I258800397: {name: 'NYU Shanghai', aka: 'New York University Shanghai', city: 'Shanghai', country: 'CN', at: [31.2, 121.5], fee: 85},
  I4210159968: {name: 'Duke Kunshan University', aka: 'DKU', city: 'Kunshan', country: 'CN', at: [31.4, 120.9], fee: 0},
  I157485424: {name: 'KAIST', aka: 'Korea Advanced Institute of Science and Technology', city: 'Daejeon', country: 'KR', at: [36.3, 127.4], fee: 80},
  I139264467: {name: 'Seoul National University', aka: 'SNU', city: 'Seoul', country: 'KR', at: [37.6, 127]},
  I193775966: {name: 'Yonsei University', aka: 'Yonsei', city: 'Seoul', country: 'KR', at: [37.6, 127]},
  I197347611: {name: 'Korea University', aka: 'KU Seoul', city: 'Seoul', country: 'KR', at: [37.6, 127]},
};
const CAPITALS: Record<string, {city: string; at: [number, number]}> = {
  KR: {city: 'Seoul', at: [37.6, 127]},
  CN: {city: 'Beijing', at: [39.9, 116.4]},
  JP: {city: 'Tokyo', at: [35.7, 139.7]},
  TR: {city: 'Ankara', at: [39.9, 32.9]},
  HU: {city: 'Budapest', at: [47.5, 19]},
};


const andList = (parts: string[]): string => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`);

// One entry per college and day: Early Decision II and Regular Decision often close together.
function collegeDeadlines(): Deadline[] {
  return COLLEGE_DATES.flatMap(([ref, name, city, state, lat, lng, dates, fee]) => {
    const byDay = new Map<string, PlanCode[]>();
    for (const [code, day] of Object.entries(dates) as [PlanCode, string][]) {
      if (day === 'rolling') continue;
      const date = seasonDate(day);
      byDay.set(date, [...(byDay.get(date) ?? []), code]);
    }
    return [...byDay].map(([date, codes]) => ({
      id: `${ref}-${date}`,
      date,
      kind: 'college' as const,
      ref: String(ref),
      name,
      city: `${city}, ${state}`,
      country: 'US',
      plan: andList(codes.map(code => PLAN_NAMES[code])),
      ...(codes.every(code => code === 'ed' || code === 'ed2') && {binding: true}),
      fee,
      at: [lat, lng] as [number, number],
    }));
  });
}

function universityDeadlines(): Deadline[] {
  return Object.entries(ADMISSIONS).flatMap(([ref, info]) => {
    if (!UNIVERSITIES[ref]) return [];
    const {aka: _aka, ...university} = UNIVERSITIES[ref];
    return (info.dates ?? []).map(({date, plan}) => ({id: `${ref}-${date}`, date, kind: 'university' as const, ref, plan, ...university}));
  });
}

function scholarshipDeadlines(): Deadline[] {
  return GOVERNMENT_SCHOLARSHIPS.flatMap(({id, name, countryCode, closes}) => {
    const place = CAPITALS[countryCode];
    if (!closes || !place) return [];
    return [{
      id: `${id}-${closes.date}`, date: closes.date, kind: 'scholarship' as const, ref: id, name: name.replace(/\s*\(.*\)$/, ''),
      country: countryCode, ...place, plan: 'Government scholarship', fee: 0, ...(closes.expected && {expected: true}),
    }];
  });
}

const byDateAndName = (a: Deadline, b: Deadline) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name);

export const allDeadlines = (): Deadline[] => [...collegeDeadlines(), ...universityDeadlines(), ...scholarshipDeadlines()].sort(byDateAndName);
