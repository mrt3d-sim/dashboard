import './styles/tokens.css';
import './styles/a11y.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/sometype-mono';
import './styles/app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createApiClient } from './api/client';
import { AppErrorBoundary, rootOptions } from './errors/ErrorBoundary';
import { readConfig } from './config';
import { I18nProvider, applyLang, readStoredLang } from './i18n/I18nProvider';
import { createSessionClient } from './session/session';
import { createStationStore } from './state/store';

applyLang(readStoredLang());

const config = readConfig(import.meta.env, location.search);
const auth = config.authUrl ? createSessionClient(config.authUrl) : null;
const client = createApiClient(config.apiBaseUrl, auth?.refresh);
const store = createStationStore();

const root = document.getElementById('root');
if (!root) throw new Error('root element missing');

createRoot(root, rootOptions).render(
  <StrictMode>
    <I18nProvider>
      <AppErrorBoundary>
        <App config={config} store={store} client={client} auth={auth} />
      </AppErrorBoundary>
    </I18nProvider>
  </StrictMode>,
);
