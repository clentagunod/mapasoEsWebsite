import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { config } from './config/config';
import { asset } from './lib/asset';
import { router } from './routes/router';
import '@fontsource-variable/public-sans';
import '@fontsource-variable/source-serif-4';
import './styles/global.css';

// Apply the school's colors and browser-tab icon from config.js.
const root = document.documentElement.style;
root.setProperty('--primary', config.theme.primary);
root.setProperty('--primary-dark', config.theme.primaryDark);
root.setProperty('--accent', config.theme.accent);

const icon = document.createElement('link');
icon.rel = 'icon';
icon.href = asset(config.school.logo.src);
document.head.append(icon);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
