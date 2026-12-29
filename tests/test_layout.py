"""Check sticker placement using ReportLab without a separate PDF reader."""
from io import BytesIO
from unittest import TestCase
from unittest.mock import patch

from reportlab.lib.units import mm
from reportlab.pdfgen.canvas import Canvas

from barcodes import generate_pdf


class LayoutTest(TestCase):
    def test_sheet_geometry_and_page_break(self):
        borders = []

        class RecordingCanvas(Canvas):
            def rect(self, x, y, width, height, *args, **kwargs):
                if width > 60 * mm:  # exclude the barcode's own rectangles
                    left, bottom = self.absolutePosition(x, y)
                    borders.append((self.getPageNumber(), left, bottom, width, height))
                return super().rect(x, y, width, height, *args, **kwargs)

        with patch('barcodes.Canvas', RecordingCanvas):
            for cols, rows in [(3, 8), (3, 6), (2, 6), (2, 4)]:
                with self.subTest(cols=cols, rows=rows):
                    borders.clear()
                    n = cols * rows
                    options = {} if n == 24 else {'layout': f'{cols}x{rows}'}
                    # Skip the first sticker and continue onto a second page.
                    generate_pdf([''] + ['8594199700121'] * n, ['X'] * (n + 1),
                                 BytesIO(), None, show_border=True, **options)
                    self.assertEqual(len(borders), n)
                    for i, (page, x, y, w, h) in enumerate(borders, 1):
                        row, col = divmod(i % n, cols)
                        self.assertEqual(page, i // n + 1)
                        self.assertAlmostEqual(x / mm, col * 210 / cols)
                        self.assertAlmostEqual(y / mm, 4.5 + (rows - row - 1) * 288 / rows)
                        self.assertAlmostEqual(w / mm, 210 / cols)
                        self.assertAlmostEqual(h / mm, 288 / rows)

    def test_unknown_layout_does_not_write_output(self):
        output = BytesIO()
        with self.assertRaises(ValueError):
            generate_pdf([], [], output, None, layout='0x0')
        self.assertEqual(output.getvalue(), b'')
