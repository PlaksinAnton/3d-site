const PAGES = ['machine', 'how-its-built', 'how-it-encrypts', 'history', 'sources'];
const $ = (selector) => document.querySelector(selector);
const stage = $('#stage');
const sidebar = $('#sidebar');
const menuButton = $('#menu-button');
const narrow = matchMedia('(max-width: 899px)');
let viewer = null;
let introPlayed = false;
let ready = false;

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
function currentPage() {
  const name = location.hash.slice(1);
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
  window.scrollTo(0, 0);
  if (moveFocus && page !== 'machine') heading.focus({ preventScroll: true });
  viewer?.setActive(page === 'machine');
  startIntro();
}

function startIntro() {
  if (!ready || introPlayed || currentPage() !== 'machine') return;
  introPlayed = true;
  viewer.playIntro(); // stage 3: pass { loaded } with the promise of the real model
}

window.addEventListener('hashchange', () => showPage());
showPage(false);

// 3D
try {
  const { createViewer } = await import('./viewer.js');
  const caseButton = $('#case-button');
  viewer = createViewer(stage, $('#points'), {
    onIntro() {},
    onChange({ caseOpen }) {
      caseButton.textContent = caseOpen ? 'Close case' : 'Open case';
      caseButton.dataset.open = caseOpen;
    },
  });
  window.enigma = viewer; // for the console and browser tests
  caseButton.addEventListener('click', () => viewer.setCaseOpen(caseButton.dataset.open !== 'true'));
  $('#turn-left').addEventListener('click', () => viewer.turn(-Math.PI / 4));
  $('#turn-right').addEventListener('click', () => viewer.turn(Math.PI / 4));
  $('#reset-button').addEventListener('click', () => viewer.resetView());
  $('#replay-button').addEventListener('click', () => {
    introPlayed = true;
    location.hash = '#machine';
    setMenu(false);
    viewer.playIntro();
  });
  for (const button of document.querySelectorAll('[data-show]')) {
    button.addEventListener('click', () => {
      introPlayed = true;
      viewer.finishIntro();
      location.hash = '#machine';
      if (button.dataset.show === 'rotors') viewer.lookAtRotors();
      else viewer.showPart(button.dataset.show);
    });
  }
  setUpMeasuring();
  viewer.setActive(currentPage() === 'machine');
  const { createPlaceholder } = await import('./placeholder.js');
  await viewer.setMachine(createPlaceholder());
  ready = true;
  startIntro();
} catch (error) {
  console.error(error);
  document.body.classList.add('no-3d');
}

function setUpMeasuring() {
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
    introPlayed = true;
    viewer.finishIntro();
    run.disabled = true;
    run.textContent = 'Measuring…';
    const { measure } = await import('./perf.js');
    const rows = await measure(viewer);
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
