// The eight Ivy League universities in the world (QS 2027) and among US colleges (College Scorecard, December 28,
// 2026, as us-standing.ts counts them). /api/colleges?standing=… has the same numbers for today.
import ivy from './ivy.json';

export const IVY = ivy;
export const IVY_TITLE = 'The eight Ivy League universities: their rank in the QS World University Rankings 2027 and their rank among US colleges';
export const LOW = ivy.rows.reduce((a, b) => (b.qs > a.qs ? b : a)); // the one that QS ranks lowest
