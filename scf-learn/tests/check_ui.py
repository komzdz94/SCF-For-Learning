"""Run only against the disposable PostgreSQL service created by CI."""
import os
import re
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
    expect(page.locator("#outBil .official-paper")).to_have_count(2)
    # On screen, preserve the product palette and rounded digital cards in both themes.
    document = page.locator("#outBil .official-paper").first
    initial_light = page.locator("html").evaluate("(el) => el.classList.contains('light')")
    for _ in range(2):
        light = page.locator("html").evaluate("(el) => el.classList.contains('light')")
        expect(document).to_have_css("color", "rgb(23, 38, 59)" if light else "rgb(243, 246, 255)")
        expect(document).to_have_css("border-top-left-radius", "16px" if width <= 900 else "20px")
        expect(document.locator(".digital-title-detail")).to_be_visible()
        expect(document.locator(".note-print").first).not_to_be_visible()
        assert document.evaluate("(el) => getComputedStyle(el).fontFamily.includes('Cairo')")
        page.locator("#theme").click()
    assert page.locator("html").evaluate("(el) => el.classList.contains('light')") == initial_light
    expect(page.locator("#outBil .official-table").first.locator("thead th")).to_have_count(6)
    expect(page.locator("#outBil .official-table").last.locator("thead th")).to_have_count(4)
    expect(page.locator("#outBil [data-statement-row=a_land]")).to_contain_text("أراض")
    expect(page.locator("#outBil [data-statement-row=a_deferred_tax]")).to_contain_text("ضرائب مؤجلة")
    expect(page.locator("#outBil [data-statement-row=p_uncalled_capital]")).to_be_visible()
    page.locator("#fsDoc").click()
    page.locator("#docEntity").fill("مؤسسة التدريب")
    page.locator("#docStart").fill("2026-01-01")
    page.locator("#docEnd").fill("2026-12-31")
    page.locator("#documentForm button").click()
    expect(page.locator("#outBil .official-entity").first).to_contain_text("مؤسسة التدريب")
    expect(page.locator("#outBil .official-period").first).to_contain_text("31/12/2026")
    page.locator('[data-note="bilan_actif.a_treso"]').click()
    page.locator("#statementNote").fill("4-أ")
    page.locator("#statementNoteForm button").click()
    expect(page.locator('[data-note="bilan_actif.a_treso"]')).to_have_text("4-أ")
    page.locator("#fsDoc").click()
    page.locator("#docLanguage").select_option("fr")
    page.locator("#documentForm button").click()
    expect(page.locator("#outBil .official-paper").first).to_have_attribute("dir", "ltr")
    expect(page.locator("#outBil table").first).to_contain_text("Brut")
    page.locator("#fsDoc").click()
    page.locator("#docLanguage").select_option("ar")
    page.locator("#documentForm button").click()
    expect(page.locator("#outBil .official-paper").first).to_have_attribute("dir", "rtl")
    expect(page.locator("#fsPrint")).to_be_enabled()
    page.emulate_media(media="print")
    expect(document).to_have_css("background-color", "rgb(255, 255, 255)")
    expect(document).to_have_css("color", "rgb(17, 17, 17)")
    expect(document).to_have_css("border-top-left-radius", "0px")
    expect(document.locator(".digital-title-detail")).not_to_be_visible()
    expect(document.locator(".digital-scroll-hint")).not_to_be_visible()
    expect(document.locator(".note-edit").first).not_to_be_visible()
    expect(document.locator(".note-print").first).to_have_css("display", "inline")
    assert document.evaluate("(el) => getComputedStyle(el).fontFamily.includes('Noto Naskh Arabic')")
    paper = page.pdf(path=f"previews/official-balance-{width}.pdf", prefer_css_page_size=True)
    pages = len(re.findall(rb"/Type\s*/Page\b", paper))
    assert pages == 2, f"Expected separate A4 asset and liability pages, got {pages}"
    page.emulate_media(media="screen")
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
    page.emulate_media(media="print")
    expect(page.locator("#fsEditor")).not_to_be_visible()
    expect(page.locator("#outBil [data-statement-row=a_treso] .note-print")).to_have_text("4-أ")
    assert page.locator("#outBil [data-statement-row=a_treso] .note-print").is_visible()
    page.pdf(path=f"previews/balance-{width}.pdf", prefer_css_page_size=True)
    page.emulate_media(media="screen")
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
    expect(page.locator("#outTcr .official-table thead th")).to_have_count(4)
    expect(page.locator("#outTcr .official-period")).to_contain_text("01/01/2026")
    expect(page.locator("#outTcr .official-period")).to_contain_text("31/12/2026")
    expect(page.locator("#outTcr [data-statement-row=x_net]")).to_contain_text("325.00")
    page.emulate_media(media="print")
    expect(page.locator("#v-fs-bil")).not_to_be_visible()
    expect(page.locator("#fsEditor")).not_to_be_visible()
    paper = page.pdf(path=f"previews/income-{width}.pdf", prefer_css_page_size=True)
    pages = len(re.findall(rb"/Type\s*/Page\b", paper))
    assert pages == 1, f"Expected one A4 income statement, got {pages}"
    page.emulate_media(media="screen")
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


