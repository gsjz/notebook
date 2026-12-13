import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../../../../docs/stylesheets/app-typography.css';
import './standalone.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
