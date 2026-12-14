import { drawAmorsumMark } from './amorsum.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'potato-exhibition-notes-v1';

export const palettes = {
  ember: {
    name: '琥珀金',
    stage: ['#583148', '#352131'],
    light: [0xffd5a3, 0xfc84b1, 0xffaecb, 0xffc17d],
    gems: [0xffbc7a, 0xf493b3, 0xfde5c0],
    floor: 0xc77684,
    ui: {
      accent: '#ffcf87',
      accentSoft: 'rgba(255, 207, 135, 0.16)',
      accentGlow: 'rgba(255, 207, 135, 0.36)',
      border: 'rgba(255, 215, 162, 0.24)',
      highlight: 'rgba(255, 238, 212, 0.17)',
    },
  },
  rose: {
    name: '玫瑰粉',
    stage: ['#622b47', '#381c35'],
    light: [0xffd6b7, 0xff7da4, 0xfd9fce, 0xff9aca],
    gems: [0xffa8cc, 0xe671a7, 0xffe2d9],
    floor: 0xf580b4,
    ui: {
      accent: '#ff9ec0',
      accentSoft: 'rgba(255, 143, 179, 0.17)',
      accentGlow: 'rgba(255, 143, 179, 0.38)',
      border: 'rgba(255, 174, 204, 0.27)',
      highlight: 'rgba(255, 218, 232, 0.18)',
    },
  },
  mint: {
    name: '薄荷绿',
    stage: ['#244b42', '#1b3030'],
    light: [0xffdfb3, 0x74ebcf, 0xb8f3e7, 0xa8efce],
    gems: [0x95f0d2, 0xd9f2c3, 0xffe2c5],
    floor: 0x68c4a6,
    ui: {
      accent: '#8ee6c8',
      accentSoft: 'rgba(134, 216, 187, 0.16)',
      accentGlow: 'rgba(134, 216, 187, 0.36)',
      border: 'rgba(156, 230, 205, 0.25)',
      highlight: 'rgba(210, 250, 236, 0.17)',
    },
  },
  ice: {
    name: '冰川蓝',
    stage: ['#313d68', '#23263d'],
    light: [0xffddbe, 0x8cabff, 0xc5d7ff, 0xafc4ff],
    gems: [0xadc6ff, 0xd0c2ff, 0xffffff],
    floor: 0x8fa8f2,
    ui: {
      accent: '#a8c3ff',
      accentSoft: 'rgba(159, 185, 255, 0.17)',
      accentGlow: 'rgba(159, 185, 255, 0.38)',
      border: 'rgba(176, 198, 255, 0.27)',
      highlight: 'rgba(224, 235, 255, 0.18)',
    },
  },
};

function storedNotes() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(entries) ? entries.filter((entry) => typeof entry === 'string').slice(-6) : [];
  } catch {
    return [];
  }
}

