import { ComponentFixture, fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { EditorAutosave } from '../../../services/editor-autosave';
import { EditorStore } from '../../../services/editor-store.service';
import { TTSService } from '../../../services/tts.service';
import { Recording } from '../../../services/editor-recordings';
import { AudioBatchComponent } from './audio-batch.component';

describe('Audio-Automatik', () => {
  let fixture: ComponentFixture<AudioBatchComponent>;
  let component: AudioBatchComponent;
  let request: jasmine.Spy<typeof fetch>;
  let store: EditorStore;
  let play: jasmine.Spy<HTMLMediaElement['play']>;
  let audioSource: jasmine.Spy<(source: string) => void>;
  let playing: HTMLMediaElement;
  const generated = { ok: true, json: async () => ({ success: true }) } as Response;
  const sentences = (...ids: number[]) =>
    ids.flatMap((id): Recording[] => [
      { kind: 'sentence', id, lang: 'fr' },
      { kind: 'sentence', id, lang: 'de' },
    ]);

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TTSService, { provide: EditorAutosave, useValue: { flush: async () => true } }],
    });
    store = TestBed.inject(EditorStore);
    store.sentences.set([
      { id: 1, fr: 'Bonjour.', de: 'Guten Tag.' },
      { id: 2, fr: 'Bonsoir.', de: '' },
      { id: 3, fr: 'Salut.', de: '', has_audio_fr: true },
      { id: 4, fr: 'Merci.', de: 'Danke.' },
    ]);
    request = spyOn(window, 'fetch').and.resolveTo(generated);
    audioSource = spyOnProperty(HTMLMediaElement.prototype, 'src', 'set').and.stub();
    play = spyOn(HTMLMediaElement.prototype, 'play').and.callFake(function (
      this: HTMLMediaElement,
    ) {
      playing = this;
      return Promise.resolve();
    });
    spyOn(HTMLMediaElement.prototype, 'pause').and.stub();
    fixture = TestBed.createComponent(AudioBatchComponent);
    fixture.componentRef.setInput('kind', 'sentence');
    fixture.componentRef.setInput('recordings', sentences(2, 1, 3));
    component = fixture.componentInstance;
    component.delay.set(2);
  });

  const jobs = () =>
    request.calls.allArgs().map(([, options]) => JSON.parse(String(options?.body)));

  it('wartet nach der Wiedergabe und arbeitet die beim Start gefilterte Liste in Reihenfolge ab', fakeAsync(() => {
    component.toggle('generate');
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button[title]').click();
    flushMicrotasks();
    expect(jobs()).toEqual([{ id: 2, lang: 'fr' }]);
    tick(5000);
    expect(store.hasSentenceAudio('fr', 2)).toBeFalse();
    expect(request).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('recordings', sentences(4));
    playing.dispatchEvent(new Event('ended'));
    tick(1999);
    expect(request).toHaveBeenCalledTimes(1);
    tick(1);
    expect(store.hasSentenceAudio('fr', 2)).toBeTrue();
    expect(jobs()).toEqual([
      { id: 2, lang: 'fr' },
      { id: 1, lang: 'fr' },
    ]);

    playing.dispatchEvent(new Event('ended'));
    tick(2000);
    expect(store.hasSentenceAudio('fr', 1)).toBeTrue();
    expect(component.summary()).toBe('Fertig. 2 freigegeben, 0 übersprungen.');
  }));

  it('wiederholt die aktuelle Aufnahme und lässt übersprungene Dateien unveröffentlicht', fakeAsync(() => {
    component.language.set('both');
    component.start();
    flushMicrotasks();
    playing.dispatchEvent(new Event('ended'));
    tick(1000);
    component.retry();
    flushMicrotasks();
    tick(2000);
    expect(jobs()).toEqual([
      { id: 2, lang: 'fr' },
      { id: 2, lang: 'fr' },
    ]);

    component.skip();
    flushMicrotasks();
    expect(store.audioStatus({ kind: 'sentence', id: 2, lang: 'fr' })).toBe('stale');
    expect(component.current()).toEqual({ kind: 'sentence', id: 1, lang: 'fr' });
    component.skip();
    flushMicrotasks();
    expect(component.current()).toEqual({ kind: 'sentence', id: 1, lang: 'de' });
    playing.dispatchEvent(new Event('ended'));
    component.stop();
    tick(5000);
    expect(request).toHaveBeenCalledTimes(4);
    expect(store.hasSentenceAudio('de', 1)).toBeFalse();
  }));

  it('pausiert bei einem geänderten Satz und gibt die alte Aufnahme nicht frei', fakeAsync(() => {
    component.start();
    flushMicrotasks();
    playing.dispatchEvent(new Event('ended'));
    store.updateSentenceText(2, 'fr', 'Bonne nuit.');
    tick(2000);
    expect(component.phase()).toBe('error');
    expect(store.hasSentenceAudio('fr', 2)).toBeFalse();
    expect(request).toHaveBeenCalledTimes(1);
  }));

  it('wartet bei blockiertem Autoplay auf Anhören und verwendet die erzeugte Datei erneut', fakeAsync(() => {
    play.and.callFake(() => Promise.reject(new DOMException('Autoplay', 'NotAllowedError')));
    component.start();
    flushMicrotasks();
    tick(5000);
    expect(component.phase()).toBe('playback-error');
    expect(request).toHaveBeenCalledTimes(1);

    play.and.resolveTo();
    component.listen();
    flushMicrotasks();
    expect(component.phase()).toBe('playing');
    expect(audioSource).toHaveBeenCalledWith(jasmine.stringMatching(/^\/sounds\/fr2\.mp3\?/));
    expect(request).toHaveBeenCalledTimes(1);
  }));

  it('wartet auf eine gestartete Anfrage ohne nach dem Stoppen abzuspielen oder freizugeben', fakeAsync(() => {
    let finish!: (response: Response) => void;
    request.and.returnValue(new Promise<Response>((resolve) => (finish = resolve)));
    component.start();
    flushMicrotasks();
    component.stop();
    const tts = TestBed.inject(TTSService);
    expect(tts.busy()).toBeTrue();
    finish(generated);
    flushMicrotasks();
    expect(tts.busy()).toBeFalse();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    expect(store.hasSentenceAudio('fr', 2)).toBeFalse();
    expect(request).toHaveBeenCalledTimes(1);
  }));

  it('spielt vorhandene Satzaufnahmen ab, lässt veraltete Aufnahmen unveröffentlicht und stellt keine TTS-Anfrage', fakeAsync(() => {
    const stale: Recording = { kind: 'sentence', id: 1, lang: 'de' };
    store.recordings.remember(stale);
    component.mode.set('review');
    component.start();
    expect(audioSource.calls.allArgs()).toEqual([['/sounds/de1.mp3']]);
    expect(component.reviewingStale()).toBeTrue();

    playing.dispatchEvent(new Event('ended'));
    tick(1000);
    component.listen();
    tick(2000);
    expect(component.current()).toEqual(stale);
    playing.dispatchEvent(new Event('ended'));
    tick(2000);
    expect(audioSource.calls.allArgs()).toEqual([
      ['/sounds/de1.mp3'],
      ['/sounds/de1.mp3'],
      ['/sounds/fr3.mp3'],
    ]);
    playing.dispatchEvent(new Event('ended'));
    tick(2000);
    expect(request).not.toHaveBeenCalled();
    expect(store.audioStatus(stale)).toBe('stale');
    expect(component.summary()).toBe('Fertig. 2 kontrolliert, 0 übersprungen.');
  }));

  it('kontrolliert Vokabeln in Listenreihenfolge und generiert nur auf Anforderung', fakeAsync(() => {
    store.terms.set([
      { id: 1, lang: 'fr', term_text: 'jour', has_audio: true },
      { id: 2, lang: 'de', term_text: 'Tag', has_audio: true },
      { id: 3, lang: 'fr', term_text: 'nuit', has_audio: false },
    ]);
    fixture.componentRef.setInput('kind', 'term');
    fixture.componentRef.setInput('recordings', [
      { kind: 'term', id: 2, lang: 'de' },
      { kind: 'term', id: 3, lang: 'fr' },
      { kind: 'term', id: 1, lang: 'fr' },
    ]);
    component.start();
    expect(audioSource.calls.allArgs()).toEqual([['/sounds/term_de2.mp3']]);
    expect(request).not.toHaveBeenCalled();

    component.retry();
    flushMicrotasks();
    expect(request.calls.mostRecent().args[0]).toContain('/generate/term');
    expect(jobs()).toEqual([{ id: 2 }]);
    expect(audioSource.calls.mostRecent().args[0]).toMatch(/^\/sounds\/term_de2\.mp3\?/);
    expect(store.hasTermAudio('de', 2)).toBeFalse();
    component.skip();
    expect(store.hasTermAudio('de', 2)).toBeFalse();
    expect(audioSource.calls.mostRecent().args[0]).toBe('/sounds/term_fr1.mp3');

    component.retry();
    flushMicrotasks();
    playing.dispatchEvent(new Event('ended'));
    tick(2000);
    expect(jobs()).toEqual([{ id: 2 }, { id: 1 }]);
    expect(store.hasTermAudio('fr', 1)).toBeTrue();
    expect(component.summary()).toBe('Fertig. 1 kontrolliert, 1 übersprungen.');
  }));

  it('startet die Vokabelgenerierung direkt über Generieren und bearbeitet nur offene Aufnahmen', fakeAsync(() => {
    const edit = jasmine.createSpy('editRecording');
    component.editRecording.subscribe(edit);
    store.terms.set([
      { id: 1, lang: 'fr', term_text: 'jour', has_audio: true },
      { id: 2, lang: 'de', term_text: 'Tag', has_audio: false },
      { id: 3, lang: 'fr', term_text: 'nuit', has_audio: false },
    ]);
    const stale: Recording = { kind: 'term', id: 3, lang: 'fr' };
    store.recordings.remember(stale);
    fixture.componentRef.setInput('kind', 'term');
    fixture.componentRef.setInput('recordings', [
      stale,
      { kind: 'term', id: 1, lang: 'fr' },
      { kind: 'term', id: 2, lang: 'de' },
    ]);
    fixture.detectChanges();

    const [generate, review] = fixture.nativeElement.querySelectorAll('[role=group] button');
    expect(generate.textContent).toContain('Generieren');
    expect(review.textContent).toContain('Kontrolle');
    generate.click();
    fixture.detectChanges();
    const start = fixture.nativeElement.querySelector('button[title]');
    expect(start.textContent).toContain('Starten · 2 Aufnahmen');
    start.click();
    flushMicrotasks();
    expect(jobs()).toEqual([{ id: 3 }]);
    expect(edit).not.toHaveBeenCalled();
    playing.dispatchEvent(new Event('ended'));
    tick(2000);
    expect(jobs()).toEqual([{ id: 3 }, { id: 2 }]);
    expect(edit).not.toHaveBeenCalled();
    fixture.detectChanges();
    const editButton = fixture.nativeElement.querySelector('button[aria-keyshortcuts="B"]');
    editButton.click();
    expect(edit).toHaveBeenCalledOnceWith(2);
    playing.dispatchEvent(new Event('ended'));
    tick(2000);
    expect(store.hasTermAudio('de', 2)).toBeTrue();
    expect(store.hasTermAudio('fr', 3)).toBeTrue();
  }));

  it('bedient die sichtbaren Automatikknöpfe per Tastatur und lässt Eingabefelder in Ruhe', fakeAsync(() => {
    const edit = jasmine.createSpy('editRecording');
    component.editRecording.subscribe(edit);
    fixture.detectChanges();

    const press = (
      key: string,
      options: KeyboardEventInit = {},
      target: EventTarget = document,
    ) => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...options,
      });
      target.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };

    expect(press('l').defaultPrevented).toBeFalse();
    expect(press('k').defaultPrevented).toBeTrue();
    expect(component.mode()).toBe('review');
    expect(press('g', { repeat: true }).defaultPrevented).toBeFalse();
    expect(component.mode()).toBe('review');
    expect(press('g').defaultPrevented).toBeTrue();
    expect(component.mode()).toBe('generate');

    const pauseInput = fixture.nativeElement.querySelector('input[type="number"]');
    expect(press('l', {}, pauseInput).defaultPrevented).toBeFalse();
    expect(request).not.toHaveBeenCalled();

    expect(press('l').defaultPrevented).toBeTrue();
    flushMicrotasks();
    fixture.detectChanges();
    expect(jobs()).toEqual([{ id: 2, lang: 'fr' }]);
    expect(press('a').defaultPrevented).toBeFalse();
    playing.dispatchEvent(new Event('ended'));
    fixture.detectChanges();

    expect(press('a').defaultPrevented).toBeTrue();
    expect(play).toHaveBeenCalledTimes(2);
    expect(press('r').defaultPrevented).toBeTrue();
    flushMicrotasks();
    fixture.detectChanges();
    expect(jobs()).toEqual([
      { id: 2, lang: 'fr' },
      { id: 2, lang: 'fr' },
    ]);
    expect(press('n').defaultPrevented).toBeTrue();
    expect(press('b').defaultPrevented).toBeTrue();
    expect(edit).toHaveBeenCalledOnceWith(1);
    expect(press('Escape').defaultPrevented).toBeTrue();
    flushMicrotasks();
    expect(component.batch()).toBeNull();
    expect(press('Escape').defaultPrevented).toBeFalse();
  }));
});
