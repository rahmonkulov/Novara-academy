// This season's dates of one US college, and what they correct. The Common Data Set files are a year behind, so
// wherever the site shows a closing date from a file, the date of this season (deadlines-data.ts) comes first.
import type {CdsAnswers, CdsNote} from './cds-lib';
import {COLLEGE_DATES, COMMON_APP, SEASON, type CollegeRow, type PlanCode} from './deadlines-data';
import {monthDay} from './deadlines';

export const PLAN_NAMES: Record<PlanCode, string> = {
  ed: 'Early Decision',
  ed2: 'Early Decision II',
  ea: 'Early Action',
  ea2: 'Early Action II',
  rea: 'Restrictive Early Action',
  rd: 'Regular Decision',
};

// '11-01' in the season of 2027 entry is November 1, 2026; '01-01' is January 1, 2027.
export const seasonDate = (monthDay: string): string => `${Number(monthDay.slice(0, 2)) >= 8 ? SEASON - 1 : SEASON}-${monthDay}`;

export type Season = {plans: {code: PlanCode; date: string | null}[]; fee: number; waiver: CollegeRow[8]};

// `date` is null for a college that takes applications as long as it has places.
export function collegeSeason(collegeId: number): Season | null {
  const row = COLLEGE_DATES.find(([id]) => id === collegeId);
  if (!row) return null;
  const [, , , , , , dates, fee, waiver] = row;
  const plans = (Object.entries(dates) as [PlanCode, string][]).map(([code, day]) => ({code, date: day === 'rolling' ? null : seasonDate(day)}));
  return {plans: plans.sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9')), fee, waiver};
}

// Where the form asks for each closing date: month and day.
const ASKED: [question: string, month: string, day: string, plans: PlanCode[]][] = [
  ['C14', 'C.1402', 'C.1403', ['rd']],
  ['C21', 'C.2102', 'C.2103', ['ed']],
  ['C21', 'C.2106', 'C.2107', ['ed2']],
  ['C22', 'C.2202', 'C.2203', ['ea', 'rea']],
];
// The questions whose answers `withSeason` changes.
export const isSeasonDate = (cell: string | null): boolean => ASKED.some(([, month, day]) => cell === `${month}+${day}`);
const planOf = (season: Season, codes: PlanCode[]) => season.plans.find(plan => codes.includes(plan.code));

// The answers of a file with the closing dates of this season. A college that is not on our list keeps its own.
export function withSeason(collegeId: number, answers: CdsAnswers): CdsAnswers {
  const season = collegeSeason(collegeId);
  if (!season) return answers;
  const now = {...answers};
  for (const [, month, day, codes] of ASKED) {
    const date = planOf(season, codes)?.date;
    now[month] = date ? [Number(date.slice(5, 7)), null, 'e'] : undefined;
    now[day] = date ? [Number(date.slice(8)), null, 'e'] : undefined;
  }
  return now;
}

// A warning next to every closing date of a file that is not true this season.
export function seasonNotes(collegeId: number, answers: CdsAnswers): CdsNote[] {
  const season = collegeSeason(collegeId);
  if (!season) return [];
  return ASKED.flatMap(([question, month, day, codes]) => {
    const said = [answers[month]?.[0], answers[day]?.[0]].map(Number);
    const plan = planOf(season, codes);
    if (!said[0] || !said[1] || !plan?.date || (said[0] === Number(plan.date.slice(5, 7)) && said[1] === Number(plan.date.slice(8)))) return [];
    const old = monthDay(`2027-${String(said[0]).padStart(2, '0')}-${String(said[1]).padStart(2, '0')}`);
    return [{question, says: `It says ${old}`, problem: `This season ${PLAN_NAMES[plan.code]} closes on ${monthDay(plan.date)} (${collegeId === 166683 ? 'mitadmissions.org' : `Common App, ${COMMON_APP.updated}`})`}];
  });
}
