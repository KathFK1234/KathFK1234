// Opens the built site in Chrome at five widths and in five themes, and fails on a console error,
// a Content-Security-Policy violation, a failed asset, sideways scrolling, text cut off inside the terminal
// or an accessibility problem; then the keyboard: Tab completion and how the Tab menu is announced, history,
// Shift+Tab out of the prompt to a nav button with the site's own focus ring, and Enter on a command;
// that Enter confirming a word in an input method (Japanese, Chinese, Korean) does not run the line,
// then that an answer that cannot be drawn leaves the terminal working and that history -c reaches every open tab,
// that no line of output is over 100 characters wide,
// that lists lose nothing on a phone, even with the text twice as large,
// then that a line sounding like crisis shows helplines and is not saved, as does one about being hurt or threatened
// (the GBV and Child lines), that in high-contrast mode the caret, the word grep found, the completion Tab has
// picked and the focus on a command name still show, and that nothing still moves after five seconds. The mood service is answered from fixed data, so no network is needed.
// Usage: npm run build && npx vite preview --port 4791 & node e2e/check.mjs http://localhost:4791/
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import puppeteer from 'puppeteer-core';

const url = process.argv[2];
if (!url) throw new Error('Usage: node e2e/check.mjs <url>');
const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const commands = ['help', 'about', 'experience', 'education', 'volunteer', 'writing', 'opensource', 'cat open-source/kanvas-site.md', 'resume', 'whois', 'ls -l', 'tree projects', 'projects', 'skills', 'stack', 'updates', 'cat README.md', 'cat projects/kazi-hakika/README.md', 'cat projects/healing-hive/README.md', 'cat projects/moodforecast-ai/README.md', 'cat projects/murengeti-lab/README.md', 'grep psychology', 'man mood', 'history', 'cat privacy.txt', 'nosuchcommand', 'mood nairobi', 'mood nairobi vs tokyo', 'mood week nairobi'];

// MoodForecast AI stands in here with fixed answers, so the check needs no network and tests what the page does with them.
const place = (location, score, temp) => ({
  location,
  weather: { temp_c: temp, feels_like_c: temp, condition: 'Light Rain Showers', humidity: 70, wind_kph: 13.8, is_day: true },
  mood_score: score,
  mood_label: 'Steady',
  baseline_score: 65,
  factors: [{ label: 'Comfortable temperature', delta: 10 }],
  energy_level: 'Medium',
  risk_level: 'Moderate',
  recommendations: ['Take a stretch break every hour.'],
});
const MOOD = {
  '/openapi.json': {
    paths: {
      '/api/wellbeing/{location}': { get: { summary: 'How the weather feels in a place' } },
      '/api/forecast/{location}': { get: { summary: 'The week ahead' } },
    },
  },
  '/api/wellbeing/nairobi': place('Nairobi, KE', 70, 20.5),
  '/api/wellbeing/tokyo': place('Tokyo, JP', 42, 15.1),
  '/api/forecast/nairobi': {
    location: 'Nairobi, KE',
    daily: Array.from({ length: 7 }, (_, day) => ({
      date: `2026-11-0${day + 2}`, condition: 'Heavy Drizzle', temp_max_c: 26, temp_min_c: 16,
      precipitation_chance: 92, sunrise: '06:11', sunset: '18:21', mood_score: 62, mood_label: 'Steady',
    })),
  },
};

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox'],
  // A busy CI runner can take more than puppeteer's default 30 seconds to start Chrome.
  timeout: 120_000,
});
const page = await browser.newPage();
// New output fades in; measured mid-fade, its contrast would read as too low.
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
const problems = [];
page.on('console', message => {
  if (message.type() === 'error' || /Content.Security.Policy/i.test(message.text())) problems.push(`console: ${message.text().slice(0, 200)}`);
});
page.on('pageerror', error => problems.push(`page error: ${error.message}`));
await page.setRequestInterception(true);
page.on('request', request => {
  const { origin, pathname } = new URL(request.url());
  if (origin !== 'https://moodforecastai-production.up.railway.app') return request.continue();
  const body = MOOD[decodeURIComponent(pathname)];
  request.respond({
    status: body ? 200 : 404,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body ?? { detail: 'Not Found' }),
  });
});
page.on('response', response => {
  if (response.status() >= 400 && response.url().startsWith(url)) problems.push(`HTTP ${response.status()} ${response.url()}`);
});

