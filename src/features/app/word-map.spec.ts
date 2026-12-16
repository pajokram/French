import { TestBed } from '@angular/core/testing';
import { WordMap } from './word-map';
import { neighborhood } from './services/network-layout';

describe('Gesten im Wortnetz', () => {
  function setup() {
    const fixture = TestBed.createComponent(WordMap);
    const graph = neighborhood(
      { id: 1, lang: 'fr', term_text: 'chat', has_audio: false },
      3,
      (term) =>
        term.id === 1
          ? [
              {
                term: { id: 2, lang: 'fr', term_text: 'chaton', has_audio: false },
                reason: 'Wortfamilie',
              },
            ]
          : [],
    );
    fixture.componentRef.setInput('graph', graph);
    fixture.componentRef.setInput('saved', new Set<number>());
    fixture.detectChanges();
    const map = fixture.componentInstance;
    const surface = fixture.nativeElement.querySelector('[role=group]') as HTMLElement;
    const point = surface.querySelector('[data-depth="0"]')!;
    const choose = spyOn(map.choose, 'emit');
    const send = (type: string, x: number, id = 1) =>
      point.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          clientX: x,
          clientY: 100,
          pointerId: id,
          button: 0,
        }),
      );
    const click = () => point.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    return { map, send, choose, click, surface };
  }

  it('zeichnet das Zentrum über den Nachbarn und öffnet es über die Schaltfläche', () => {
    const { surface, choose } = setup();
    const points = surface.querySelectorAll('[data-depth]');
    expect(points.length).toBe(2);
    const center = points[1];
    expect(center.getAttribute('data-depth')).toBe('0');
    center.querySelector('button')!.click();
    expect(choose).toHaveBeenCalledOnceWith(jasmine.objectContaining({ depth: 0 }));
  });

  it('verschiebt auch direkt auf einem Punkt und öffnet ihn erst beim nächsten Tippen', () => {
    const { map, send, choose, click } = setup();
    const before = map.camera();
    send('pointerdown', 30);
    send('pointermove', 90);
    send('pointerup', 90);
    click();
    expect(choose).not.toHaveBeenCalled();
    expect(map.camera().x).toBeCloseTo(before.x - 60 / before.scale);
    send('pointerdown', 90);
    send('pointermove', 91);
    send('pointerup', 91);
    click();
    expect(choose).toHaveBeenCalledTimes(1);
  });

  it('zoomt per Pinch und gibt nach einem Abbruch das Ziehen wieder frei', () => {
    const { map, send, choose, click } = setup();
    const scale = map.camera().scale;
    send('pointerdown', 30);
    send('pointerdown', 100, 2);
    send('pointermove', 170, 2);
    expect(map.camera().scale).toBeCloseTo(scale * 2);
    send('pointerup', 170, 2);
    click();
    expect(choose).not.toHaveBeenCalled();
    send('pointercancel', 30);
    expect(map.dragging()).toBeFalse();
  });
});
