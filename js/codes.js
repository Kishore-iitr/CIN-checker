// Lookup tables only. Sources and confidence for every code: docs/rules.md

// code: [state, extra detail about the registrar office or the code]
export const STATES = {
  AN: ['Andaman and Nicobar Islands'],
  AP: ['Andhra Pradesh'],
  AR: ['Arunachal Pradesh'],
  AS: ['Assam'],
  BR: ['Bihar'],
  CH: ['Chandigarh'],
  CT: ['Chhattisgarh'],
  DC: ['Delhi', 'Delhi II registrar office, open since February 2026'],
  DD: ['Daman and Diu'],
  DL: ['Delhi'],
  DN: ['Dadra and Nagar Haveli'],
  GA: ['Goa'],
  GJ: ['Gujarat'],
  HP: ['Himachal Pradesh'],
  HR: ['Haryana'],
  JH: ['Jharkhand'],
  JK: ['Jammu and Kashmir'],
  KA: ['Karnataka'],
  KL: ['Kerala'],
  LD: ['Lakshadweep'],
  LH: ['Ladakh'],
  ME: ['Maharashtra', 'Nagpur registrar office, open since February 2026'],
  MH: ['Maharashtra'],
  ML: ['Meghalaya'],
  MN: ['Manipur'],
  MP: ['Madhya Pradesh'],
  MR: ['Maharashtra', 'Mumbai II registrar office, open since February 2026'],
  MZ: ['Mizoram'],
  NL: ['Nagaland'],
  OD: ['Odisha', 'Newer code; older companies have OR'],
  OR: ['Odisha', 'Older code; newer companies have OD'],
  PB: ['Punjab'],
  PN: ['Maharashtra', 'Pune registrar office'],
  PY: ['Puducherry'],
  RJ: ['Rajasthan'],
  SK: ['Sikkim'],
  TG: ['Telangana', 'Older code; newer companies have TS'],
  TN: ['Tamil Nadu'],
  TR: ['Tripura'],
  TS: ['Telangana', 'Newer code; older companies have TG'],
  TZ: ['Tamil Nadu', 'Coimbatore registrar office'],
  UP: ['Uttar Pradesh'],
  UR: ['Uttarakhand', 'Older code; newer companies have UT'],
  UT: ['Uttarakhand', 'Newer code; older companies have UR'],
  UW: ['Uttar Pradesh', 'Uttar Pradesh II registrar office, open since February 2026'],
  WB: ['West Bengal'],
  WR: ['West Bengal', 'Kolkata II registrar office, open since February 2026'],
};

// Accepted, but the sources disagree, so the result is "Check this".
export const DOUBTFUL_STATES = {
  CG: ['Chhattisgarh', 'Chhattisgarh companies normally have CT. One guide lists CG, but we found no real CIN that uses it.'],
};

// Codes people expect to work but that CINs do not use.
export const STATE_HINTS = {
  LA: 'Ladakh is LH.',
  DH: 'Dadra and Nagar Haveli is DN. Daman and Diu is DD.',
  UK: 'Uttarakhand is UR or UT.',
  BH: 'Bihar is BR.',
  PU: 'Pune is PN. Puducherry is PY.',
};

// unlistable: shares are not normally traded, so "L" needs a second look.
export const TYPES = {
  PTC: { name: 'Private limited', unlistable: 'Private companies' },
  PLC: { name: 'Public limited' },
  OPC: { name: 'One Person Company', unlistable: 'One Person Companies' },
  NPL: { name: 'Not-for-profit', detail: 'Section 8 company', unlistable: 'Not-for-profit companies' },
  GOI: { name: 'Central government company' },
  SGC: { name: 'State government company' },
  FTC: { name: 'Private, foreign-owned', detail: 'Subsidiary of a foreign company', unlistable: 'Private companies' },
  FLC: { name: 'Public limited (FLC)', detail: 'Guides disagree on FLC: financial lease company, or subsidiary of a foreign company' },
  PLN: { name: 'Nidhi company', detail: 'Public company for members’ savings and loans' },
  GAP: { name: 'Public, limited by guarantee' },
  GAT: { name: 'Private, limited by guarantee', unlistable: 'Private companies' },
  ULL: { name: 'Public, unlimited liability' },
  ULT: { name: 'Private, unlimited liability', unlistable: 'Private companies' },
};

export const TYPE_HINTS = {
  PVT: 'Private limited is PTC.',
  LTD: 'Public limited is PLC. Private limited is PTC.',
  PUB: 'Public limited is PLC.',
  LLP: 'LLPs do not have a CIN. They have an LLPIN such as AAA-1234.',
};
