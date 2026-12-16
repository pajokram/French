import { TestBed } from '@angular/core/testing';
import { SentenceCredit } from './sentence-credit';

describe('Satzquellen', () => {
  const csv = [
    'Inhalt;ID im Kurs;Urheber FR / Quelle;Link FR / Quelle;Urheber DE;Link DE;Zuordnung / Bearbeitung;Lizenz',
    'Tatoeba;2;Alice;https://tatoeba.org/fr/sentences/show/11;Bob;https://tatoeba.org/de/sentences/show/22;indirekt;CC BY 2.0 FR',
  ].join('\n');

  function render() {
    const fixture = TestBed.createComponent(SentenceCredit);
    fixture.componentRef.setInput('sentenceId', 2);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const open = async () => {
      const details = root.querySelector('details')!;
      details.open = true;
      details.dispatchEvent(new Event('toggle'));
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, root, open };
  }

  it('lädt Belege erst auf Anfrage und wechselt mit dem Satz beide Originale', async () => {
    const fetch = spyOn(window, 'fetch').and.resolveTo(new Response(csv));
    const { fixture, root, open } = render();
    expect(fetch).not.toHaveBeenCalled();
    await open();
    expect(root.textContent).toContain('indirekt');
    expect(root.querySelector('a[href$="/11"]')?.textContent).toContain('Alice');
    expect(root.querySelector('a[href$="/22"]')?.textContent).toContain('Bob');
    expect(root.querySelector('a[href$="/by/2.0/fr/"]')?.textContent).toContain('CC BY 2.0 FR');
    fixture.componentRef.setInput('sentenceId', 3);
    fixture.detectChanges();
    expect(root.textContent).toContain('Eigener Kursinhalt');
    expect(root.textContent).not.toContain('Alice');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('zeigt bei fehlenden Daten keinen eigenen Urheber an und erlaubt einen neuen Versuch', async () => {
    spyOn(window, 'fetch').and.returnValues(
      Promise.resolve(new Response('Fehler', { status: 404 })),
      Promise.resolve(new Response(csv)),
    );
    const { fixture, root, open } = render();
    await open();
    expect(root.textContent).toContain('Quelle nicht verfügbar');
    expect(root.textContent).not.toContain('Eigener Kursinhalt');
    root.querySelector('button')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(root.textContent).toContain('Alice');
  });
});
