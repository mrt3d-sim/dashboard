import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import en from '../i18n/en.json';
import id from '../i18n/id.json';
import { I18nProvider, type Lang } from '../i18n/I18nProvider';
import { AppErrorBoundary, rootOptions } from './ErrorBoundary';

function Boom(): never {
  throw new Error('boom');
}

let consoleError: MockInstance<typeof console.error>;

beforeEach(() => {
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  consoleError.mockRestore();
  vi.unstubAllGlobals();
});

function renderCrash(lang: Lang) {
  return render(
    <I18nProvider initialLang={lang}>
      <AppErrorBoundary>
        <Boom />
      </AppErrorBoundary>
    </I18nProvider>,
    rootOptions,
  );
}

describe('AppErrorBoundary', () => {
  it('shows a localized fallback with header and the ID disclaimer line only (ID)', () => {
    renderCrash('id');
    expect(within(screen.getByRole('banner')).getByRole('img', { name: id['brand.logo_alt'] })).toBeInTheDocument();
    expect(screen.queryByText(id['app.title'])).toBeNull();
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText(id['disclaimer.id'])).toBeInTheDocument();
    expect(within(footer).queryByText(id['disclaimer.en'])).toBeNull();
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText(id['error.status'])).toBeInTheDocument();
    expect(within(alert).getByText(id['error.app'])).toBeInTheDocument();
    expect(alert.querySelector('[data-tone=bad] svg')).not.toBeNull();
    expect(screen.getByRole('button', { name: id['error.reload'] })).toBeInTheDocument();
  });

  it('shows the English fallback', () => {
    renderCrash('en');
    expect(screen.getByText(en['error.app'])).toBeInTheDocument();
    expect(screen.getByText(en['disclaimer.en'])).toBeInTheDocument();
    expect(screen.queryByText(id['disclaimer.id'])).toBeNull();
    expect(screen.getByRole('button', { name: en['error.reload'] })).toBeInTheDocument();
  });

  it('reload button reloads the page', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    renderCrash('id');
    await userEvent.click(screen.getByRole('button', { name: id['error.reload'] }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('logs the error to the console once', () => {
    renderCrash('id');
    const hits = consoleError.mock.calls.filter((args) =>
      args.some((a) => a instanceof Error && a.message === 'boom'),
    );
    expect(hits).toHaveLength(1);
  });
});
