/**
 * Генерирует фикстуру PDF с AcroForm TextField "field_ru" и значением "Привет, мир".
 * Запуск: npx tsx scripts/make-cyrillic-fixture.ts
 * (или node scripts/make-cyrillic-fixture.js после компиляции)
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { writeFileSync } from 'fs';
import { join } from 'path';

async function main() {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([612, 792]);
  const form = pdfDoc.getForm();

  const textField = form.createTextField('field_ru');
  textField.addToPage(page, {
    x: 50,
    y: 700,
    width: 200,
    height: 24,
    borderWidth: 1,
  });
  textField.setFontSize(12);
  textField.setText('Привет, мир');
  textField.enableRequired();

  const pdfBytes = await pdfDoc.save();
  const outPath = join(process.cwd(), 'tests/fixtures/pdf/cyrillic-acroform.pdf');
  writeFileSync(outPath, Buffer.from(pdfBytes));
  console.log(`Fixture written to ${outPath} (${pdfBytes.length} bytes)`);
}

main().catch((err) => {
  console.error('Failed to generate fixture:', err);
  process.exit(1);
});
