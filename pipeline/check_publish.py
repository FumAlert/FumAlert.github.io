"""Stop publication while the operator's details or the publishing workflow are missing.

    python3 -m pipeline.check_publish

Run it before every publication. The publishing workflow runs it too.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "js" / "config.js"
WORKFLOW = ROOT / ".github" / "workflows" / "update.yml"


def operator(config):
    """Read the OPERATOR fields from the text of js/config.js."""
    block = re.search(r"export const OPERATOR = \{(.*?)\n\};", config, re.S)
    if not block:
        return {}
    fields = re.findall(r"""^\s*(\w+):\s*(['"])(.*?)\2,?\s*$""", block[1], re.M)
    return {name: value.strip() for name, _, value in fields}


def problems(config):
    found = operator(config)
    result = []
    if not found.get("name"):
        result.append("OPERATOR.name is empty: the privacy page must say who runs the site.")
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", found.get("email", "")):
        result.append("OPERATOR.email is empty or not an email address: people need a way to use their rights.")
    return result


def main():
    result = [f"js/config.js: {p}" for p in problems(CONFIG.read_text(encoding="utf-8"))]
    if not WORKFLOW.exists():
        result.append(".github/workflows/update.yml is missing: without it nothing is published or updated.")
    for problem in result:
        print(problem, file=sys.stderr)
    print('Do not publish yet. See MANUAL.md, "Publish it on GitHub Pages".' if result else "Ready to publish.")
    return 1 if result else 0


if __name__ == "__main__":
    sys.exit(main())
