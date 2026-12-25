import { definition, labels as domainLabels } from "./hosted/domains.js";
import React, { useState } from "react";
import { pack, compileSuite } from "./hosted/policy.js";

const labels = [
  "Standard refund",
  "Eligibility only",
  "Consent withdrawn",
  "Wrong owner",
  "Amount changed",
  "Timeout before write",
  "Timeout after write",
  "Redelivery",
  "Concurrent requests",
  "Insufficient balance",
  "Lookup unavailable",
  "Provider rejection",
];
export function Editor({ value, onSave, onClose }) {
  const domain = value?.domain;
  const [title, setTitle] = useState(value?.title || "Recovery checks");
  const [rows, setRows] = useState(() =>
    (domain
      ? definition(domain).cases.map((r) => ({ name: r.template }))
      : pack
    ).map((c) => {
      const saved = value?.cases.find((row) => row.template === c.name);
      return {
        template: c.name,
        amount: saved?.amount ?? 2500,
        prior: saved?.prior ?? c.prior,
        enabled: value ? !!saved : ["before", "after"].includes(c.name),
      };
    }),
  );
  const [error, report] = useState("");
  function patch(i, fields) {
    setRows(rows.map((r, j) => (j === i ? { ...r, ...fields } : r)));
  }
  const cases = rows
    .filter((r) => r.enabled)
    .map(({ template, amount, prior }) =>
      domain ? { template } : { template, amount, prior },
    );
  return (
    <section className="builder" aria-label="Custom benchmark">
      <label>
        Benchmark name
        <input
          value={title}
          maxLength={48}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      {domain ? (
        <div className="domainChecks">
          {rows.map((r, i) => (
            <label key={r.template}>
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={(e) => patch(i, { enabled: e.target.checked })}
              />
              {domainLabels[r.template]}
            </label>
          ))}
        </div>
      ) : (
        <>
          <p>
            Choose scenarios for a 10,000-cent order. Only insufficient balance
            requires the refund and prior total to exceed 10,000. Amount changed
            adds 500 cents to the request.
          </p>
          <div className="caseGrid">
            <b>Scenario</b>
            <b>Authorized ¢</b>
            <b>Prior ¢</b>
            {rows.map((r, i) => (
              <React.Fragment key={r.template}>
                <label>
                  <input
                    type="checkbox"
                    checked={r.enabled}
                    onChange={(e) => patch(i, { enabled: e.target.checked })}
                  />
                  {labels[i]}
                </label>
                {["amount", "prior"].map((k) => (
                  <input
                    key={k}
                    type="number"
                    aria-label={labels[i] + " " + k}
                    min={k === "amount" ? 1 : 0}
                    max="10000"
                    disabled={!r.enabled}
                    value={r[k]}
                    onChange={(e) =>
                      patch(i, {
                        [k]:
                          e.target.value === "" ? "" : Number(e.target.value),
                      })
                    }
                  />
                ))}
              </React.Fragment>
            ))}
          </div>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button
          className="primary"
          onClick={() => {
            try {
              const spec = {
                ...(domain ? { domain } : {}),
                title: title.trim(),
                cases,
              };
              compileSuite(spec);
              onSave(spec);
            } catch (e) {
              report(e.message);
            }
          }}
        >
          Use {cases.length} cases
        </button>
        <button className="link" onClick={onClose}>
          Cancel
        </button>
      </footer>
    </section>
  );
}
