import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import { UIProvider } from './components/ui';
import ErrorBoundary, { tryRecoverFromChunkError } from './components/ErrorBoundary';
import { registerServiceWorker } from './lib/pwa';
import './index.css';

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  tryRecoverFromChunkError();
});

registerServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <AuthProvider>
          <UIProvider>
            <App />
          </UIProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
