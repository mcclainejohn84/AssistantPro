import '@fontsource-variable/fraunces';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './app.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorDeApi } from './lib/api';
import { ProveedorAvisos } from './lib/recompensas';

const cliente = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 20_000,
      // Sin sesión, sin permiso o inexistente: no tiene sentido reintentar.
      retry: (fallos, error) => !(error instanceof ErrorDeApi && [401, 403, 404].includes(error.estado)) && fallos < 2,
      retryDelay: (intento) => Math.min(1000 * 2 ** intento, 4000),
      refetchOnWindowFocus: true,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={cliente}>
      <ProveedorAvisos>
        <App />
      </ProveedorAvisos>
    </QueryClientProvider>
  </StrictMode>,
);
