import { Injectable } from '@angular/core';
import { TermRow } from '../../../shared/contract/contract';
import { Course, label } from '../../../shared/course';

export function vocabularyRows(words: TermRow[], translations: Course['translations']) {
  return words
    .map((word) => {
      const primary = label(word);
      const other = translations.get(word.id)?.map(label).join(' · ') || '—';
      return word.lang === 'fr' ? [primary, other] : [other, primary];
    })
    .sort(([a], [b]) => a.localeCompare(b, 'fr'));
}

@Injectable({ providedIn: 'root' })
export class ExportPdfService {
  async exportVocab(words: TermRow[], translations: Course['translations']) {
    if (!words.length) return;
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFontSize(15);
    doc.text('Meine Vokabeln', 40, 42);
    autoTable(doc, {
      head: [['Französisch', 'Deutsch']],
      body: vocabularyRows(words, translations),
      startY: 60,
      rowPageBreak: 'avoid',
      styles: { fontSize: 10, cellPadding: 6 },
      headStyles: { fillColor: [30, 30, 30] },
      didDrawPage: ({ pageNumber }) => {
        doc.setFontSize(8);
        doc.textWithLink(
          'Quellen und Lizenzen · Wiktionary / WikDict · Lexique · CC BY-SA 4.0',
          40,
          doc.internal.pageSize.getHeight() - 20,
          { url: new URL('rechtliches.html#quellen', document.baseURI).href },
        );
        doc.setFontSize(10);
        doc.text(
          'Seite ' + pageNumber,
          doc.internal.pageSize.getWidth() - 40,
          doc.internal.pageSize.getHeight() - 20,
          { align: 'right' },
        );
      },
    });
    doc.save('meine-vokabeln.pdf');
  }
}
