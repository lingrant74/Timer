import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Dev-only: expose Liquid Glass engine stats for performance checks (not in production builds).
if (import.meta.env.DEV) import('simple-liquid-glass/webgl').then((m) => { window.__glassStats = m.getGlassEngineStats; });