def choose_journal_account(page, index, code, *, all_accounts=False):
    page.locator(f'#jeBox [data-je-row="{index}"] [data-f="c"]').click()
    if all_accounts and page.locator("#jeAll").is_visible():
        page.locator("#jeAll").click()
    page.locator("#jeSearch").fill(code)
    page.locator(f'#jePickList [data-code="{code}"]').click()
    expect(page.locator(f'#jeBox [data-je-row="{index}"] [data-f="c"] b')).to_have_text(code)


def verify_journal_picker(page):
    # In each exercise the initial scope is contextual, and every code
    # required for its model answer is available before revealing the answer.
    expected = [
        ["411", "700"], ["512", "411"], ["530", "512"], ["401", "512"],
        ["6811", "2815"], ["30", "600"], ["380", "4456", "401"],
        ["421", "431", "512"],
    ]
    for n, codes in enumerate(expected):
        page.locator(f'#ops [data-n="{n}"]').click()
        expect(page.locator("#jeBox [data-f=c]")).to_have_count(len(codes))
        page.locator("#jeBox [data-f=c]").first.click()
        expect(page.locator("#jeRelated")).to_have_attribute("aria-pressed", "true")
        for code in codes:
            expect(page.locator(f'#jePickList [data-code="{code}"]')).to_have_count(1)
        expect(page.locator('#jePickList [data-code="101"]')).to_have_count(0)
        page.locator("#jeClose").click()
    page.locator('#ops [data-n="6"]').click()
    choose_journal_account(page, 0, "380")
    choose_journal_account(page, 1, "4456")
    choose_journal_account(page, 2, "401")
    values = page.locator('#jeBox [data-f="v"]')
    for i, amount in enumerate(["50000", "9500", "59500"]):
        values.nth(i).fill(amount)
    expect(page.locator("#correction")).to_contain_text("مطابق")
    page.locator("#jeAdd").click()
    page.locator("#jeAll").click()
    expect(page.locator("#jePickList [data-code]")).to_have_count(339)
    page.locator("#jeClass").select_option("1")
    expect(page.locator('#jePickList [data-code="101"]')).to_be_visible()
    expect(page.locator('#jePickList [data-code="700"]')).to_have_count(0)
    page.locator("#jeClose").click()
    expect(page.locator("#jeBox [data-f=c]")).to_have_count(3)
    expect(page.locator("#correction")).to_contain_text("مطابق")
    page.locator("#jeAdd").click()
    page.locator("#jeAll").click()
    page.locator("#jeSearch").fill("101")
    page.locator("#jeSearch").press("Enter")
    expect(page.locator("#jeBox [data-f=c]")).to_have_count(4)
    expect(page.locator("#jeBox [data-f=c] b").last).to_have_text("101")
    page.locator("#jeBox [data-del]").last.click()
    expect(page.locator("#correction")).to_contain_text("مطابق")

    page.locator('#ops [data-n="-1"]').click()
    page.locator("#jeBox [data-f=c]").first.click()
    expect(page.locator("#jeScope")).to_be_hidden()
    expect(page.locator("#jePickList [data-code]")).to_have_count(339)
    for klass in range(1, 8):
        page.locator("#jeClass").select_option(str(klass))
        codes = page.locator("#jePickList [data-code]").evaluate_all("es=>es.map(e=>e.dataset.code)")
        assert codes and all(c.startswith(str(klass)) for c in codes)
    page.locator("#jeClass").select_option("")
    page.locator("#jeSearch").fill("٥١٢")
    page.locator("#jeSearch").press("Enter")
    choose_journal_account(page, 1, "101")
    values.first.fill("999")
    values.last.fill("999")
    expect(page.locator("#jePost")).to_be_enabled()
    choose_journal_account(page, 0, "530")
    expect(values.first).to_have_value("999.00")
    expect(page.locator("#jePost")).to_be_enabled()
    page.locator("#jeRst").click()


