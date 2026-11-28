import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { PreferencesProvider } from './i18n/preferences';
import './index.css';

const container = document.getElementById('root');

if (!container) {
  throw new Error('Root element not found in HTML document.');
}

const root = createRoot(container);
root.render(
  <React.StrictMode>
    <PreferencesProvider>
      <App />
    </PreferencesProvider>
  </React.StrictMode>
);
