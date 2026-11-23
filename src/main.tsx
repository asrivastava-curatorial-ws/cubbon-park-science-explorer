import { render } from 'preact';
import { effect } from '@preact/signals';
import '@fontsource-variable/anek-latin/wdth.css';
import '@fontsource/source-serif-4/latin-400-italic.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/screens.css';
import { App } from './app';
import { route } from './lib/router';
import { startStoreEffects } from './lib/store';
import { initPlatform } from './lib/platform';
import { loadJournal } from './lib/journal';
import { loadEventCount, logEvent } from './lib/research';
import { wingSweep } from './sims/color';

startStoreEffects();
initPlatform();
void loadJournal();
void loadEventCount();

// The iridescent ring on finished stamps: colours come from the thin-film model, not a palette.
document.documentElement.style.setProperty('--wing-sweep', wingSweep());

// Usage log for the evaluation toolkit. These calls do nothing unless the visitor has joined the study.
let sessionStart = Date.now();
logEvent('session_start');
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    logEvent('session_end', { seconds: Math.round((Date.now() - sessionStart) / 1000) });
  } else {
    sessionStart = Date.now();
    logEvent('session_start');
  }
});
effect(() => {
  logEvent('view', { path: route.value.path });
});

render(<App />, document.getElementById('app')!);
