import React from "react";
import {
  ShoppingBag,
  Headphones,
  CalendarDays,
  Mail,
  Database,
  ReceiptText,
} from "lucide-react";
import { titles, catalog } from "./hosted/domains.js";
const icons = [
  ReceiptText,
  ShoppingBag,
  Headphones,
  CalendarDays,
  Mail,
  Database,
];
export function Suites({ value = "refund", change, disabled }) {
  return (
    <section className="suitePicker" aria-label="Benchmark suites">
      <div role="group" aria-label="Domain">
        {Object.entries(titles).map(([key, title], i) => {
          const Icon = icons[i];
          return (
            <button
              key={key}
              disabled={disabled}
              aria-pressed={value === key}
              onClick={() => change(key)}
            >
              <Icon size={17} />
              {title}
            </button>
          );
        })}
      </div>
      <p>
        {catalog[value]?.policy ||
          "Check authorization, balance limits and recovery from lost receipts without issuing duplicate refunds."}
      </p>
    </section>
  );
}
