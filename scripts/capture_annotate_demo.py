#!/usr/bin/env python3
"""Rehearse and capture the expo baseline using local Playwright and Pillow."""

import argparse
from datetime import date, timedelta
from io import BytesIO
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from urllib.parse import urlparse

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright


FRONTEND = Path(__file__).resolve().parents[1]
SEED_CLIENT = "33333333-3333-4333-8333-00000000000"
REFERENCE_DATES = {date(2026, 12, 2), date(2026, 12, 3)}


def resolve_luis_cutoff(today):
    cutoff = today - timedelta(days=2)
    while cutoff.day > 28 or (cutoff + timedelta(days=10)).day > 28:
        cutoff -= timedelta(days=1)
    return cutoff


def capture(page, number, label, testid, staging):
    page.bring_to_front()
    target = page.get_by_test_id(testid).first
    page.wait_for_function("""(id) => {
        const node = document.querySelector(`[data-testid="${id}"]`);
        return node && node.getBoundingClientRect().width > 0;
    }""", arg=testid)
    for _ in range(3):
        box = target.evaluate("""async (node) => {
            node.scrollIntoView({block: 'center', behavior: 'instant'});
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            return node.getBoundingClientRect().toJSON();
        }""")
        if box["width"] > 0 and box["height"] > 0:
            break
    else:
        raise RuntimeError(f"El control {testid} se desmontó antes de la captura.")
    with Image.open(BytesIO(page.screenshot(animations="disabled"))) as source:
        image = source.convert("RGB")
    draw = ImageDraw.Draw(image)
    x, y = box["x"], box["y"]
    x2, y2 = x + box["width"], y + box["height"]
    draw.rounded_rectangle(
        (max(3, x - 4), max(3, y - 4), min(image.width - 3, x2 + 4), min(image.height - 3, y2 + 4)),
        radius=9,
        outline="#b91c1c",
        width=4,
    )
    font = ImageFont.load_default(19)
    width = int(draw.textlength(label, font=font)) + 28
    caption_y = image.height - 44 if y < 100 else 12
    draw.rounded_rectangle((12, caption_y, width + 12, caption_y + 34), radius=7, fill="#7f1d1d")
    draw.text((26, caption_y + 6), label, font=font, fill="white")
    image.save(staging / f"paso-{number:02}.png", optimize=True)


def login(page, origin, profile, user, destination):
    page.goto(origin + "/login")
    page.get_by_test_id(f"login-profile-{profile}").click()
    page.get_by_test_id("login-identifier-input").fill(user)
    page.get_by_test_id("login-password-input").fill(os.environ[f"CREDI_EXPO_{profile.upper()}_PASSWORD"])
    page.get_by_test_id("login-remember-checkbox").uncheck()
    page.get_by_test_id("login-submit-btn").click()
    page.wait_for_url(re.compile(r"/" + re.escape(destination) + r"(?:[/?#]|$)"))


def select_collection_client(page, origin, client, dni):
    page.goto(origin + "/store/collections")
    page.get_by_test_id("collections-search-input").fill(dni)
    page.get_by_test_id("collections-client-select").select_option(SEED_CLIENT + client)


def select_cycle(select, day):
    option = select.locator(f'option[value^="{day.isoformat()}"]').first
    select.select_option(option.get_attribute("value"))


def settle_purchase(page, ticket, operation=None):
    option = page.get_by_test_id(re.compile(r"^collections-early-option-")).filter(has_text=ticket)
    option.get_by_test_id(re.compile(r"^collections-early-settle-btn-")).click()
    if operation:
        page.get_by_test_id("collections-early-method-YAPE_PLIN").click()
        page.get_by_test_id("collections-early-operation-input").fill(operation)
    page.get_by_test_id("collections-early-confirm-btn").click()
    expect(page.get_by_test_id("collections-receipt-card")).to_be_visible()


