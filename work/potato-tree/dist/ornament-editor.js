import { editImage } from './cutout.js';
import { imageLimit } from './ornament-library.js';

const svgNamespace = 'http://www.w3.org/2000/svg';

export function connectOrnamentEditor({ canvas, library, hangPhoto, models, count, changed, announce }) {
  const $ = (id) => document.getElementById(id);
  const opener = $('ornaments');
  const dialog = $('ornaments-dialog');
  const grid = $('ornament-choices');
  const form = $('ornament-form');
  const picker = $('ornament-image');
  const scope = $('ornament-position');
  const slotPicker = $('ornament-slot');
  const remove = $('ornament-remove');
  const edit = $('ornament-edit');
  const apply = $('ornament-apply');
  const placement = $('ornament-placement');
  const canvasLabel = canvas.getAttribute('aria-label');
  const mix = $('mix');
  let selected = library.ids;
  mix.checked = selected.length > 1;
  let pending = null;
  let busy = false;

  function message(text) {
    $('ornament-message').textContent = text;
  }

  function renderChoices() {
    const cards = library.choices.map((entry) => {
      const tile = document.createElement('label');
      tile.className = 'ornament-tile';
      const input = document.createElement('input');
      input.type = mix.checked ? 'checkbox' : 'radio';
      input.name = 'ornament-choice';
      input.value = entry.id;
      input.checked = selected.includes(entry.id);
      input.setAttribute('aria-label', entry.name);
      const name = document.createElement('span');
      name.textContent = entry.name;
      if (entry.src) {
        const preview = document.createElement('img');
        preview.alt = '';
        preview.src = entry.src;
        tile.append(input, preview, name);
        if (mix.checked) {
          const wrapper = document.createElement('div');
          wrapper.className = 'mix-photo';
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = '编辑';
          button.setAttribute('aria-label', '编辑 ' + entry.name);
          button.onclick = () => editSaved(entry.id);
          wrapper.append(tile, button);
          return wrapper;
        }
        tile.title = '选中后再点一次，可抠图或换主体';
      } else {
        const icon = document.createElementNS(svgNamespace, 'svg');
        icon.setAttribute('aria-hidden', 'true');
        const use = document.createElementNS(svgNamespace, 'use');
        use.setAttribute('href', entry.icon);
        icon.append(use);
        tile.append(input, icon, name);
      }
      return tile;
    });
    grid.replaceChildren(...cards);
  }

  function syncScope() {
    remove.hidden = selected.length !== 1 || !selected[0].startsWith('photo-');
    edit.hidden = remove.hidden || mix.checked;
    const single = form.elements['ornament-scope'].value === 'one';
    form.elements['ornament-scope'][1].disabled = selected.length > 1;
    if (selected.length > 1 && single) {
      form.elements['ornament-scope'].value = 'all';
      return syncScope();
    }
    apply.disabled = busy || !selected.length;
    scope.hidden = !single;
    apply.textContent = !single
      ? selected.length > 1
        ? '均分整棵树 · ' + selected.length + ' 个主体'
        : '替换整棵树'
      : slotPicker.value === 'pick'
        ? '去树上点选'
        : '替换这个挂件';
  }

  function renderSlots() {
    const options = [new Option('在树上点选', 'pick')];
    for (let i = 0; i < count(); i++) options.push(new Option('第 ' + (i + 1) + ' 个位置', String(i)));
    slotPicker.replaceChildren(...options);
  }

  function cancelPlacement(focus = false) {
    if (pending === null) return;
    pending = null;
    placement.hidden = true;
    canvas.classList.remove('picking-ornament');
    canvas.setAttribute('aria-label', canvasLabel);
    if (focus) opener.focus();
  }

  function commit(id, slot) {
    library.replace(id, slot);
    changed(slot, true);

    announce(slot === null ? '已替换整棵树的挂件' : '已替换第 ' + (slot + 1) + ' 个挂件');
  }

  opener.addEventListener('click', () => {
    cancelPlacement();
    message('');
    renderSlots();
    syncScope();
    dialog.showModal();
    grid.querySelector('input:checked')?.focus();
  });
  $('ornament-cancel').addEventListener('click', () => cancelPlacement(true));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && pending !== null) {
      event.preventDefault();
      cancelPlacement(true);
    }
  });

  mix.onchange = () => {
    if (!mix.checked) selected = selected.slice(0, 1);
    renderChoices();
    syncScope();
  };
  edit.onclick = () => editSaved(selected[0]);
  grid.addEventListener('click', (event) => {
    const input = event.target;
    // click precedes change, so selected still describes the previous selection.
    if (input.type === 'radio' && selected.includes(input.value)) editSaved(input.value);
  });
  function editSaved(id) {
    const entry = library.images.find((image) => image.id === id);
    if (!entry || busy) return;
    let file = entry.source;
    if (!file) {
      // Earlier libraries only stored the rendered thumbnail.
      const [header, encoded] = entry.src.split(',');
      const bytes = Uint8Array.from(atob(encoded), (ch) => ch.charCodeAt(0));
      file = new File([bytes], entry.name + '.png', { type: header.slice(5).split(';')[0] });
    }
    upload(file, false, { ...entry, used: library.affected(id) });
  }
  grid.addEventListener('change', (event) => {
    const id = event.target.value;
    if (mix.checked) {
      if (event.target.checked && selected.length >= 8) {
        event.target.checked = false;
        message('一次最多选择 8 个主体');
        return;
      }
      selected = event.target.checked ? [...selected, id] : selected.filter((x) => x !== id);
    } else selected = [id];
    syncScope();
    message('');
  });
  form.addEventListener('change', syncScope);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy || !selected.length) return;
    const single = form.elements['ornament-scope'].value === 'one';
    if (single && slotPicker.value === 'pick') {
      pending = selected;
      placement.hidden = false;
      canvas.classList.add('picking-ornament');
      canvas.setAttribute('aria-label', '点一下要替换的挂件。按 Escape 取消。也可从换挂件菜单选择编号。');
      dialog.close();
      canvas.focus({ preventScroll: true });
      return;
    }
    commit(selected, single ? Number(slotPicker.value) : null);
    dialog.close();
  });

  picker.addEventListener('change', () => {
    const [file] = picker.files;
    picker.value = '';
    if (file) upload(file, false);
  });
  async function upload(file, asPhoto, previous = null) {
    if (busy) return;
    const capacity = imageLimit - library.images.length + (previous ? 1 : 0);
    if (!asPhoto && !capacity) {
      const warn = dialog.open ? message : announce;
      return warn('图库已满，请移除图片后再添加。');
    }
    busy = picker.disabled = apply.disabled = remove.disabled = edit.disabled = true;
    cancelPlacement();

    try {
      const result = await editImage(file, asPhoto, count(), capacity, previous);
      if (!result) return;
      if (result.photo) {
        hangPhoto(result.photo);
        announce('照片挂好了');
        return;
      }
      // Store an independent snapshot, so moving the local file cannot break re-editing.
      const source = previous?.source ?? new File([await file.arrayBuffer()], file.name, { type: file.type });
      const assets = result.assets.map((asset) => ({ ...asset, source }));
      try {
        await Promise.all(assets.map((a) => models.prepare(a)));
        await library.add(assets, previous?.id);
      } catch (e) {
        assets.forEach((a) => models.remove(a.id));
        throw e;
      }
      if (previous) {
        changed(null, false);
        models.remove(previous.id);
        if (assets.length === 1) {
          selected = selected.map((id) => (id === previous.id ? assets[0].id : id));
          renderChoices();
          if (dialog.open) message(previous.used ? '图片已更新，使用它的挂件已同步。' : '图片已更新。');
          else announce('已更新图片挂件');
          return;
        }
      }
      selected = assets.map((a) => a.id);
      mix.checked = assets.length > 1;
      renderChoices();
      if (assets.length > 1) {
        commit(selected, null);
        dialog.close();
      } else {
        if (!dialog.open) {
          renderSlots();
          dialog.showModal();
        }
        message('已选中，可替换单个挂件或整棵树。');
        grid.querySelector('input:checked')?.scrollIntoView({ block: 'nearest' });
      }
    } catch (e) {
      if (dialog.open) message(e.message);
      else announce(e.message);
    } finally {
      busy = picker.disabled = apply.disabled = remove.disabled = edit.disabled = false;
      syncScope();
    }
  }
  remove.addEventListener('click', async () => {
    if (selected.length !== 1 || !selected[0].startsWith('photo-')) return;
    const id = selected[0],
      used = library.affected(id);
    if (used && !confirm('移除后会重新分配 ' + used + ' 个挂件，确定移除吗？')) return;
    try {
      await library.remove(id);
    } catch (e) {
      message(e.message);
      return;
    }
    selected = library.ids;
    mix.checked = selected.length > 1;
    changed(null, false);
    models.remove(id);
    renderChoices();
    syncScope();
    message('图片已移除。');
  });
  renderChoices();
  return {
    upload,
    refresh() {
      renderChoices();
      syncScope();
    },
    get defaultId() {
      return library.defaultId;
    },
    get isPlacing() {
      return pending !== null;
    },
    at(slot) {
      return library.at(slot);
    },
    placeAt(slot) {
      const id = pending;
      if (id === null) return;
      cancelPlacement();
      commit(id, slot);
    },
  };
}
