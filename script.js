// Mini Photo Editor with Undo and Fixed Download
(() => {
  const fileInput = document.getElementById('fileInput');
  const canvas = document.getElementById('editorCanvas');
  const ctx = canvas.getContext('2d', { alpha: true });

  const brightness = document.getElementById('brightness');
  const contrast = document.getElementById('contrast');
  const saturate = document.getElementById('saturate');
  const blur = document.getElementById('blur');

  const brightnessVal = document.getElementById('brightnessVal');
  const contrastVal = document.getElementById('contrastVal');
  const saturateVal = document.getElementById('saturateVal');
  const blurVal = document.getElementById('blurVal');

  const downloadBtn = document.getElementById('downloadBtn');
  const resetBtn = document.getElementById('resetBtn');
  const undoBtn = document.getElementById('undoBtn');

  const rotateLeft = document.getElementById('rotateLeft');
  const rotateRight = document.getElementById('rotateRight');
  const flipH = document.getElementById('flipH');
  const flipV = document.getElementById('flipV');

  const filterButtons = document.querySelectorAll('[data-filter]');

  const startCrop = document.getElementById('startCrop');
  const applyCrop = document.getElementById('applyCrop');
  const cancelCrop = document.getElementById('cancelCrop');
  const cropOverlay = document.getElementById('cropOverlay');

  let img = null;
  const historyStack = [];

  const state = {
    rotation: 0,
    flipH: 1,
    flipV: 1,
    filter: 'none',
    brightness: 100,
    contrast: 100,
    saturate: 100,
    blur: 0,
    cropping: false,
    cropRect: null
  };

  function updateLabels() {
    brightnessVal.textContent = `${state.brightness}%`;
    contrastVal.textContent = `${state.contrast}%`;
    saturateVal.textContent = `${state.saturate}%`;
    blurVal.textContent = `${state.blur}px`;
  }

  function saveHistory() {
    if (!img) return;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvas.width;
    tempCanvas.height = canvas.height;
    tempCanvas.getContext('2d').drawImage(canvas, 0, 0);
    historyStack.push(tempCanvas.toDataURL('image/png'));
    if (historyStack.length > 20) historyStack.shift();
  }

  function loadFile(file) {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      img = image;
      resetTransforms(false);
      draw();
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      alert('That file could not be loaded as an image.');
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }

  function resetTransforms(clearImage = false) {
    state.rotation = 0;
    state.flipH = 1;
    state.flipV = 1;
    state.filter = 'none';
    state.brightness = 100;
    state.contrast = 100;
    state.saturate = 100;
    state.blur = 0;
    state.cropping = false;
    state.cropRect = null;
    brightness.value = state.brightness;
    contrast.value = state.contrast;
    saturate.value = state.saturate;
    blur.value = state.blur;
    updateLabels();
    cropOverlay.classList.add('hidden');
    if (clearImage) {
      img = null;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  function composeFilter() {
    const f = [
      `brightness(${state.brightness / 100})`,
      `contrast(${state.contrast / 100})`,
      `saturate(${state.saturate / 100})`,
      state.filter === 'grayscale' ? 'grayscale(1)' : '',
      state.filter === 'sepia' ? 'sepia(1)' : '',
      state.filter === 'invert' ? 'invert(1)' : '',
      state.blur ? `blur(${state.blur}px)` : ''
    ].filter(Boolean).join(' ');
    return f || 'none';
  }

  function draw() {
    if (!img) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const rad = (state.rotation % 360) * Math.PI / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const bw = Math.round(iw * cos + ih * sin);
    const bh = Math.round(iw * sin + ih * cos);

    canvas.width = bw;
    canvas.height = bh;

    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.filter = composeFilter();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.scale(state.flipH, state.flipV);
    ctx.rotate(rad);
    ctx.drawImage(img, -iw / 2, -ih / 2, iw, ih);
    ctx.restore();

    if (state.cropping && state.cropRect) {
      placeCropOverlay(state.cropRect);
    } else {
      cropOverlay.classList.add('hidden');
    }
  }

  function download() {
    if (!img) {
      alert('No image to download.');
      return;
    }

    draw(); // Make sure canvas is up-to-date

    canvas.toBlob((blob) => {
      if (!blob) return alert('Download failed.');
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.href = url;
      link.download = 'edited-image.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    }, 'image/png');
  }

  let mouseStart = null;
  let mouseCurrent = null;

  function startCropMode() {
    if (!img) { alert('Load an image first'); return; }
    state.cropping = true;
    state.cropRect = null;
    cropOverlay.classList.remove('hidden');
    cropOverlay.style.display = 'none';
    canvas.style.cursor = 'crosshair';
  }

  function cancelCropMode() {
    state.cropping = false;
    state.cropRect = null;
    cropOverlay.classList.add('hidden');
    canvas.style.cursor = 'default';
    draw();
  }

  function applyCropMode() {
    if (!state.cropRect || !img) return alert('No crop area selected.');
    saveHistory();
    const r = state.cropRect;
    const tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.round(r.w));
    tmp.height = Math.max(1, Math.round(r.h));
    const tctx = tmp.getContext('2d');
    tctx.drawImage(canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    const newImg = new Image();
    newImg.onload = () => {
      img = newImg;
      resetTransforms(false);
      draw();
    };
    newImg.src = tmp.toDataURL('image/png');
    cancelCropMode();
  }

  function getCanvasOffset(evt) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (evt.clientX - rect.left) * scaleX;
    const y = (evt.clientY - rect.top) * scaleY;
    return { x, y };
  }

  function placeCropOverlay(rect) {
    const rectDom = canvas.getBoundingClientRect();
    const scaleX = rectDom.width / canvas.width;
    const scaleY = rectDom.height / canvas.height;
    cropOverlay.style.left = (rect.x * scaleX + rectDom.left - canvas.parentElement.getBoundingClientRect().left) + 'px';
    cropOverlay.style.top = (rect.y * scaleY + rectDom.top - canvas.parentElement.getBoundingClientRect().top) + 'px';
    cropOverlay.style.width = Math.max(2, rect.w * scaleX) + 'px';
    cropOverlay.style.height = Math.max(2, rect.h * scaleY) + 'px';
    cropOverlay.classList.remove('hidden');
    cropOverlay.style.display = 'block';
  }

  canvas.addEventListener('mousedown', (e) => {
    if (!state.cropping) return;
    mouseStart = getCanvasOffset(e);
    mouseCurrent = { ...mouseStart };
    state.cropRect = { x: mouseStart.x, y: mouseStart.y, w: 0, h: 0 };
    placeCropOverlay(state.cropRect);
    e.preventDefault();
  });

  window.addEventListener('mousemove', (e) => {
    if (!state.cropping || !mouseStart) return;
    mouseCurrent = getCanvasOffset(e);
    const x = Math.min(mouseStart.x, mouseCurrent.x);
    const y = Math.min(mouseStart.y, mouseCurrent.y);
    const w = Math.abs(mouseCurrent.x - mouseStart.x);
    const h = Math.abs(mouseCurrent.y - mouseStart.y);
    state.cropRect = { x, y, w, h };
    placeCropOverlay(state.cropRect);
  });

  window.addEventListener('mouseup', (e) => {
    if (!state.cropping || !mouseStart) return;
    if (state.cropRect && state.cropRect.w < 4 && state.cropRect.h < 4) {
      state.cropRect = null;
      cropOverlay.classList.add('hidden');
    }
    mouseStart = null;
    mouseCurrent = null;
  });

  // Event Listeners
  fileInput.addEventListener('change', (e) => { loadFile(e.target.files[0]); fileInput.value = ''; });

  brightness.addEventListener('change', (e) => { saveHistory(); state.brightness = +e.target.value; updateLabels(); draw(); });
  contrast.addEventListener('change', (e) => { saveHistory(); state.contrast = +e.target.value; updateLabels(); draw(); });
  saturate.addEventListener('change', (e) => { saveHistory(); state.saturate = +e.target.value; updateLabels(); draw(); });
  blur.addEventListener('change', (e) => { saveHistory(); state.blur = +e.target.value; updateLabels(); draw(); });

  filterButtons.forEach(btn => btn.addEventListener('click', () => { saveHistory(); state.filter = btn.dataset.filter; draw(); }));

  rotateLeft.addEventListener('click', () => { saveHistory(); state.rotation -= 15; draw(); });
  rotateRight.addEventListener('click', () => { saveHistory(); state.rotation += 15; draw(); });
  flipH.addEventListener('click', () => { saveHistory(); state.flipH *= -1; draw(); });
  flipV.addEventListener('click', () => { saveHistory(); state.flipV *= -1; draw(); });

  downloadBtn.addEventListener('click', download);
  resetBtn.addEventListener('click', () => { if (!img) return; saveHistory(); resetTransforms(false); draw(); });
  undoBtn.addEventListener('click', () => {
    if (historyStack.length === 0) return alert("Nothing to undo.");
    const lastState = historyStack.pop();
    const undoImg = new Image();
    undoImg.onload = () => {
      img = undoImg;
      resetTransforms(false);
      draw();
    };
    undoImg.src = lastState;
  });

  startCrop.addEventListener('click', startCropMode);
  cancelCrop.addEventListener('click', cancelCropMode);
  applyCrop.addEventListener('click', applyCropMode);

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (!img) return;
    if (e.key === 'r') { saveHistory(); state.rotation += 90; draw(); }
    if (e.key === 'R') { saveHistory(); state.rotation -= 90; draw(); }
    if (e.key === 'h') { saveHistory(); state.flipH *= -1; draw(); }
    if (e.key === 'v') { saveHistory(); state.flipV *= -1; draw(); }
  });

  // Initial blank canvas
  canvas.width = 800;
  canvas.height = 500;
  ctx.fillStyle = '#071224';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#9aa4b2';
  ctx.font = '16px Inter, system-ui, Arial';
  ctx.textAlign = 'center';
  ctx.fillText('Upload an image to begin', canvas.width / 2, canvas.height / 2);
})();
