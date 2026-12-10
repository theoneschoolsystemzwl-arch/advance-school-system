"""Verify explicit school activation and project isolation before staged assets are written."""

import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
MASTER = "advance-school-system-zwl-2026"
VERSION = "a" * 40


class StageIdentityTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="toss-identity-stage-")
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.public = self.directory / "public"
        self.public.mkdir()
        self.config = self.directory / "firebase.json"

    def fixture(self, edition="master", school_id="MASTER", project=MASTER):
        info = {"edition": edition, "schoolId": school_id, "version": VERSION}
        html = '<html><head><script type="application/json" id="advance-installed-release">'
        html += json.dumps(info) + '</script></head><body></body></html>'
        firebase = {"projectId": project, "authDomain": project + ".firebaseapp.com"}
        (self.public / "index.html").write_text(html)
        (self.public / "bootstrap.js").write_text("const config=" + json.dumps(firebase) + ";\nwindow.AdvanceFirebase={};")
        employee = "const fields=[['name','Full name','text',true],['designation','Designation','text']];\n"
        employee += "const guard=()=>{};function folder(){guard();agreement('Employee')}\n"
        employee += "function mountDirectory(){const host=document.getElementById('employee-directory-page');"
        employee += "if(tab===16){const q=unifiedStaffRegistration;return agreement(q.role||unifiedStaffStartRole(),q.existing,q.source,true)}}"
        (self.public / "employee.js").write_text(employee)
        self.config.write_text(json.dumps({"hosting": {"site": project, "public": "public",
            "rewrites": [{"source": "**", "destination": "/index.html"}]}}))

    def stage(self, *options):
        return subprocess.run([sys.executable, str(HERE / "stage-master.py"), str(self.public), *options],
            text=True, capture_output=True)

    def school_options(self, school_id="S01", project="toss-school-one"):
        return ("--school-id", school_id, "--project-id", project, "--hosting-config", str(self.config),
            "--run-service", "toss-identity-v2", "--run-region", "us-central1")

    def assert_rejected_without_changes(self, *options):
        before = {path.name: path.read_bytes() for path in self.public.iterdir()}
        config = self.config.read_bytes()
        result = self.stage(*options)
        self.assertNotEqual(result.returncode, 0, result.stdout)
        self.assertEqual(before, {path.name: path.read_bytes() for path in self.public.iterdir()})
        self.assertEqual(config, self.config.read_bytes())

    def test_master_default_and_duplicate_rejection(self):
        self.fixture()
        self.assertEqual(self.stage().returncode, 0)
        html = (self.public / "index.html").read_text()
        self.assertIn('/identity-v2-web.js?v=' + VERSION, html)
        self.assertNotIn('id="toss-identity-activation"', html)
        self.assert_rejected_without_changes()

    def test_explicit_school_activation_binds_metadata_bootstrap_and_hosting(self):
        self.fixture("school", "S01", "toss-school-one")
        result = self.stage(*self.school_options())
        self.assertEqual(result.returncode, 0, result.stderr)
        html = (self.public / "index.html").read_text()
        self.assertIn('"schoolId":"S01","projectId":"toss-school-one"', html)
        self.assertIn('"origin":"https://toss-school-one.web.app"', html)
        rewrites = json.loads(self.config.read_text())["hosting"]["rewrites"]
        self.assertEqual(rewrites[0], {"source": "/identity-v2-api/**", "run": {
            "serviceId": "toss-identity-v2", "region": "us-central1", "pinTag": True}})
        self.assertEqual(rewrites[1], {"source": "**", "destination": "/index.html"})
        self.assert_rejected_without_changes(*self.school_options())

    def test_normal_registration_hooks_are_staged_and_unknown_source_is_rejected(self):
        self.fixture()
        employee = self.public / "employee.js"
        employee.write_text(employee.read_text().replace("function folder(){guard();", "function folder(){otherGuard();"))
        self.assert_rejected_without_changes()
        self.fixture()
        result = self.stage()
        self.assertEqual(result.returncode, 0, result.stderr)
        staged = employee.read_text()
        self.assertEqual(staged.count("window.AdvanceIdentityEmployeeFields ="), 1)
        self.assertIn("fields.filter(([name]) => name !== 'designation')", staged)
        self.assertNotIn("['designation','Designation','text']", staged)
        self.assertEqual(staged.count("window.AdvanceIdentityEmployees.mount("), 2)
        self.assertIn("!q.existing&&!q.source", staged)

    def test_school_requires_explicit_scope_and_backend(self):
        self.fixture("school", "S01", "toss-school-one")
        self.assert_rejected_without_changes()
        self.assert_rejected_without_changes("--school-id", "S01", "--project-id", "toss-school-one")
        self.assert_rejected_without_changes(*self.school_options("S18"))
        self.assert_rejected_without_changes(*self.school_options("S02"))

    def test_school_rejects_foreign_project_or_hosting(self):
        self.fixture("school", "S01", "toss-school-one")
        self.assert_rejected_without_changes(*self.school_options(project="toss-school-two"))
        config = json.loads(self.config.read_text())
        config["hosting"]["site"] = "toss-school-two"
        self.config.write_text(json.dumps(config))
        self.assert_rejected_without_changes(*self.school_options())

    def test_school_rejects_wrong_public_directory(self):
        self.fixture("school", "S01", "toss-school-one")
        config = json.loads(self.config.read_text())
        config["hosting"]["public"] = "other"
        self.config.write_text(json.dumps(config))
        self.assert_rejected_without_changes(*self.school_options())

    def test_explicit_school_can_activate_inherited_master_entry_points(self):
        self.fixture()
        self.assertEqual(self.stage().returncode, 0)
        index = self.public / "index.html"
        index.write_text(index.read_text().replace('"edition": "master"', '"edition": "school"')
            .replace('"schoolId": "MASTER"', '"schoolId": "S01"'))
        bootstrap = self.public / "bootstrap.js"
        bootstrap.write_text(bootstrap.read_text().replace(MASTER, "toss-school-one"))
        config = json.loads(self.config.read_text())
        config["hosting"]["site"] = "toss-school-one"
        self.config.write_text(json.dumps(config))
        result = self.stage(*self.school_options())
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(index.read_text().count('/identity-v2-web.js'), 1)
        self.assertEqual(bootstrap.read_text().count("window.AdvanceIdentityOwnerToken ="), 1)


if __name__ == "__main__":
    unittest.main()
