#!/usr/bin/env python3
"""Rehearse and capture the expo baseline using local Playwright and Pillow."""

import argparse
from datetime import date, timedelta
from hashlib import sha256
from io import BytesIO
import math
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
from typing import NamedTuple
from urllib.parse import parse_qs, urlparse

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import expect, sync_playwright


FRONTEND = Path(__file__).resolve().parents[1]
SEED_CLIENT = "33333333-3333-4333-8333-00000000000"
REFERENCE_DATES = {date(2026, 12, 2), date(2026, 12, 3)}
VIEWPORT = {"width": 1440, "height": 900}
RED = (220, 38, 38, 255)
RED_DARK = (153, 27, 27, 255)
RED_TINT = (220, 38, 38, 20)
WHITE = (255, 255, 255, 255)
SHADOW = (15, 23, 42, 70)


def resolve_luis_cutoff(today):
    cutoff = today - timedelta(days=2)
    while cutoff.day > 28 or (cutoff + timedelta(days=10)).day > 28:
        cutoff -= timedelta(days=1)
    return cutoff

def load_fonts():
    for filename in ("segoeuib.ttf", "arialbd.ttf"):
        path = Path("C:/Windows/Fonts") / filename
        try:
            return ImageFont.truetype(str(path), 15), ImageFont.truetype(str(path), 14)
        except OSError:
            continue
    raise RuntimeError("No se pudo abrir Segoe UI Bold ni Arial Bold.")


class Box(NamedTuple):
    left: float
    top: float
    right: float
    bottom: float

    def padded(self, pad):
        return Box(self.left - pad, self.top - pad, self.right + pad, self.bottom + pad)

    def contains(self, other):
        return (
            self.left <= other.left and self.top <= other.top
            and self.right >= other.right and self.bottom >= other.bottom
        )

    def overlaps(self, other):
        return (
            self.left < other.right and self.right > other.left
            and self.top < other.bottom and self.bottom > other.top
        )


class Callout(NamedTuple):
    label: str
    targets: tuple
    preferred: str = "top"


def mark(get, testid, label, preferred="top"):
    return Callout(label, (get(testid).first,), preferred)


def box_for(locator):
    rect = locator.bounding_box()
    if not rect or rect["width"] == 0 or rect["height"] == 0:
        raise RuntimeError("Desapareció un elemento necesario para la captura.")
    return Box(rect["x"], rect["y"], rect["x"] + rect["width"], rect["y"] + rect["height"])


def bounds(boxes):
    return Box(
        min(box.left for box in boxes), min(box.top for box in boxes),
        max(box.right for box in boxes), max(box.bottom for box in boxes),
    )


def protected_boxes(page):
    rects = page.evaluate("""() => {
        const rects = [];
        const add = (r) => {
            if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight) {
                rects.push([r.left, r.top, r.right, r.bottom]);
            }
        };
        document.querySelectorAll(
            'app-shell-layout > aside, aside[aria-label], input, select, textarea, button, a, img, summary',
        ).forEach(el => {
            const visibleControl = el.matches('app-field-help button')
                ? el.querySelector('span[aria-hidden="true"]') ?? el
                : el;
            add(visibleControl.getBoundingClientRect());
        });
        const textNodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        for (let node = textNodes.nextNode(); node; node = textNodes.nextNode()) {
            if (!node.textContent.trim() || node.parentElement?.closest('script, style, noscript')) {
                continue;
            }
            range.selectNodeContents(node);
            for (const rect of range.getClientRects()) add(rect);
        }
        return rects;
    }""")
    return [Box(*rect) for rect in rects]


def frame_box(target, canvas, protected):
    for pad in (5, 4, 7, 9, 12, 16, 20):
        box = target.padded(pad)
        edge = 3
        strokes = (
            Box(box.left - edge, box.top - edge, box.right + edge, box.top + edge),
            Box(box.left - edge, box.bottom - edge, box.right + edge, box.bottom + edge),
            Box(box.left - edge, box.top, box.left + edge, box.bottom),
            Box(box.right - edge, box.top, box.right + edge, box.bottom),
        )
        if canvas.contains(box.padded(edge)) and not any(
            stroke.overlaps(rect) for stroke in strokes for rect in protected
        ):
            return box
    return None


def measure_pill(draw, label, tag_font, number_font):
    left, top, right, bottom = draw.textbbox((0, 0), label, font=tag_font)
    nx, ny, nr, nb = draw.textbbox((0, 0), "1", font=number_font)
    diameter = max(24, nr - nx + 12, nb - ny + 10)
    return 10 + diameter + 8 + right - left + 12, max(diameter + 8, bottom - top + 14), diameter


