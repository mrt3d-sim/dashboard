import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const files = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(tsx?|css)$/.test(f) && !f.includes('.test.'))
  .map((f) => join('src', f));
const css = readFileSync('src/styles/app.css', 'utf8');

describe('direction B tokens (decisions 100, 104)', () => {
  it('no brand-sampled colour, old typeface or old token is left', () => {
    for (const f of [...files, 'index.html', 'package.json', 'public/favicon.svg']) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/public[- ]sans|barlow|sign-band|--color-|#111721|#1a5fb4/i);
    }
  });

  it('every custom property used is defined in tokens.css, or set by the app with a fallback', () => {
    const tokens = readFileSync('src/styles/tokens.css', 'utf8');
    const missing = [...css.matchAll(/var\((--[\w-]+)(,)?/g)].filter(([, name, fallback]) => !fallback && !tokens.includes(`${name}:`));
    expect(missing.map((m) => m[1])).toEqual([]);
  });
});
