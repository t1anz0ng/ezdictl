import type { ThemeName } from '../core/types';

export interface ThemePalette {
  name: ThemeName;
  accent: string;
  accentSoft: string;
  text: string;
  muted: string;
  dim: string;
  border: string;
  borderFocus: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  badgeText: string;
  posColors: Record<string, string>;
}

const CATPPUCCIN: ThemePalette = {
  name: 'catppuccin',
  accent: '#CBA6F7',
  accentSoft: '#89B4FA',
  text: '#CDD6F4',
  muted: '#A6ADC8',
  dim: '#6C7086',
  border: '#45475A',
  borderFocus: '#B4BEFE',
  success: '#A6E3A1',
  warning: '#F9E2AF',
  danger: '#F38BA8',
  info: '#94E2D5',
  badgeText: '#1E1E2E',
  posColors: {
    'n.': '#89B4FA',
    'v.': '#A6E3A1',
    'adj.': '#F9E2AF',
    'adv.': '#FAB387',
    slang: '#F5C2E7',
    idiom: '#CBA6F7',
    phrase: '#94E2D5',
  },
};

const TOKYO: ThemePalette = {
  name: 'tokyo',
  accent: '#7AA2F7',
  accentSoft: '#BB9AF7',
  text: '#C0CAF5',
  muted: '#9AA5CE',
  dim: '#565F89',
  border: '#3B4261',
  borderFocus: '#7DCFFF',
  success: '#9ECE6A',
  warning: '#E0AF68',
  danger: '#F7768E',
  info: '#7DCFFF',
  badgeText: '#1A1B26',
  posColors: {
    'n.': '#7AA2F7',
    'v.': '#9ECE6A',
    'adj.': '#E0AF68',
    'adv.': '#FF9E64',
    slang: '#BB9AF7',
    idiom: '#7DCFFF',
    phrase: '#2AC3DE',
  },
};

const GITHUB: ThemePalette = {
  name: 'github',
  accent: '#58A6FF',
  accentSoft: '#A371F7',
  text: '#E6EDF3',
  muted: '#8B949E',
  dim: '#6E7681',
  border: '#30363D',
  borderFocus: '#58A6FF',
  success: '#3FB950',
  warning: '#D29922',
  danger: '#F85149',
  info: '#79C0FF',
  badgeText: '#0D1117',
  posColors: {
    'n.': '#58A6FF',
    'v.': '#3FB950',
    'adj.': '#D29922',
    'adv.': '#FFA657',
    slang: '#F778BA',
    idiom: '#A371F7',
    phrase: '#79C0FF',
  },
};

const MONO: ThemePalette = {
  name: 'mono',
  accent: 'white',
  accentSoft: 'white',
  text: 'white',
  muted: 'gray',
  dim: 'gray',
  border: 'gray',
  borderFocus: 'white',
  success: 'green',
  warning: 'yellow',
  danger: 'red',
  info: 'cyan',
  badgeText: 'black',
  posColors: {},
};

export function getTheme(name: ThemeName = 'catppuccin'): ThemePalette {
  switch (name) {
    case 'tokyo':
      return TOKYO;
    case 'github':
      return GITHUB;
    case 'mono':
      return MONO;
    default:
      return CATPPUCCIN;
  }
}

export function hexToAnsiFg(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return '';
  return `\x1b[38;2;${parseInt(m[1]!, 16)};${parseInt(m[2]!, 16)};${parseInt(m[3]!, 16)}m`;
}

export function hexToAnsiBg(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return '';
  return `\x1b[48;2;${parseInt(m[1]!, 16)};${parseInt(m[2]!, 16)};${parseInt(m[3]!, 16)}m`;
}