export function connectControls({
  state,
  stage,
  canvas,
  respond,
  hangNote,
  hangPhoto,
  upload,
  initialCount,
  maximumCount,
  motionPreference,
  defaultOrnament,
}) {
  const notes = storedNotes();
  const shapes = document.querySelectorAll('[data-shape]');
  const swatches = document.querySelectorAll('[data-palette]');
  let audio;
  let sound = false,
    track,
    gain,
    loading,
    playing = false,
    offset = 0,
    startTime = 0,
    request = 0;
  const music = $('sound');
  const resetCount = $('reset-count');
  resetCount.textContent = '恢复 ' + initialCount;
  resetCount.title = '恢复默认挂件数量（' + initialCount + ' 个）';
  resetCount.setAttribute('aria-label', resetCount.title);
  const root = document.documentElement;
  let lastCount;
  function pulseClass(element, className) {
    if (!element) return;
    element.classList.remove(className);
    void element.offsetWidth;
    element.classList.add(className);
  }
  function syncPaletteTheme(name) {
    const palette = palettes[name];
    if (!palette?.ui) return;
    root.dataset.palette = name;
    root.style.setProperty('--accent', palette.ui.accent);
    root.style.setProperty('--accent-soft', palette.ui.accentSoft);
    root.style.setProperty('--accent-glow', palette.ui.accentGlow);
    root.style.setProperty('--glass-border', palette.ui.border);
    root.style.setProperty('--glass-highlight', palette.ui.highlight);
  }
  function reflectSound() {
    const stateName = playing ? 'playing' : sound ? 'loading' : 'idle';
    const label = playing ? '暂停音乐' : sound ? '取消加载' : '播放音乐';
    music.dataset.state = stateName;
    root.dataset.music = stateName;
    music.setAttribute('aria-label', label + ' Jingle Bell Rock');
    music.title = label + ' · Jingle Bell Rock';
    music.setAttribute('aria-pressed', String(sound));
    const textNode = music.querySelector('.sound-label') ?? music.querySelector('span');
    if (textNode) textNode.textContent = playing ? '暂停' : sound ? '加载中' : '音乐';
    music.querySelector('use').setAttribute('href', playing ? '#i-sound' : '#i-music');
  }
  function pauseMusic() {
    if (!playing) return;
    offset = (audio.currentTime - startTime) % track.buffer.duration;
    track.stop();
    track.disconnect();
    track = null;
    playing = false;
  }
  async function song() {
    const packed = '__INLINE_BGM__';
    let bytes;
    if (location.protocol === 'file:' && packed) {
      bytes = Uint8Array.from(atob(packed), (ch) => ch.charCodeAt(0)).buffer;
    } else {
      const response = await fetch('/assets/v2/jingle-bell-rock-v1.bin');
      if (!response.ok) throw Error('audio');
      bytes = await response.arrayBuffer();
    }
    return audio.decodeAudioData(bytes);
  }
  function volume() {
    if (gain) gain.gain.setTargetAtTime(Number($('volume').value) / 100, audio.currentTime, 0.04);
  }
  $('volume').oninput = volume;
  $('weather').onchange = () => (state.weather = $('weather').value);
  let timer;

  function announce(message) {
    $('notice').textContent = message;
    clearTimeout(timer);
    timer = setTimeout(() => {
      $('notice').textContent = '';
    }, 2300);
  }

  function tone(frequency) {
    if (!sound || !audio) return;
    const now = audio.currentTime;
    const node = audio.createOscillator();
    const amount = audio.createGain();
    node.type = 'sine';
    node.frequency.setValueAtTime(frequency, now);
    node.frequency.exponentialRampToValueAtTime(frequency * 0.76, now + 0.33);
    amount.gain.setValueAtTime(0.0001, now);
    amount.gain.exponentialRampToValueAtTime((0.016 * Number($('volume').value)) / 100 + 0.0001, now + 0.018);
    amount.gain.exponentialRampToValueAtTime(0.0001, now + 0.57);
    node.connect(amount).connect(audio.destination);
    node.start(now);
    node.stop(now + 0.58);
  }

  function toggleButtons(buttons, key, value) {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset[key] === value));
  }

  function setCount(count) {
    $('count').value = count;
    if (lastCount !== undefined && lastCount !== count) {
      pulseClass($('count').closest('.counter'), 'is-bumping');
    }
    lastCount = count;
    const atLimit = count >= maximumCount;
    resetCount.disabled = count === initialCount;
    $('add').disabled = atLimit;
    $('batch').disabled = atLimit;
  }

  function setPalette(name, showMessage) {
    state.palette = name;
    const palette = palettes[name];
    stage.style.setProperty('--atmosphere', palette.stage[0]);
    stage.style.setProperty('--atmosphere-edge', palette.stage[1]);
    syncPaletteTheme(name);
    toggleButtons(swatches, 'palette', name);
    respond('palette');
    if (showMessage) announce(palette.name + '灯光');
  }

  function setBreeze(enabled) {
    state.breeze = enabled;
    $('breeze').textContent = enabled ? '关闭微风' : '开启微风';
    $('breeze').setAttribute('aria-pressed', String(enabled));
  }

  function listNotes() {
    $('saved-notes').replaceChildren(
      ...notes
        .slice()
        .reverse()
        .map((message) => {
          const entry = document.createElement('p');
          entry.textContent = message;
          return entry;
        }),
    );
  }

  function add(count) {
    const added = respond('add', count);
    if (!added) return;
    tone(498);
    const unit = defaultOrnament() === 'potato' ? '颗土豆' : '个挂件';
    announce('加了 ' + added + ' ' + unit);
  }

  function shake() {
    respond('wave');
    tone(520);
    pulseClass($('wave'), 'is-shaking');
    if (state.motion <= 0.01) announce('可在场景设置中开启摇晃');
  }

  for (const button of shapes)
    button.addEventListener('click', () => {
      state.shape = button.dataset.shape;
      toggleButtons(shapes, 'shape', state.shape);
      respond('shape');
      tone(389);
    });

  for (const button of swatches)
    button.addEventListener('click', () => setPalette(button.dataset.palette, true));
  $('add').addEventListener('click', () => add(1));
  resetCount.addEventListener('click', () => {
    respond('reset-count');
    announce('挂件数量已恢复为 ' + initialCount + ' 个');
  });
  $('batch').addEventListener('click', () => {
    $('settings-dialog').close();
    add(8);
  });
  $('wave').addEventListener('click', shake);
  $('settings').addEventListener('click', () => $('settings-dialog').showModal());
  $('notes').addEventListener('click', () => $('notes-dialog').showModal());
  $('reset').addEventListener('click', () => {
    state.shape = 'tree';
    state.palette = 'ember';
    state.motion = motionPreference.matches ? 0 : 0.45;
    state.brightness = 0.76;
    state.view = 'normal';
    state.weather = $('weather').value = 'soft';
    $('motion').value = state.motion * 100;
    $('brightness').value = 76;
    $('view').value = 'normal';
    setBreeze(false);
    toggleButtons(shapes, 'shape', 'tree');
    setPalette('ember', false);
    respond('reset');
    announce('装置已重置');
  });

  $('motion').value = state.motion * 100;
  $('motion').addEventListener('input', (event) => {
    state.motion = event.target.value / 100;
  });
  motionPreference.addEventListener('change', (event) => {
    if (event.matches) {
      state.motion = 0;
      $('motion').value = 0;
    }
  });
  $('brightness').addEventListener('input', (event) => {
    state.brightness = event.target.value / 100;
    respond('brightness');
  });
  $('view').addEventListener('change', (event) => {
    state.view = event.target.value;
  });
  $('breeze').addEventListener('click', () => setBreeze(!state.breeze));
  music.onclick = async () => {
    const id = ++request;
    if (sound) {
      sound = false;
      pauseMusic();
      reflectSound();
      return;
    }
    sound = true;
    reflectSound();
    try {
      const Context = window.AudioContext ?? window.webkitAudioContext;
      audio ??= new Context();
      if (!gain) {
        gain = audio.createGain();
        gain.connect(audio.destination);
        volume();
      }
      await audio.resume();
      if (id !== request) return;
      loading ??= song();
      const buffer = await loading;
      if (id !== request) return;
      track = audio.createBufferSource();
      track.buffer = buffer;
      track.loop = true;
      track.connect(gain);
      startTime = audio.currentTime - offset;
      track.start(0, offset);
      playing = true;
      reflectSound();
      announce('正在播放 · Jingle Bell Rock');
    } catch {
      loading = null;
      if (id !== request) return;
      sound = false;
      reflectSound();
      announce('音乐加载失败，请再试一次');
    }
  };

  $('capture').addEventListener('click', () => {
    $('capture').disabled = true;
    const photo = document.createElement('canvas');
    photo.width = canvas.width;
    photo.height = canvas.height;
    const ctx = photo.getContext('2d');
    const size = Math.max(photo.width, photo.height);
    const wash = ctx.createRadialGradient(
      photo.width * 0.56,
      photo.height * 0.4,
      0,
      photo.width * 0.56,
      photo.height * 0.4,
      size * 0.7,
    );
    wash.addColorStop(0, palettes[state.palette].stage[0]);
    wash.addColorStop(0.62, palettes[state.palette].stage[1]);
    wash.addColorStop(1, '#171018');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, photo.width, photo.height);
    ctx.drawImage(canvas, 0, 0);
    const dialog = $('capture-dialog');
    const preview = $('capture-image');
    const download = $('capture-download');
    const watermark = $('watermark');
    watermark.checked = false;
    // Encode both variants from the same frozen frame, even while the tree moves.
    const urls = [];
    let closed = false;
    function show() {
      preview.src = download.href = urls[Number(watermark.checked)];
    }
    function encoded(blob) {
      if (closed || (urls.length && !dialog.open)) return;
      if (!blob) {
        if (dialog.open) dialog.close();
        $('capture').disabled = false;
        announce('画面保存失败');
        return;
      }
      urls.push(URL.createObjectURL(blob));
      watermark.disabled = false;
      show();
      if (dialog.open) return;
      watermark.onchange = () => {
        if (urls[1]) return show();
        watermark.disabled = true;
        download.removeAttribute('href');
        const unit = Math.min(photo.width, photo.height);
        const pad = Math.round(unit * 0.036);
        const markSize = Math.round(unit * 0.064);
        const font = Math.round(unit * 0.028);
        const subFont = Math.round(unit * 0.0155);
        ctx.save();
        ctx.shadowColor = 'rgba(6, 18, 22, 0.72)';
        ctx.shadowBlur = Math.round(font * 0.45);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `600 ${font}px Georgia, "Times New Roman", serif`;
        const titleW = ctx.measureText('Amorsum').width;
        const rightX = photo.width - pad;
        const baseY = photo.height - pad - Math.round(subFont * 1.15);
        ctx.fillStyle = 'rgba(245, 239, 228, 0.92)';
        ctx.fillText('Amorsum', rightX, baseY);
        ctx.font = `400 ${subFont}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = 'rgba(232, 214, 188, 0.78)';
        ctx.fillText('amo ergo sum · 圣诞工坊', rightX, baseY + Math.round(subFont * 1.35));
        const markX = rightX - Math.max(titleW, ctx.measureText('amo ergo sum · 圣诞工坊').width) - markSize * 0.56;
        const markY = baseY - font * 0.14;
        drawAmorsumMark(ctx, markX, markY, markSize, { fg: '#F5EFE4', accent: '#C85A4B', strokeWidth: 8.2 });
        ctx.restore();
        photo.toBlob(encoded);
      };
      dialog.addEventListener(
        'close',
        () => {
          closed = true;
          watermark.onchange = null;
          preview.removeAttribute('src');
          download.removeAttribute('href');
          urls.forEach((url) => URL.revokeObjectURL(url));
          $('capture').disabled = false;
        },
        { once: true },
      );
      dialog.showModal();
    }
    photo.toBlob(encoded);
  });

  $('note-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const message = $('note-text').value.trim();
    if (!message) return;
    notes.push(message);
    if (notes.length > 6) notes.shift();
    try {
      localStorage.setItem(storageKey, JSON.stringify(notes));
    } catch {
      /* Session notes still work. */
    }
    hangNote(message);
    listNotes();
    $('note-text').value = '';
    $('notes-dialog').close();
    announce('便笺挂好了');
  });

  $('artwork').addEventListener('change', async (event) => {
    const [file] = event.target.files;
    event.target.value = '';
    if (!file) return;
    $('settings-dialog').close();
    if (!file.type.startsWith('image/') || file.size > 16 * 1024 * 1024) {
      announce('请选择 16 MB 以内的图片');
      return;
    }
    await upload(file);
  });

  syncPaletteTheme(state.palette);
  listNotes();
  return { notes, setCount, announce, tone, shake };
}