def verify_journal_print(page, width, offline):
    expect(page.locator("#jePrint")).to_be_disabled()
    page.locator('#ops [data-n="6"]').click()
    page.locator("#jeSol").click()
    expect(page.locator("#jePrint")).to_be_enabled()
    page.locator("#jePrint").click()
    expect(page.locator("#journalDialog")).to_be_visible()
    lines = page.locator("#journalPreview .journal-line")
    expect(lines).to_have_count(3)
    assert lines.evaluate_all("rows => rows.map(r => [r.cells[0].innerText, r.cells[1].innerText])") == [
        ["380", ""], ["4456", ""], ["", "401"]
    ]
    expect(lines.first).to_contain_text("من حـ/")
    expect(lines.last).to_contain_text("إلى حـ/")
    page.locator("#journalDescription").fill("قيد شراء بضاعة مع الرسم")
    page.locator("#journalDate").fill("2026-12-23")
    expect(page.locator("#journalPreview .journal-description")).to_contain_text("23/12/2026")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    page.locator("#journalAdd").click()
    expect(page.locator("#journalEntries .journal-saved")).to_have_count(1)

    page.locator('#ops [data-n="0"]').click()
    page.locator("#jeSol").click()
    page.locator("#jePrint").click()
    page.locator("#journalDescription").fill("قيد البيع بالأجل")
    page.locator("#journalAdd").click()
    expect(page.locator("#journalEntries .journal-saved")).to_have_count(2)
    page.locator("#journalSheetTitle").fill("حل تمرين في اليومية")

    # Intercept only the native print dialog; Chromium still generates real PDFs.
    page.evaluate("window.print = () => {}")
    page.locator("#jePrint").click()
    page.locator("#journalPrintNow").click()
    expect(page.locator("#journalPrintout .journal-entry")).to_have_count(1)
    page.emulate_media(media="print")
    expect(page.locator("#journalPrintout")).to_be_visible()
    expect(page.locator("#jeBox")).not_to_be_visible()
    expect(page.locator("#journalSheet")).not_to_be_visible()
    expect(page.locator("#journalPrintout .journal-grid thead th")).to_have_count(5)
    paper = page.pdf(path=f"previews/journal-single-{width}.pdf", prefer_css_page_size=True)
    assert len(re.findall(rb"/Type\s*/Page\b", paper)) == 1
    page.emulate_media(media="screen")

    page.locator("#journalPrintAll").click()
    expect(page.locator("#journalPrintout .journal-entry")).to_have_count(2)
    expect(page.locator("#journalPrintout h1")).to_have_text("حل تمرين في اليومية")
    expect(page.locator("#journalPrintout .journal-description").first).to_contain_text("قيد شراء بضاعة مع الرسم")
    page.emulate_media(media="print")
    expect(page.locator("#journalPrintout")).to_be_visible()
    paper = page.pdf(path=f"previews/journal-sheet-{width}.pdf", prefer_css_page_size=True)
    assert len(re.findall(rb"/Type\s*/Page\b", paper)) == 1
    page.emulate_media(media="screen")
    expect(page.locator("#journalPrintout")).not_to_be_visible()
    expect(page.locator("#correction")).to_contain_text("مطابق")
    page.locator("#journalEntries [data-journal-remove]").first.click()
    expect(page.locator("#journalEntries .journal-saved")).to_have_count(1)
    # The worksheet survives reloading when this browser permits tab storage.
    persisted = page.evaluate("""() => {try{return !!sessionStorage.getItem('scf.journal.sheet.v1')}catch{return false}}""")
    if persisted:
        page.reload()
        expect(page.locator("#journalEntries .journal-saved")).to_have_count(1)
    page.once("dialog", lambda dialog: dialog.accept())
    page.locator("#journalClear").click()
    expect(page.locator("#journalEntries .journal-saved")).to_have_count(0)
    expect(page.locator("#journalPrintAll")).to_be_disabled()
    page.locator('#ops [data-n="-1"]').click()
    page.locator("#jeRst").click()


