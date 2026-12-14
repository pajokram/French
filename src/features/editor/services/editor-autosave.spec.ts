import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { EditorAutosave } from './editor-autosave';
import { EditorStore } from './editor-store.service';
import { TTSService } from './tts.service';

describe('Automatisches Speichern im lokalen Editor', () => {
  let store: EditorStore;
  let save: EditorAutosave;
  let request: jasmine.Spy<typeof fetch>;
  // Keep the mock JSON read inside fakeAsync (a native Response body streams outside Zone).
  const ok = () => Promise.resolve({ ok: true, json: async () => ({ success: true }) } as Response);

  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [EditorStore, EditorAutosave, TTSService] });
    request = spyOn(window, 'fetch').and.callFake(ok);
    store = TestBed.inject(EditorStore);
    save = TestBed.inject(EditorAutosave);
    spyOn(store, 'loadAll').and.callFake(async () => {
      store.terms.set([{ id: 4, term_text: 'jour', lang: 'fr', has_audio: false }]);
      store.sentences.set([{ id: 2, unitId: 1, fr: 'Bonjour.', de: 'Guten Tag.' }]);
    });
    await save.load();
    TestBed.tick();
  });

  it('ignoriert Laden und Auswahl, bündelt Eingaben und schreibt nur betroffene Dateien', fakeAsync(() => {
    store.selectedTerm.set(4);
    TestBed.tick();
    tick(600);
    expect(request).not.toHaveBeenCalled();
    store.updateTerm(4, { term_text: 'nu' });
    TestBed.tick();
    tick(300);
    store.updateTerm(4, { term_text: 'nuit' });
    TestBed.tick();
    tick(499);
    expect(request).not.toHaveBeenCalled();
    tick(1);
    expect(request).toHaveBeenCalledTimes(1);
    const sent = JSON.parse(String(request.calls.first().args[1]?.body));
    expect(sent.filename).toBe('terms.csv');
    expect(sent.content).toContain(';nuit;');
    expect(save.dirty()).toEqual([]);
  }));

  it('schreibt Änderungen während einer laufenden Anfrage in der richtigen Reihenfolge', async () => {
    let finish!: (response: Response) => void;
    request.and.returnValues(new Promise<Response>((resolve) => (finish = resolve)), ok());
    store.updateTerm(4, { term_text: 'nuit' });
    const writing = save.flush();
    store.updateTerm(4, { term_text: 'jour' });
    expect(save.flush()).toBe(writing);
    finish(Response.json({ success: true }));
    expect(await writing).toBeTrue();
    expect(request).toHaveBeenCalledTimes(2);
    expect(String(request.calls.mostRecent().args[1]?.body)).toContain(';jour;');
    expect(save.dirty()).toEqual([]);
  });

  it('behält fehlgeschlagene Änderungen und versucht nur das Speichern erneut', fakeAsync(() => {
    request.and.returnValues(Promise.resolve(new Response(null, { status: 503 })), ok());
    store.toggleGap('2/4');
    TestBed.tick();
    tick(500);
    expect(save.error()).toContain('exercise_overrides.csv');
    expect(save.dirty().length).toBe(1);
    tick(5000);
    flushMicrotasks();
    expect(save.error()).toBeNull();
    expect(save.dirty()).toEqual([]);
    expect(request.calls.allArgs().every(([url]) => String(url).endsWith('/save/csv'))).toBeTrue();
  }));

  it('sichert den Text vor der manuellen TTS-Aktion und danach den Audiostatus', async () => {
    store.updateSentenceText(2, 'fr', 'Bonsoir.');
    const result = await TestBed.inject(TTSService).generateSentenceAudio(2, 'fr');
    expect(result.success).toBeTrue();
    const calls = request.calls.allArgs();
    expect(calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      '/save/csv',
      '/generate/sentence',
      '/save/csv',
    ]);
    expect(String(calls[0][1]?.body)).toContain('Bonsoir.');
    expect(String(calls[2][1]?.body)).toContain(';true;false');
    expect(save.dirty()).toEqual([]);
  });

  it('startet keine Audioerzeugung, wenn der Text nicht gespeichert wurde', async () => {
    request.and.returnValue(Promise.resolve(new Response(null, { status: 503 })));
    store.updateTerm(4, { term_text: 'nuit' });
    const result = await TestBed.inject(TTSService).generateTermAudio(4);
    expect(result.success).toBeFalse();
    expect(request).toHaveBeenCalledTimes(1);
    expect(String(request.calls.first().args[0])).toContain('/save/csv');
  });
});
