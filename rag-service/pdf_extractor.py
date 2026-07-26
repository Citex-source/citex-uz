"""PDF extraction pipeline with quality checks and OCR fallback.

Why separate from reference_check.extract_text_from_pdf: similarity check needs
structure-aware extraction (column detection, running header strip, OCR fallback
for scanned docs). reference_check just wants a DOI grep, it can keep its
simple extractor. This module adds:

  - Two-column layout detection via text block x-coordinates
  - Header/footer detection: lines repeated on most pages get dropped
  - Encrypted / corrupted PDF rejection at the gate
  - Page cap (configurable) before we even start extracting
  - Hard timeout on the whole extraction (wall-clock)
  - OCR fallback via tesseract ONLY when native extraction returns too little
    text — keeps the 99% of digital PDFs fast
  - `extraction_confidence` so downstream can warn users about garbage input
"""

import io
import os
import time
import fitz  # PyMuPDF
from collections import Counter
from dataclasses import dataclass, asdict

# Hard limits: any PDF exceeding these is rejected at the front door. These
# catch pdf-bombs and spurious uploads without needing fancy analysis.
MAX_PAGES = 100
MAX_CHARS_AFTER_EXTRACT = 500_000
MAX_EXTRACTION_SECONDS = 60  # soft deadline — we stop adding pages past this
MIN_CHARS_FOR_NATIVE = 400    # below this, consider OCR fallback
MIN_WORDS_PER_PAGE_NATIVE = 30  # pages with fewer words are likely scans

# Tesseract is optional. If binary is missing we skip OCR silently and just
# return the native-extracted text with confidence=low.
OCR_ENABLED = False
try:
    import pytesseract  # type: ignore
    from PIL import Image  # noqa: F401 (pytesseract uses Image)
    _ = pytesseract.get_tesseract_version()  # raises if binary missing
    OCR_ENABLED = True
except Exception:
    pass


@dataclass
class ExtractionResult:
    text: str
    page_count: int
    char_count: int
    word_count: int
    confidence: str             # "high" | "medium" | "low"
    extraction_method: str      # "native" | "native+ocr" | "ocr"
    was_truncated: bool
    two_column_detected: bool
    header_footer_lines_removed: int
    warnings: list[str]
    timings_ms: dict

    def to_dict(self) -> dict:
        return asdict(self)


class PdfExtractionError(Exception):
    """Something the caller should surface as 4xx — corrupt file, encrypted, too large."""
    def __init__(self, message: str, code: str = "pdf_error"):
        super().__init__(message)
        self.code = code


def _open_pdf(file_bytes: bytes) -> fitz.Document:
    """Open & validate. Raises PdfExtractionError for bad inputs."""
    try:
        doc = fitz.open(stream=file_bytes, filetype="pdf")
    except Exception as e:
        raise PdfExtractionError(f"Не удалось открыть PDF: {e}", "pdf_corrupt")
    if doc.is_encrypted and not doc.authenticate(""):
        doc.close()
        raise PdfExtractionError("PDF зашифрован — снимите пароль перед загрузкой", "pdf_encrypted")
    if doc.page_count > MAX_PAGES:
        n = doc.page_count
        doc.close()
        raise PdfExtractionError(
            f"Слишком много страниц: {n} (max {MAX_PAGES})", "pdf_too_many_pages",
        )
    if doc.page_count == 0:
        doc.close()
        raise PdfExtractionError("PDF не содержит страниц", "pdf_empty")
    return doc


def _detect_two_column(page) -> bool:
    """Naive two-column detection: bimodal distribution of block x-centers."""
    try:
        blocks = page.get_text("blocks")
    except Exception:
        return False
    if len(blocks) < 6:
        return False
    page_w = page.rect.width
    if page_w < 100:
        return False
    left, right = 0, 0
    for b in blocks:
        x0 = b[0]
        center = x0 + (b[2] - x0) / 2
        if center < page_w * 0.5:
            left += 1
        else:
            right += 1
    total = left + right
    if total < 6:
        return False
    ratio = min(left, right) / total
    return ratio > 0.30  # both halves used ≥30% of blocks → two columns likely


