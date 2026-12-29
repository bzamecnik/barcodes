import argparse

from . import DEFAULT_LAYOUT, LAYOUTS, labels_csv_to_pdf


def main():
    args = parse_args()
    labels_csv_to_pdf(args.csv_path, args.pdf_path, args.logo_path, layout=args.layout)


def parse_args():
    parser = argparse.ArgumentParser('barcodes')
    parser.add_argument('csv_path', metavar='CSV_PATH')
    parser.add_argument('pdf_path', metavar='PDF_PATH')
    parser.add_argument('-l', '--logo-path')
    parser.add_argument('--layout', choices=LAYOUTS, default=DEFAULT_LAYOUT,
                        help='A4 sticker layout, columns x rows (default: %(default)s)')
    return parser.parse_args()


if __name__ == '__main__':
    main()
