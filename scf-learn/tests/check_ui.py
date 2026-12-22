"""Run only against the disposable PostgreSQL service created by CI."""
import os
from pathlib import Path

import psycopg
from playwright.sync_api import expect, sync_playwright

URL = "http://127.0.0.1:8741"
DB = "postgresql://postgres@127.0.0.1:5432/scf_ci"


def verify(page, width):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(8000)
    page.route("https://**", lambda route: route.abort())
    page.goto(URL + "/#/account/4456")
    expect(page.locator("#sheet .code")).to_have_text("4456")
    page.locator("#close").click()
    page.locator('[data-v="je"]').click()
    expect(page.locator("#jeTotal")).to_contain_text("أدخل المبالغ")
    page.locator('#ops [data-n="0"]').click()
    page.locator("#jeSol").click()
    expect(page.locator("#correction")).to_contain_text("مطابق")
    amount = page.locator('#jeBox [data-f="v"]').first
    amount.fill("-100")
    expect(page.locator("#je-0-error")).to_contain_text("موجب")
    amount.fill("١٠٠٠٠٠")
    expect(page.locator("#correction")).to_contain_text("مطابق")
    if width < 900:
        page.locator("#theme").click()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.screenshot(path=f"previews/simulator-{width}.png", full_page=True, animations="disabled")
    page.locator("#jePost").click()
    expect(page.locator("#outBil")).to_contain_text("معاينة القيد")
    page.locator("#prior").click()
    page.locator("#fsLoad").click()
    expect(page.locator("#outBil table").first).to_contain_text("N-1")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.pdf(path=f"previews/balance-{width}.pdf", prefer_css_page_size=True)
    page.go_back()
    expect(page.locator("#v-je")).to_be_visible()
    assert not errors, errors


def main():
    if os.getenv("DATABASE_URL") != DB or os.getenv("GITHUB_ACTIONS") != "true":
        raise RuntimeError("This check requires the isolated CI database")
    Path("previews").mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for width in (1440, 390):
            page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce")
            verify(page, width)
            page.close()
        request = p.request.new_context(base_url=URL)
        response = request.post("/api/attempts", data={"score": 4, "total": 5})
        assert response.status == 201
        with psycopg.connect(DB) as conn:
            result = conn.execute("SELECT score, total FROM scf_quiz_attempts WHERE id=%s",
                                  (response.json()["id"],)).fetchone()
            assert result == (4, 5)
        assert request.get("/api/stats").json() == {"attempts": 1, "average_percent": 80}
        print("Passed desktop, mobile, PDF and PostgreSQL checks")
        browser.close()


if __name__ == "__main__":
    main()
