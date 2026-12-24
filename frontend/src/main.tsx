import {StrictMode, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {initLang} from './i18n';
import './index.css';

function render(banner: ReactNode = null) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {banner}
      <App />
    </StrictMode>,
  );
}

// Public portfolio demo only (`npm run build:demo`, ADR-0004). Vite removes this branch from normal builds.
if (import.meta.env.VITE_DEMO_MODE === 'true') {
  void Promise.all([import('./demo/install'), import('./demo/DemoBanner')]).then(([{installDemo}, {default: DemoBanner}]) => {
    installDemo(); // before the first render, so no request goes to a real API
    render(<DemoBanner />);
  });
} else {
  initLang('ar');
  render();
}
