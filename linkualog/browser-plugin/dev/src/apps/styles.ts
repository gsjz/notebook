import videoCss from '../components/VideoPanel.css?raw';
import appCss from './App.css?raw';
import settingsCss from '../components/Settings.css?raw';

const STYLE_ID = 'linkual-app-style';

type StyleTarget = Document | ShadowRoot;

function getExistingStyle(target: StyleTarget) {
  return target.getElementById(STYLE_ID);
}

function appendStyle(target: StyleTarget, style: HTMLStyleElement) {
  if (target === document) {
    document.head.append(style);
  } else {
    target.append(style);
  }
}

function injectStyles(target: StyleTarget) {
  if (getExistingStyle(target)) return;

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `${settingsCss}\n${appCss}`;
  if (target !== document) style.textContent += videoCss;
  appendStyle(target, style);
}

export function injectLinkualAppStyles(target: ShadowRoot) {
  injectStyles(target);
}

export function injectLinkualPageStyles() {
  injectStyles(document);
}