def pill_candidates(box, width, height, preferred):
    sides = (preferred,) + tuple(side for side in ("top", "bottom", "left", "right") if side != preferred)
    for gap in (32, 24, 44, 56, 72, 96, 128, 160, 200):
        for side in sides:
            horizontal = side in ("top", "bottom")
            length = width if horizontal else height
            first, last = (box.left, box.right) if horizontal else (box.top, box.bottom)
            center = (first + last - length) / 2
            offsets = (0, first - center, last - length - center)
            offsets += tuple(sign * step for step in range(24, 241, 24) for sign in (-1, 1))
            for offset in offsets:
                pos = center + offset
                if horizontal:
                    x = pos
                    y = box.top - gap - height if side == "top" else box.bottom + gap
                    axis = max(first + 4, min(last - 4, x + width / 2))
                    start = (max(x + 4, min(x + width - 4, axis)), y + height if side == "top" else y)
                    tip = (axis, box.top - 4 if side == "top" else box.bottom + 4)
                else:
                    x = box.left - gap - width if side == "left" else box.right + gap
                    y = pos
                    axis = max(first + 4, min(last - 4, y + height / 2))
                    start = (x + width if side == "left" else x, max(y + 4, min(y + height - 4, axis)))
                    tip = (box.left - 4 if side == "left" else box.right + 4, axis)
                yield Box(x, y, x + width, y + height), start, tip


def place_pill(box, width, height, preferred, canvas, protected):
    for pill, start, tip in pill_candidates(box, width, height, preferred):
        shadow = pill.padded(4)
        if not canvas.contains(shadow) or any(shadow.overlaps(rect) for rect in protected):
            continue
        # Check the painted shaft, halo and arrowhead along the segment instead of
        # rejecting the entire bounding rectangle of a diagonal arrow.
        sx, sy = start
        ex, ey = tip
        samples = max(1, math.ceil(math.hypot(ex - sx, ey - sy) / 3))
        arrow = [
            Box(x - radius, y - radius, x + radius, y + radius)
            for i in range(samples + 1)
            for x, y, radius in [(
                sx + (ex - sx) * i / samples,
                sy + (ey - sy) * i / samples,
                8 if samples - i <= 5 else 4,
            )]
        ]
        if all(canvas.contains(part) and not any(part.overlaps(rect) for rect in protected) for part in arrow):
            return pill, start, tip, [shadow, *arrow]
    return None


def draw_arrow(draw, start, tip):
    sx, sy = start
    ex, ey = tip
    length = math.hypot(ex - sx, ey - sy)
    ux, uy = (ex - sx) / length, (ey - sy) / length
    head_length = min(15, length * 0.45)
    shaft_end = (ex - ux * head_length * 0.72, ey - uy * head_length * 0.72)
    base_x, base_y = ex - ux * head_length, ey - uy * head_length
    px, py = -uy, ux
    draw.line([start, shaft_end], fill=WHITE, width=8)
    draw.polygon([
        (ex + ux * 2.5, ey + uy * 2.5),
        (base_x - ux * 2 + px * 11, base_y - uy * 2 + py * 11),
        (base_x - ux * 2 - px * 11, base_y - uy * 2 - py * 11),
    ], fill=WHITE)
    draw.line([start, shaft_end], fill=RED, width=4)
    draw.polygon([tip, (base_x + px * 8, base_y + py * 8), (base_x - px * 8, base_y - py * 8)], fill=RED)


def draw_annotation(draw, pill, start, tip, label, number, diameter, tag_font, number_font):
    draw_arrow(draw, start, tip)
    x, y, right, bottom = pill
    draw.rounded_rectangle((x + 2, y + 3, right + 2, bottom + 3), radius=10, fill=SHADOW)
    draw.rounded_rectangle(pill.padded(2), radius=11, fill=WHITE)
    draw.rounded_rectangle(pill, radius=9, fill=RED)
    cx = x + 10
    cy = (y + bottom - diameter) / 2
    draw.ellipse((cx, cy, cx + diameter, cy + diameter), fill=WHITE)
    left, top, right, base = draw.textbbox((0, 0), number, font=number_font)
    draw.text(
        (cx + (diameter - (right - left)) / 2 - left, cy + (diameter - (base - top)) / 2 - top),
        number, font=number_font, fill=RED_DARK,
    )
    _, top, _, base = draw.textbbox((0, 0), label, font=tag_font)
    draw.text((cx + diameter + 8, (y + bottom - (base - top)) / 2 - top), label, font=tag_font, fill=WHITE)


