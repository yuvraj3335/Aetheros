import React from 'react';
import ReactDOM from 'react-dom/client';
import { OperatorUiApp } from './app.js';
import './styles.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Failed to find #root for the operator UI');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <OperatorUiApp />
  </React.StrictMode>,
);
