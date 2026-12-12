import { AmbientPaper } from './components/AmbientPaper';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing application root');
}

createRoot(root).render(
  <StrictMode>
    {import.meta.env.VITE_AMBIENT_PAPER !== 'false' && <AmbientPaper />}
    <App />
  </StrictMode>,
);
