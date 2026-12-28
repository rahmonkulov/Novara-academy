// Which countries belong to a continent, as OpenAlex sees it (all countries with universities, December 2026).
import {REGIONS} from './world-lib';

const CONTINENTS: Record<string, string> = {
  asia: 'AE AF AM AZ BD BH BN BT CN CY GE HK ID IL IN IQ IR JO JP KG KH KP KR KW KZ LA LB LK MM MN MO MV MY NP OM PH PK PS QA SA SG SY TH TJ TL TM TR TW UZ VN YE',
  europe: 'AD AL AT AX BA BE BG BY CH CZ DE DK EE ES FI FO FR GB GI GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SJ SK SM UA XK',
  north_america: 'AG AI AW BB BM BQ BS BZ CA CR CU CW DM DO GD GL GP GT HN HT JM KN KY LC MQ MS MX NI PA PR SV SX TC TT US VC VG VI',
  south_america: 'AR BO BR CL CO EC GF GY PE PY SR UY VE',
  africa: 'AO BF BI BJ BW CD CF CG CI CM CV DJ DZ EG ER ET GA GH GM GN GQ GW KE KM LR LS LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SL SN SO SS ST SZ TD TG TN TZ UG YT ZA ZM ZW',
  oceania: 'AS AU FJ FM GU MP NC NU NZ PF PG PW SB TO VU WS',
};

export type Where = {country: string; region: string};

// The countries of a list, or null for the whole world.
export function countriesOf({country, region}: Where): string[] | null {
  if (country) return [country];
  if (!region) return null;
  const [kind, value] = REGIONS[region].value.split(':');
  return kind === 'continent' ? CONTINENTS[value].split(' ') : value.split('|');
}
