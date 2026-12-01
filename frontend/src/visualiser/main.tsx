import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { disableLocalPreferences } from '../store/useLocalPref';
import Visualiser from './Visualiser';

disableLocalPreferences();

createRoot(document.getElementById('root')!).render(
  <StrictMode><Visualiser /></StrictMode>,
);
