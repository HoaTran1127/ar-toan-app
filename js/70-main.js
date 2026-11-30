// Lesson data and model renderers remain shared with the existing curriculum.
function applyLesson(id) {
  state.lesson = id;
  state.step = 0;
  state.boardWiped = false;
  state.handApplied = -1;
  state.twoApplied = '-1/-1';
  state.vote = { correct: 0, wrong: 0 };
  state.exIdx = 0;
  state.exPick = null;
  state.exReveal = false;
  MDL().defaults(state, LESSONS[id]);
  render();
  if (threeReady()) rebuild3D();
}

function buildLessonSelect() {
  const select = $('lessonSel');
  select.innerHTML = Object.entries(LESSONS)
    .map(([id, lesson]) => `<option value="${id}">${lesson.ten}</option>`)
    .join('');
  select.value = state.lesson;
  select.addEventListener('change', () => applyLesson(select.value));
}

function changePrimaryParam(delta) {
  const parameter = MDL().params()[0];
  if (!parameter) return;
  const next = clamp(
    state[parameter.key] + delta * (parameter.step || 1),
    parameter.min,
    parameter.max,
  );
  if (parameter.key === 'den') {
    const shadedCount = state.shaded.filter(Boolean).length;
    state.den = next;
    state.shaded = Array.from({ length: state.den }, (_, index) => index < shadedCount);
  } else {
    state[parameter.key] = next;
  }
  render();
}

$('btnPartMinus').addEventListener('click', () => changePrimaryParam(-1));
$('btnPartPlus').addEventListener('click', () => changePrimaryParam(1));
$('btnNext').addEventListener('click', () => { state.step = Math.min(4, state.step + 1); render(); });
$('btnPrev').addEventListener('click', () => { state.step = Math.max(0, state.step - 1); render(); });
$('classSize').addEventListener('input', event => {
  const value = parseInt(event.target.value, 10);
  state.M = Number.isFinite(value) && value >= 1 && value <= 60 ? value : null;
  render();
});
document.querySelectorAll('button[data-vote]').forEach(button => button.addEventListener('click', () => {
  const key = button.dataset.vote;
  const amount = key.endsWith('5') ? 5 : 1;
  const side = key.startsWith('correct') ? 'correct' : 'wrong';
  state.vote[side] = Math.min(60, state.vote[side] + amount);
  render();
}));
$('btnResetVote').addEventListener('click', () => { state.vote = { correct: 0, wrong: 0 }; render(); });
$('btnWipe').addEventListener('click', () => { state.boardWiped = true; render(); });
$('btnPrint').addEventListener('click', () => window.print());
$('btnCover').addEventListener('click', () => window.spatialCamera?.stop());

$('btnDrawer').addEventListener('click', () => {
  const drawer = $('advancedDrawer');
  drawer.hidden = !drawer.hidden;
  $('btnDrawer').setAttribute('aria-expanded', String(!drawer.hidden));
});
$('btnDrawerClose').addEventListener('click', () => {
  $('advancedDrawer').hidden = true;
  $('btnDrawer').setAttribute('aria-expanded', 'false');
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('advancedDrawer').hidden) {
    $('advancedDrawer').hidden = true;
    $('btnDrawer').setAttribute('aria-expanded', 'false');
  }
});
$('exSec').addEventListener('click', event => {
  const choice = event.target.closest('[data-ex]');
  const reveal = event.target.closest('[data-exrev]');
  const nav = event.target.closest('[data-exnav]');
  if (choice) { state.exPick = choice.dataset.ex; state.exReveal = true; renderEx(); }
  else if (reveal) { state.exReveal = true; renderEx(); }
  else if (nav) {
    const exercises = exOf() || [];
    state.exIdx = clamp(state.exIdx + (nav.dataset.exnav === 'next' ? 1 : -1), 0, exercises.length - 1);
    state.exPick = null;
    state.exReveal = false;
    state.handApplied = -1;
    renderEx();
  }
});

window.arMathBridge = {
  onSpatialFrames: frames => handleSpatialFrames(frames),
  setCameraActive: active => setCameraActive(active),
  setCameraStatus: message => setCameraStatus(message),
  updateCameraPresentation: () => updateCameraPresentation(),
  initializeScene: threeModule => init3D(threeModule),
};

buildLessonSelect();
applyLesson('phan-so-dau');
