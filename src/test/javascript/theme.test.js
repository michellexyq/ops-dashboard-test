const fs = require('fs');
const path = require('path');
const { loadApp, requireApp, readIndexHtml, APP_PATH } = require('./setup/loadApp');

const CSS_PATH = path.join(path.dirname(APP_PATH), 'style.css');
const theme = () => document.documentElement.getAttribute('data-theme');
const toggle = () => document.getElementById('theme-toggle');

afterEach(() => {
  delete window.matchMedia;
});

describe('TODO-231 AC-1: toggle button in the header', () => {
  test('the toggle sits inside the header', async () => {
    await loadApp();
    expect(document.querySelector('#app-header #theme-toggle')).not.toBeNull();
  });

  test('clicking switches theme both ways and the label names the theme you will get', async () => {
    await loadApp();
    expect(theme()).toBe('dark');
    expect(toggle().textContent).toBe('Light theme');

    toggle().click();
    expect(theme()).toBe('light');
    expect(toggle().textContent).toBe('Dark theme');
    expect(toggle().getAttribute('aria-label')).toBe('Switch to dark theme');

    toggle().click();
    expect(theme()).toBe('dark');
    expect(toggle().textContent).toBe('Light theme');
  });
});

describe('TODO-231 AC-2: data-theme and CSS variables, no colours in JavaScript', () => {
  test('app.js contains no colour values', () => {
    const js = fs.readFileSync(APP_PATH, 'utf8');
    expect(js).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(js).not.toMatch(/rgba?\(|hsla?\(/);
  });

  test('style.css only uses colours inside the theme variable blocks', () => {
    const css = fs.readFileSync(CSS_PATH, 'utf8');
    expect(css).toMatch(/\[data-theme="light"\]\s*\{/);
    expect(css).toMatch(/\[data-theme="dark"\]\s*\{/);
    const outsideVariables = css.replace(/(:root,\s*)?\[data-theme="(light|dark)"\]\s*\{[^}]*\}/g, '');
    expect(outsideVariables).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  test('light and dark define the same variables, including the chart colours', () => {
    const css = fs.readFileSync(CSS_PATH, 'utf8');
    const vars = (name) => {
      const block = css.match(new RegExp('\\[data-theme="' + name + '"\\]\\s*\\{([^}]*)\\}'))[1];
      return (block.match(/--[\w-]+/g) || []).sort();
    };
    expect(vars('dark')).toEqual(vars('light'));
    for (const chartVar of ['--bar', '--warn', '--bar-label', '--bar-value']) {
      expect(vars('dark')).toContain(chartVar);
    }
  });

  test('both charts are drawn with classes that the theme colours, not inline colours', async () => {
    await loadApp();
    for (const id of ['chart-on-time', 'chart-tickets']) {
      const svg = document.getElementById(id);
      expect(svg.querySelectorAll('.bar').length).toBeGreaterThan(0);
      expect(svg.querySelectorAll('.bar-label').length).toBeGreaterThan(0);
      expect(svg.querySelectorAll('.bar-value').length).toBeGreaterThan(0);
      expect(svg.querySelectorAll('[fill], [style]').length).toBe(0);
    }
  });
});

describe('TODO-231 AC-3: the choice is saved and restored', () => {
  test('clicking saves the theme in localStorage', async () => {
    const { module } = await loadApp();
    toggle().click();
    expect(window.localStorage.getItem(module.THEME_KEY)).toBe('light');
  });

  test('a saved light theme is restored on load', async () => {
    window.localStorage.setItem('ops-theme', 'light');
    await loadApp({ keepStorage: true });
    expect(theme()).toBe('light');
    expect(toggle().textContent).toBe('Dark theme');
  });

  test('a junk saved value falls back to dark', async () => {
    window.localStorage.setItem('ops-theme', 'purple');
    await loadApp({ keepStorage: true });
    expect(theme()).toBe('dark');
  });

  test('readTheme survives storage that throws', () => {
    const { readTheme } = requireApp();
    const broken = { getItem: () => { throw new Error('blocked'); } };
    expect(readTheme(broken)).toBe('dark');
    expect(readTheme(null)).toBe('dark');
  });
});

describe('TODO-231 AC-4: dark by default, OS setting ignored', () => {
  test('with nothing saved and the OS preferring light, the page starts dark', async () => {
    window.matchMedia = jest.fn((query) => ({
      matches: /prefers-color-scheme:\s*light/.test(query),
      media: query,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {}
    }));

    await loadApp();

    expect(theme()).toBe('dark');
    expect(toggle().textContent).toBe('Light theme');
    expect(window.matchMedia).not.toHaveBeenCalled();
  });

  test('index.html starts dark before any script runs', () => {
    expect(readIndexHtml()).toMatch(/<html[^>]*data-theme="dark"/);
  });

  test('neither the CSS nor the JavaScript reads the OS colour-scheme setting', () => {
    expect(fs.readFileSync(CSS_PATH, 'utf8')).not.toMatch(/prefers-color-scheme/);
    expect(fs.readFileSync(APP_PATH, 'utf8')).not.toMatch(/prefers-color-scheme|matchMedia/);
  });
});
