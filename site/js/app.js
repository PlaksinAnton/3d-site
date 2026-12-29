import { loadCase, loadMachine, loadShaders, loadTable } from './model-loader.js';
import './mechanism.js';
import { EASING, FULL_QUALITY, SAME_IN_MOVEMENT, fullQuality, pickQuality, watchQuality } from './quality.js';

const PAGES = ['machine', 'how-its-built', 'how-it-encrypts', 'history', 'sources'];
const $ = (selector) => document.querySelector(selector);
const stage = $('#stage');
const sidebar = $('#sidebar');
const menuButton = $('#menu-button');
const narrow = matchMedia('(max-width: 899px)');
let viewer = null;
let introPlayed = false;
let machineReady = null; // promise of the model standing on the table
let fullReady = null; // promise of the full version in its place
let shownBytes = 0; // share of the model that has arrived, 0..1

// Menu
function setMenu(open) {
  document.body.classList.toggle('menu-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  sidebar.inert = narrow.matches && !open;
}
menuButton.addEventListener('click', () => setMenu(!document.body.classList.contains('menu-open')));
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !document.body.classList.contains('menu-open')) return;
  setMenu(false);
  menuButton.focus();
});
narrow.addEventListener('change', () => setMenu(false));

// Pages. One document, so the 3D canvas survives moving between them.
// An address may name a place on the page as well: #how-its-built/rotors.
function currentPage() {
  const [name] = location.hash.slice(1).split('/');
  return PAGES.includes(name) ? name : 'machine';
}