def capture_rehearsal(context, origin, today, staging):
    store = context.new_page()
    maria = context.new_page()
    admin = context.new_page()
    get = store.get_by_test_id

    store.goto(origin + "/afiliar-tienda")
    capture(store, 1, "RUC de 11 dígitos para afiliar la tienda", "affiliation-ruc-input", staging)
    login(store, origin, "store", "admin@donjose.pe", "store/clients")
    expect(get(re.compile(r"^client-card-CLI-00[1-7]$"))).to_have_count(7)
    expect(get("client-card-CLI-001")).to_contain_text("143.19")
    capture(store, 2, "María tiene un pago vencido y Jorge está bloqueado", "client-card-CLI-001", staging)
    get("clients-filter-CON_ATRASO").click()
    expect(get("client-card-CLI-001")).to_be_visible()

    store.goto(origin + "/store/clients/new")
    get(re.compile(r"^help-btn-")).first.click()
    expect(get(re.compile(r"^help-popover-")).first).to_be_visible()
    get(re.compile(r"^help-close-")).first.click()
    for control, value in {
        "doc-number": "70000008",
        "first-name": "Celia",
        "last-name": "Torres",
        "phone": "900000008",
        "username": "celia.demo08",
    }.items():
        get(f"client-{control}-input").fill(value)
    get("client-comp-value-input").fill("500")
    get("client-mora-value-input").fill("36")
    get("client-mora-value-input").blur()
    expect(get("client-comp-bcrp-status")).to_contain_text("Supera el tope")
    expect(get("client-mora-bcrp-status")).to_contain_text("supera tope")
    get("client-save-btn").click()
    expect(get("client-form-error")).to_contain_text("tope vigente del BCRP")
    capture(store, 3, "Corrige las tasas que exceden los topes", "client-mora-bcrp-status", staging)
    get("client-comp-value-input").fill("18.50")
    get("client-mora-value-input").fill("3.50")
    get("client-law27291-checkbox").check()
    get("client-save-btn").click()
    get("client-go-list-btn").click()
    expect(get("client-card-CLI-008")).to_contain_text("Celia")

    store.goto(origin + f"/store/clients/{SEED_CLIENT}4/edit")
    expect(get("client-comp-tem-value")).to_contain_text("2.0194542")
    capture(store, 4, "TNA de Elena, capitalización diaria y TEM", "client-comp-tem-preview", staging)
    store.goto(origin + f"/store/clients/{SEED_CLIENT}6/edit")
    expect(get("client-comp-bcrp-status")).to_contain_text("103.14")
    expect(get("client-mora-bcrp-status")).to_contain_text("15.47")

    store.goto(origin + "/store/catalog")
    get("catalog-page-next").click()
    get("catalog-page-prev").click()
    get("catalog-status-AGOTADO").click()
    expect(get("catalog-card-BEB-003")).to_be_visible()
    get("catalog-status-BAJA").click()
    get("catalog-status-TODOS").click()
    get("catalog-status-ACTIVO").click()
    get("catalog-search-input").fill("ELE-002")
    expect(get("catalog-card-ELE-002")).to_contain_text("420.00")
    capture(store, 5, "Cocina ELE-002: precio al contado y a crédito", "catalog-card-ELE-002", staging)
    get("catalog-edit-btn-ELE-002").click()
    get("catalog-brand-input").fill("Sin marca")
    get("catalog-provider-input").fill("Distribuidora Norte")
    get("catalog-submit-btn").click()
    expect(get("catalog-form-success")).to_be_visible()

    store.goto(origin + "/store/pos")
    get("pos-client-select").select_option(SEED_CLIENT + "2")
    get("pos-product-search-input").fill("BEB-003")
    expect(get("pos-add-product-BEB-003")).to_be_disabled()
    get("pos-product-search-input").fill("ELE-003")
    get("pos-add-product-ELE-003").click()
    get("pos-cart-inc-ELE-003").click()
    expect(get("pos-validation-rejected")).to_be_visible()
    capture(store, 6, "Dos frigobares superan la línea disponible de Carlos", "pos-validation-rejected", staging)
    get("pos-cart-dec-ELE-003").click()
    expect(get("pos-validation-ok")).to_be_visible()
    get("pos-client-select").select_option(SEED_CLIENT + "3")
    expect(get("pos-client-blocked-alert")).to_be_visible()
    if get("pos-cart-remove-ELE-003").is_visible():
        get("pos-cart-remove-ELE-003").click()

    get("pos-client-select").select_option(SEED_CLIENT + "4")
    get("pos-product-search-input").fill("CAN-001")
    get("pos-add-product-CAN-001").click()
    get("pos-modality-installments").click()
    installments = get("pos-installments-select")
    third = installments.get_by_role("option", name=re.compile(r"^3 cuotas"))
    installments.select_option(third.get_attribute("value"))
    get("pos-grace-toggle").check()
    get("pos-audit-schedule-toggle").click()
    expect(get("pos-audit-tem")).to_contain_text("2.0194542")
    if today in REFERENCE_DATES:
        expect(get("pos-audit-tcea")).to_contain_text("26.7691901")
        expect(get("pos-audit-schedule-table")).to_contain_text("63.49")
    capture(store, 7, "Gracia total y auditoría del cronograma francés", "pos-installment-audit-summary", staging)
    get("pos-submit-btn").click()
    expect(get("pos-purchase-success")).to_contain_text("REC-9106")

    store.goto(origin + "/store/pos")
    get("pos-client-select").select_option(SEED_CLIENT + "2")
    get("pos-product-search-input").fill("ELE-001")
    get("pos-add-product-ELE-001").click()
    get("pos-modality-single").click()
    capture(store, 8, "Pago único de la licuadora de Carlos", "pos-single-payment-audit", staging)
    get("pos-submit-btn").click()
    expect(get("pos-purchase-success")).to_contain_text("REC-9107")

    store.goto(origin + "/store/cutoffs")
    cutoff = resolve_luis_cutoff(today)
    select_cycle(get("cutoffs-cycle-select"), cutoff)
    get("cutoffs-generate-btn").click()
    expect(get("cutoffs-generate-banner")).to_be_visible()
    if not get("cutoff-detail-client").is_visible():
        expect(get("cutoff-detail-client")).to_be_visible()
    if "Paredes" not in get("cutoff-detail-client").inner_text():
        get("cutoff-row-CLI-005").click()
    expect(get("cutoff-detail-total")).to_contain_text("128.14")
    expect(get("cutoff-detail-card")).to_contain_text((cutoff + timedelta(days=10)).strftime("%d/%m/%Y"))
    capture(store, 9, "Corte cerrado de Luis: S/ 128.14", "cutoff-detail-rates", staging)
    select_cycle(get("cutoffs-cycle-select"), today - timedelta(days=16))
    get("cutoff-row-CLI-001").click()
    expect(get("cutoff-detail-total")).to_contain_text("143.19")

    store.goto(origin + "/store/accounts")
    get("account-client-select").select_option(SEED_CLIENT + "1")
    expect(get("account-total-due")).to_contain_text("143.19")
    capture(store, 10, "Estado de cuenta de María: exigible hoy", "account-total-due", staging)
    store.goto(origin + f"/store/accounts/{SEED_CLIENT}6")
    expect(get("account-client-select")).to_have_value(SEED_CLIENT + "6")

    login(maria, origin, "client", "maria.mendoza", "client/account")
    expect(maria.get_by_test_id("client-total-due")).to_contain_text("143.19")
    capture(maria, 11, "El mismo importe en la sesión de María", "client-due-today-card", staging)
    maria.goto(origin + "/client/purchases")
    expect(maria.get_by_test_id("client-purchases-list")).to_be_visible()
    maria.goto(origin + "/client/payments")
    expect(maria.get_by_role("heading", name="Historial de pagos")).to_be_visible()

    select_collection_client(store, origin, "1", "72819043")
    get("collections-method-YAPE_PLIN").click()
    get("collections-operation-input").fill("OP-778219")
    expect(get("collections-imputation-card")).to_contain_text("138.03")
    capture(store, 12, "Imputación del pago: mora, compensatorio y capital", "collections-imputation-card", staging)
    get("collections-submit-btn").click()
    expect(get("collections-receipt-card")).to_be_visible()
    maria.goto(origin + "/client/account")
    expect(maria.get_by_test_id("client-total-due")).to_contain_text("0.00")
    maria.goto(origin + "/client/payments")
    expect(maria.get_by_test_id("client-payments-list")).to_contain_text("OP-778219")

    select_collection_client(store, origin, "4", "46829105")
    elena = get(re.compile(r"^collections-early-option-")).filter(has_text="REC-9105")
    expect(elena).to_contain_text("9 de ")
    if today in REFERENCE_DATES:
        expect(elena).to_contain_text("241.44")
        expect(elena).to_contain_text("4.06")
    settle_purchase(store, "REC-9105", "OP-884310")
    select_collection_client(store, origin, "2", "41526374")
    carlos = get(re.compile(r"^collections-early-option-")).filter(has_text="REC-9107")
    expect(carlos.get_by_test_id("collections-early-zero-days-badge")).to_be_visible()
    expect(carlos).to_contain_text("240.00")
    capture(store, 13, "Prepago de Carlos el mismo día: S/ 240.00 e interés cero",
            carlos.get_attribute("data-testid"), staging)
    settle_purchase(store, "REC-9107")

    store.goto(origin + "/store/simulator")
    get("simulator-client-select").select_option("CUSTOM")
    get("simulator-rate-type-select").select_option("NOMINAL")
    get("simulator-rate-period-select").select_option("ANUAL")
    get("simulator-rate-percent-input").fill("36")
    get("simulator-amount-input").fill("500")
    get("simulator-installments-select").select_option(label="3")
    if get("simulator-grace-toggle").is_visible():
        get("simulator-grace-toggle").uncheck()
    get("simulator-calculate-btn").click()
    expect(get("simulator-calculate-btn")).to_be_enabled()
    expect(get("simulator-schedule-list")).to_contain_text("Cronograma")
    expect(get("simulator-condition-summary")).to_contain_text("43.3071610")
    capture(store, 14, "S/ 500.00 en tres cuotas sin gracia", "simulator-condition-summary", staging)

    login(admin, origin, "admin", "admin@credi.pe", "admin/stores")
    expect(admin.get_by_test_id("stores-list")).to_contain_text(re.compile(r"Don Jos[eé]"))
    admin.goto(origin + "/admin/users")
    expect(admin.get_by_test_id("users-search-input")).to_be_visible()
    admin.goto(origin + "/admin/rate-caps")
    capture(admin, 15, "Topes BCRP para PEN y USD por vigencia", "rate-caps-list", staging)
    admin.goto(origin + "/admin/audit")
    admin.get_by_test_id("audit-from-input").fill(today.isoformat())
    admin.get_by_test_id("audit-filter-btn").click()
    capture(admin, 16, "Bitácora de las operaciones del día", "audit-list", staging)