const run = async command => {
  await page.focus('input');
  await page.keyboard.type(command);
  await page.keyboard.press('Enter');
  // A mood answer arrives a moment later; the prompt is back once it has been printed
  if (command.startsWith('mood ')) await page.waitForFunction(() => !/(contacting|asking) MoodForecast AI[^\n]*\.\.\.$/.test(document.querySelector('[role=log]').lastElementChild?.textContent ?? ''), { timeout: 5000 }).catch(() => {});
};
const look = async label => {
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (sideways > 0) problems.push(`${label}: ${sideways}px of sideways scrolling`);
  // The terminal hides what is wider than it, so anything past its edge is lost rather than scrollable
  const cut = await page.evaluate(() => {
    const terminal = document.querySelector('.terminal');
    return terminal.scrollWidth - terminal.clientWidth;
  });
  // Lines of output stay readable on a wide screen: 100 characters at most
  const widest = await page.evaluate(() => {
    const ruler = document.createElement('span');
    ruler.style.cssText = 'position:absolute;width:100ch';
    document.querySelector('.terminal').append(ruler);
    const limit = ruler.getBoundingClientRect().width;
    ruler.remove();
    return Math.max(...[...document.querySelectorAll('.output')].map(node => node.getBoundingClientRect().width)) - limit;
  });
  if (widest > 1) problems.push(`${label}: output is ${Math.round(widest)}px wider than 100 characters`);
  if (cut > 0) problems.push(`${label}: ${cut}px cut off at the terminal's right edge`);
  // A half-typed command, so the grey suggestion after it is measured too; Ctrl+U clears it again
  await page.focus('input');
  await page.keyboard.type('he');
  // axe cannot measure text over a gradient and only marks it for review, so the background glow is swapped
  // for one solid colour: the glow at its brightest over --bg, the hardest place for the text to be read.
  await page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const bg = style.getPropertyValue('--bg').trim().match(/[0-9a-f]{2}/gi).map(part => parseInt(part, 16));
    const [r, g, b, alpha] = style.getPropertyValue('--glow').match(/[\d.]+/g).map(Number);
    const brightest = [r, g, b].map((channel, index) => Math.round(channel * alpha + bg[index] * (1 - alpha)));
    document.body.style.backgroundImage = 'none';
    document.body.style.backgroundColor = `rgb(${brightest.join(', ')})`;
  });
  await page.evaluate(axeSource);
  const result = await page.evaluate(async () => {
    const { violations, incomplete } = await window.axe.run(document);
    return {
      found: violations.map(violation => `${violation.id} ${violation.nodes[0].target}`),
      // Text it still could not measure because of what is behind it (block-character bars are not text)
      unmeasured: incomplete
        .filter(check => check.id === 'color-contrast')
        .flatMap(check => check.nodes)
        .filter(node => ['bgGradient', 'bgImage'].includes(node.any[0]?.data?.messageKey)).length,
    };
  });
  await page.evaluate(() => document.body.removeAttribute('style'));
  if (result.found.length) problems.push(`${label}: ${result.found.join(', ')}`);
  if (result.unmeasured) problems.push(`${label}: axe could not measure the contrast of ${result.unmeasured} elements`);
  await page.keyboard.down('Control');
  await page.keyboard.press('u');
  await page.keyboard.up('Control');
};

