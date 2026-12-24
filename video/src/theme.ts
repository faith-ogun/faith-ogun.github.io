// Shared brand tokens for the explainer videos, matched to the redesigned site
// (24 Dec 2026): white ground, ink text, royal blue, red, teal, DM Sans and DM Mono.
// The names are the earlier dark theme's, so the compositions did not have to change:
// what was the dark ground is now white, and what was white-on-dark is now ink.
import { loadFont as loadSans } from '@remotion/google-fonts/DMSans';
import { loadFont as loadMono } from '@remotion/google-fonts/DMMono';

const sans = loadSans('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin', 'latin-ext'] });
const mono = loadMono('normal', { weights: ['400', '500'], subsets: ['latin', 'latin-ext'] });

export const C = {
  navy: '#FFFFFF', // the ground, and text set on a filled shape
  navy2: '#F1F4FF',
  paper: '#0B101B', // running text
  white: '#0B101B', // titles and emphasised shapes
  ink: '#FFFFFF',
  indigo: '#133DE2',
  indigoDeep: '#0C2BA6',
  coral: '#CC2929',
  teal: '#00748A',
  muted: '#49506A',
  line: 'rgba(11,16,27,0.16)',
};

export const FONT_DISPLAY = `${sans.fontFamily}, system-ui, sans-serif`;
export const FONT_SANS = `${sans.fontFamily}, system-ui, sans-serif`;
export const FONT_MONO = `${mono.fontFamily}, ui-monospace, Menlo, monospace`;

export const VIDEO = { width: 1280, height: 720, fps: 30 };