function showPage(moveFocus = true) {
  const page = currentPage();
  document.body.dataset.page = page;
  for (const section of document.querySelectorAll('[data-view]')) section.hidden = section.dataset.view !== page;
  for (const link of sidebar.querySelectorAll('a')) {
    if (link.hash === `#${page}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const heading = document.querySelector(`[data-view="${page}"] h1`);
  document.title = page === 'machine' ? 'Enigma' : `${heading.textContent} · Enigma`;
  setMenu(false);
  const place = document.getElementById(location.hash.slice(1));
  if (place) place.scrollIntoView();
  else window.scrollTo(0, 0);
  if (moveFocus && page !== 'machine') (place?.querySelector('h2') ?? heading).focus({ preventScroll: true });
  viewer?.setActive(page === 'machine');
  if (page === 'machine') start3D().then(startIntro);
}

function startIntro() {
  if (!viewer || introPlayed || currentPage() !== 'machine') return;
  introPlayed = true;
  viewer.playIntro({ loaded: machineReady });
  if (skipped) viewer.skipIntro(); // pressed before the 3D code was here
}

// 3D. Starts at once on the machine page. On a text page it waits until the page is done and the
// browser is idle, and with data saving on until the machine page is opened.
let started = null;
const start3D = () => (started ??= set3DUp().catch(giveUp3D));

function giveUp3D(error) {
  console.error(error);
  viewer?.setActive(false);
  document.body.classList.add('no-3d');
}

async function set3DUp() {
  if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL 2 is not available');
  const quality = FULL_QUALITY ? fullQuality() : pickQuality();
  let watch = null;

  // The files start downloading before the 3D code is here.
  let giveRenderer;
  const renderer = new Promise((resolve) => { giveRenderer = resolve; });
  // The computer version is large. A light one that looks the same from afar opens the case.
  const inTwoSteps = quality.tier === 'desktop';
  const machineFile = loadMachine({ name: inTwoSteps ? 'first' : quality.tier, renderer, onProgress: showProgress });
  const tableFiles = loadTable(quality);
  const caseFile = loadCase();
  const shaderFile = inTwoSteps ? loadShaders(renderer) : null;
  shaderFile?.catch(() => {});
  tableFiles.catch(() => {});
  caseFile.catch(() => {});
  machineFile.catch(() => {}); // handled below, once the viewer exists

  const { createViewer } = await import('./viewer.js');
  let introOver;
  const afterIntro = new Promise((resolve) => { introOver = resolve; });
  const caseButton = $('#case-button');
  viewer = createViewer(stage, $('#points'), {
    onIntro(playing) {
      watch?.pause(playing);
      if (playing && !skipped) skipButton.textContent = 'Skip intro';
      if (!playing) introOver();
      if (!playing && document.activeElement === skipButton) stage.focus();
    },
    onChange({ caseOpen }) {
      caseButton.textContent = caseOpen ? 'Close case' : 'Open case';
      caseButton.dataset.open = caseOpen;
    },
    onLamp(key, lamp) { $('#lamp-note').textContent = `${key} lights ${lamp}`; },
  });
  window.enigma = viewer; // for the console and browser tests
  viewer.setQuality(quality);
  giveRenderer(viewer.renderer);
  if (quality.saving !== false && !SAME_IN_MOVEMENT) {
    viewer.setQuality({ easing: EASING });
    watch = watchQuality(viewer);
    watch.pause(true); // until the first intro is over
  }

  tableFiles.then((images) => viewer.setTable(images)).catch((error) => console.warn('No table texture:', error));
  caseFile.then((root) => viewer.setCase(root)).then(() => performance.mark('case-ready')).catch((error) => console.warn('No case model:', error));
  shaderFile?.then((root) => viewer.setShaders(root)).catch((error) => console.warn('Shaders not prepared:', error));
  machineReady = machineFile.then((root) => viewer.setMachine(root, { light: inTwoSteps })).then(() => {
    shownBytes = 1;
    performance.mark('model-ready');
    if (quality.saving === false) return;
    const cost = viewer.tryNearest(); // the case is still closed and nothing moves
    watch?.begin(cost);
  });
  machineReady.catch(giveUp3D);
  // The full version follows and is unpacked only after the intro, so that the case opens smoothly.
  fullReady = machineReady.then(async () => {
    if (inTwoSteps) await viewer.setMachine(await loadMachine({ name: quality.tier, renderer, ready: afterIntro }));
    watch?.settle();
    performance.mark('model-full');
  }).catch((error) => console.warn('No full model:', error));

  caseButton.addEventListener('click', () => viewer.setCaseOpen(caseButton.dataset.open !== 'true'));
  $('#turn-left').addEventListener('click', () => viewer.turn(-Math.PI / 4));
  $('#turn-right').addEventListener('click', () => viewer.turn(Math.PI / 4));
  $('#reset-button').addEventListener('click', () => viewer.resetView());
  setUpMeasuring(watch);
  viewer.setActive(currentPage() === 'machine');
}

// Ends the intro at once and waits for the model if it is still on its way.
async function skipToMachine() {
  location.hash = '#machine';
  setMenu(false);
  await start3D();
  if (!viewer) return false;
  introPlayed = true;
  viewer.playIntro({ loaded: machineReady });
  viewer.skipIntro();
  showSkipped();
  try {
    await machineReady;
  } catch {
    return false;
  }
  viewer.finishIntro();
  return true;
}

// Intro button. Before the model is here there is nothing to skip to, so it shows the progress.
const skipButton = $('#skip-button');
let skipped = false;
function showSkipped() {
  skipped = true;
  showProgress();
}
function showProgress({ loaded, total } = {}) {
  if (total) shownBytes = loaded / total;
  if (skipped && shownBytes < 1) skipButton.textContent = shownBytes ? `Loading ${Math.floor(shownBytes * 100)}%` : 'Loading…';
}
skipButton.addEventListener('click', () => {
  viewer?.skipIntro();
  showSkipped();
});

$('#replay-button').addEventListener('click', async () => {
  location.hash = '#machine';
  setMenu(false);
  await start3D();
  introPlayed = true;
  skipped = false;
  viewer?.playIntro({ loaded: machineReady });
});
for (const button of document.querySelectorAll('[data-show]')) {
  button.addEventListener('click', async () => {
    if (!await skipToMachine()) return;
    const { show } = button.dataset;
    if (/^(rotors|cover|shield)$/.test(show)) await fullReady; // the light version has nothing under the inner cover
    if (show === 'rotors') viewer.lookAtRotors();
    else viewer.showPart(show);
  });
}

window.addEventListener('hashchange', () => showPage());
showPage(false);
if (currentPage() !== 'machine' && !navigator.connection?.saveData) {
  const idle = window.requestIdleCallback ?? ((run) => setTimeout(run, 1000));
  if (document.readyState === 'complete') idle(start3D);
  else window.addEventListener('load', () => idle(start3D), { once: true });
}

function setUpMeasuring(watch) {
  const dialog = $('#measure');
  const run = $('#measure-run');
  const list = $('#measure-results');
  $('#measure-button').addEventListener('click', () => {
    location.hash = '#machine';
    setMenu(false);
    dialog.hidden = false;
    run.focus();
  });
  $('#measure-close').addEventListener('click', () => { dialog.hidden = true; });
  run.addEventListener('click', async () => {
    run.disabled = true;
    run.textContent = 'Measuring…';
    if (!await skipToMachine()) return;
    await fullReady;
    const { measure } = await import('./perf.js');
    const rows = await measure(viewer, watch);
    watch?.pause(false);
    list.replaceChildren(...rows.map(([name, value]) => {
      const row = document.createElement('div');
      row.append(
        Object.assign(document.createElement('dt'), { textContent: name }),
        Object.assign(document.createElement('dd'), { textContent: value }),
      );
      return row;
    }));
    run.disabled = false;
    run.textContent = 'Run again';
  });
}
