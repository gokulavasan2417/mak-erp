import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './styles/index.css';

// Open native calendar picker whenever any date/datetime input is clicked anywhere
if (typeof document !== 'undefined') {
  document.addEventListener('click', (e) => {
    const el = e.target;
    if (
      el instanceof HTMLInputElement &&
      (el.type === 'date' || el.type === 'datetime-local' || el.type === 'month') &&
      typeof el.showPicker === 'function'
    ) {
      try {
        el.showPicker();
      } catch (_) {}
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