def publish(staging, folders):
    images = sorted(staging.glob("paso-*.png"))
    if len(images) != 16:
        raise RuntimeError(f"Se esperaban 16 capturas y se obtuvieron {len(images)}")
    for image in images:
        with Image.open(image) as source:
            source.verify()
    for folder in folders:
        folder.mkdir(parents=True, exist_ok=True)
        for image in images:
            (folder / image.name).write_bytes(image.read_bytes())


def verify_console(context, origin, today):
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda message: errors.append(message.text) if message.type == "error" else None)
    page.on("response", lambda response:
            errors.append(f"HTTP {response.status} {urlparse(response.url).path}") if response.status >= 500 else None)
    get = page.get_by_test_id
    page.goto(origin + "/demo", timeout=75_000)
    expect(get("demo-clock-mode")).to_contain_text("Reloj real de Lima", timeout=35_000)
    expect(get("demo-track-main")).to_have_text("Expo 20 min")
    expect(get("demo-timer")).to_have_text("00:00 / 20:00")
    expect(get("demo-timer-pace")).to_have_text("En ritmo")

    trigger = get("demo-list-btn")
    trigger.focus()
    page.keyboard.press("Enter")
    expect(get("demo-list-panel")).to_be_visible()
    page.keyboard.press("Escape")
    expect(get("demo-list-panel")).to_be_hidden()
    expect(trigger).to_be_focused()

    for step in range(1, 17):
        trigger.click()
        get(f"demo-list-item-{step}").click()
        expect(get("demo-step-counter")).to_have_text(f"Paso {step} de 16")
        thumbnail = get("demo-guide-thumb")
        expect(thumbnail).to_have_attribute("src", f"/assets/demo/steps/paso-{step:02}.png")
        thumbnail.evaluate("(img) => img.decode()")
        if step == 9:
            cutoff = resolve_luis_cutoff(today)
            due = cutoff + timedelta(days=10)
            get("demo-action-1").click()
            expect(get("demo-field-0")).to_contain_text(cutoff.strftime("%d/%m/%Y"))
            expect(get("demo-show")).to_contain_text(due.strftime("%d/%m"))

    page.set_viewport_size({"width": 683, "height": 384})
    page.emulate_media(reduced_motion="reduce")
    trigger.click()
    expect(get("demo-progress")).to_have_css("transition-duration", "0s")
    get("demo-list-item-7").click()
    expect(get("demo-say")).to_be_visible()
    expect(get("demo-prof-check")).to_be_visible()
    expect(get("demo-guide-thumb")).to_be_visible()
    for target in (get("demo-say"), get("demo-prof-check"), get("demo-guide-thumb")):
        target.scroll_into_view_if_needed()
        assert target.evaluate("(element) => element.getBoundingClientRect().top < innerHeight")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), "Desbordamiento horizontal"
    assert not errors, "Errores de navegador o servidor: " + repr(errors)
    print("Playwright: 16 imágenes, reloj real, fecha de Luis, foco, reflujo y movimiento reducido.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://localhost:4200")
    parser.add_argument("--api-url", default="http://127.0.0.1:8080")
    parser.add_argument("--media-dir", type=Path)
    parser.add_argument("--verify-only", action="store_true", help="Comprueba /demo sin escribir en la base.")
    args = parser.parse_args()
    if not args.verify_only and args.media_dir is None:
        parser.error("Se requiere --media-dir para guardar las capturas.")
    for url in (() if args.verify_only else (args.url, args.api_url)):
        if urlparse(url).hostname not in {"localhost", "127.0.0.1", "::1"}:
            parser.error("El ensayo con escrituras requiere Docker local.")
    with sync_playwright() as playwright, TemporaryDirectory() as temporary:
        browser = playwright.chromium.launch()
        context = browser.new_context(viewport={"width": 1440, "height": 900}, timezone_id="America/Lima")
        health_origin = args.url if args.verify_only else args.api_url
        health = context.request.get(f"{health_origin}/api/health", timeout=75_000)
        expect(health).to_be_ok()
        status = health.json()
        if status["fixedClock"] is not False:
            raise RuntimeError("Las capturas requieren el reloj real de Lima.")
        today = date.fromisoformat(status["operationalDate"])
        if args.verify_only:
            verify_console(context, args.url.rstrip("/"), today)
            return
        reset_url = f"{args.api_url}/api/demo/reset"
        headers = {"X-Demo-Key": os.environ["CREDI_DEMO_KEY"]}

        def reset():
            response = context.request.post(reset_url, headers=headers, timeout=60_000)
            if not response.ok:
                raise RuntimeError(f"El reinicio local respondió HTTP {response.status}")

        staging = Path(temporary)
        reset()
        try:
            capture_rehearsal(context, args.url.rstrip("/"), today, staging)
            publish(staging, (FRONTEND / "public/assets/demo/steps", args.media_dir))
        finally:
            reset()
        print(f"16 capturas verificadas con reloj real de Lima ({today:%d/%m/%Y}).")


if __name__ == "__main__":
    main()
