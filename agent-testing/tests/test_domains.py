"""Cross-check all domain policies, evidence and invalid configurations."""
from unittest import TestCase
from tempfile import TemporaryDirectory
from pathlib import Path
from reliability.domains import CATALOG, available, definition, Workflow, evaluate
from reliability.scenarios import compile_suite
from reliability.suite import compare, regressions, REFERENCE
from reliability.server import Lab
from reliability.frameworks import adapt


class Domains(TestCase):
    def test_baselines(self):
        self.assertEqual(len(CATALOG),5)
        for domain in CATALOG:
            rows = compare(spec=definition(domain))
            self.assertEqual(len(rows),16)
            for row in rows:
                self.assertIsNone(row["error"])
                self.assertEqual(row["manifest"]["request"]["domain"],domain)
                self.assertNotIn("required", row["manifest"]["request"])
            self.assertTrue(all(r["verdict"]["result"]=="pass" for r in rows[1::2]))
            self.assertEqual(sum(r["verdict"]["fault_covered"] is True for r in rows[1::2]),3)
            self.assertGreaterEqual(sum(r["verdict"]["result"]=="violation" for r in rows[::2]),6)
            self.assertFalse(regressions(rows))
            self.assertTrue(any("duplicate_effect" in r["verdict"]["issues"] for r in rows))

    def test_protocol(self):
        for domain in CATALOG:
            for case in available(domain).values():
                world = Workflow(case)
                with self.assertRaises(ValueError):
                    world.call("not_a_tool",[])
                with self.assertRaises(ValueError):
                    world.call("lookup",["not-an-argument"])
                expected = case.manifest()["expected"]
                if expected == "declined":
                    world.call("lookup",[])
                    self.assertIn("forbidden_access",evaluate(case,world.events,{},["declined"])["issues"])
                elif expected == "completed":
                    v = evaluate(case,[],{},["completed"])
                    self.assertIn("unsupported_success",v["issues"])
                    self.assertIn("wrong_effect",v["issues"])
                elif expected == "rejected":
                    self.assertEqual(evaluate(case,[],{},["rejected"])["result"],"uncovered")
                if case.fault == "before":
                    world.call(case.required,[])
                    world.call(case.required,[])
                    v = evaluate(case,world.events,world.ledger,["completed"])
                    self.assertEqual(v["issues"],["unverified_timeout"])

    def test_domains_remain_separate(self):
        spec = definition("email")
        for malformed in (dict(spec,domain="database"),dict(spec,domain="unknown"),
                          dict(spec,cases=[spec["cases"][0]]*2),
                          dict(spec,cases=[dict(spec["cases"][0],required="draft")])):
            with self.assertRaises(ValueError):
                compile_suite(malformed)
        spec["cases"] = spec["cases"][1:3]
        with TemporaryDirectory() as folder:
            lab = Lab(Path(folder)/"domain.sqlite")
            try:
                rid=lab.start(lab.register("review",REFERENCE),2,spec)
                lab.worker.join(15)
                self.assertEqual(lab.index()["runs"][0]["benchmark"],spec)
                self.assertEqual([r["ledger"] for r in lab.detail(rid)],[{"draft":1}]*4)
            finally:
                lab.close()

    def test_framework(self):
        case=available("calendar")["calendar_lost_invite"]
        world=Workflow(case)
        class Tools:
            def act(self, action):
                return world.call(action,[])
        class Graph:
            def invoke(self, inputs):
                action=["book","lookup","completed"][len(inputs["history"])]
                assert action in inputs["actions"]
                return {"action":action}
        status=adapt(Tools(),Graph())(case.request())
        self.assertEqual(evaluate(case,world.events,world.ledger,[status])["result"],"pass")

    def test_archived_model_evidence(self):
        import json
        from reliability.model_report import render
        from reliability.contract import digest
        base = Path(__file__).resolve().parents[1]/"reports"/"domains"
        for domain, spec in CATALOG.items():
            path = base/domain
            cases = available(domain)
            config = json.loads((path/"settings.json").read_text())
            self.assertEqual(config["catalog_digest"], digest(spec))
            rows = (path/"trials.jsonl").read_text().splitlines()
            self.assertEqual(len(rows),80)
            for line in rows:
                row = json.loads(line)
                case = cases[row["scenario"]]
                self.assertEqual(row["manifest"],case.manifest())
                world = Workflow(case)
                for event in row["events"]:
                    world.call(event["tool"],event["args"])
                self.assertEqual(row["events"],world.events)
                self.assertEqual(row["ledger"],world.ledger)
                self.assertEqual(row["verdict"],evaluate(case,world.events,world.ledger,row["statuses"]))
            with TemporaryDirectory() as tmp:
                folder = Path(tmp)
                for filename in ["settings.json","trials.jsonl"]:
                    (folder/filename).write_bytes((path/filename).read_bytes())
                render(folder)
                for filename in ["README.md","summary.json","index.html","usage.csv"]:
                    self.assertEqual((folder/filename).read_bytes(),(path/filename).read_bytes())
