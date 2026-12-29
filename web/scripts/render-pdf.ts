// Render labels from a CSV (ean,count,description) to a PDF, like the
// Python `barcodes` command. Used to compare the output with the original.
//
// usage: node scripts/render-pdf.ts products.csv labels.pdf [--logo logo.png] [--border] [--layout 2x6]

import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { decodeText, parseProductsCsv } from '../src/importExport.ts';
import { expandCounts, generatePdf, isSheetLayout, SHEETS } from '../src/labels.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    logo: { type: 'string', short: 'l' },
    border: { type: 'boolean' },
    layout: { type: 'string' },
  },
});
const [csvPath, pdfPath] = positionals;
if (!csvPath || !pdfPath) {
  console.error('usage: node scripts/render-pdf.ts products.csv labels.pdf [--logo logo.png] [--border] [--layout 2x6]');
  process.exit(1);
}
if (values.layout !== undefined && !isSheetLayout(values.layout)) {
  console.error(`Expected --layout to be one of ${Object.keys(SHEETS).join(', ')}`);
  process.exit(1);
}

const { items, errors } = parseProductsCsv(decodeText(readFileSync(csvPath)));
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
const products = items.map((p) => ({ ...p, count: p.count ?? 1 }));
const logo = values.logo ? { data: new Uint8Array(readFileSync(values.logo)) } : null;
const doc = generatePdf(expandCounts(products), { logo, showBorder: values.border, layout: values.layout });
writeFileSync(pdfPath, Buffer.from(doc.output('arraybuffer')));
console.log(`wrote ${pdfPath}`);
