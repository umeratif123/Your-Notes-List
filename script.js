// ── State ──────────────────────────────────────────────
let notes = JSON.parse(localStorage.getItem('notepad_notes') || '[]');
let currentType = 'text';
let currentViewId = null;
let pickerOpen = false;

// Drawing state
let drawing = false;
let drawCtx = null;
let drawCanvas = null;
let lastX = 0, lastY = 0;
let drawColor = '#1a1a1a';
let drawSize = 4;

// Image state
let currentImageData = null;

// ── Save & Load ────────────────────────────────────────
function saveToStorage() {
  localStorage.setItem('notepad_notes', JSON.stringify(notes));
}

// ── Render Notes Grid ──────────────────────────────────
function renderNotes(filter = '') {
  const grid = document.getElementById('notesGrid');
  const empty = document.getElementById('emptyState');
  grid.innerHTML = '';

  const filtered = notes.filter(n =>
    n.title.toLowerCase().includes(filter.toLowerCase()) ||
    getPreviewText(n).toLowerCase().includes(filter.toLowerCase())
  );

  if (filtered.length === 0) {
    empty.style.display = 'flex';
  } else {
    empty.style.display = 'none';
    filtered.slice().reverse().forEach(note => {
      const card = document.createElement('div');
      card.className = 'note-card';
      card.dataset.type = note.type;
      card.onclick = () => viewNote(note.id);

      const typeLabel = { text: '📝 Text', todo: '✅ To-do', draw: '🎨 Drawing', image: '🖼️ Image' };

      let previewHTML = '';
      if (note.type === 'text') {
        previewHTML = `<div class="note-card-preview">${escHtml(note.content).substring(0, 120)}</div>`;
      } else if (note.type === 'todo') {
        const items = note.items.slice(0, 3).map(i =>
          `<div style="display:flex;gap:6px;align-items:center;font-size:0.78rem;${i.done ? 'text-decoration:line-through;color:#aaa' : ''}">
            ${i.done ? '✅' : '⬜'} ${escHtml(i.text)}
          </div>`
        ).join('');
        previewHTML = `<div class="note-card-preview">${items}${note.items.length > 3 ? `<div style="color:#aaa;font-size:0.75rem;margin-top:4px">+${note.items.length - 3} more</div>` : ''}</div>`;
      } else if (note.type === 'image' && note.imageData) {
        previewHTML = `<div class="note-card-preview"><img src="${note.imageData}" alt=""/></div>`;
      } else if (note.type === 'draw' && note.drawData) {
        previewHTML = `<div class="note-card-preview"><img src="${note.drawData}" class="draw-thumb" alt="drawing"/></div>`;
      }

      card.innerHTML = `
        <div class="note-card-type">${typeLabel[note.type]}</div>
        <div class="note-card-title">${escHtml(note.title) || 'Untitled'}</div>
        ${previewHTML}
      `;
      grid.appendChild(card);
    });
  }
}

function getPreviewText(note) {
  if (note.type === 'text') return note.content || '';
  if (note.type === 'todo') return note.items.map(i => i.text).join(' ');
  return '';
}

