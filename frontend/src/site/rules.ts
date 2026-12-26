import data from './rules.json';

export interface Rule { id: string; title: string; reference: string; applies_to: 'all' | 'critical' | 'subcontracting'; severity: string; requirement: string; clause: string }
export const RULES = data.rules as Rule[];
export const GROUPS = [
  { key: 'all', title: 'Every ICT contract' },
  { key: 'critical', title: 'Critical or important functions' },
  { key: 'subcontracting', title: 'Critical, and may be subcontracted' },
] as const;
/** The same choice the product makes: subcontracting rules only matter for critical services. */
export const applies = (r: Rule, critical: boolean, sub: boolean) =>
  r.applies_to === 'all' || (critical && (r.applies_to === 'critical' || sub));
