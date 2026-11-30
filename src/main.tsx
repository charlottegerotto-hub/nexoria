import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@fontsource/cinzel/600.css';
import '@fontsource/cinzel/700.css';
import './styles/app.css';
import { App } from './App';
import { setLocale } from './i18n';
import { useGame } from './state/store';

setLocale('fr-FR');

const updateSW = registerSW({
  onNeedRefresh() {
    useGame.getState().setPwa({ needRefresh: true, update: () => void updateSW(true) });
  },
  onOfflineReady() {
    useGame.getState().setPwa({ offlineReady: true });
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
