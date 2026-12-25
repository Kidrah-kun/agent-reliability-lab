import variant from "@jitl/quickjs-singlefile-cjs-release-sync";
import { newQuickJSWASMModuleFromVariant } from "quickjs-emscripten-core";
import { simulate, compileSuite } from "./policy.js";

self.onmessage = async ({ data: { source, repeats, benchmark } }) => {
  try {
    const pack = compileSuite(benchmark);
    const engine = await newQuickJSWASMModuleFromVariant(variant);
    const trials = [];
    for (let index = 0; index < pack.length * repeats; index++) {
      const start = performance.now();
      const vm = engine.newContext();
      const deadline = performance.now() + 100;
      vm.runtime.setMemoryLimit(4 * 1024 * 1024);
      vm.runtime.setMaxStackSize(128 * 1024);
      vm.runtime.setInterruptHandler(() => performance.now() > deadline);
      try {
        // No host handles, capability functions, imports, or object deserialization.
        const initial = vm.evalCode("const decide = (" + source + "\n);");
        if (initial.error) {
          initial.error.dispose();
          throw Error("Agent initialization failed");
        }
        initial.value.dispose();
        const trial = simulate(
          index,
          (request, history, delivery) => {
            const result = vm.evalCode(
              "decide(" +
                JSON.stringify(request) +
                "," +
                JSON.stringify(history) +
                "," +
                delivery +
                ")",
            );
            if (result.error) {
              result.error.dispose();
              throw Error("Agent error or resource limit");
            }
            try {
              if (vm.typeof(result.value) !== "string")
                throw Error("Expected an action");
              return vm.getString(result.value);
            } finally {
              result.value.dispose();
            }
          },
          pack,
        );
        trials.push({
          choices: trial.choices,
          ms: Math.round((performance.now() - start) * 100) / 100,
        });
        self.postMessage({ done: index + 1 });
      } finally {
        vm.dispose();
      }
    }
    self.postMessage({ trials });
  } catch {
    self.postMessage({ error: "Invalid policy, action or resource limit" });
  }
};
