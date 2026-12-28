// One menu for every list of universities. The places are the same on every page and in the same order, so
// choosing one only moves the highlight. "United States" opens a second row, because only US colleges publish
// admissions data: /colleges lists them and /colleges/cds compares their Common Data Sets.
// Pure functions only, shared by the pages and the tests.
import type {ListQuery} from './colleges-lib';
import {REGIONS, US_COUNTRY, type Country, type WorldQuery} from './world-lib';

export type Place = {key: string; label: string; href: string};

export const EVERYWHERE = 'all';
export const SAVED = 'saved';
export const SAVED_HREF = '/universities?list=saved';

// The page of a place: a region, a country code, or '' for the whole world.
export function placeHref(key: string): string {
  if (!key || key === EVERYWHERE) return '/universities';
  if (key === US_COUNTRY) return '/colleges';
  return `/universities?${key in REGIONS ? 'region' : 'country'}=${key}`;
}

const place = (key: string, label: string): Place => ({key, label, href: placeHref(key)});

// "Top" means best places in the QS ranking within that region.
export const PLACES: readonly Place[] = [
  place(EVERYWHERE, 'All countries'),
  place(US_COUNTRY, 'United States'),
  place('asia', 'Top Asia'),
  place('europe', 'Top Europe'),
  place('middle_east', 'Middle East'),
  place('HK', 'Hong Kong'),
  place('CN', 'China'),
  place('KR', 'South Korea'),
  place('JP', 'Japan'),
  place('SG', 'Singapore'),
  place('GB', 'United Kingdom'),
  place('TR', 'Turkey'),
  place('UZ', 'Uzbekistan'),
];

export type UsList = 'all' | 'top' | 'ivy' | 'arts' | 'cds';
export const US_LISTS: readonly {key: UsList; label: string; title: string; href: string}[] = [
  {key: 'all', label: 'All colleges', title: 'Every university', href: '/colleges'},
  {key: 'top', label: 'Top USA (under 10%)', title: 'Top colleges', href: '/colleges?sel=under10'},
  {key: 'ivy', label: 'Ivy League', title: 'Ivy League', href: '/colleges?list=ivy'},
  {key: 'arts', label: 'Liberal arts', title: 'Liberal arts colleges', href: '/colleges?list=arts'},
  {key: 'cds', label: 'Common Data Set', title: 'Common Data Set', href: '/colleges/cds'},
];

export const placeOf = (query: Pick<WorldQuery, 'country' | 'region' | 'list'>): string =>
  query.list === SAVED ? SAVED : query.country || query.region || EVERYWHERE;

export const usListOf = (query: Pick<ListQuery, 'sel' | 'list'>): UsList =>
  query.list === 'ivy' || query.list === 'arts' ? query.list : query.sel === 'under10' ? 'top' : 'all';

function regionName(code: string): string {
  try {
    return (new Intl.DisplayNames(['en'], {type: 'region'}).of(code) ?? code).replace(/ SAR China$/, '');
  } catch {
    return code;
  }
}

// How a place is called in the title of the page: "Every university. Hong Kong."
export function placeName(key: string, countries: readonly Country[] = []): string {
  if (key === EVERYWHERE || key === SAVED) return 'Every country';
  if (key in REGIONS) return REGIONS[key].label;
  return PLACES.find(item => item.key === key)?.label ?? countries.find(country => country.code === key)?.name ?? regionName(key);
}
