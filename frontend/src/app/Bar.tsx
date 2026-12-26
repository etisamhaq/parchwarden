import { ContractBrief, Status } from '../api';
import { LABEL } from '../ui';

const ORDER: [Status, string][] = [['conflicting', 'bg-redline'], ['missing', 'bg-[#E88A9A]'], ['partial', 'bg-[#F2CF1D]'], ['could_not_assess', 'bg-[#8FA6DC]'], ['met', 'bg-[#4FA583]']];

/** The mix of results in a contract's latest review. */
export function Bar({ contract }: { contract: ContractBrief }) {
  const s = contract.review?.summary;
  if (!s) return <span className="hidden h-2.5 rounded-full bg-mist lg:block" />;
  const parts = ORDER.filter(([k]) => s.counts[k]);
  return (
    <span className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full sm:col-span-2 lg:col-span-1" role="img" aria-label={parts.map(([k]) => `${LABEL[k]}: ${s.counts[k]}`).join(', ')}>
      {parts.map(([k, colour]) => <span key={k} className={colour} style={{ flexGrow: s.counts[k] }} title={`${LABEL[k]}: ${s.counts[k]}`} />)}
    </span>
  );
}
export const Key = () => <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted">{ORDER.map(([k, colour]) => <li key={k} className="flex items-center gap-2"><span className={`h-2.5 w-2.5 rounded-full ${colour}`} />{LABEL[k]}</li>)}</ul>;
