"""Reference Check — parse PDF/DOCX, extract DOIs, check against CrossRef & Retraction Watch."""

import re
import fitz  # PyMuPDF
import docx
import httpx
import asyncio
from io import BytesIO


# Common DOI pattern
DOI_REGEX = re.compile(r'10\.\d{4,9}/[^\s,;\]\"\'><]+', re.IGNORECASE)

# Retraction Watch database (open data via CrossRef)
CROSSREF_API = "https://api.crossref.org/works"
RETRACTION_WATCH_API = "http://openretractions.com/api/doi"


def extract_text_from_pdf(file_bytes: bytes) -> str:
    doc = fitz.open(stream=file_bytes, filetype="pdf")
    text = ""
    for page in doc:
        text += page.get_text()
    doc.close()
    # Скан (image-PDF) даёт почти пустой native-текст → OCR через pdf_extractor (tesseract rus+eng+uzb)
    if len((text or "").strip()) < 200:
        try:
            from pdf_extractor import extract_for_similarity
            res = extract_for_similarity(file_bytes)
            ocr_text = getattr(res, "text", "") or getattr(res, "full_text", "") or ""
            if len(ocr_text.strip()) > len((text or "").strip()):
                return ocr_text
        except Exception:
            pass
    return text


def extract_text_from_docx(file_bytes: bytes) -> str:
    doc = docx.Document(BytesIO(file_bytes))
    return "\n".join(p.text for p in doc.paragraphs)


def extract_dois(text: str) -> list[str]:
    """Extract unique DOIs from text."""
    matches = DOI_REGEX.findall(text)
    # Clean trailing punctuation
    cleaned = []
    for doi in matches:
        doi = doi.rstrip(".,;:)")
        if doi not in cleaned:
            cleaned.append(doi)
    return cleaned


async def check_doi_crossref(doi: str, client: httpx.AsyncClient) -> dict:
    """Check a DOI against CrossRef API."""
    try:
        resp = await client.get(
            f"{CROSSREF_API}/{doi}",
            headers={"User-Agent": "InLibrary/1.0 (mailto:support@inlibrary.sbs)"},
            timeout=10.0,
        )
        if resp.status_code != 200:
            return {"doi": doi, "status": "not_found", "details": f"HTTP {resp.status_code}"}

        data = resp.json().get("message", {})
        result = {
            "doi": doi,
            "title": " ".join(data.get("title", [""])),
            "authors": ", ".join(
                f'{a.get("given", "")} {a.get("family", "")}' for a in data.get("author", [])
            ),
            "journal": " ".join(data.get("container-title", [""])),
            "year": str(data.get("published-print", data.get("published-online", {}))
                       .get("date-parts", [[""]])[0][0]),
            "type": data.get("type", ""),
            "status": "ok",
            "is_retracted": False,
            "update_to": None,
        }

        # Check for retraction/correction notices
        if data.get("update-to"):
            for update in data["update-to"]:
                label = update.get("label", "").lower()
                if "retract" in label:
                    result["is_retracted"] = True
                    result["status"] = "retracted"
                    result["update_to"] = update.get("DOI", "")
                elif "correction" in label or "erratum" in label:
                    result["status"] = "has_correction"
                    result["update_to"] = update.get("DOI", "")
                elif "concern" in label:
                    result["status"] = "expression_of_concern"
                    result["update_to"] = update.get("DOI", "")

        return result

    except Exception as e:
        return {"doi": doi, "status": "error", "details": str(e)}


async def check_doi_retraction(doi: str, client: httpx.AsyncClient) -> dict | None:
    """Check against Open Retractions database."""
    try:
        resp = await client.get(f"{RETRACTION_WATCH_API}/{doi}", timeout=5.0)
        if resp.status_code == 200:
            data = resp.json()
            if data.get("retracted"):
                return {"doi": doi, "retracted": True, "source": "openretractions"}
    except Exception:
        pass
    return None


_OPENALEX_DB = "/data/openalex-snapshot/openalex_full.db"


def _local_doi_lookup(doi: str):
    import sqlite3
    try:
        con = sqlite3.connect(f"file:{_OPENALEX_DB}?mode=ro", uri=True, timeout=5)
        try:
            row = con.execute("SELECT title, authors, year, journal, oa_url, type FROM works WHERE doi=? LIMIT 1", (doi.lower(),)).fetchone()
        finally:
            con.close()
    except Exception:
        return None
    if not row:
        return None
    title, authors, year, journal, oa_url, wtype = row
    return {"doi": doi, "title": title or "", "authors": authors or "", "journal": journal or "",
            "year": str(year or ""), "type": wtype or "journal-article", "oa_url": oa_url or "",
            "status": "ok", "is_retracted": False, "update_to": None, "verified_via": "local_openalex"}


async def check_doi_local_first(doi, client):
    loop = asyncio.get_event_loop()
    local = await loop.run_in_executor(None, _local_doi_lookup, doi)
    if local:
        return local
    res = await check_doi_crossref(doi, client)
    res["verified_via"] = "crossref"
    return res


async def check_references(file_bytes: bytes, filename: str) -> dict:
    """Full reference check pipeline."""
    # 1. Extract text
    if filename.lower().endswith(".pdf"):
        text = extract_text_from_pdf(file_bytes)
    elif filename.lower().endswith(".docx"):
        text = extract_text_from_docx(file_bytes)
    else:
        return {"error": "Unsupported file format. Use PDF or DOCX."}

    # 2. Extract DOIs
    dois = extract_dois(text)
    if not dois:
        return {
            "total_dois": 0,
            "message": "No DOIs found in the document. Make sure references include DOI links.",
            "results": [],
        }

    # 3. Check each DOI
    async with httpx.AsyncClient() as client:
        tasks = [check_doi_local_first(doi, client) for doi in dois]
        results = await asyncio.gather(*tasks)

        # Also check retraction DB
        retraction_tasks = [check_doi_retraction(doi, client) for doi in dois]
        retraction_results = await asyncio.gather(*retraction_tasks)

        # Merge retraction data
        for i, ret in enumerate(retraction_results):
            if ret and ret.get("retracted"):
                results[i]["is_retracted"] = True
                results[i]["status"] = "retracted"

    # 4. Build report
    issues = [r for r in results if r.get("status") not in ("ok", "not_found")]
    ok_count = sum(1 for r in results if r.get("status") == "ok")
    not_found = sum(1 for r in results if r.get("status") == "not_found")

    return {
        "total_dois": len(dois),
        "ok": ok_count,
        "not_found": not_found,
        "issues": len(issues),
        "retracted": sum(1 for r in results if r.get("is_retracted")),
        "has_correction": sum(1 for r in results if r.get("status") == "has_correction"),
        "expression_of_concern": sum(1 for r in results if r.get("status") == "expression_of_concern"),
        "verified_local": sum(1 for r in results if r.get("verified_via") == "local_openalex"),
        "results": results,
    }
