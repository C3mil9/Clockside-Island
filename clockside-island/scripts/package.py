"""Build the installable GNOME Shell archive from the runtime directory."""

import json
import tempfile
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parents[1]
EXTENSION = ROOT / "extension"


def build() -> Path:
    metadata = json.loads((EXTENSION / "metadata.json").read_text(encoding="utf-8"))
    output = ROOT / "dist" / f"{metadata['uuid']}.shell-extension.zip"
    output.parent.mkdir(exist_ok=True)

    # Build beside the destination and replace it only once the ZIP is complete.
    with tempfile.NamedTemporaryFile(dir=output.parent, delete=False) as staging:
        temporary = Path(staging.name)
    try:
        with ZipFile(temporary, "w") as bundle:
            for source in sorted(EXTENSION.rglob("*")):
                relative = source.relative_to(EXTENSION)
                if not source.is_file() or any(part.startswith(".") for part in relative.parts):
                    continue
                # Fixed timestamps and modes make repeat builds byte-for-byte identical.
                member = ZipInfo(relative.as_posix(), date_time=(1980, 1, 1, 0, 0, 0))
                member.create_system = 3
                member.external_attr = 0o100644 << 16
                bundle.writestr(member, source.read_bytes(), compress_type=ZIP_DEFLATED)
        temporary.replace(output)
    finally:
        temporary.unlink(missing_ok=True)
    return output


if __name__ == "__main__":
    print(build())
