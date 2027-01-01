"""Whether what exists twice is the same: the macro, the set-up page, the version. python3 test/macro.py
After a change in docs/ or examples/: python3 test/macro.py --copy"""
import json
import pathlib
import re
import shutil
import sys

root = pathlib.Path(__file__).parent.parent
part = root / "custom_components/tessera_floor_plan"
pairs = {root / "examples/tessera_floor_plan.jinja": part / "tessera_floor_plan.jinja"}
pairs |= {root / "docs" / name: part / "page" / name for name in ("index.html", "wizard.js", "three.min.js", "three.LICENSE.txt")}
for source, copy in pairs.items():
    if "--copy" in sys.argv:
        shutil.copyfile(source, copy)
    assert source.read_bytes() == copy.read_bytes(), f"{copy} differs from {source}: run test/macro.py --copy"

example = (root / "examples/tessera_floor_plan.jinja").read_text(encoding="utf-8")
example = re.sub(r"\{#-.*?-#\}\s*", "", example, flags=re.S).strip()
page = re.search(r"^const MACRO = (.*);$", (root / "docs/wizard.js").read_text(encoding="utf-8"), re.M).group(1)
assert json.loads(page) == example, "docs/wizard.js has another macro than examples/tessera_floor_plan.jinja"

plugin = re.search(r"^version: (\S+)$", (root / "tessera-plugin.yaml").read_text(encoding="utf-8"), re.M).group(1)
assert json.loads((part / "manifest.json").read_text())["version"] == plugin, "the plugin and the integration have different versions"
print("the macro, the page and the version are the same")
