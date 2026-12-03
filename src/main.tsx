import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource-variable/public-sans';
import './styles/tokens.css';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createApiClient } from './api/client';
import { AppErrorBoundary, rootOptions } from './errors/ErrorBoundary';
import { readConfig } from './config';
import { I18nProvider, applyLang, readStoredLang } from './i18n/I18nProvider';
import { StoreProvider } from './state/StoreProvider';
import { createStationStore } from './state/store';

applyLang(readStoredLang());

const config = readConfig(import.meta.env, location.search);
const client = createApiClient(config.apiBaseUrl);
const store = createStationStore();

const root = document.getElementById('root');
if (!root) throw new Error('root element missing');

createRoot(root, rootOptions).render(
  <StrictMode>
    <I18nProvider>
      <AppErrorBoundary>
        <StoreProvider store={store}>
          <App config={config} store={store} client={client} />
        </StoreProvider>
      </AppErrorBoundary>
    </I18nProvider>
  </StrictMode>,
);