function escHtml(str) {
  return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── FAB & Picker ───────────────────────────────────────
function togglePicker(force) {
  pickerOpen = typeof force === 'boolean' ? force : !pickerOpen;
  document.getElementById('typePicker').classList.toggle('visible', pickerOpen);
  document.getElementById('fabBtn').classList.toggle('open', pickerOpen);
  document.getElementById('overlay').classList.toggle('visible', pickerOpen);
}

document.getElementById('fabBtn').addEventListener('click', () => togglePicker());

// ── Open Modal by Type ─────────────────────────────────
function openModal(type) {
  currentType = type;
  togglePicker(false);
  document.getElementById('overlay').classList.add('visible');

  const modal = document.getElementById('modal');
  modal.classList.add('open');
  document.getElementById('modalTitle').value = '';

  const body = document.getElementById('modalBody');
  body.innerHTML = '';

  if (type === 'text') renderTextEditor(body);
  if (type === 'todo') renderTodoEditor(body);
  if (type === 'draw') renderDrawEditor(body);
  if (type === 'image') renderImageEditor(body);
}

function closeModal() {
  document.getElementById('modal').classList.remove('open');
  document.getElementById('overlay').classList.remove('visible');
  currentImageData = null;
}

function closeAll() {
  togglePicker(false);
  closeModal();
  closeView();
}

// ── TEXT EDITOR ────────────────────────────────────────
function renderTextEditor(body) {
  body.innerHTML = `<textarea class="text-area" id="textContent" placeholder="Write your note here..."></textarea>`;
}

// ── TODO EDITOR ────────────────────────────────────────
function renderTodoEditor(body) {
  body.innerHTML = `
    <div class="todo-input-row">
      <input class="todo-input" id="todoInput" placeholder="Add a task..."/>
      <button class="todo-add-btn" onclick="addTodoItem()">＋</button>
    </div>
    <div class="todo-list" id="todoList"></div>
  `;
  document.getElementById('todoInput').addEventListener('keydown', e => {
    if (e.key === 'Enter') addTodoItem();
  });
}

function addTodoItem() {
  const input = document.getElementById('todoInput');
  const text = input.value.trim();
  if (!text) return;

  const list = document.getElementById('todoList');
  const id = Date.now();
  const item = document.createElement('div');
  item.className = 'todo-item';
  item.dataset.id = id;
  item.innerHTML = `
    <input type="checkbox" id="chk${id}"/>
    <label for="chk${id}">${escHtml(text)}</label>
    <button class="del-todo" onclick="removeTodoItem(this)">✕</button>
  `;
  item.querySelector('input').addEventListener('change', function() {
    item.querySelector('label').classList.toggle('done', this.checked);
  });
  list.appendChild(item);
  input.value = '';
  input.focus();
}

function removeTodoItem(btn) {
  btn.closest('.todo-item').remove();
}

// ── DRAW EDITOR ────────────────────────────────────────
function renderDrawEditor(body) {
  body.innerHTML = `
    <div class="draw-toolbar">
      <input type="color" id="drawColorPicker" value="#1a1a1a" title="Color"/>
      <input type="range" id="drawSizePicker" min="1" max="24" value="4" title="Size"/>
      <button onclick="clearCanvas()">🗑 Clear</button>
      <button onclick="setEraser()">⬜ Eraser</button>
    </div>
    <canvas id="drawCanvas"></canvas>
  `;

  drawCanvas = document.getElementById('drawCanvas');
  drawCanvas.width = drawCanvas.offsetWidth || 340;
  drawCanvas.height = 240;
  drawCtx = drawCanvas.getContext('2d');
  drawCtx.fillStyle = '#ffffff';
  drawCtx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);
  drawCtx.strokeStyle = drawColor;
  drawCtx.lineWidth = drawSize;
  drawCtx.lineCap = 'round';
  drawCtx.lineJoin = 'round';

  document.getElementById('drawColorPicker').addEventListener('input', e => {
    drawColor = e.target.value;
    drawCtx.strokeStyle = drawColor;
  });
  document.getElementById('drawSizePicker').addEventListener('input', e => {
    drawSize = e.target.value;
    drawCtx.lineWidth = drawSize;
  });

  // Mouse events
  drawCanvas.addEventListener('mousedown', startDraw);
  drawCanvas.addEventListener('mousemove', drawMove);
  drawCanvas.addEventListener('mouseup', stopDraw);
  drawCanvas.addEventListener('mouseleave', stopDraw);

  // Touch events
  drawCanvas.addEventListener('touchstart', e => { e.preventDefault(); startDraw(e.touches[0]); }, { passive: false });
  drawCanvas.addEventListener('touchmove',  e => { e.preventDefault(); drawMove(e.touches[0]); },  { passive: false });
  drawCanvas.addEventListener('touchend',   stopDraw);
}

function getPos(e) {
  const rect = drawCanvas.getBoundingClientRect();
  const scaleX = drawCanvas.width  / rect.width;
  const scaleY = drawCanvas.height / rect.height;
  return {
    x: (e.clientX - rect.left) * scaleX,
    y: (e.clientY - rect.top)  * scaleY
  };
}

function startDraw(e) {
  drawing = true;
  const pos = getPos(e);
  lastX = pos.x; lastY = pos.y;
  drawCtx.beginPath();
  drawCtx.moveTo(lastX, lastY);
}

