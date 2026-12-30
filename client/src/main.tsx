import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/pixel-ui-themes.css';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initAndroidBridge } from './lib/androidBridge';
import { applyEditionDocumentMeta } from './lib/editionConfig';

applyEditionDocumentMeta();
initAndroidBridge();

if (import.meta.env.DEV) {
  const exportPortRaw = new URLSearchParams(window.location.search).get('export_scenes_port');
  const exportPort = exportPortRaw ? Number(exportPortRaw) : NaN;
  if (Number.isInteger(exportPort) && exportPort >= 1 && exportPort <= 65535) {
    import('./lib/devSceneExporter')
      .then(({ runDevSceneSourceExport }) => runDevSceneSourceExport(exportPort).catch(() => {}))
      .catch(() => {});
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary label="应用主框架">
      <App />
    </ErrorBoundary>
  </StrictMode>
);
