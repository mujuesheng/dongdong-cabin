import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { initAndroidBridge } from './lib/androidBridge';
import { applyEditionDocumentMeta } from './lib/editionConfig';

applyEditionDocumentMeta();
initAndroidBridge();

const exportPort = new URLSearchParams(window.location.search).get('export_scenes_port');
if (exportPort) {
  import('./lib/devSceneExporter').then(({ runDevSceneSourceExport }) => {
    void runDevSceneSourceExport(Number(exportPort));
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
