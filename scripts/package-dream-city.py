"""Package the complete Dream City game for local play and source editing."""
import argparse
import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


repo = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("output", type=Path)
args = parser.parse_args()

package = json.loads((repo / "package.json").read_text(encoding="utf-8"))
package["scripts"]["test"] = "node --test tests/dream-city.test.mjs"
package["scripts"]["build"] = "npm run build:city && vite build --base ./"

with ZipFile(args.output, "w", ZIP_DEFLATED, compresslevel=7) as archive:
    archive.write(repo / "dream-city.html", "index.html")
    archive.write(repo / "README-dream-city.md", "README.md")
    archive.writestr("package.json", json.dumps(package, indent=2) + "\n")
    for name in (
        "package-lock.json", "tsconfig.json", "scripts/build-dream-city.mjs",
        "public/game-rest.js", "tests/dream-city.test.mjs",
    ):
        archive.write(repo / name, name)
    for folder in ("src/dream-city", "public/dream-city"):
        for file in sorted((repo / folder).rglob("*")):
            if file.is_file():
                archive.write(file, file.relative_to(repo).as_posix())

print(args.output.resolve())
