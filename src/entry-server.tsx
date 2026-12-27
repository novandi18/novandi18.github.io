import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './app/App';

/** Used by scripts/prerender.mjs at build time only. */
export const render = (): string =>
  renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  );
