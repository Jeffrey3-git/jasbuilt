import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import './styles/global.scss'; // Injects all your SCSS styling sheets automatically!

// The fonts arrive as a print stylesheet so they don't hold up the page (see index.html)
document.querySelectorAll('link[media="print"]').forEach((link) => {
  link.media = 'all';
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);