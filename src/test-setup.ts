import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// jsdom has no layout, so no scrollIntoView.
Element.prototype.scrollIntoView = () => {};
// Nor media queries: none holds.
window.matchMedia = () => Object.assign(new EventTarget(), { matches: false }) as MediaQueryList;

// index.html loads it before the app, which writes choices with its window.sharePref.
new Function(readFileSync(resolve(__dirname, '../public/head.js'), 'utf8'))();
