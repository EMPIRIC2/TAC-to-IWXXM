"""Read TAC text from a request: split it into reports, and read uploaded files."""

from __future__ import annotations

import gzip
import io
import zlib

from starlette.datastructures import UploadFile
from tac2iwxxm.taf_lines import join_taf_entries

_MULTILINE_TEMPLATE_PRODUCTS = frozenset({"SIGMET", "AIRMET", "VAA", "TCA", "SWXA", "VONA"})


def _is_multiline_template_product(product: str | None) -> bool:
    """
    Tell whether one report of the product spans several lines.

    Parameters
    ----------
    product : str | None
        TAC product.

    Returns
    -------
    bool
        True for SIGMET, AIRMET and the advisories.
    """
    return (product or "").strip().upper() in _MULTILINE_TEMPLATE_PRODUCTS


def manual_entries_with_offsets(manual_text: str, product: str | None = None) -> list[tuple[str, int]]:
    """
    Split text without a bulletin heading into reports.

    A METAR or SPECI is one line. A TAF joins its continuation lines. Any other
    product is one report with its line breaks.

    Parameters
    ----------
    manual_text : str
        TAC text.
    product : str | None
        TAC product.

    Returns
    -------
    list[tuple[str, int]]
        Each report and its start offset in ``manual_text``.
    """
    if not manual_text:
        return []
    if _is_multiline_template_product(product):
        stripped = manual_text.strip()
        if not stripped:
            return []
        lead = len(manual_text) - len(manual_text.lstrip())
        # Preserve internal newlines; only trim outer whitespace for the entry text.
        return [(stripped, lead)]
    out: list[tuple[str, int]] = []
    offset = 0
    for line in manual_text.splitlines(keepends=True):
        raw = line[:-1] if line.endswith("\n") else line
        if raw.endswith("\r"):
            raw = raw[:-1]
        stripped = raw.strip()
        if stripped:
            lead = len(raw) - len(raw.lstrip())
            out.append((stripped, offset + lead))
        offset += len(line)
    if (product or "").strip().upper() == "TAF":
        return join_taf_entries(out)
    return out


async def read_uploaded_text(upload_file: UploadFile) -> tuple[str | None, str | None]:
    """
    Read uploaded text file using strict UTF-8 decoding with a size limit.

    Gzip payloads (``.gz`` / magic ``1f 8b``) are inflated before decode.

    Parameters
    ----------
    upload_file : UploadFile
        Uploaded file.

    Returns
    -------
    tuple[str | None, str | None]
        Text and None, or None and why the file cannot be read.
    """
    max_upload_bytes = 10 * 1024 * 1024  # 10 MiB
    raw_bytes = await upload_file.read(max_upload_bytes + 1)
    if not raw_bytes or not raw_bytes.strip():
        return None, "empty file"

    if len(raw_bytes) > max_upload_bytes:
        return None, f"file too large (limit {max_upload_bytes} bytes)"

    name = (upload_file.filename or "").lower()
    if name.endswith(".gz") or name.endswith(".gzip") or raw_bytes[:2] == b"\x1f\x8b":
        try:
            # Cap inflate size during decompression (avoid gzip bombs).
            inflated = bytearray()
            with gzip.GzipFile(fileobj=io.BytesIO(raw_bytes), mode="rb") as gz:
                while True:
                    chunk = gz.read(64 * 1024)
                    if not chunk:
                        break
                    inflated.extend(chunk)
                    if len(inflated) > max_upload_bytes:
                        return None, f"decompressed file too large (limit {max_upload_bytes} bytes)"
            raw_bytes = bytes(inflated)
        # A cut file raises EOFError and damaged data zlib.error; neither is an OSError.
        except (OSError, EOFError, zlib.error) as exc:
            return None, f"gzip decompress failed ({exc})"

    try:
        decoded = raw_bytes.decode("utf-8")
    except UnicodeDecodeError as exc:
        return None, f"file must be UTF-8 encoded ({exc})"

    content = decoded.strip()
    if not content:
        return None, "empty file"

    return content, None