def verify_workflows(page, width, *, offline=False):
    errors, submissions = [], []
    page.set_default_timeout(8000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**", lambda route: route.abort())

    def intercept(route):
        submissions.append(route.request.post_data_json)
        route.fulfill(status=503, body="unavailable")

    page.route("**/api/attempts", intercept)
    page.goto(Path("scf-learn-offline.html").resolve().as_uri() if offline else URL)
    expect(page.locator("#grid .card")).to_have_count(7)
    q = page.locator("#q")
    q.fill("٥١")
    q.press("Enter")
    expect(page.locator("#sheet .code")).to_have_text("51")
    page.locator("#sheet .acc").filter(has_text="512").first.click()
    expect(page.locator("#sheet .code")).to_have_text("512")
    page.locator("#back").click()
    expect(page.locator("#sheet .code")).to_have_text("51")
    page.keyboard.press("Escape")
    expect(page.locator("#sheet")).to_be_hidden()
    q.fill("reserves")
    expect(page.locator("#res .acc").first).to_be_visible()
    page.locator("#infoToggle").click()
    page.locator(".col-side .gl").first.click()
    expect(page.locator("#infoToggle")).to_have_attribute("aria-expanded", "true")
    page.locator("#sideToggle").click()
    if width <= 900:
        expect(page.locator("#sideToggle")).to_have_attribute("aria-expanded", "true")
    page.locator('[data-v="je"]').click()
    verify_journal_picker(page)
    verify_journal_print(page, width, offline)
    page.locator('#ops [data-n="0"]').click()
    code = page.locator('#jeBox [data-f="c"]')
    value = page.locator('#jeBox [data-f="v"]')
    choose_journal_account(page, 0, "512", all_accounts=True)
    value.first.fill("1 250,50")
    page.locator("#jeSol").click()
    page.locator("#jeRestore").click()
    page.locator('#ops [data-n="1"]').click()
    page.locator('#ops [data-n="0"]').click()
    expect(code.first.locator("b")).to_have_text("512")
    expect(value.first).to_have_value("1,250.50")
    choose_journal_account(page, 1, "512", all_accounts=True)
    value.last.fill("1250,5")
    expect(page.locator("#jePost")).to_be_disabled()
    expect(page.locator("#jeTotal")).to_contain_text("لا أثر")
    for i in range(8):
        page.locator(f'#ops [data-n="{i}"]').click()
        page.locator("#jeSol").click()
        expect(page.locator("#correction")).to_contain_text("مطابق")
    page.locator("#jePost").click()
    page.locator("#previewNote [data-undo]").click()
    expect(page.locator("#outBil")).not_to_contain_text("معاينة القيد")
    page.locator("#fsAdd").click()
    page.keyboard.press("Escape")
    expect(page.locator("#fsBox [data-pick]")).to_have_count(2)
    page.locator("#fsBox [data-pick]").first.click()
    page.locator("#pickText").fill("51")
    page.locator("#pickText").press("Enter")
    expect(page.locator("#fsBox [data-pick] b").first).to_have_text("51")
    page.locator('#fsBox [data-f="v"]').first.fill("1 250,50")
    page.locator("#fsAdd").click()
    page.locator('#pickList [data-code="51"]').click()
    page.locator('#fsBox [data-f="v"]').last.fill("30")
    expect(page.locator("#fsTotal")).to_contain_text("مكرّر")
    expect(page.locator("#fsPrint")).to_be_disabled()
    page.locator("#prior").click()
    expect(page.locator("#fsHint")).to_contain_text("مكرّر")
    page.locator("#current").click()
    page.locator("#fsBox [data-remove]").last.click()
    page.locator(".undo-delete").click()
    expect(page.locator("#fsTotal")).to_contain_text("مكرّر")
    page.locator("#fsBox [data-remove]").last.click()
    page.locator("#saveDraft").check()
    page.reload()
    expect(page.locator("#saveDraft")).to_be_checked()
    expect(page.locator("#fsSummary")).to_contain_text("1,250.50")
    with page.expect_download() as export:
        page.locator("#fsExport").click()
    csv = export.value.path().read_bytes()
    assert "51;1250.5;" in csv.decode("utf-8-sig")
    import_document(page, "copy.csv", csv)
    import_document(page, "group.csv", b"Compte;Debit;Credit\n28;;100", mismatch=True)
    expect(page.locator("#fsSummary")).to_contain_text("1,250.50")
    page.locator("#fsClear").select_option("0")
    page.locator("#confirmClear").click()
    page.locator("#saveDraft").uncheck()
    page.reload()
    expect(page.locator("#v-fs-bil")).to_be_visible()
    expect(page.locator("#saveDraft")).not_to_be_checked()
    expect(page.locator("#fsExport")).to_be_disabled()
    page.locator('[data-v="lm"]').click()
    for selector in ['[data-cls="5"]', '[data-lvl="main"]', '[data-cnt="20"]', '#lmStart']:
        page.locator(selector).click()
    prompts = set()
    correct = 0
    for n in range(1, 21):
        expect(page.locator("#lmBox")).to_contain_text(f"السؤال {n} من 20")
        prompts.add(page.locator("#lmBox h2").inner_text())
        page.locator("#lmHint").click()
        expect(page.locator("#hint")).to_contain_text("الصنف 5")
        page.locator("#lmBox .opt").first.click()
        correct += page.locator("#lmBox .opt").first.evaluate("b=>Number(b.classList.contains('right'))")
        page.locator("#lmNext").click()
    assert len(prompts) == 20
    expect(page.locator("#lmBox h2")).to_contain_text(f"{correct} من 20")
    expect(page.locator("#lmBox .review")).to_have_count(20 - correct)
    if not offline:
        expect(page.locator("#sync")).to_contain_text("تعذّر")
        assert submissions == [{"score": correct, "total": 20}]
    else:
        assert not submissions
    page.locator("#lmRs").click()
    page.locator("#home2").click()
    expect(page.locator("#rounds")).to_have_text("1")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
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
        for width in (1440, 390, 360):
            page = browser.new_page(viewport={"width": width, "height": 860}, reduced_motion="reduce",
                                    has_touch=width < 900, is_mobile=width < 900)
            verify_workflows(page, width, offline=width == 360)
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