def _collect_repeated_lines(pages_text: list[str], min_pages: int = 3) -> set[str]:
    """Find short lines repeated across many pages (running headers/footers)."""
    line_counts: Counter = Counter()
    for t in pages_text:
        for line in t.splitlines():
            stripped = line.strip()
            # Only short lines (3-80 chars) qualify as headers/footers.
            if 3 <= len(stripped) <= 80:
                line_counts[stripped] += 1
    threshold = max(min_pages, len(pages_text) // 3)
    return {line for line, count in line_counts.items() if count >= threshold}


def _ocr_page(page, lang: str = "rus+eng") -> str:
    """Run tesseract on a single page. Returns empty string on failure."""
    if not OCR_ENABLED:
        return ""
    try:
        pix = page.get_pixmap(dpi=220)
        img_bytes = pix.tobytes("png")
        return pytesseract.image_to_string(Image.open(io.BytesIO(img_bytes)), lang=lang)
    except Exception:
        return ""


def extract_for_similarity(file_bytes: bytes) -> ExtractionResult:
    """Full extraction pipeline for similarity check.

    Pipeline:
      1. Open + validate (encrypted / page-count / corrupt).
      2. Native text extraction per page.
      3. Detect two-column; re-flow via `blocks` order if so.
      4. Identify running headers/footers across pages; strip them.
      5. If native extraction is too sparse (scanned PDF), OCR fallback.
      6. Return text + confidence + stats.
    """
    start = time.time()
    warnings: list[str] = []
    doc = _open_pdf(file_bytes)

    t0 = time.time()
    pages_text: list[str] = []
    two_col_pages = 0
    needs_ocr_pages: list[int] = []

    try:
        for page_idx in range(doc.page_count):
            if time.time() - start > MAX_EXTRACTION_SECONDS:
                warnings.append(f"Прервано по таймауту на странице {page_idx}/{doc.page_count}")
                break
            page = doc[page_idx]
            is_two_col = _detect_two_column(page)
            if is_two_col:
                two_col_pages += 1
                # For two-column layout, use 'blocks' which gives better reading order.
                blocks = sorted(page.get_text("blocks"), key=lambda b: (b[0] > page.rect.width / 2, b[1]))
                page_text = "\n".join(b[4] for b in blocks if b[4]).strip()
            else:
                page_text = page.get_text().strip()

            wc = len(page_text.split())
            if wc < MIN_WORDS_PER_PAGE_NATIVE:
                needs_ocr_pages.append(page_idx)
            pages_text.append(page_text)
    except Exception as e:
        doc.close()
        raise PdfExtractionError(f"Ошибка при извлечении текста: {e}", "pdf_extract_failed")

    t_native = int((time.time() - t0) * 1000)

    total_native_chars = sum(len(p) for p in pages_text)
    two_column_detected = two_col_pages > doc.page_count / 3

    # Decide on OCR: only if native extraction is clearly insufficient.
    extraction_method = "native"
    t_ocr = 0
    if OCR_ENABLED and total_native_chars < MIN_CHARS_FOR_NATIVE and doc.page_count > 0:
        t0 = time.time()
        ocr_pages: list[str] = []
        for page_idx in range(doc.page_count):
            if time.time() - start > MAX_EXTRACTION_SECONDS:
                warnings.append(f"OCR прерван по таймауту на странице {page_idx}")
                break
            ocr_pages.append(_ocr_page(doc[page_idx]))
        pages_text = ocr_pages
        extraction_method = "ocr"
        t_ocr = int((time.time() - t0) * 1000)
    elif OCR_ENABLED and len(needs_ocr_pages) >= doc.page_count * 0.3 and doc.page_count <= 30:
        # Mostly-native, but several low-text pages — OCR just those.
        t0 = time.time()
        for idx in needs_ocr_pages:
            if time.time() - start > MAX_EXTRACTION_SECONDS:
                warnings.append(f"OCR прерван по таймауту на странице {idx}")
                break
            ocr_text = _ocr_page(doc[idx])
            if len(ocr_text) > len(pages_text[idx]):
                pages_text[idx] = ocr_text
        extraction_method = "native+ocr"
        t_ocr = int((time.time() - t0) * 1000)

    doc.close()

    # Strip repeated headers/footers across pages.
    repeated = _collect_repeated_lines(pages_text) if len(pages_text) >= 3 else set()
    hf_removed = 0
    if repeated:
        cleaned_pages: list[str] = []
        for t in pages_text:
            kept = []
            for line in t.splitlines():
                if line.strip() in repeated:
                    hf_removed += 1
                    continue
                kept.append(line)
            cleaned_pages.append("\n".join(kept))
        pages_text = cleaned_pages

    full_text = "\n\n".join(p for p in pages_text if p).strip()
    was_truncated = False
    if len(full_text) > MAX_CHARS_AFTER_EXTRACT:
        full_text = full_text[:MAX_CHARS_AFTER_EXTRACT]
        was_truncated = True
        warnings.append(f"Текст обрезан до {MAX_CHARS_AFTER_EXTRACT} символов")

    char_count = len(full_text)
    word_count = len(full_text.split())

    # Confidence heuristic:
    #   high  → >500w AND native extraction OR >1500w with OCR
    #   low   → <200w or very short (likely blank / image-only)
    #   else medium
    if word_count < 200:
        confidence = "low"
        warnings.append("Мало текста для достоверного анализа")
    elif extraction_method == "native" and word_count >= 500:
        confidence = "high"
    elif extraction_method == "ocr" and word_count >= 1500:
        confidence = "high"
    else:
        confidence = "medium"

    if not OCR_ENABLED and total_native_chars < MIN_CHARS_FOR_NATIVE:
        warnings.append("OCR недоступен на сервере; для сканированных PDF результаты могут быть неточны")

    return ExtractionResult(
        text=full_text,
        page_count=len(pages_text),
        char_count=char_count,
        word_count=word_count,
        confidence=confidence,
        extraction_method=extraction_method,
        was_truncated=was_truncated,
        two_column_detected=two_column_detected,
        header_footer_lines_removed=hf_removed,
        warnings=warnings,
        timings_ms={
            "native_extract": t_native,
            "ocr": t_ocr,
            "total": int((time.time() - start) * 1000),
        },
    )
