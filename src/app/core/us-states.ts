/** A state page's state (design 2026-11-30, §5.6): its code (campgrounds.state), name, URL slug and neighbors. */
export interface UsState {
  code: string;
  name: string;
  slug: string;
  /** States it shares a border with (corners don't count); Alaska, Hawaii and DC: the nearest. Codes. */
  near: string[];
  /** About the middle of the state: where "Open <state> in the finder" measures distances from. */
  center: { lat: number; lng: number };
}

const STATES: [code: string, name: string, near: string, lat: number, lng: number][] = [
  ['AL', 'Alabama', 'FL GA MS TN', 32.8, -86.8],
  ['AK', 'Alaska', 'WA', 64.2, -152.5],
  ['AZ', 'Arizona', 'CA NM NV UT', 34.3, -111.7],
  ['AR', 'Arkansas', 'LA MO MS OK TN TX', 34.9, -92.4],
  ['CA', 'California', 'AZ NV OR', 37.2, -119.5],
  ['CO', 'Colorado', 'KS NE NM OK UT WY', 39.0, -105.5],
  ['CT', 'Connecticut', 'MA NY RI', 41.6, -72.7],
  ['DE', 'Delaware', 'MD NJ PA', 39.0, -75.5],
  ['DC', 'District of Columbia', 'MD VA', 38.9, -77.03],
  ['FL', 'Florida', 'AL GA', 28.6, -82.4],
  ['GA', 'Georgia', 'AL FL NC SC TN', 32.7, -83.4],
  ['HI', 'Hawaii', 'CA', 20.8, -156.3],
  ['ID', 'Idaho', 'MT NV OR UT WA WY', 44.4, -114.6],
  ['IL', 'Illinois', 'IA IN KY MO WI', 40.0, -89.2],
  ['IN', 'Indiana', 'IL KY MI OH', 39.9, -86.3],
  ['IA', 'Iowa', 'IL MN MO NE SD WI', 42.1, -93.5],
  ['KS', 'Kansas', 'CO MO NE OK', 38.5, -98.4],
  ['KY', 'Kentucky', 'IL IN MO OH TN VA WV', 37.5, -85.3],
  ['LA', 'Louisiana', 'AR MS TX', 31.1, -92.0],
  ['ME', 'Maine', 'NH', 45.4, -69.2],
  ['MD', 'Maryland', 'DC DE PA VA WV', 39.0, -76.8],
  ['MA', 'Massachusetts', 'CT NH NY RI VT', 42.3, -71.8],
  ['MI', 'Michigan', 'IN OH WI', 44.3, -85.4],
  ['MN', 'Minnesota', 'IA ND SD WI', 46.3, -94.3],
  ['MS', 'Mississippi', 'AL AR LA TN', 32.7, -89.7],
  ['MO', 'Missouri', 'AR IA IL KS KY NE OK TN', 38.4, -92.5],
  ['MT', 'Montana', 'ID ND SD WY', 47.0, -109.6],
  ['NE', 'Nebraska', 'CO IA KS MO SD WY', 41.5, -99.8],
  ['NV', 'Nevada', 'AZ CA ID OR UT', 39.3, -116.6],
  ['NH', 'New Hampshire', 'MA ME VT', 43.7, -71.6],
  ['NJ', 'New Jersey', 'DE NY PA', 40.1, -74.7],
  ['NM', 'New Mexico', 'AZ CO OK TX', 34.4, -106.1],
  ['NY', 'New York', 'CT MA NJ PA VT', 42.9, -75.5],
  ['NC', 'North Carolina', 'GA SC TN VA', 35.6, -79.4],
  ['ND', 'North Dakota', 'MN MT SD', 47.5, -100.5],
  ['OH', 'Ohio', 'IN KY MI PA WV', 40.3, -82.8],
  ['OK', 'Oklahoma', 'AR CO KS MO NM TX', 35.6, -97.5],
  ['OR', 'Oregon', 'CA ID NV WA', 43.9, -120.6],
  ['PA', 'Pennsylvania', 'DE MD NJ NY OH WV', 40.9, -77.8],
  ['RI', 'Rhode Island', 'CT MA', 41.7, -71.5],
  ['SC', 'South Carolina', 'GA NC', 33.9, -80.9],
  ['SD', 'South Dakota', 'IA MN MT ND NE WY', 44.4, -100.2],
  ['TN', 'Tennessee', 'AL AR GA KY MO MS NC VA', 35.9, -86.4],
  ['TX', 'Texas', 'AR LA NM OK', 31.5, -99.3],
  ['UT', 'Utah', 'AZ CO ID NV WY', 39.3, -111.7],
  ['VT', 'Vermont', 'MA NH NY', 44.1, -72.7],
  ['VA', 'Virginia', 'DC KY MD NC TN WV', 37.5, -78.9],
  ['WA', 'Washington', 'ID OR', 47.4, -120.5],
  ['WV', 'West Virginia', 'KY MD OH PA VA', 38.6, -80.6],
  ['WI', 'Wisconsin', 'IA IL MI MN', 44.6, -89.9],
  ['WY', 'Wyoming', 'CO ID MT NE SD UT', 43.0, -107.6],
];

/** The 50 states and DC, by name; the state pages, the home page's grid and the sitemap use this list. */
export const US_STATES: UsState[] = STATES.map(([code, name, near, lat, lng]) => ({
  code,
  name,
  slug: name.toLowerCase().replace(/ /g, '-'),
  near: near.split(' '),
  center: { lat, lng },
}));

export const STATE_BY_SLUG = new Map(US_STATES.map((s) => [s.slug, s]));
export const STATE_BY_CODE = new Map(US_STATES.map((s) => [s.code, s]));
