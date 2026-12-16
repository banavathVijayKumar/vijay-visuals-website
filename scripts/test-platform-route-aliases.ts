import { PLATFORM_ROUTE_ALIASES } from '../functions/_middleware';
const expected: Record<string,string> = {'/explore':'/#templates','/policy/privacy':'/privacy','/policy/terms':'/terms','/policy/refund':'/refund','/policy/delivery':'/shipping','/dashboard':'/customer-dashboard'};
const checks=Object.entries(expected).map(([from,to]) => `${PLATFORM_ROUTE_ALIASES[from]===to?'PASS':'FAIL'} ${from} -> ${to}`);
console.log(checks.join('\n')); console.log(`${checks.filter(c=>c.startsWith('PASS')).length} passed, ${checks.filter(c=>c.startsWith('FAIL')).length} failed`);