function drawMove(e) {
  if (!drawing) return;
  const pos = getPos(e);
  drawCtx.lineTo(pos.x, pos.y);
  drawCtx.stroke();
  lastX = pos.x; lastY = pos.y;
}

function stopDraw() { drawing = false; }

function clearCanvas() {
  drawCtx.fillStyle = '#ffffff';
  drawCtx.fillRect(0, 0, drawCanvas.width, drawCanvas.height);
}

function setEraser() {
  drawCtx.strokeStyle = '#ffffff';
  document.getElementById('drawColorPicker').value = '#ffffff';
  drawColor = '#ffffff';
}

// ── IMAGE EDITOR ───────────────────────────────────────
function renderImageEditor(body) {
  currentImageData = null;
  body.innerHTML = `
    <div class="image-upload-area" onclick="document.getElementById('imageFileInput').click()">
      <div class="upload-icon">📁</div>
      <div>Tap to upload an image</div>
      <input type="file" id="imageFileInput" accept="image/*" style="display:none"/>
    </div>
    <img id="imagePreview"/>
  `;
  document.getElementById('imageFileInput').addEventListener('change', function() {
    const file = this.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      currentImageData = e.target.result;
      const preview = document.getElementById('imagePreview');
      preview.src = currentImageData;
      preview.style.display = 'block';
    };
    reader.readAsDataURL(file);
  });
}

// ── SAVE NOTE ──────────────────────────────────────────
function saveNote() {
  const title = document.getElementById('modalTitle').value.trim();
  let note = { id: Date.now(), type: currentType, title, createdAt: new Date().toISOString() };

  if (currentType === 'text') {
    note.content = document.getElementById('textContent').value;
    if (!note.content && !title) return alert('Write something first!');
  }

  if (currentType === 'todo') {
    const items = [...document.querySelectorAll('#todoList .todo-item')].map(el => ({
      text: el.querySelector('label').textContent,
      done: el.querySelector('input').checked
    }));
    if (items.length === 0) return alert('Add at least one task!');
    note.items = items;
  }

  if (currentType === 'draw') {
    note.drawData = drawCanvas.toDataURL();
  }

  if (currentType === 'image') {
    if (!currentImageData) return alert('Please select an image!');
    note.imageData = currentImageData;
  }

  notes.push(note);
  saveToStorage();
  renderNotes();
  closeModal();
}

// ── VIEW NOTE ──────────────────────────────────────────
function viewNote(id) {
  const note = notes.find(n => n.id === id);
  if (!note) return;
  currentViewId = id;

  document.getElementById('viewTitle').textContent = note.title || 'Untitled';
  const body = document.getElementById('viewBody');
  body.innerHTML = '';

  if (note.type === 'text') {
    body.innerHTML = `<div class="view-text">${escHtml(note.content)}</div>`;
  }

  if (note.type === 'todo') {
    body.innerHTML = note.items.map(i => `
      <div class="view-todo-item ${i.done ? 'done' : ''}">
        ${i.done ? '✅' : '⬜'} ${escHtml(i.text)}
      </div>`).join('');
  }

  if (note.type === 'image') {
    body.innerHTML = `<img class="view-image" src="${note.imageData}" alt=""/>`;
  }

  if (note.type === 'draw') {
    body.innerHTML = `<img class="view-canvas" src="${note.drawData}" alt="drawing"/>`;
  }

  document.getElementById('overlay').classList.add('visible');
  document.getElementById('viewModal').classList.add('open');
}

function closeView() {
  document.getElementById('viewModal').classList.remove('open');
  document.getElementById('overlay').classList.remove('visible');
  currentViewId = null;
}

function deleteCurrentNote() {
  if (!currentViewId) return;
  if (!confirm('Delete this note?')) return;
  notes = notes.filter(n => n.id !== currentViewId);
  saveToStorage();
  renderNotes();
  closeView();
}

// ── SEARCH ─────────────────────────────────────────────
document.getElementById('searchInput').addEventListener('input', function() {
  renderNotes(this.value);
});

// ── INIT ───────────────────────────────────────────────
renderNotes();
