import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { EditorAutosave } from './editor-autosave';
import { EditorStore } from './editor-store.service';
import { TTSService } from './tts.service';

describe('Kursdaten im lokalen Editor', () => {
  const files: Record<string, string> = {
    '/data/terms.csv': 'id;lang;term_text;has_audio;level\n4;fr;jour;true;A',
    '/data/term_links.csv': 'fr_id;de_id',
    '/data/sentences.csv': 'id;unit_id;fr;de\n2;1;Bonjour.;Guten Tag.',
    '/data/term_relations.csv': 'source;target;kind',
    '/data/exercise_overrides.csv': 'sentence;term',
  };

  it('öffnet alle Tabellen auch ohne Verbindung zu Port 3001', async () => {
    const request = spyOn(window, 'fetch').and.callFake(async (url) => {
      const csv = files[String(url)];
      if (!csv) throw new TypeError('Failed to fetch');
      return new Response(csv);
    });
    const store = TestBed.inject(EditorStore);
    await store.loadAll();
    expect(request).toHaveBeenCalledTimes(6);
    expect(request).toHaveBeenCalledWith('/sounds/index.json', { cache: 'no-store' });
    expect(store.hasTermAudio('fr', 4)).toBeTrue();
    expect(store.termById().get(4)?.level).toBe('A');
    store.updateTerm(4, { level: 'B' });
    expect(store.exportCSVs()['terms.csv']).toContain(';true;B');
    expect(store.sentences()[0].fr).toBe('Bonjour.');
    expect(store.sentences()[0].unitId).toBe(1);
    store.createSentence();
    const exported = store.exportCSVs();
    expect(exported['sentences.csv']).toContain('3;;;;');
    expect(exported['sentences.csv']).toContain('2;1;Bonjour.');
  });

  it('bricht den Import bei beschädigten CSV-Zeilen vor dem Ersetzen der Tabellen ab', async () => {
    const broken = { ...files, '/data/sentences.csv': 'id;unit_id;fr;de\n12;3;Salut' };
    spyOn(window, 'fetch').and.callFake(
      async (url) => new Response(broken[String(url) as keyof typeof broken]),
    );
    const store = TestBed.inject(EditorStore);
    await expectAsync(store.loadAll()).toBeRejectedWithError(/CSV/);
    expect(store.terms()).toEqual([]);
  });

  it('findet veraltete Aufnahmen bei einem älteren lokalen Entwicklungsserver', async () => {
    spyOn(window, 'fetch').and.callFake(async (url) => {
      if (url === '/sounds/index.json') return new Response(null, { status: 404 });
      if (url === 'http://localhost:3001/sounds/index.json')
        return Response.json(['term_fr4.mp3', 'fr2.mp3']);
      return new Response(files[String(url)]);
    });
    const store = TestBed.inject(EditorStore);
    await store.loadAll();
    expect(store.audioStatus({ kind: 'sentence', id: 2, lang: 'fr' })).toBe('stale');
    expect(store.audioStatus({ kind: 'sentence', id: 2, lang: 'de' })).toBe('missing');
    expect(store.audioStatus({ kind: 'term', id: 4, lang: 'fr' })).toBe('current');
  });

  it('speichert und entfernt Zeichnungen in alten Tabellen ohne den Audiostatus zu ändern', async () => {
    const data = { ...files };
    spyOn(window, 'fetch').and.callFake(async (url) => new Response(data[String(url)]));
    const store = TestBed.inject(EditorStore);
    const reload = async () => {
      for (const [file, content] of Object.entries(store.exportCSVs())) {
        data['/data/' + file] = content;
      }
      await store.loadAll();
    };
    await store.loadAll();
    expect(store.terms()[0].image).toBeUndefined();
    store.updateTerm(4, { image: 'Jour 1.svg' });
    store.setSentenceImage(2, 'Bonjour.png');
    await reload();
    expect(store.terms()[0].image).toBe('Jour 1.svg');
    expect(store.hasTermAudio('fr', 4)).toBeTrue();
    expect(store.sentences()[0].image).toBe('Bonjour.png');
    store.updateTerm(4, { image: undefined });
    store.setSentenceImage(2, undefined);
    await reload();
    expect(store.terms()[0].image).toBeUndefined();
    expect(store.sentences()[0].image).toBeUndefined();
  });

  it('verwendet unveränderte Sätze erneut und aktualisiert Verweise nur im bearbeiteten Satz', () => {
    const store = TestBed.inject(EditorStore);
    store.sentences.set([
      { id: 1, unitId: 1, fr: 'Le {chat}.', de: 'Die Katze.' },
      { id: 2, unitId: 1, fr: 'Bonjour.', de: 'Guten Tag.' },
    ]);
    const before = store.course().bySentence;
    expect(before.get(1)?.fr.unlinkedCount).toBe(1);
    store.updateSentenceText(1, 'fr', 'Le {chat|#42}.');
    const after = store.course().bySentence;
    expect(after.get(2)).toBe(before.get(2));
    expect(after.get(1)?.fr.unlinkedCount).toBe(0);
    expect(after.get(1)?.fr.refs[0].id).toBe(42);
    expect(store.course().invalid.has(1)).toBeTrue();
  });

  it('verwirft eine HTML-Fehlerseite, ohne den vorhandenen Datenstand zu ersetzen', async () => {
    spyOn(window, 'fetch').and.callFake(async (url) =>
      String(url) === '/data/terms.csv'
        ? new Response('<html></html>', { headers: { 'Content-Type': 'text/html' } })
        : new Response(files[String(url)]),
    );
    const store = TestBed.inject(EditorStore);
    store.terms.set([{ id: 5, lang: 'de', term_text: 'Tag', has_audio: false }]);
    await expectAsync(store.loadAll()).toBeRejectedWithError(/terms.csv/);
    expect(store.terms()[0].term_text).toBe('Tag');
  });
});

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
    const [first, second] = request.calls
      .allArgs()
      .map(([, opts]) => JSON.parse(String(opts?.body)));
    expect(first.baseline).toContain(';jour;');
    expect(second.baseline).toBeUndefined();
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
    store.selectedSentence.set(2);
    store.updateSentenceText(2, 'fr', 'Bonsoir.');
    const result = await TestBed.inject(TTSService).generateSentenceAudio(2, 'fr');
    expect(result.success).toBeTrue();
    const calls = request.calls.allArgs();
    expect(calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
      '/save/csv',
      '/generate/sentence',
      '/save/csv',
    ]);
    expect(calls[1][1]?.method).toBe('POST');
    expect(JSON.parse(String(calls[1][1]?.body))).toEqual({
      id: 2,
      lang: 'fr',
    });
    expect(String(calls[0][1]?.body)).toContain('Bonsoir.');
    expect(String(calls[2][1]?.body)).toContain(';true;false');
    expect(store.loadAll).toHaveBeenCalledTimes(1);
    expect(store.selectedSentence()).toBe(2);
    expect(save.dirty()).toEqual([]);
  });

  it('sendet nur die ID und bei Sätzen zusätzlich die gewünschte Sprache', async () => {
    const tts = TestBed.inject(TTSService);
    TestBed.tick();
    expect(request).not.toHaveBeenCalled();
    expect(save.dirty()).toEqual([]);
    await tts.generateSentenceAudio(2, 'de');
    await tts.generateTermAudio(4);
    const jobs = request.calls.allArgs().filter(([url]) => String(url).includes('/generate/'));
    expect(jobs.map(([, options]) => JSON.parse(String(options?.body)))).toEqual([
      { id: 2, lang: 'de' },
      { id: 4 },
    ]);
  });

  it('zeigt bei fehlendem Datenserver den Startbefehl und wiederholt keinen Audioauftrag', fakeAsync(() => {
    const tts = TestBed.inject(TTSService);
    request.and.callFake(async () => {
      throw new TypeError('Failed to fetch');
    });
    void tts.generateTermAudio(4);
    tick(6000);
    expect(tts.error()).toContain('3001');
    expect(tts.error()).toContain('./tools/data_server/start_server.sh');
    expect(tts.busy()).toBeFalse();
    expect(request).toHaveBeenCalledTimes(1);
    expect(store.hasTermAudio('fr', 4)).toBeFalse();
  }));

  it('meldet einen Audiofehler ohne einen weiteren Auftrag zu starten', async () => {
    const tts = TestBed.inject(TTSService);
    request.and.resolveTo(
      Response.json({ success: false, error: 'Keine Berechtigung' }, { status: 502 }),
    );
    const result = await tts.generateSentenceAudio(2, 'fr');
    expect(result.success).toBeFalse();
    expect(tts.error()).toBe('Keine Berechtigung');
    expect(request).toHaveBeenCalledTimes(1);
    expect(save.dirty()).toEqual([]);
    expect(tts.busy()).toBeFalse();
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
