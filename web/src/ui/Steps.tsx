import type { StepState } from "../lib/steps.js";

export function Steps({ steps, state }: { steps: { id: string; label: string; sub?: string }[]; state: Record<string, StepState> }) {
  return (
    <ol className="steps" aria-live="polite">
      {steps.map((s) => (
        <li key={s.id} data-s={state[s.id]?.s ?? "idle"}>
          <span className="dot" aria-hidden="true" />
          <span>
            {s.label}
            {s.sub && <span className="sub">{s.sub}</span>}
          </span>
          <span className="meta">
            {state[s.id]?.s === "ok" ? "done" : state[s.id]?.s === "run" ? "…" : state[s.id]?.s === "bad" ? "refused" : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}