for (const width of [320, 390, 768, 1280, 1920]) {
  await page.setViewport({ width, height: 800 });
  await page.goto(url, { waitUntil: 'networkidle2' });
  if (!(await page.$('meta[http-equiv="Content-Security-Policy"]'))) problems.push(`${width}: no Content-Security-Policy`);
  for (const command of commands) await run(command);
  await look(`width ${width}`);
}
await page.setViewport({ width: 390, height: 844 });
for (const theme of ['teal', 'amber', 'matrix', 'violet', 'paper']) {
  await run(`theme ${theme}`);
  await run('cat README.md');
  await look(`theme ${theme}`);
}
// The keyboard: Tab completes, the arrows walk history, Shift+Tab leaves the prompt, Enter runs a focused command
await page.goto(url, { waitUntil: 'networkidle2' });
await page.focus('input');
const input = () => page.$eval('input', element => element.value);
await page.keyboard.type('pro');
await page.keyboard.press('Tab');
if ((await input()) !== 'projects ') problems.push(`keyboard: Tab turned "pro" into "${await input()}"`);
await page.keyboard.press('Enter');
// A Tab with several choices opens the menu, and screen readers are told what it offers
await page.keyboard.type('c');
await page.keyboard.press('Tab');
const said = () => page.evaluate(() => document.querySelector('[role="status"]')?.textContent ?? '(no status region)');
if (!/^\d+ completions: /.test(await said())) problems.push(`keyboard: the Tab menu was announced as "${await said()}"`);
await page.keyboard.press('Tab');
if (!/, 1 of \d+$/.test(await said())) problems.push(`keyboard: a second Tab was announced as "${await said()}"`);
await page.keyboard.down('Control');
await page.keyboard.press('u');
await page.keyboard.up('Control');
await page.keyboard.press('ArrowUp');
if ((await input()) !== 'projects') problems.push(`keyboard: ArrowUp gave "${await input()}"`);
await page.keyboard.down('Shift');
await page.keyboard.press('Tab');
await page.keyboard.up('Shift');
const left = await page.evaluate(() => document.activeElement?.tagName);
if (left !== 'BUTTON') problems.push(`keyboard: Shift+Tab left focus on ${left}, not a command or nav button`);
// Back to a nav button: its focus ring is the site's own, 2px and solid, not the browser's
await page.keyboard.down('Shift');
for (let step = 0; step < 80 && !(await page.evaluate(() => document.activeElement?.matches('.navlinks button'))); step++) {
  await page.keyboard.press('Tab');
}
await page.keyboard.up('Shift');
const ring = await page.evaluate(() => {
  const style = getComputedStyle(document.activeElement);
  return document.activeElement.matches('.navlinks button') && style.outlineStyle === 'solid' && parseFloat(style.outlineWidth) >= 2;
});
if (!ring) problems.push('keyboard: a focused nav button shows no clear focus ring of its own');
const before = await page.$$eval('.prompt-line .typed', lines => lines.length);
await page.keyboard.press('Enter');
await new Promise(resolve => setTimeout(resolve, 200));
if ((await page.$$eval('.prompt-line .typed', lines => lines.length)) <= before) problems.push('keyboard: Enter on a focused command did not run it');
await page.keyboard.type('x');
if ((await page.evaluate(() => document.activeElement?.tagName)) !== 'INPUT') problems.push('keyboard: typing after a button did not return to the prompt');

// A line that sounds like crisis gets helplines, reaches no service and is not saved in the history
await page.focus('input');
await page.keyboard.type('mood i want to die');
await page.keyboard.press('Enter');
await new Promise(resolve => setTimeout(resolve, 300));
const crisis = await page.evaluate(() => ({
  helplines: document.body.innerText.includes('Kenya Red Cross'),
  saved: (localStorage.getItem('katheu:history') ?? '').includes('want to die'),
}));
if (!crisis.helplines) problems.push('crisis: "mood i want to die" did not show the helplines');
if (crisis.saved) problems.push('crisis: "mood i want to die" was saved in the history');

// An answer from the mood service that cannot be drawn says so and leaves the terminal working. In a page of its
// own, because React reports it on the console, which the main page counts as a problem.
const odd = await browser.newPage();
await odd.setRequestInterception(true);
odd.on('request', request => {
  const { origin, pathname } = new URL(request.url());
  if (origin !== 'https://moodforecastai-production.up.railway.app') return request.continue();
  const known = pathname === '/openapi.json' ? MOOD[pathname] : { ...place('Odd, XX', 70, 20), energy_level: { not: 'text' } };
  request.respond({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(known) });
});
await odd.goto(url, { waitUntil: 'networkidle2' });
for (const command of ['mood odd', 'pwd']) {
  await odd.focus('input').catch(() => problems.push(`an answer that cannot be drawn took the page down before "${command}"`));
  await odd.keyboard.type(command);
  await odd.keyboard.press('Enter');
  await new Promise(resolve => setTimeout(resolve, 600));
}
const after = await odd.evaluate(() => document.body.innerText);
if (!after.includes('a form the terminal cannot show') || !after.includes('/home/katheu')) problems.push('an answer that cannot be drawn was not contained');
await odd.close();

// Clearing the history in one tab clears it in every open tab, as the privacy note says
const other = await browser.newPage();
await other.goto(url, { waitUntil: 'networkidle2' });
await other.focus('input');
await other.keyboard.type('history -c');
await other.keyboard.press('Enter');
await new Promise(resolve => setTimeout(resolve, 300));
await other.close();
await page.bringToFront();
await run('pwd');
const kept = await page.evaluate(() => localStorage.getItem('katheu:history'));
if (kept !== '["pwd"]') problems.push(`history: cleared in another tab, this one still saved ${kept?.slice(0, 80)}`);

