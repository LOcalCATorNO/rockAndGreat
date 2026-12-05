const MODES = {
  easy:   { duration: 112, idle: .43, camera: .13, closed: 3.2, grace: 7.5, pace: 1.22, penalty: 3 },
  normal: { duration:  96, idle: .61, camera: .23, closed: 4.1, grace: 5.8, pace: 1,    penalty: 5 },
  hard:   { duration:  82, idle: .75, camera: .32, closed: 5.2, grace: 4.2, pace: .84,  penalty: 6 },
};

const KINDS = ['missing', 'moved', 'blackout'];
const EPSILON = 1e-8;

function generator(seed) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let x = Math.imul(n ^ (n >>> 15), 1 | n);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame({ seed, difficulty = 'normal' } = {}) {
  const config = Object.hasOwn(MODES, difficulty) ? MODES[difficulty] : MODES.normal;
  const state = {};
  let sequence = 0;
  let random;
  let previousCam;
  let previousKind;
  let nextAnomalyAt;
  let route;
  let routeIndex;
  let nextThreatAt;
  let shutContact;
  let flashUntil;
  let reportAt;
  let noticeUntil;
  let lowSent;

  function emit(name) {
    state.event = name;
    state.eventId = ++sequence;
  }

  function show(message, length = 2.5) {
    state.notice = message;
    noticeUntil = state.time + length;
  }

  function reset() {
    random = generator(seed ?? Math.floor(Math.random() * 4294967296));
    previousCam = 0;
    previousKind = null;
    nextAnomalyAt = 6;
    route = [0, 1, 2, 3, 4];
    routeIndex = 0;
    nextThreatAt = 8.5 * config.pace;
    shutContact = 0;
    flashUntil = 0;
    reportAt = 0;
    noticeUntil = Infinity;
    lowSent = false;
    Object.assign(state, {
      phase: 'ready',
      view: 0,
      power: 100,
      time: 0,
      duration: config.duration,
      progress: 0,
      cleared: 0,
      goal: 4,
      shutter: false,
      anomaly: null,
      threat: 0,
      warning: '',
      notice: '',
      event: '',
      eventId: sequence,
      loss: null,
      doorTime: 0,
      flash: false,
      incident: 0,
    });
    return state;
  }

  function start() {
    if (state.phase === 'playing') return false;
    if (state.phase === 'paused') return action('pause');
    reset();
    state.phase = 'playing';
    show('Запомни, где стоят блоки под лампами.', 5);
    emit('start');
    return true;
  }

  function choose(list) {
    return list[Math.floor(random() * list.length)];
  }

  function newIncident() {
    const cam = choose([1, 2, 3].filter(id => id !== previousCam));
    // First change is something visible, rather than a blank feed that resembles a technical fault.
    const options = (state.incident === 0 ? KINDS.slice(0, 2) : KINDS)
      .filter(kind => kind !== previousKind);
    const kind = choose(options);
    state.anomaly = { cam, kind };
    previousCam = cam;
    previousKind = kind;
    state.incident += 1;
    nextAnomalyAt = Infinity;
    emit('anomaly');
    if (state.incident === 1) show('Есть изменение на одной из камер.');
  }

  function lose(reason) {
    if (state.phase !== 'playing') return;
    state.phase = 'lost';
    state.loss = reason;
    state.flash = false;
    state.warning = '';
    show({ breach: 'Заслонка не успела закрыться.', power: 'Резервное питание исчерпано.', time: 'Окно связи закрылось.' }[reason], Infinity);
    emit('lose');
  }

  function checkPower() {
    if (state.power <= EPSILON) {
      state.power = 0;
      lose('power');
    } else if (state.power <= 24 && !lowSent) {
      lowSent = true;
      emit('low');
    }
  }

  function report() {
    if (state.view === 0) {
      show('Открой камеру, чтобы отправить отчёт.');
      return false;
    }
    if (state.time + EPSILON < reportAt) return false;
    if (!state.anomaly) {
      show('Каналы в норме. Жди следующего сбоя.');
      reportAt = state.time + .6;
      return false;
    }
    if (state.view !== state.anomaly.cam) {
      state.power = Math.max(0, state.power - config.penalty);
      reportAt = state.time + 1.6;
      show('Сбой не подтверждён.');
      emit('wrong');
      checkPower();
      return true;
    }
    state.anomaly = null;
    state.cleared += 1;
    reportAt = state.time + .7;
    // The operator's signal briefly knocks the system back onto mains.
    state.power = Math.min(100, state.power + 5);
    if (state.cleared === state.goal) {
      state.phase = 'won';
      state.flash = false;
      state.warning = '';
      show('Отчёт передан. Смена закрыта.', Infinity);
      emit('win');
    } else {
      nextAnomalyAt = state.time + [0, 6, 8, 9.5][state.cleared];
      show('Отчёт принят.');
      emit('report');
    }
    return true;
  }

  function action(name, value) {
    if (name === 'pause' && (state.phase === 'playing' || state.phase === 'paused')) {
      const wasPlaying = state.phase === 'playing';
      state.phase = wasPlaying ? 'paused' : 'playing';
      emit(wasPlaying ? 'pause' : 'resume');
      return true;
    }
    if (state.phase !== 'playing') return false;
    if (name === 'view' && Number.isInteger(value) && value >= 0 && value <= 3 && state.view !== value) {
      state.view = value;
      emit('cam');
      return true;
    }
    if (name === 'report') return report();
    if (state.view !== 0) return false;
    if (name === 'shutter') {
      state.shutter = !state.shutter;
      shutContact = 0;
      emit('shutter');
      return true;
    }
    if (name === 'flash' && !state.flash && state.power > 2) {
      state.flash = true;
      flashUntil = state.time + .8;
      state.power -= 2;
      emit('flash');
      checkPower();
      return true;
    }
    return false;
  }

  function moveThreat() {
    if (routeIndex === 0) {
      route = random() >= .5 ? [0, 1, 2, 3, 4] : [0, 2, 1, 3, 4];
    }
    routeIndex += 1;
    state.threat = route[routeIndex];
    if (state.threat === 4) {
      state.doorTime = config.grace;
      shutContact = 0;
      state.warning = 'ДВИЖЕНИЕ У ЗАСЛОНКИ';
      emit('door');
    } else {
      nextThreatAt = state.time + (3.4 + random() * 1.5 - state.cleared * .21) * config.pace;
      state.warning = state.threat === 3 ? 'Шаги за стеной.' : '';
      emit('step');
    }
  }

  function repel() {
    state.threat = 0;
    state.doorTime = 0;
    state.warning = '';
    routeIndex = 0;
    shutContact = 0;
    nextThreatAt = state.time + (5.8 + random() * 2.4) * config.pace;
    show('Отошёл. Можно открыть.');
    emit('repel');
  }

  function tick(dt) {
    state.time = Math.min(state.duration, state.time + dt);
    state.progress = state.time / state.duration;
    const powerRate = config.idle + (state.view === 0 ? 0 : config.camera) + (state.shutter ? config.closed : 0);
    state.power = Math.max(0, state.power - dt * powerRate);
    checkPower();
    if (state.phase === 'lost') return;
    if (state.time + EPSILON >= state.duration) {
      state.time = state.duration;
      state.progress = 1;
      lose('time');
      return;
    }
    if (state.time >= noticeUntil) {
      state.notice = '';
      noticeUntil = Infinity;
    }
    if (state.flash && state.time >= flashUntil) state.flash = false;

    if (state.threat === 4) {
      if (state.shutter) {
        shutContact += dt;
        if (shutContact + EPSILON >= 1.1) repel();
      } else {
        state.doorTime = Math.max(0, state.doorTime - dt);
        if (state.doorTime <= EPSILON) {
          state.doorTime = 0;
          lose('breach');
          return;
        }
      }
    } else if (state.time + EPSILON >= nextThreatAt) {
      moveThreat();
    }
    if (state.time + EPSILON >= nextAnomalyAt) newIncident();
  }

  function step(dtSeconds) {
    if (typeof dtSeconds !== 'number' || !Number.isFinite(dtSeconds) || dtSeconds <= 0 ||
        state.phase !== 'playing') return state;
    // A long frame still visits each simulation boundary instead of jumping to the next threat.
    let remaining = Math.min(dtSeconds, state.duration - state.time);
    while (state.phase === 'playing' && remaining > EPSILON) {
      const dt = Math.min(remaining, .05);
      tick(dt);
      remaining -= dt;
    }
    return state;
  }

  reset();
  return { state, start, reset, step, action };
}
