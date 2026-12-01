import { useId, type ReactNode } from "react";
import { MAX_YEARS } from "@/lib/nda/fill";
import type { NdaFormData, PartyDetails } from "@/lib/nda/types";

const inputBase =
  "rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-xs " +
  "focus:border-sky-600 focus:ring-2 focus:ring-sky-600/20 focus:outline-none";
const inputClass = `${inputBase} w-full`;

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-zinc-800">{label}</span>
      {hint && <span className="block text-xs text-zinc-500">{hint}</span>}
      {children}
    </label>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4 rounded-lg border border-zinc-200 bg-white p-5">
      <legend className="px-1 text-sm font-semibold text-zinc-900">{title}</legend>
      {children}
    </fieldset>
  );
}

/** A radio group: a fixed number of years, or an open-ended alternative. */
function TermChoice<T extends string>(props: {
  title: string;
  value: T;
  years: number;
  yearsOption: T;
  otherOption: T;
  otherLabel: string;
  onChange: (value: T) => void;
  onYearsChange: (years: number) => void;
}) {
  const yearsId = useId();
  const selectYears = () => props.onChange(props.yearsOption);
  return (
    <fieldset className="space-y-2 text-sm text-zinc-800">
      <legend className="mb-1 font-medium">{props.title}</legend>
      <div className="flex items-center gap-2">
        <input
          type="radio"
          id={yearsId}
          name={props.title}
          checked={props.value === props.yearsOption}
          onChange={selectYears}
        />
        <input
          type="number"
          min={1}
          max={MAX_YEARS}
          step={1}
          aria-label={`${props.title}: number of years`}
          className={`${inputBase} w-20`}
          value={Number.isNaN(props.years) ? "" : props.years}
          // Clicking or editing the number chooses this option, so the box is never a dead end.
          // Focus alone does not, so tabbing through the form keeps the user's choice.
          onClick={selectYears}
          onChange={(e) => {
            props.onYearsChange(e.target.valueAsNumber);
            selectYears();
          }}
        />
        <label htmlFor={yearsId}>year(s) from the effective date</label>
      </div>
      <label className="flex items-center gap-2">
        <input
          type="radio"
          name={props.title}
          checked={props.value === props.otherOption}
          onChange={() => props.onChange(props.otherOption)}
        />
        {props.otherLabel}
      </label>
    </fieldset>
  );
}

function PartyFields(props: {
  title: string;
  party: PartyDetails;
  onChange: (patch: Partial<PartyDetails>) => void;
}) {
  const { party, onChange } = props;
  return (
    <Group title={props.title}>
      <Field label="Company">
        <input className={inputClass} value={party.company} onChange={(e) => onChange({ company: e.target.value })} />
      </Field>
      <Field label="Signer's name">
        <input className={inputClass} value={party.name} onChange={(e) => onChange({ name: e.target.value })} />
      </Field>
      <Field label="Signer's title">
        <input className={inputClass} value={party.title} onChange={(e) => onChange({ title: e.target.value })} />
      </Field>
      <Field label="Notice address" hint="Email or postal address for legal notices">
        <textarea
          rows={2}
          className={inputClass}
          value={party.noticeAddress}
          onChange={(e) => onChange({ noticeAddress: e.target.value })}
        />
      </Field>
    </Group>
  );
}

export function NdaForm(props: {
  data: NdaFormData;
  onChange: (patch: Partial<NdaFormData>) => void;
  onPartyChange: (index: 0 | 1, patch: Partial<PartyDetails>) => void;
}) {
  const { data, onChange, onPartyChange } = props;
  return (
    <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
      <Group title="Agreement terms">
        <Field label="Purpose" hint="How Confidential Information may be used">
          <textarea
            rows={3}
            className={inputClass}
            value={data.purpose}
            onChange={(e) => onChange({ purpose: e.target.value })}
          />
        </Field>
        <Field label="Effective date">
          <input
            type="date"
            className={inputClass}
            value={data.effectiveDate}
            onChange={(e) => onChange({ effectiveDate: e.target.value })}
          />
        </Field>
        <TermChoice
          title="MNDA term"
          value={data.mndaTerm}
          years={data.mndaTermYears}
          yearsOption="expires"
          otherOption="untilTerminated"
          otherLabel="Continues until terminated"
          onChange={(mndaTerm) => onChange({ mndaTerm })}
          onYearsChange={(mndaTermYears) => onChange({ mndaTermYears })}
        />
        <TermChoice
          title="Term of confidentiality"
          value={data.confidentialityTerm}
          years={data.confidentialityYears}
          yearsOption="years"
          otherOption="perpetual"
          otherLabel="In perpetuity"
          onChange={(confidentialityTerm) => onChange({ confidentialityTerm })}
          onYearsChange={(confidentialityYears) => onChange({ confidentialityYears })}
        />
        <Field label="Governing law" hint="The state whose laws govern the agreement, e.g. Delaware">
          <input
            className={inputClass}
            value={data.governingLaw}
            onChange={(e) => onChange({ governingLaw: e.target.value })}
          />
        </Field>
        <Field label="Jurisdiction" hint="e.g. courts located in New Castle, DE">
          <input
            className={inputClass}
            value={data.jurisdiction}
            onChange={(e) => onChange({ jurisdiction: e.target.value })}
          />
        </Field>
        <Field label="Modifications" hint="Optional changes to the Standard Terms. Leave blank for none.">
          <textarea
            rows={3}
            className={inputClass}
            value={data.modifications}
            onChange={(e) => onChange({ modifications: e.target.value })}
          />
        </Field>
      </Group>

      <PartyFields title="Party 1" party={data.parties[0]} onChange={(patch) => onPartyChange(0, patch)} />
      <PartyFields title="Party 2" party={data.parties[1]} onChange={(patch) => onPartyChange(1, patch)} />
    </form>
  );
}
