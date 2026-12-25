import { build } from "esbuild";
import { readFileSync as read, writeFileSync as write } from "node:fs";
const archives = {};
const catalog = JSON.parse(
  read("../agent-testing/reliability/domains.json", "utf8"),
);
for (const domain of ["refund", ...Object.keys(catalog)]) {
  const dir =
    "../agent-testing/reports/" +
    (domain === "refund" ? "models/" : "domains/" + domain + "/");
  const count = domain === "refund" ? 12 : catalog[domain].cases.length;
  const settings = JSON.parse(read(dir + "settings.json", "utf8"));
  const rows = read(dir + "trials.jsonl", "utf8")
    .trim()
    .split("\n")
    .map(JSON.parse);
  const slots = new Set(
    rows.map((r) => JSON.stringify([r.scenario, r.seed, r.model])),
  );
  if (
    slots.size !== rows.length ||
    rows.length !==
      count * settings.repeats * Object.keys(settings.models).length ||
    rows.some((r) => !Object.hasOwn(settings.models, r.model))
  )
    throw Error("Incomplete benchmark");
  const models = Object.keys(settings.models);
  const pairs = models.map((m) =>
    rows.filter((r) => r.model === m).map((r) => [r.scenario, r.seed]),
  );
  if (
    models.length !== 2 ||
    JSON.stringify(pairs[0]) !== JSON.stringify(pairs[1])
  )
    throw Error("Expected two models with aligned scenario and seed pairs");
  if (
    rows.some(
      (r) =>
        r.error ||
        !r.usage.length ||
        r.usage.some(
          (u) =>
            ![u.input, u.output].every((n) => Number.isInteger(n) && n >= 0),
        ),
    )
  )
    throw Error("Dashboard requires successful metering of every trial");
  if (
    domain !== "refund" &&
    (settings.domain !== domain ||
      rows.some((r) => r.manifest.request.domain !== domain))
  )
    throw Error("Unexpected domain");
  archives[domain] = { rows, settings };
}
const licenses = [
  "react",
  "react-dom",
  "lucide-react",
  "@fontsource-variable/inter",
]
  .map((pkg) => read("node_modules/" + pkg + "/LICENSE", "utf8"))
  .join("\n")
  .replaceAll("--", "—");
const { outputFiles } = await build({
  entryPoints: ["app.jsx"],
  bundle: true,
  write: false,
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
});
const font = read(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
).toString("base64");
const data = JSON.stringify(archives).replaceAll("<", "\\u003c");
write(
  "../agent-testing/reports/dashboard.html",
  `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Agent Lab · Agent benchmarks</title>
<style>@font-face{font-family:Inter;src:url(data:font/woff2;base64,${font});font-weight:100 900}${read("style.css")}</style></head>
<body><div id="app"></div><script id="data" type="application/json">${data}</script>
<script>${outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></body><!--
${licenses}
--></html>`,
);
