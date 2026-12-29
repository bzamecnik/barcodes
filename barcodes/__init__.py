import csv
import os.path

from reportlab.graphics.barcode import eanbc
from reportlab.graphics.shapes import Drawing
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm, cm
from reportlab.pdfbase.pdfmetrics import getAscent
from reportlab.pdfgen.canvas import Canvas
from reportlab.graphics import renderPDF


DEFAULT_LAYOUT = '3x8'
LAYOUTS = {
    '3x8': (3, 8),
    '3x6': (3, 6),
    '2x6': (2, 6),
    '2x4': (2, 4),
}


def labels_csv_to_pdf(csv_path, pdf_path, logo_path, layout=DEFAULT_LAYOUT):
    with open(csv_path) as csv_file:
        eans, texts = generate_values_from_csv(csv_file)
    generate_pdf(eans, texts, pdf_path, logo_path, layout=layout)


def generate_values_from_csv(csv_file):
    return generate_values(csv.DictReader(csv_file))


def generate_values(products):
    eans = []
    texts = []
    for product in products:
        count = int(product['count'] or 0)
        eans.extend(count * [product['ean']])
        texts.extend(count * [product['description']])

    return eans, texts


def generate_pdf(eans, texts, path, logo_path, page_size=A4, show_border=False, layout=DEFAULT_LAYOUT):
    if layout not in LAYOUTS:
        raise ValueError(f'Unknown sticker layout: {layout}')
    x_count, y_count = LAYOUTS[layout]
    canvas = Canvas(path, pagesize=page_size)

    # both top and bottom
    y_margin = 4.5 * mm

    items_per_page = x_count * y_count
    # size of one label
    x_size = page_size[0] / x_count
    y_size = (page_size[1] - 2 * y_margin) / y_count

    # Center the original three-column artwork without scaling the barcode.
    code_left = (x_size - page_size[0] / 3) / 2 + 2 * mm

    # size of one bar code
    code_width = 37 * mm
    code_height = 26 * mm

    for i, (ean, text) in enumerate(zip(eans, texts)):
        index_on_page = (i % items_per_page)
        row = index_on_page // x_count
        col = index_on_page % x_count

        if index_on_page == 0 and i > 0:
            canvas.showPage()

        if index_on_page == 0:
            canvas.translate(0, y_margin)

        if not ean:
            continue

        canvas.saveState()

        # fill columns from top
        canvas.translate(x_size * col, y_size * (y_count - 1 - row))

        if show_border:
            canvas.rect(0, 0, x_size, y_size)

        barcode_eanbc13 = eanbc.Ean13BarcodeWidget(ean)
        drawing = Drawing(code_width, code_height)
        drawing.add(barcode_eanbc13)
        renderPDF.draw(drawing, canvas,
                       code_left,
                       (y_size - code_height) / 2)

        img_height = 0.7 * cm
        img_width = 400 / 120 * img_height
        img_bottom = y_size - img_height - (y_size - code_height) / 2
        has_logo = bool(logo_path) and os.path.exists(logo_path)
        if has_logo:
            canvas.drawImage(logo_path,
                             code_left + code_width,
                             img_bottom,
                             width=img_width,
                             height=img_height)

        font_name, font_size = "Helvetica", 9
        if has_logo:
            text_baseline = img_bottom - 5 * mm
        else:
            # align the top of the first line with the top of the bars
            bars_top = (y_size - code_height) / 2 + barcode_eanbc13.barHeight
            text_baseline = bars_top - getAscent(font_name, font_size)

        textobject = canvas.beginText()
        textobject.setTextOrigin(code_left + code_width, text_baseline)
        textobject.setFont(font_name, font_size)
        textobject.textLines(text.strip())
        canvas.drawText(textobject)

        canvas.restoreState()

    canvas.save()
