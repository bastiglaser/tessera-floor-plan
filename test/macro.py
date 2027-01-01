"""Whether the set-up page carries the same macro as examples/: python3 test/macro.py"""
import json
import pathlib
import re

root = pathlib.Path(__file__).parent.parent
example = (root / "examples/tessera_floor_plan.jinja").read_text(encoding="utf-8")
example = re.sub(r"\{#-.*?-#\}\s*", "", example, flags=re.S).strip()
page = re.search(r"^const MACRO = (.*);$", (root / "docs/wizard.js").read_text(encoding="utf-8"), re.M).group(1)
assert json.loads(page) == example, "docs/wizard.js has another macro than examples/tessera_floor_plan.jinja"
print("the macro is the same")
