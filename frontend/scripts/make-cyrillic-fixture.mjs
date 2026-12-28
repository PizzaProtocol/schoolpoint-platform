/**
 * Генерирует фикстуру PDF с AcroForm TextField "field_ru" и значением "Привет, мир".
 * Текст устанавливается через setText, сохранение без updateFieldAppearances,
 * чтобы кириллическое значение не приводило к ошибке кодирования WinAnsi.
 * Запуск: node scripts/make-cyrillic-fixture.mjs
 */
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { writeFileSync } from 'fs';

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

  // Сохраняем без обновления appearance streams — иначе Helvetica (WinAnsi)
  // не сможет zakodirovat кириллицу.
  const pdfBytes = await pdfDoc.save({ updateFieldAppearances: false });
  const outPath = new URL('../tests/fixtures/pdf/cyrillic-acroform.pdf', import.meta.url);
  writeFileSync(outPath, Buffer.from(pdfBytes));
  console.log(`Fixture written to ${outPath} (${pdfBytes.length} bytes)`);
}

main().catch((err) => {
  console.error('Failed to generate fixture:', err);
  process.exit(1);
});
