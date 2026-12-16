import { TestBed } from '@angular/core/testing';
import { termRecording, sentenceRecording } from '../../../shared/voice';
import { sentenceStats, termTask } from '../components/editor-tasks';
import { EditorStore } from './editor-store.service';
import { EditorAutosave } from './editor-autosave';
import { TTSService } from './tts.service';

describe('Vorhandene Aufnahmen im Editor', () => {
  const term = { kind: 'term', id: 1, lang: 'fr' } as const;
  const fr = { kind: 'sentence', id: 1, lang: 'fr' } as const;
  const de = { kind: 'sentence', id: 1, lang: 'de' } as const;
  let files: Set<string>;
  let tables: Record<string, string>;
  let store: EditorStore;
  let save: EditorAutosave;
  let tts: TTSService;
  let generated: string[];
  let onGenerate: () => void;

  beforeEach(async () => {
    files = new Set(['term_fr1.mp3', 'fr1.mp3', 'de1.mp3']);
    tables = {
      'terms.csv':
        'id;lang;term_text;category;genus;has_audio\n1;fr;chat;noun;m;true\n2;de;Katze;noun;f;false',
      'term_links.csv': 'fr_id;de_id\n1;2',
      'sentences.csv':
        'id;unit_id;fr;de;has_audio_fr;has_audio_de\n1;;Le {chat|#1}.;Die {Katze|#2}.;true;true',
      'term_relations.csv': 'source;target;kind',
      'exercise_overrides.csv': 'sentence;term',
    };
    generated = [];
    onGenerate = () => {};
    spyOn(window, 'fetch').and.callFake(async (url, options) => {
      const path = new URL(String(url), location.href).pathname;
      if (path === '/sounds/index.json') return Response.json([...files]);
      if (path.startsWith('/data/')) return new Response(tables[path.slice(6)]);
      if (options?.method === 'HEAD')
        return new Response(null, {
          status: files.has(path.slice(8)) ? 200 : 404,
          headers: { 'Content-Type': 'audio/mpeg', 'Content-Length': '2134' },
        });
      if (path === '/save/csv') {
        const { filename, content } = JSON.parse(String(options?.body));
        tables[filename] = content;
      } else if (path.startsWith('/generate/')) {
        generated.push(path);
        onGenerate();
      } else throw new Error(path);
      return Response.json({ success: true });
    });
    TestBed.configureTestingModule({ providers: [EditorStore, EditorAutosave, TTSService] });
    store = TestBed.inject(EditorStore);
    save = TestBed.inject(EditorAutosave);
    tts = TestBed.inject(TTSService);
    await save.load();
  });

  it('behält nach Aussprachekorrektur und Rückänderung die neue MP3 bis zur Bestätigung', async () => {
    store.updateTerm(1, { term_text: 'cha' });
    expect(store.audioStatus(term)).toBe('stale');
    await tts.generateTermAudio(1);
    expect(store.audioStatus(term)).toBe('current');
    store.updateTerm(1, { term_text: 'chat' });
    await save.flush();
    await save.load();
    expect(store.audioStatus(term)).toBe('stale');
    expect(termRecording(store.terms()[0])).toBeUndefined();
    expect(termTask(store.terms()[0], store.course(), store.recordings)).toBe('Audio veraltet');
    await tts.confirm(term);
    await save.load();
    expect(termRecording(store.terms()[0])).toBe('sounds/term_fr1.mp3');
    expect(store.terms()[0].term_text).toBe('chat');
    expect(generated).toEqual(['/generate/term']);
  });

  it('prüft beide Satzsprachen getrennt und bestätigt nur die ausgewählte Aufnahme', async () => {
    store.updateSentenceText(1, 'fr', 'Le chat.');
    expect(store.audioStatus(fr)).toBe('current');
    store.updateSentenceText(1, 'fr', 'Un {chat|#1}.');
    expect(store.audioStatus(de)).toBe('current');
    await save.flush();
    await save.load();
    expect(store.audioStatus(fr)).toBe('stale');
    const stats = sentenceStats(
      store.course().bySentence.get(1)!,
      store.course(),
      store.recordings,
    );
    expect(stats.description).toBe('Audio FR veraltet');
    store.updateSentenceText(1, 'de', 'Eine {Katze|#2}.');
    await tts.confirm(fr);
    await save.load();
    expect(sentenceRecording(store.sentences()[0], 'fr')).toBe('sounds/fr1.mp3');
    expect(store.audioStatus(de)).toBe('stale');
    expect(generated).toEqual([]);
  });

  it('gibt eine fehlende oder inzwischen gelöschte Datei nicht frei', async () => {
    expect(store.audioStatus({ kind: 'term', id: 2, lang: 'de' })).toBe('missing');
    store.updateTerm(1, { term_text: 'chaton' });
    files.delete('term_fr1.mp3');
    await tts.confirm(term);
    expect(store.audioStatus(term)).toBe('missing');
    expect(store.hasTermAudio('fr', 1)).toBeFalse();
    expect(tts.error()).toContain('nicht mehr vorhanden');
    expect(generated).toEqual([]);
  });

  it('bietet eine während der Texterstellung eingetroffene erste Aufnahme zur Prüfung an', async () => {
    const target = { kind: 'term', id: 2, lang: 'de' } as const;
    onGenerate = () => store.updateTerm(2, { term_text: 'Kätzchen' });
    const result = await tts.generateTermAudio(2);
    expect(result.success).toBeFalse();
    expect(store.audioStatus(target)).toBe('stale');
    expect(generated).toEqual(['/generate/term']);
  });

  it('bestätigt bei gleichzeitiger Textänderung nicht versehentlich den neuen Text', async () => {
    store.updateSentenceText(1, 'de', 'Eine Katze.');
    const confirming = tts.confirm(de);
    store.updateSentenceText(1, 'de', 'Eine kleine Katze.');
    await confirming;
    expect(store.audioStatus(de)).toBe('stale');
    expect(generated).toEqual([]);
  });
});
