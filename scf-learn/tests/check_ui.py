"""Run only against the disposable PostgreSQL service created by CI."""
import os
from io import BytesIO
from openpyxl import Workbook
from pathlib import Path

import psycopg
from playwright.sync_api import expect, sync_playwright

URL = "http://127.0.0.1:8741"
DB = "postgresql://postgres@127.0.0.1:5432/scf_ci"


def spreadsheet():
    workbook = Workbook()
    sheet = workbook.active
    sheet.append(["Compte", "Débit", "Crédit"])
    sheet.append(["600", 100, None])
    sheet.append([700, None, 500])
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def import_document(page, name, data, *, mismatch=False):
    page.locator("#fsImport").click()
    page.locator("#fsFile").set_input_files({
        "name": name, "mimeType": "application/octet-stream", "buffer": data
    })
    result = page.locator("#fileResult")
    if mismatch:
        expect(result).to_contain_text("لم يتم الاستيراد")
        expect(page.locator("#applyImport")).to_have_count(0)
        page.locator("#fsClose").click()
    else:
        expect(result).to_contain_text("رصيد مطابق", timeout=18000)
        page.locator("#applyImport").click()


def verify_statements(page, width, pdf):
    page.locator("#loadBoth").click()
    expect(page.locator("#fsTotal")).to_contain_text("متوازنة")
    expect(page.locator("#fsSummary")).to_contain_text("120,000.00")
    expect(page.locator("#outBil table").first).to_contain_text("N-1")
    expect(page.locator("#fsBox [data-pick]")).to_have_count(9)
    page.locator("#fsBox [data-pick]").first.click()
    expect(page.locator('#pickList [data-code="700"]')).to_have_count(0)
    page.locator("#pickText").fill("512")
    page.locator('#pickList [data-code="512"]').click()
    expect(page.locator("#fsBox [data-pick]").first).to_contain_text("512")
    page.locator("#fsClear").select_option("1")
    page.locator("#confirmClear").click()
    expect(page.locator("#fsBox [data-pick]")).to_have_count(2)
    page.locator("#fsBox [data-pick]").first.click()
    page.locator("#pickText").fill("٥١٢")
    page.locator("#pickText").press("Enter")
    page.locator('#fsBox [data-f="v"]').first.fill("٥٠٠")
    expect(page.locator("#fsSummary")).to_contain_text("500.00")
    page.locator("#current").click()
    expect(page.locator("#fsBox [data-pick]").first).to_have_text("اختر حساباً")
    import_document(page, "wrong.csv", "Compte;Débit;Crédit\n700;;900".encode(), mismatch=True)
    import_document(page, "balance.csv", "الحساب;مدين;دائن\n512;900;\n101;;900".encode())
    expect(page.locator("#fsTotal")).to_contain_text("متوازنة")
    import_document(page, "wrong.xlsx", spreadsheet(), mismatch=True)
    expect(page.locator("#fsSummary")).to_contain_text("900.00")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.pdf(path=f"previews/balance-{width}.pdf", prefer_css_page_size=True)
    page.screenshot(path=f"previews/balance-{width}.png", animations="disabled")
    page.locator('[data-v="fs-tcr"]').click()
    expect(page.locator("#fsBox [data-pick]").first).to_have_text("اختر حساباً")
    page.locator("#fsBox [data-pick]").first.click()
    expect(page.locator('#pickList [data-code="512"]')).to_have_count(0)
    expect(page.locator('#pickList [data-code="700"]')).to_have_count(1)
    page.locator("#fsClose").click()
    import_document(page, "income.xlsx", spreadsheet())
    expect(page.locator("#fsSummary")).to_contain_text("400.00")
    import_document(page, "income.pdf", pdf)
    expect(page.locator("#fsSummary")).to_contain_text("325.00")
    expect(page.locator("#fsTotal")).to_contain_text("ربح")
    page.locator("#prior").click()
    expect(page.locator("#fsSummary")).to_contain_text("120,000.00")
    page.locator("#current").click()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.go_back()
    expect(page.locator("#v-fs-bil")).to_be_visible()
    expect(page.locator("#fsSummary")).to_contain_text("325.00")
    expect(page.locator("#fsSummary")).to_contain_text("900.00")
    page.locator("#fsClear").select_option("0")
    page.locator("#confirmClear").click()
    page.locator("#prior").click()
    expect(page.locator("#fsBox [data-pick]").first).to_contain_text("512")
    expect(page.locator('#fsBox [data-f="v"]').first).to_have_value("500.00")
    page.go_back()
    expect(page.locator("#v-je")).to_be_visible()


def verify(page, width, pdf):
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
    verify_statements(page, width, pdf)
    assert not errors, errors


def main():
    if os.getenv("DATABASE_URL") != DB or os.getenv("GITHUB_ACTIONS") != "true":
        raise RuntimeError("This check requires the isolated CI database")
    Path("previews").mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        source = browser.new_page()
        source.set_content("""
            <table style="width:600px;table-layout:fixed;text-align:left">
              <tr><th>Compte</th><th>Debit</th><th>Credit</th></tr>
              <tr><td>600</td><td>175.00</td><td></td></tr>
              <tr><td>700</td><td></td><td>500.00</td></tr>
            </table>""")
        pdf = source.pdf()
        source.close()
        for width in (1440, 390):
            page = browser.new_page(viewport={"width": width, "height": 900}, reduced_motion="reduce")
            verify(page, width, pdf)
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
