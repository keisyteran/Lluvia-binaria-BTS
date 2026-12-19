/*
 * Versión 2: la foto img/imagen.jpg COMPLETA (con fondo) hecha de 0 y 1.
 * Lluvia binaria verde de 12 px; al presionar Enter las gotas se van deteniendo y,
 * donde se detiene cada una, aparece ese trozo de la foto como 2x2 dígitos finos (6 px)
 * con el color real de la foto. En unos 5-6 s queda la foto entera, fiel al original.
 * Ya armada, los dígitos siguen cambiando 0<->1 (se ve viva).
 * Enter / clic: vuelve a la lluvia.  Tecla V: cambia a la otra versión (contornos).
 * Botón "Cambiar imagen" / tecla I / arrastrar una imagen: usa otra imagen (ver imagen-configurable.js).
 */
(() => {
  'use strict';

  // ---------- Configuración ----------
  const FOTO_SRC = window.FOTO_DATA || 'img/imagen.jpg';
  const FUENTE = 12;                 // dígitos de la lluvia (px)
  const CELDA = 12;                  // rejilla de la lluvia (px)
  const SUB = 2;                     // cada celda muestra SUB x SUB dígitos finos de la foto (6 px)
  const TICK = 40;                   // ms por paso de la lluvia
  const AREA = { w: 0.98, h: 0.92 }; // fracción de pantalla que ocupa la foto
  const DURACION_ARMADO = 5000;      // ms aprox. en que se completa la foto
  const FONDO_TONO = 0.42;           // brillo del recuadro de color detrás de cada dígito (fidelidad)
  const DIGITO_TONO = 1.35;          // brillo del dígito respecto al color de la foto
  const VERDE = '#3f3';
  const VERDE_CABEZA = '#dfd';
  const ALFA_LLUVIA_ARMADO = 0.3;
  const FONT = `${FUENTE}px Consolas, "Courier New", monospace`;
  const T = CELDA / SUB;
  const FONT_FINA = `bold ${T + 1}px Consolas, "Courier New", monospace`;

  // ---------- Canvas ----------
  const canvas = document.getElementById('lienzo');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const capaLluvia = document.createElement('canvas');
  const ctxLluvia = capaLluvia.getContext('2d');
  const capaFoto = document.createElement('canvas');   // trozos de foto ya asentados
  const ctxFoto = capaFoto.getContext('2d');

  let W = 0, H = 0, DPR = 1, cols = 0, filas = 0;
  let fotoBase = null;      // la foto de BTS (por defecto)
  let fotoPersonal = null;  // imagen elegida por el usuario (botón "Cambiar imagen")
  let modo = 'lluvia'; // 'lluvia' | 'armando' | 'armada'
  let alfaLluvia = 1, inicioArmado = 0;

  // ---------- Destinos: todas las celdas que cubre la foto ----------
  let c0 = 0, f0 = 0, mc = 0, mf = 0;
  let colorFondo = [], colorDigito = []; // por dígito fino (índice en la rejilla fina ms x fs)
  let digitos = new Uint8Array(0);
  let esObjetivo = new Uint8Array(0);
  let faltanCol = new Int32Array(0);
  let totalObjetivos = 0;

  function construirDestinos() {
    esObjetivo = new Uint8Array(cols * filas);
    faltanCol = new Int32Array(cols);
    totalObjetivos = 0;
    const foto = fotoPersonal || fotoBase;
    if (!foto) return;

    const esc = Math.min((W * AREA.w) / foto.width, (H * AREA.h) / foto.height);
    mc = Math.max(1, Math.floor((foto.width * esc) / CELDA));
    mf = Math.max(1, Math.floor((foto.height * esc) / CELDA));
    c0 = Math.floor((cols - mc) / 2); f0 = Math.floor((filas - mf) / 2);

    // foto reducida a 1 píxel por dígito fino (promedia colores)
    const ms = mc * SUB, fs = mf * SUB;
    const oc = document.createElement('canvas');
    oc.width = ms; oc.height = fs;
    const g = oc.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(foto, 0, 0, ms, fs);
    const d = g.getImageData(0, 0, ms, fs).data;
    colorFondo = new Array(ms * fs);
    colorDigito = new Array(ms * fs);
    digitos = new Uint8Array(ms * fs);
    for (let i = 0; i < ms * fs; i++) {
      const r = d[i * 4], gr = d[i * 4 + 1], b = d[i * 4 + 2];
      colorFondo[i] = `rgb(${r * FONDO_TONO | 0},${gr * FONDO_TONO | 0},${b * FONDO_TONO | 0})`;
      const k = DIGITO_TONO, extra = 18; // los tonos muy oscuros también dejan ver el dígito
      colorDigito[i] = `rgb(${Math.min(255, r * k + extra) | 0},${Math.min(255, gr * k + extra) | 0},${Math.min(255, b * k + extra) | 0})`;
      digitos[i] = Math.random() < 0.5 ? 1 : 0;
    }

    for (let x = 0; x < mc; x++) for (let y = 0; y < mf; y++) {
      const c = c0 + x, f = f0 + y;
      if (c < 0 || f < 0 || c >= cols || f >= filas) continue;
      esObjetivo[c * filas + f] = 1;
      faltanCol[c]++;
      totalObjetivos++;
    }
  }

  // dibuja el trozo de foto de una celda: SUB x SUB dígitos finos con su color
  function pintarDigito(sx, sy) {
    const ms = mc * SUB;
    const i = sy * ms + sx;
    const x = (c0 * SUB + sx) * T, y = (f0 * SUB + sy) * T;
    ctxFoto.fillStyle = colorFondo[i];
    ctxFoto.fillRect(x, y, T, T);
    ctxFoto.fillStyle = colorDigito[i];
    ctxFoto.fillText(digitos[i] ? '1' : '0', x + T / 2, y + T / 2 + 0.5);
  }
  function pintarCelda(c, f) {
    const x0 = (c - c0) * SUB, y0 = (f - f0) * SUB;
    for (let dy = 0; dy < SUB; dy++) for (let dx = 0; dx < SUB; dx++) pintarDigito(x0 + dx, y0 + dy);
  }

  // ---------- Gotas ----------
  let gotas = [];
  let ocupado = new Uint8Array(0);
  let celdasFijas = [];
  let pendientes = [], totalCol = new Int32Array(0);

  function nuevaGota(c, fila, rapida) {
    return { c, f: fila, paso: rapida ? 2 : 1, lento: !rapida && Math.random() < 0.3 ? 2 : 1, espera: 0, d: Math.random() < 0.5 ? 1 : 0, extra: !!rapida };
  }

  function iniciarLluvia() {
    gotas = [];
    for (let c = 0; c < cols; c++) gotas.push(nuevaGota(c, -Math.floor(Math.random() * filas)));
    ctxLluvia.fillStyle = '#000';
    ctxLluvia.fillRect(0, 0, W, H);
  }

  function asentar(k, c, f) {
    ocupado[k] = 1;
    faltanCol[c]--;
    celdasFijas.push(k);
    pintarCelda(c, f);
  }

  let tickN = 0;
  function pasoLluvia(t) {
    tickN++;
    ctxLluvia.fillStyle = 'rgba(0,0,0,0.09)';
    ctxLluvia.fillRect(0, 0, W, H);
    ctxLluvia.font = FONT;
    ctxLluvia.textAlign = 'center';
    ctxLluvia.textBaseline = 'middle';

    const transcurrido = t - inicioArmado;
    if (modo === 'armando') {
      // En cada columna salen gotas extra; cada una lleva asignada una celda al azar de la foto
      // y se detiene justo ahí. Así la foto aparece en puntos dispersos por todo el encuadre y se
      // completa a ritmo parejo (todas las celdas asignadas al 70% de DURACION_ARMADO).
      const avance = Math.min(1, transcurrido / (DURACION_ARMADO * 0.7));
      for (let c = 0; c < cols; c++) {
        const lista = pendientes[c];
        if (!lista || !lista.length) continue;
        const debe = Math.ceil(totalCol[c] * avance) - (totalCol[c] - lista.length);
        for (let i = 0; i < debe && lista.length; i++) {
          const g = nuevaGota(c, -1 - Math.floor(Math.random() * 4), true);
          g.meta = lista.pop();
          gotas.push(g);
        }
      }
    }

    const siguen = [];
    for (const g of gotas) {
      if (g.espera > 0) { g.espera--; siguen.push(g); continue; }
      if (tickN % g.lento !== 0) { siguen.push(g); continue; }
      let fija = false;
      for (let s = 0; s < g.paso; s++) {
        g.f++;
        g.d = Math.random() < 0.5 ? 1 : 0;
        if (g.meta !== undefined && g.f >= g.meta) {
          const k = g.c * filas + g.meta;
          if (modo === 'armando' && !ocupado[k]) { g.f = g.meta; asentar(k, g.c, g.f); fija = true; break; }
          g.meta = undefined; // se volvió a la lluvia antes de llegar: sigue cayendo
        }
        if (g.f >= 0) {
          ctxLluvia.fillStyle = Math.random() < 0.1 ? VERDE_CABEZA : VERDE;
          ctxLluvia.fillText(g.d ? '1' : '0', g.c * CELDA + CELDA / 2, g.f * CELDA + CELDA / 2);
        }
      }
      if (fija) continue;
      if (g.f > filas) {
        if (g.extra || (gotas.length > cols * 1.2 && Math.random() < 0.5)) continue;
        g.f = -Math.floor(Math.random() * 20);
        g.lento = Math.random() < 0.3 ? 2 : 1;
      }
      siguen.push(g);
    }
    gotas = siguen;
    if (gotas.length < cols) {
      const tiene = new Uint8Array(cols);
      for (const g of gotas) if (!g.extra) tiene[g.c] = 1;
      for (let c = 0; c < cols; c++) if (!tiene[c]) gotas.push(nuevaGota(c, -Math.floor(Math.random() * 20)));
    }

    if (modo === 'armando') {
      if (transcurrido > DURACION_ARMADO * 1.6) { // red de seguridad
        for (let c = 0; c < cols; c++) for (let f = 0; f < filas; f++) {
          const k = c * filas + f;
          if (esObjetivo[k] && !ocupado[k]) asentar(k, c, f);
        }
      }
      if (celdasFijas.length >= totalObjetivos) modo = 'armada';
    }
  }

  // ---------- Transiciones ----------
  function limpiarFoto() {
    ocupado = new Uint8Array(cols * filas);
    faltanCol = new Int32Array(cols);
    for (let c = 0; c < cols; c++) for (let f = 0; f < filas; f++) if (esObjetivo[c * filas + f]) faltanCol[c]++;
    celdasFijas = [];
    ctxFoto.clearRect(0, 0, W, H);
    // celdas de cada columna en orden aleatorio (a dónde irá cada gota)
    pendientes = []; totalCol = new Int32Array(cols);
    for (let c = 0; c < cols; c++) {
      const lista = [];
      for (let f = 0; f < filas; f++) if (esObjetivo[c * filas + f]) lista.push(f);
      for (let i = lista.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [lista[i], lista[j]] = [lista[j], lista[i]]; }
      pendientes.push(lista); totalCol[c] = lista.length;
    }
  }

  function empezarArmado(t) {
    modo = 'armando';
    inicioArmado = t;
    limpiarFoto();
    hint.classList.add('oculto');
  }

  function armarAlInstante() {
    modo = 'armada';
    limpiarFoto();
    for (let c = 0; c < cols; c++) for (let f = 0; f < filas; f++) {
      const k = c * filas + f;
      if (esObjetivo[k]) asentar(k, c, f);
    }
  }

  function volverALluvia() {
    for (const k of celdasFijas) {
      const g = nuevaGota(Math.floor(k / filas), k % filas, true);
      g.espera = Math.floor(Math.random() * 20);
      gotas.push(g);
    }
    celdasFijas = [];
    ctxFoto.clearRect(0, 0, W, H);
    modo = 'lluvia';
    hint.classList.remove('oculto');
  }

  function alternar() {
    if (!totalObjetivos) return;
    if (modo === 'lluvia') empezarArmado(performance.now());
    else volverALluvia();
  }

  // ---------- Bucle ----------
  let ultimoTick = 0;
  function frame(t) {
    if (t - ultimoTick >= TICK) {
      ultimoTick = t - ultimoTick > TICK * 5 ? t : ultimoTick + TICK;
      pasoLluvia(t);
    }

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    alfaLluvia += ((modo === 'lluvia' ? 1 : ALFA_LLUVIA_ARMADO) - alfaLluvia) * 0.04;
    ctx.globalAlpha = alfaLluvia;
    ctx.drawImage(capaLluvia, 0, 0, W, H);
    ctx.globalAlpha = 1;

    // foto viva: algunos dígitos asentados cambian 0<->1 en cada cuadro
    if (celdasFijas.length) {
      ctxFoto.font = FONT_FINA;
      for (let i = 0; i < 120; i++) {
        const k = celdasFijas[(Math.random() * celdasFijas.length) | 0];
        const c = Math.floor(k / filas), f = k % filas;
        const sx = (c - c0) * SUB + ((Math.random() * SUB) | 0), sy = (f - f0) * SUB + ((Math.random() * SUB) | 0);
        digitos[sy * mc * SUB + sx] ^= 1;
        pintarDigito(sx, sy);
      }
    }
    ctx.drawImage(capaFoto, 0, 0, W, H);
    requestAnimationFrame(frame);
  }

  // ---------- Tamaño / responsive ----------
  function redimensionar() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    for (const [c, g] of [[canvas, ctx], [capaLluvia, ctxLluvia], [capaFoto, ctxFoto]]) {
      c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    ctxFoto.font = FONT_FINA;
    ctxFoto.textAlign = 'center';
    ctxFoto.textBaseline = 'middle';
    cols = Math.ceil(W / CELDA);
    filas = Math.ceil(H / CELDA);
    construirDestinos();
    iniciarLluvia();
    if (modo !== 'lluvia') armarAlInstante();
    else limpiarFoto();
  }

  let timerResize = 0;
  window.addEventListener('resize', () => {
    clearTimeout(timerResize);
    timerResize = setTimeout(redimensionar, 150);
  });

  // ---------- Entrada ----------
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); alternar(); }
    else if ((e.key === 'v' || e.key === 'V') && !e.repeat) location.href = 'index.html';
  });
  canvas.addEventListener('pointerdown', alternar);

  // ---------- Arranque ----------
  const img = new Image();
  img.onload = () => { fotoBase = img; if (!fotoPersonal) redimensionar(); };
  img.onerror = () => { hint.textContent = 'No se pudo cargar la foto'; };
  img.src = FOTO_SRC;

  // imagen configurable: al elegir una, la lluvia la arma de inmediato
  if (window.ImagenConfigurable) {
    window.ImagenConfigurable.iniciar(nueva => {
      fotoPersonal = nueva;
      modo = 'lluvia';
      redimensionar();
      if (totalObjetivos) empezarArmado(performance.now());
    });
  }

  redimensionar();
  requestAnimationFrame(frame);
})();
