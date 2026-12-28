// The night map: where the lights are and how the world is laid flat. Pure functions, used by night-map.tsx.
//
// public/lights.json holds every place in the world with a university or college: 24,450 institutions from the open
// ROR list (ror.org, CC0, June 2026) in 7,736 places. Per country: steps from the place before, in tenths of a
// degree, and how many institutions are there. public/light-names.json has the names of those places in the same order.

export type LightFile = {countries: string[]; steps: number[][]};
export type Lights = {x: Float32Array; y: Float32Array; many: Uint16Array; country: Uint16Array; countries: string[]; first: number[]};

// Equal Earth projection (Šavrič, Patterson, Jenny 2018): countries keep their true size. The map is cut in the
// Bering Strait, where nobody lives, so its middle is at 11° east.
const MIDDLE = 11;
const HALF_ROOT_3 = Math.sqrt(3) / 2;
export const WORLD_WIDTH = 5.41;

export function project(lat: number, lng: number): [x: number, y: number] {
  const t = Math.asin(HALF_ROOT_3 * Math.sin((lat * Math.PI) / 180));
  const t2 = t * t;
  const t6 = t2 * t2 * t2;
  let turn = lng - MIDDLE;
  if (turn < -180) turn += 360;
  if (turn > 180) turn -= 360;
  const x = ((turn * Math.PI) / 180) * Math.cos(t) / (HALF_ROOT_3 * (1.340264 - 0.243318 * t2 + t6 * (0.006251 + 0.034164 * t2)));
  const y = t * (1.340264 - 0.081106 * t2 + t6 * (0.000893 + 0.003796 * t2));
  return [x, y];
}

export function readLights({countries, steps}: LightFile): Lights {
  const total = steps.reduce((sum, list) => sum + list.length / 3, 0);
  const lights: Lights = {x: new Float32Array(total), y: new Float32Array(total), many: new Uint16Array(total), country: new Uint16Array(total), countries, first: []};
  let i = 0;
  steps.forEach((list, country) => {
    lights.first.push(i);
    let lat = 0;
    let lng = 0;
    for (let at = 0; at < list.length; at += 3, i++) {
      lat += list[at];
      lng += list[at + 1];
      const [x, y] = project(lat / 10, lng / 10);
      lights.x[i] = x;
      lights.y[i] = y;
      lights.many[i] = list[at + 2];
      lights.country[i] = country;
    }
  });
  return lights;
}

export type View = {scale: number; left: number; top: number; pans: boolean};

// How the map sits in a box. On a wide screen the whole world fits; on a phone it is wider than the screen and the
// view moves to the place that is shown (`look`, in map units).
export function viewOf(width: number, height: number, look: number): View {
  const pans = width < 760;
  const scale = (pans ? Math.max(width * 2.25, 780) : Math.max(width * 1.04, 1080)) / WORLD_WIDTH;
  const top = (pans ? 66 : 80) + 1.27 * scale;
  if (!pans) return {scale, left: width * 0.52, top: Math.min(top, height * 0.62), pans};
  const edge = 2.62 * scale;
  return {scale, left: Math.min(edge, Math.max(width - edge, width / 2 - look * scale)), top, pans};
}
