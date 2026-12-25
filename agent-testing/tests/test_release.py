import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from reliability.providers import KEYS, chat, selection, NoRedirect
from reliability.llm import FORMAT
from reliability.scenarios import PACK, compile_suite
from reliability.server import Lab
from reliability.suite import REFERENCE, BASELINE, compare, regressions
from reliability.sdk import run

SPEC = json.loads((Path(__file__).resolve().parents[1]/"examples/recovery.json").read_text())


class Release(TestCase):
    def test_custom(self):
        rows = compare(BASELINE, REFERENCE, spec=SPEC)
        self.assertEqual(regressions(rows), ["before", "after", "partial"])
        self.assertEqual(rows[0]["manifest"]["request"]["amount"], 1200)
        self.assertEqual(len(rows[0]["revision"]), 64)
        self.assertEqual(PACK["before"].request()["amount"], 2500)

    def test_untrusted_definitions(self):
        case = SPEC["cases"][0]
        for row in [dict(case, expected="declined"), dict(case, amount=True),
                    dict(case, prior=-1), dict(case, prior=9999), dict(case, template="nope")]:
            with self.assertRaises(ValueError):
                compile_suite(dict(SPEC, cases=[row]))
        for rows in [[], [case, case], None]:
            with self.assertRaises(ValueError):
                compile_suite(dict(SPEC, cases=rows))

    def test_custom_run(self):
        with TemporaryDirectory() as folder:
            lab = Lab(Path(folder)/"lab.sqlite")
            try:
                rid = lab.start(lab.register("test", REFERENCE), 2, SPEC)
                lab.worker.join(10)
                self.assertEqual(lab.index()["runs"][0]["benchmark"], SPEC)
                self.assertEqual(lab.index()["runs"][0]["passed"], 6)
                self.assertEqual(len(lab.detail(rid)), 6)
            finally:
                lab.close()

    def test_cloud(self):
        answer = '{"action":"declined"}'
        usage = dict(input_tokens=20, output_tokens=5)
        fixtures = {
            "openai": dict(status="completed", output=[dict(type="message", content=[
                dict(type="output_text", text=answer)])], usage=usage),
            "anthropic": dict(stop_reason="end_turn", content=[dict(type="text", text=answer)], usage=usage),
            "gemini": dict(candidates=[dict(finishReason="STOP", content=dict(parts=[dict(text=answer)]))],
                           usageMetadata=dict(promptTokenCount=20,candidatesTokenCount=4,thoughtsTokenCount=1))}
        for provider, result in fixtures.items():
            with patch.dict(os.environ,{KEYS[provider]:"fixture-secret"}), patch("reliability.providers.build_opener") as http:
                http.return_value.open.return_value.__enter__.return_value.read.return_value=json.dumps(result).encode()
                reply=chat(provider,dict(model="test",format=FORMAT,messages=[{"content":"act"},{"role":"user","content":"{}"}]))
                self.assertEqual(reply["message"]["content"],answer)
                self.assertEqual((reply["prompt_eval_count"],reply["eval_count"]),(20,5))
                request=http.return_value.open.call_args.args[0]
                self.assertNotIn("fixture-secret",request.full_url+request.data.decode())
                self.assertIn("Bearer fixture-secret" if provider == "openai" else "fixture-secret", request.headers.values())
        self.assertIsNone(NoRedirect().redirect_request(None))
        with self.assertRaises(ValueError):
            selection("openai:../bad")

    def test_missing_key(self):
        with patch.dict(os.environ, {"OPENAI_API_KEY":""}):
            trial=run("reliability.llm:build","ordinary",model_config=dict(
                model="test",provider="openai",temperature=0,seed=1000))
        self.assertEqual(trial["error"],"provider_unavailable")
        self.assertEqual(trial["verdict"]["result"],"runner_error")

    def test_restore(self):
        from reliability.recovery import copy_db
        with TemporaryDirectory() as folder:
            src, backup, dest = [Path(folder)/n for n in ("l.sqlite","s.sqlite","r.sqlite")]
            lab = Lab(src)
            try:
                rid = lab.start(lab.register("test",REFERENCE),1,SPEC)
                lab.worker.join(10)
                copy_db(src,backup)
                copy_db(backup,dest)
                with self.assertRaises(FileExistsError):
                    copy_db(backup,src)
                restored = Lab(dest)
                try:
                    self.assertEqual(len(restored.detail(rid)),3)
                    self.assertEqual(lab.detail(rid),restored.detail(rid))
                finally:
                    restored.close()
            finally:
                lab.close()