// An input method composing a word (Japanese, Chinese, Korean) uses Enter to confirm it, which must not run the line
await page.focus('input');
const lines = () => page.evaluate(() => document.querySelectorAll('[role="log"] .prompt-line').length);
const linesBefore = await lines();
const ime = await page.createCDPSession();
await ime.send('Input.imeSetComposition', { text: '東京', selectionStart: 2, selectionEnd: 2 });
await page.keyboard.press('Enter');
const composing = await page.evaluate(() => document.querySelector('input').value);
if ((await lines()) !== linesBefore || composing !== '東京') problems.push('keyboard: Enter while a word was being composed ran the line');
await ime.send('Input.insertText', { text: '東京' });
await page.keyboard.press('Enter');
await new Promise(resolve => setTimeout(resolve, 300));
if ((await lines()) !== linesBefore + 1) problems.push('keyboard: Enter did not run the line once the composed word was confirmed');
await ime.detach();

// Lists with the longest names keep every character on a phone, at the text's own size and at twice it (WCAG 1.4.4)
for (const command of ['ls notes/build-journal', 'ls -l notes/build-journal', 'ls -l projects', 'help', 'opensource', 'updates', 'stack', 'mood nairobi vs tokyo']) {
  await run('clear');
  await run(command);
  for (const width of [320, 390]) {
    await page.setViewport({ width, height: 844 });
    for (const scale of [1, 2]) {
      const lost = await page.evaluate(scale => {
        const { style } = document.documentElement;
        style.removeProperty('--size');
        style.setProperty('--size', `${parseFloat(getComputedStyle(document.body).fontSize) * scale}px`);
        const terminal = document.querySelector('.terminal');
        const over = terminal.scrollWidth - terminal.clientWidth;
        style.removeProperty('--size');
        return over;
      }, scale);
      if (lost > 0) problems.push(`${command}: ${lost}px cut off at ${width}px wide, text at ${scale * 100}%`);
    }
  }
}
await page.setViewport({ width: 390, height: 844 });

// Someone hurt or threatened by another person gets the violence lines, and the line is not saved either
await page.focus('input');
await page.keyboard.type('mood my husband beats me');
await page.keyboard.press('Enter');
await new Promise(resolve => setTimeout(resolve, 300));
const danger = await page.evaluate(() => ({
  helplines: document.body.innerText.includes('GBV helpline') && document.body.innerText.includes('Child helpline'),
  saved: (localStorage.getItem('katheu:history') ?? '').includes('beats me'),
}));
if (!danger.helplines) problems.push('danger: "mood my husband beats me" did not show the GBV and Child helplines');
if (danger.saved) problems.push('danger: "mood my husband beats me" was saved in the history');

// High-contrast mode (forced colours) repaints backgrounds, so the caret and the focus on a command name must not rely on one
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'forced-colors', value: 'active' }]);
await page.goto(`${url}?cmd=help`, { waitUntil: 'networkidle2' });
await page.focus('input');
const forced = await page.evaluate(() => {
  const background = getComputedStyle(document.body).backgroundColor;
  const caret = getComputedStyle(document.querySelector('.cursor')).backgroundColor;
  const command = document.querySelector('[role="log"] .cmd');
  command.focus({ focusVisible: true });
  const ring = getComputedStyle(command);
  return {
    caret: caret !== background && !/^rgba\(.*, 0\)$/.test(caret),
    colours: `${caret} on ${background}`,
    ring: ring.outlineStyle !== 'none' && parseFloat(ring.outlineWidth) >= 2,
  };
});
if (!forced.caret) problems.push(`high contrast: the caret is the colour of the page (${forced.colours})`);
if (!forced.ring) problems.push('high contrast: a focused command name shows no focus ring');

await page.goto(`${url}?cmd=${encodeURIComponent('grep friction')}`, { waitUntil: 'networkidle2' });
await page.focus('input');
await page.keyboard.type('c');
await page.keyboard.press('Tab');
await page.keyboard.press('Tab');
const marked = await page.evaluate(() => {
  const paint = selector => getComputedStyle(document.querySelector(selector)).backgroundColor;
  return { match: paint('.match') !== paint('body'), picked: paint('.tab-menu .active') !== paint('.tab-menu button:not(.active)') };
});
if (!marked.match) problems.push('high contrast: the word grep found looks like the text around it');
if (!marked.picked) problems.push('high contrast: the completion Tab has picked looks like the others');

// Nothing blinks or pulses for more than five seconds on its own (WCAG 2.2.2)
await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
await page.goto(url, { waitUntil: 'networkidle2' });
await new Promise(resolve => setTimeout(resolve, 5500));
const moving = await page.evaluate(() => document.getAnimations().filter(animation => animation.playState === 'running').map(animation => animation.animationName));
if (moving.length) problems.push(`still moving after five seconds: ${moving.join(', ')}`);

await browser.close();

for (const problem of problems) console.error(problem);
console.log(`${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
