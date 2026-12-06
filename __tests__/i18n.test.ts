import { translate } from '@/i18n';
import { en, pcm } from '@/i18n/strings';

describe('English and Pidgin', () => {
  it('fills in values', () => {
    expect(translate('en', 'home.response', { h: 3 })).toBe('We respond within 3 hours');
    expect(translate('en', 'shop.deliveryFee', { fee: '₦1,500', days: 'next day' })).toBe('Delivery ₦1,500, usually next day.');
  });

  it('uses Pidgin where there is a translation, else English', () => {
    expect(translate('pcm', 'common.loading')).toBe('E dey load…');
    expect(translate('pcm', 'home.response', { h: 3 })).toBe('We dey respond inside 3 hours');
    expect(translate('pcm', 'no.such.key')).toBe('no.such.key');
  });

  it('has Pidgin for every English text', () => {
    expect(Object.keys(en).filter((k) => !(k in pcm))).toEqual([]);
  });

  it('falls back to the key for unknown text, so nothing shows blank', () => {
    expect(translate('en', 'no.such.key')).toBe('no.such.key');
  });

  it('has an English text for every Pidgin one', () => {
    const missing = Object.keys(pcm).filter((k) => !(k in en));
    expect(missing).toEqual([]);
  });

  it('keeps the same {placeholders} in Pidgin as in English', () => {
    const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    const wrong = Object.entries(pcm).filter(([k, v]) => v && holes(v) !== holes((en as Record<string, string>)[k]));
    expect(wrong.map(([k]) => k)).toEqual([]);
  });
});

describe('placeholders', () => {
  it('every placeholder key used on a screen has English text', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const walk = (d: string): string[] =>
      fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    const used = new Set<string>();
    for (const f of walk(path.join(__dirname, '..', 'src')).filter((f) => f.endsWith('.tsx'))) {
      for (const m of fs.readFileSync(f, 'utf8').matchAll(/placeholder=\{t\('([^']+)'\)\}/g)) used.add(m[1]);
    }
    expect(used.size).toBeGreaterThan(40);
    expect([...used].filter((k) => !(k in en))).toEqual([]);
  });
});
