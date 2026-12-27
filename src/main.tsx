import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './app/App';
import './app/stage.css';
import './styles/index.css';

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <App />
  </StrictMode>
);

// Production HTML is prerendered from the same components, so identity and links exist before JS.
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
