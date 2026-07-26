"""Browser-based PDF fetcher for bronze OA / publisher pages."""

import asyncio
import re
from playwright.async_api import async_playwright


async def browser_fetch_pdf(url: str, timeout_ms: int = 30000) -> dict:
    """
    Use headless Chromium to visit a publisher page and extract the PDF.
    Returns: {success, pdf_bytes, text, source_url, method, error}
    """
    result = {"success": False, "pdf_bytes": None, "text": None, "source_url": url, "method": None, "error": None}

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        try:
            context = await browser.new_context(
                user_agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                accept_downloads=True,
            )
            page = await context.new_page()

            # Navigate to URL
            resp = await page.goto(url, wait_until="domcontentloaded", timeout=timeout_ms)
            if not resp:
                result["error"] = "No response"
                return result

            status = resp.status
            if status >= 400:
                result["error"] = f"HTTP {status}"
                return result

            content_type = resp.headers.get("content-type", "")

            # Case 1: Direct PDF
            if "pdf" in content_type or url.endswith(".pdf"):
                body = await resp.body()
                if body and len(body) > 1000:
                    result["success"] = True
                    result["pdf_bytes"] = body
                    result["method"] = "direct_pdf"
                    return result

            # Case 2: HTML page — look for PDF link
            await page.wait_for_timeout(2000)  # Let JS render

            # Try common PDF link patterns
            pdf_link = None

            # Method A: citation_pdf_url meta tag
            meta = await page.query_selector('meta[name="citation_pdf_url"]')
            if meta:
                pdf_link = await meta.get_attribute("content")

            # Method B: Find PDF download links
            if not pdf_link:
                links = await page.query_selector_all('a[href*=".pdf"], a[href*="/pdf/"], a[href*="pdfdirect"]')
                for link in links[:5]:
                    href = await link.get_attribute("href")
                    if href and ("pdf" in href.lower()):
                        pdf_link = href
                        break

            # Method C: "Download PDF" button
            if not pdf_link:
                buttons = await page.query_selector_all('a, button')
                for btn in buttons[:20]:
                    text = (await btn.inner_text()).lower().strip()
                    if "download pdf" in text or "скачать pdf" in text or "full text" in text:
                        href = await btn.get_attribute("href")
                        if href:
                            pdf_link = href
                            break

            if pdf_link:
                # Make absolute
                if pdf_link.startswith("/"):
                    base_url = f"{page.url.split('//')[0]}//{page.url.split('//')[1].split('/')[0]}"
                    pdf_link = base_url + pdf_link

                # Navigate to PDF
                try:
                    pdf_resp = await page.goto(pdf_link, wait_until="load", timeout=timeout_ms)
                    if pdf_resp and pdf_resp.ok:
                        body = await pdf_resp.body()
                        if body and len(body) > 1000:
                            result["success"] = True
                            result["pdf_bytes"] = body
                            result["source_url"] = pdf_link
                            result["method"] = "extracted_pdf_link"
                            return result
                except Exception:
                    pass

            # Case 3: Extract text directly from HTML page
            body_text = await page.evaluate("document.body?.innerText || ''")
            if body_text and len(body_text) > 500:
                result["success"] = True
                result["text"] = body_text
                result["method"] = "html_text"
                return result

            result["error"] = "No PDF found and HTML text too short"
            return result

        except Exception as e:
            result["error"] = str(e)[:200]
            return result
        finally:
            await browser.close()


async def batch_browser_fetch(urls: list[dict], batch_size: int = 5) -> list[dict]:
    """
    Fetch multiple URLs via browser, batch_size at a time.
    urls: [{id, url, doi}]
    Returns: [{id, ...result}]
    """
    results = []
    for i in range(0, len(urls), batch_size):
        batch = urls[i:i + batch_size]
        tasks = [browser_fetch_pdf(item["url"]) for item in batch]
        batch_results = await asyncio.gather(*tasks, return_exceptions=True)

        for item, res in zip(batch, batch_results):
            if isinstance(res, Exception):
                results.append({"id": item["id"], "success": False, "error": str(res)[:200]})
            else:
                results.append({"id": item["id"], **res})

    return results