def settle_frame(page):
    page.evaluate("""async () => {
        window.scrollTo({top: 0, behavior: 'instant'});
        await document.fonts.ready;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }""")


def capture(page, number, staging, callouts, required=()):
    page.bring_to_front()
    fonts = load_fonts()
    locators = [locator for callout in callouts for locator in callout.targets] + list(required)
    for locator in locators:
        expect(locator).to_be_visible()
    try:
        settle_frame(page)
        height = max(VIEWPORT["height"], math.ceil(max(box_for(locator).bottom for locator in locators) + 52))
        for extension in (0, 96, 192):
            page.set_viewport_size({"width": VIEWPORT["width"], "height": height + extension})
            settle_frame(page)
            canvas = Box(8, 8, VIEWPORT["width"] - 8, height + extension - 8)
            protected = protected_boxes(page)
            targets = [bounds([box_for(locator) for locator in item.targets]) for item in callouts]
            frames = [frame_box(target, canvas, protected) for target in targets]
            if any(frame is None for frame in frames):
                continue
            with Image.open(BytesIO(page.screenshot(animations="disabled"))) as source:
                image = source.convert("RGBA")
            draw = ImageDraw.Draw(image)
            placements = []
            occupied = []
            for item, frame in zip(callouts, frames):
                width, pill_height, diameter = measure_pill(draw, item.label, *fonts)
                other_frames = [box for box in frames if box is not frame]
                choice = place_pill(
                    frame, width, pill_height, item.preferred, canvas, protected + other_frames + occupied,
                )
                if choice is None:
                    break
                pill, start, tip, area = choice
                placements.append((pill, start, tip, item.label, diameter))
                occupied.extend(area)
            if len(placements) != len(callouts):
                continue
            tint = Image.new("RGBA", image.size)
            tint_draw = ImageDraw.Draw(tint)
            for frame in frames:
                tint_draw.rounded_rectangle(frame, radius=8, fill=RED_TINT)
            image = Image.alpha_composite(image, tint).convert("RGB")
            draw = ImageDraw.Draw(image, "RGBA")
            for frame in frames:
                draw.rounded_rectangle(frame.padded(1), radius=9, outline=WHITE, width=2)
                draw.rounded_rectangle(frame, radius=8, outline=RED, width=4)
            for index, (pill, start, tip, label, diameter) in enumerate(placements, 1):
                draw_annotation(draw, pill, start, tip, label, str(index), diameter, *fonts)
            image.save(staging / f"paso-{number:02}.png", optimize=True)
            print(f"Paso {number:02} · {image.width} × {image.height} · {len(placements)} anotaciones")
            return
        raise RuntimeError(f"Paso {number:02}: no hay espacio seguro para todas las anotaciones.")
    finally:
        page.set_viewport_size(VIEWPORT)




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
    capture(store, 1, staging, [
        Callout("RUC de 11 dígitos", (get("affiliation-ruc-input").locator(".."),), "right"),
    ])
    login(store, origin, "store", "admin@donjose.pe", "store/clients")
    expect(get(re.compile(r"^client-card-CLI-00[1-7]$"))).to_have_count(7)
    expect(get("client-card-CLI-001")).to_contain_text("143.19")
    capture(store, 2, staging, [
        mark(get, "client-card-CLI-001", "María tiene un pago vencido", "bottom"),
        mark(get, "client-card-CLI-003", "Jorge está bloqueado", "bottom"),
    ])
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
    capture(store, 3, staging, [
        Callout("Ayuda de la tasa", (get("help-btn-client-comp-cap").locator("span"),), "right"),
        mark(get, "client-comp-bcrp-status", "500% supera el tope", "right"),
        mark(get, "client-mora-bcrp-status", "36% supera el tope", "right"),
    ], required=(get("client-rates-section"), get("client-form-error")))
    get("client-comp-value-input").fill("18.50")
    get("client-mora-value-input").fill("3.50")
    get("client-law27291-checkbox").check()
    get("client-save-btn").click()
    get("client-go-list-btn").click()
    expect(get("client-card-CLI-008")).to_contain_text("Celia")

    store.goto(origin + f"/store/clients/{SEED_CLIENT}4/edit")
    expect(get("client-comp-tem-value")).to_contain_text("2.0194542")
    capture(store, 4, staging, [
        mark(get, "client-comp-tem-preview", "TEM de Elena", "right"),
    ])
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
    capture(store, 5, staging, [
        mark(get, "catalog-card-ELE-002", "Precio al contado y a crédito", "right"),
    ])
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
    capture(store, 6, staging, [
        mark(get, "pos-validation-rejected", "Excede la línea de Carlos", "left"),
    ])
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
    summary = get("pos-installment-audit-summary")
    schedule = get("pos-audit-schedule-table")
    rows = schedule.locator("tbody tr").filter(has_text=re.compile(r"Cuota [123]"))
    expect(summary).to_contain_text("25 días")
    expect(summary).to_contain_text(re.compile(r"S/\s*183\.02"))
    expect(get("pos-audit-tem")).to_have_text(re.compile(r"^\s*2\.0194542\s*%\s*$"))
    expect(get("pos-audit-tcea")).to_have_text(re.compile(r"^\s*26\.7691901\s*%\s*$"))
    expect(rows).to_have_count(3)
    for row in rows.all():
        expect(row.locator('[data-label="Importe"]')).to_have_text(re.compile(r"^\s*S/\s*63\.49\s*$"))
    expect(rows.last.locator('[data-label="Saldo"]')).to_have_text(re.compile(r"^\s*S/\s*0\.00\s*$"))
    # Give the existing responsive table enough space to render all six columns.
    layout = store.add_style_tag(content="""
        #main-content:has(#pos-cart-panel) { max-width: none; }
        #main-content .grid:has(> section > #pos-cart-panel) {
            grid-template-columns: minmax(0, 1fr) 704px;
        }
        #main-content .grid:has(> section > #pos-cart-panel) > section {
            grid-column: auto;
        }
    """)
    try:
        capture(store, 7, staging, [
            mark(get, "pos-product-list", "Canasta de Elena", "bottom"),
            mark(get, "pos-installment-audit-summary", "Auditoría y cronograma", "left"),
        ], required=(get("pos-client-select"), get("pos-cart-panel"), schedule))
    finally:
        layout.evaluate("(style) => style.remove()")
    get("pos-submit-btn").click()
    expect(get("pos-purchase-success")).to_contain_text("REC-9106")

    store.goto(origin + "/store/pos")
    get("pos-client-select").select_option(SEED_CLIENT + "2")
    get("pos-product-search-input").fill("ELE-001")
    get("pos-add-product-ELE-001").click()
    get("pos-modality-single").click()
    capture(store, 8, staging, [
        mark(get, "pos-single-payment-audit", "Pago único de Carlos", "left"),
    ])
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
    capture(store, 9, staging, [
        mark(get, "cutoff-detail-total", "Total del corte de Luis", "bottom"),
    ], required=(get("cutoff-detail-rates"),))
    select_cycle(get("cutoffs-cycle-select"), today - timedelta(days=16))
    get("cutoff-row-CLI-001").click()
    expect(get("cutoff-detail-total")).to_contain_text("143.19")

    store.goto(origin + "/store/accounts")
    get("account-client-select").select_option(SEED_CLIENT + "1")
    expect(get("account-total-due")).to_contain_text("143.19")
    capture(store, 10, staging, [
        Callout("Exigible hoy de María", (get("account-total-due").locator(".."),), "top"),
    ])
    store.goto(origin + f"/store/accounts/{SEED_CLIENT}6")
    expect(get("account-client-select")).to_have_value(SEED_CLIENT + "6")

    login(maria, origin, "client", "maria.mendoza", "client/account")
    expect(maria.get_by_test_id("client-total-due")).to_contain_text("143.19")
    capture(maria, 11, staging, [
        mark(maria.get_by_test_id, "client-due-today-card", "Exigible en la sesión de María", "bottom"),
    ])
    maria.goto(origin + "/client/purchases")
    expect(maria.get_by_test_id("client-purchases-list")).to_be_visible()
    maria.goto(origin + "/client/payments")
    expect(maria.get_by_role("heading", name="Historial de pagos")).to_be_visible()

    select_collection_client(store, origin, "1", "72819043")
    get("collections-method-YAPE_PLIN").click()
    get("collections-operation-input").fill("OP-778219")
    expect(get("collections-imputation-card")).to_contain_text("138.03")
    capture(store, 12, staging, [
        mark(get, "collections-imputation-card", "Mora, compensatorio y capital", "left"),
    ])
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
    interest = carlos.get_by_test_id("collections-early-zero-days-badge")
    payment_date = get("collections-payment-date-input")
    expect(interest).to_contain_text(re.compile(r"0 días\s*=\s*S/\s*0\.00 interés"))
    expect(carlos).to_contain_text("240.00")
    expect(payment_date).to_have_value(today.isoformat())
    capture(store, 13, staging, [
        Callout("Prepago de Carlos el mismo día", (carlos,), "bottom"),
    ], required=(interest, payment_date))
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
    capture(store, 14, staging, [
        mark(get, "simulator-schedule-list", "Tres cuotas sin gracia", "bottom"),
    ])

    login(admin, origin, "admin", "admin@credi.pe", "admin/stores")
    expect(admin.get_by_test_id("stores-list")).to_contain_text(re.compile(r"Don Jos[eé]"))
    admin.goto(origin + "/admin/users")
    expect(admin.get_by_test_id("users-search-input")).to_be_visible()
    admin.goto(origin + "/admin/rate-caps")
    admin_get = admin.get_by_test_id
    cards = [
        tuple(admin_get(f"rate-cap-card-{currency}-{kind}").first
              for kind in ("COMPENSATORIA", "MORATORIA"))
        for currency in ("PEN", "USD")
    ]
    capture(admin, 15, staging, [
        Callout(f"Topes vigentes en {currency}", pair, "top")
        for currency, pair in zip(("PEN", "USD"), cards)
    ])
    admin.goto(origin + "/admin/audit")
    audit_date = admin_get("audit-from-input")
    audit_date.fill(today.isoformat())
    admin_get("audit-action-input").fill("PAGO_ANTICIPADO")
    with admin.expect_response(lambda response: (
        urlparse(response.url).path == "/api/admin/audit"
        and parse_qs(urlparse(response.url).query).get("from") == [today.isoformat()]
        and parse_qs(urlparse(response.url).query).get("action") == ["PAGO_ANTICIPADO"]
    )) as filtered:
        admin_get("audit-filter-btn").click()
    if not filtered.value.ok:
        raise RuntimeError(f"La consulta de bitácora respondió HTTP {filtered.value.status}.")
    entries = admin_get(re.compile(r"^audit-row-"))
    payments = entries.filter(has_text="PAGO_ANTICIPADO")
    carlos_payment = payments.filter(has_text="CLI-002")
    elena_payment = payments.filter(has_text="CLI-004")
    for entry in (carlos_payment, elena_payment):
        expect(entry).to_contain_text(today.strftime("%d/%m/%Y"))
    capture(admin, 16, staging, [
        Callout("Filtros de la bitácora", (audit_date.locator(".."),), "top"),
        Callout("Prepago de Carlos", (carlos_payment,), "bottom"),
    ], required=(elena_payment,))


