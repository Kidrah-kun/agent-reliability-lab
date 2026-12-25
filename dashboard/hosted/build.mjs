import { targets } from "./policy.js";
import { builtin } from "./domains.js";
import { build } from "esbuild";
import {
  readFileSync as read,
  mkdirSync,
  writeFileSync as write,
} from "node:fs";
const out = "dist/server";
mkdirSync(out, { recursive: true });
const pack = async (options) =>
  (
    await build({
      bundle: true,
      minify: true,
      write: false,
      legalComments: "inline",
      ...options,
    })
  ).outputFiles[0].text;
const isolate = await pack({
  entryPoints: ["hosted/isolate.js"],
  external: ["fs"],
});
const shell = read("../agent-testing/reports/dashboard.html", "utf8");
const src = `import {handle} from "./hosted/service.js";
const engines=[[${targets["Reference policy"]},${targets["Faulty baseline"]}],[${builtin("Reference policy")},${builtin("Faulty baseline")}]];
export default {async fetch(request,env){
 const start=Date.now();try{const response=await handle(request,env,${JSON.stringify(shell)},${JSON.stringify(isolate)},engines);if(response.status>=400 || Date.now()-start>1000) console.warn(JSON.stringify({event:"lab_request",status:response.status,ms:Date.now()-start}));return response}
 catch{console.error("lab_service_error");return Response.json({error:"Service unavailable"},{status:503,headers:{"Cache-Control":"no-store"}})}
}}`;
write(
  out + "/index.js",
  await pack({
    format: "esm",
    stdin: { contents: src, resolveDir: process.cwd() },
  }),
);
