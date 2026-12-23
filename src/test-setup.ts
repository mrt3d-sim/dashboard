import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// jsdom has no layout, so no scrollIntoView.
Element.prototype.scrollIntoView = () => {};

// index.html loads it before the app, which writes choices with its window.sharePref.
new Function(readFileSync(resolve(__dirname, '../public/head.js'), 'utf8'))();
