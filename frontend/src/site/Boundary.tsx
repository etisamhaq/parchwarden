const STEPS = [
  ['Upload', 'The file is read, then thrown away. Only its text is kept.'],
  ['Store', 'Text, findings and decisions are encrypted in your database.'],
  ['Check', 'A model on your own server reads the contract, rule by rule.'],
  ['Report', 'You download a Word report. Contracts are deleted on a date you set.'],
];

/** What stays inside the customer's server, and what never leaves it. */
export const Boundary = () => (
  <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
    <div className="rounded-lg border-2 border-marker p-5 sm:p-7">
      <p className="font-bold text-marker">Your server</p>
      <ol className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 xl:grid-cols-4">
        {STEPS.map(([name, text]) => (
          <li key={name} className="fill relative border-t-[3px] border-white/25 pt-4"><strong className="text-xl">{name}</strong><p className="mt-2 text-white/85">{text}</p></li>
        ))}
      </ol>
    </div>
    <div className="flex items-center justify-center gap-4 rounded-lg border-2 border-dashed border-white/40 p-5 lg:w-48 lg:flex-col">
      <svg viewBox="0 0 48 48" className="h-10 w-10 shrink-0" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><circle cx="24" cy="24" r="18" /><path d="M11.5 11.5l25 25" /></svg>
      <p className="font-semibold lg:text-center">The internet. No contract text goes here.</p>
    </div>
  </div>
);