def publish(staging, folders):
    images = sorted(staging.glob("paso-*.png"))
    if [image.name for image in images] != [f"paso-{step:02}.png" for step in range(1, 17)]:
        raise RuntimeError("Se requieren las capturas consecutivas de paso-01.png a paso-16.png.")
    for image in images:
        with Image.open(image) as source:
            if source.format != "PNG":
                raise RuntimeError(f"Formato inesperado de {image.name}.")
            source.verify()
    for folder in folders:
        folder.mkdir(parents=True, exist_ok=True)
        for image in images:
            target = folder / image.name
            content = image.read_bytes()
            target.write_bytes(content)
            if sha256(target.read_bytes()).digest() != sha256(content).digest():
                raise RuntimeError(f"La copia de {target} no coincide con la captura generada.")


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
        asset = f"/assets/demo/steps/paso-{step:02}.png"
        expect(thumbnail).to_have_attribute("src", asset)
        thumbnail.evaluate("(img) => img.decode()")
        response = context.request.get(f"{origin}{asset}", headers={"Accept": "image/png"})
        assert response.status == 200, f"{asset}: HTTP {response.status}"
        assert response.headers.get("content-type", "").startswith("image/png"), asset
        local_file = FRONTEND / "public" / asset.lstrip("/")
        # The CDN may recompress the PNG without changing its pixels.
        with Image.open(local_file) as expected, Image.open(BytesIO(response.body())) as served:
            assert served.size == expected.size, f"{asset}: dimensiones desactualizadas"
            assert served.convert("RGBA").tobytes() == expected.convert("RGBA").tobytes(), (
                f"{asset}: imagen desactualizada"
            )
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
    print("Playwright: 16 PNG con HTTP 200 y píxeles idénticos, reloj real, fecha de Luis, "
          "foco, reflujo y movimiento reducido.")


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
        browser = playwright.chromium.launch(args=["--lang=es-PE"])
        context = browser.new_context(viewport=VIEWPORT, locale="es-PE", timezone_id="America/Lima")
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
