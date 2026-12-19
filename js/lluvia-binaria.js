/*
 * Lluvia binaria (0 y 1). Al presionar Enter, las mismas gotas que ya están cayendo
 * se van deteniendo en su lugar y dibujan, como un dibujo de líneas hecho con dígitos,
 * a las 7 personas de img/imagen.jpg: el contorno de cada una (dígitos grandes y brillantes)
 * y sus rasgos (ojos, cejas, nariz, boca, pelo, cuello de camisa, corbata...) con dígitos finos.
 * Los dígitos fijos siguen cambiando 0<->1 de a poco, para que las figuras se vean vivas.
 * Enter otra vez -> los dígitos se sueltan y vuelve la lluvia normal.
 * Clic / toque en pantalla hace lo mismo que Enter.  Tecla V: versión con la foto completa.
 * Botón "Cambiar imagen" / tecla I / arrastrar una imagen: usa otra imagen (ver imagen-configurable.js);
 * su contorno y rasgos se calculan automáticamente.
 */
(() => {
  'use strict';

  // ---------- Configuración ----------
  const MASCARA_SRC = window.SILUETAS_DATA || 'img/siluetas.png'; // gris 32*n = persona n; negro = fondo
  const FOTO_SRC = window.FOTO_DATA || 'img/imagen.jpg';
  const FUENTE = 12;                 // tamaño de los dígitos de la lluvia y del contorno (px)
  const CELDA = 12;                  // rejilla de la lluvia (px)
  const SUB = 2;                     // rasgos: cada celda se divide en SUB x SUB dígitos finos (12/2 = 6 px)
  const TICK = 40;                   // ms por paso de la lluvia (una fila por paso)
  const AREA = { w: 0.96, h: 0.86 }; // fracción de pantalla que ocupa el dibujo
  const RASGOS_PORCENTAJE = 0.19;    // proporción de puntos (los de borde más fuerte) que se dibujan como rasgos
  const DURACION_ARMADO = 5000;      // ms aprox. en que se completa la figura
  const VERDE = '#3f3';              // color de la lluvia (el que le gusta)
  const VERDE_CABEZA = '#dfd';
  const VERDE_FIJO = '#b6ffb6';      // contorno: más brillante, con brillo
  const ALFA_LLUVIA_ARMADO = 0.3;    // la lluvia de fondo baja de intensidad mientras se ve la figura
  const FONT = `${FUENTE}px Consolas, "Courier New", monospace`;
  const FONT_FINA = `bold ${CELDA / SUB}px Consolas, "Courier New", monospace`;

  // ---------- Canvas ----------
  const canvas = document.getElementById('lienzo');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const capaLluvia = document.createElement('canvas'); // estela de la lluvia
  const ctxLluvia = capaLluvia.getContext('2d');
  const capaRasgos = document.createElement('canvas'); // dígitos finos ya asentados (se dibujan una vez)
  const ctxRasgos = capaRasgos.getContext('2d');

  let W = 0, H = 0, DPR = 1, cols = 0, filas = 0;
  let mascara = null, foto = null;            // las que se usan ahora
  let mascaraBase = null, fotoBase = null;    // siluetas a mano + foto de BTS (por defecto)
  let modo = 'lluvia'; // 'lluvia' | 'armando' | 'armada'
  let alfaLluvia = 1;
  let inicioArmado = 0;

  // ---------- Sprites del contorno ----------
  let sprites = [];
  function crearSprites() {
    const pad = 8, s = CELDA + pad * 2;
    sprites = ['0', '1'].map(d => {
      const c = document.createElement('canvas');
      c.width = c.height = Math.ceil(s * DPR);
      const g = c.getContext('2d');
      g.scale(DPR, DPR);
      g.font = `bold ${FONT}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = '#0f0';
      g.shadowBlur = 6;
      g.fillStyle = VERDE_FIJO;
      g.fillText(d, s / 2, s / 2);
      return { c, s };
    });
  }

  // ---------- Destinos ----------
  // tipo[celda]: 0 nada, 1 contorno, 2 solo rasgos.  rasgosDe[celda]: lista de dígitos finos {x, y, color}
  let tipo = new Uint8Array(0);
  let rasgosDe = new Map();
  let faltanCol = new Int32Array(0);
  let totalObjetivos = 0;

  function leerPixeles(img, w, h, suave) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = suave;
    if (suave) g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    return g.getImageData(0, 0, w, h).data;
  }


  // ---------- Máscara automática para una imagen elegida por el usuario ----------
  // Separa figura y fondo comparando cada punto con el color del borde de la imagen
  // (el fondo suele tocar los bordes), limpia ruido y rellena huecos. Devuelve un canvas
  // en el mismo formato que img/siluetas.png (gris 32 = figura, negro = fondo).
  // Si la separación no sale razonable, toda la imagen cuenta como figura: entonces
  // no hay contorno y solo se dibujan los rasgos (bordes) de la imagen.
  function mascaraAutomatica(img) {
    const L = 240;
    const k = L / Math.max(img.width, img.height);
    const w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k));
    const d = leerPixeles(img, w, h, true);
    const N = w * h;

    // color del fondo = mediana de los píxeles del borde (2 px de ancho)
    const borde = [[], [], []];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x > 1 && y > 1 && x < w - 2 && y < h - 2) continue;
      const i = (y * w + x) * 4;
      borde[0].push(d[i]); borde[1].push(d[i + 1]); borde[2].push(d[i + 2]);
    }
    const mediana = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
    const fondo = borde.map(mediana);
    const dist = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const dr = d[i * 4] - fondo[0], dg = d[i * 4 + 1] - fondo[1], db = d[i * 4 + 2] - fondo[2];
      dist[i] = Math.sqrt(dr * dr + dg * dg + db * db);
    }
    // umbral: más allá de lo que varía el propio borde
    const distBorde = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x > 1 && y > 1 && x < w - 2 && y < h - 2) continue;
      distBorde.push(dist[y * w + x]);
    }
    distBorde.sort((p, q) => p - q);
    const umbral = Math.max(45, distBorde[Math.floor(distBorde.length * 0.9)] * 1.3);

    let m = new Uint8Array(N);
    for (let i = 0; i < N; i++) m[i] = dist[i] > umbral ? 1 : 0;

    const morf = (a, r, dilatar) => {
      const o = new Uint8Array(N);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = dilatar ? 0 : 1;
        fuera: for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const xx = x + dx, yy = y + dy;
          const q = xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : a[yy * w + xx];
          if (dilatar && q) { v = 1; break fuera; }
          if (!dilatar && !q) { v = 0; break fuera; }
        }
        o[y * w + x] = v;
      }
      return o;
    };
    m = morf(morf(m, 1, false), 1, true);   // quita puntos sueltos
    m = morf(morf(m, 2, true), 2, false);   // une partes cercanas

    // conservar solo las piezas grandes
    const etiqueta = new Int32Array(N);
    const pila = [];
    let n = 0;
    for (let i = 0; i < N; i++) {
      if (!m[i] || etiqueta[i]) continue;
      n++;
      const piezas = [];
      pila.push(i); etiqueta[i] = n;
      while (pila.length) {
        const j = pila.pop(); piezas.push(j);
        const x = j % w;
        for (const q of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) {
          if (q >= 0 && q < N && m[q] && !etiqueta[q]) { etiqueta[q] = n; pila.push(q); }
        }
      }
      if (piezas.length < N * 0.015) for (const j of piezas) m[j] = 0;
    }

    // rellenar huecos (todo lo que no se alcanza desde el borde por el fondo es figura)
    const alcanzado = new Uint8Array(N);
    for (let x = 0; x < w; x++) { pila.push(x, (h - 1) * w + x); }
    for (let y = 0; y < h; y++) { pila.push(y * w, y * w + w - 1); }
    while (pila.length) {
      const j = pila.pop();
      if (alcanzado[j] || m[j]) continue;
      alcanzado[j] = 1;
      const x = j % w;
      if (x > 0) pila.push(j - 1);
      if (x < w - 1) pila.push(j + 1);
      if (j >= w) pila.push(j - w);
      if (j < N - w) pila.push(j + w);
    }
    let figura = 0;
    for (let i = 0; i < N; i++) { m[i] = alcanzado[i] ? 0 : 1; figura += m[i]; }
    const razonable = figura > N * 0.04 && figura < N * 0.9;

    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    const out = g.createImageData(w, h);
    for (let i = 0; i < N; i++) {
      const v = razonable ? (m[i] ? 32 : 0) : 32;
      out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = v;
      out.data[i * 4 + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    c.razonable = razonable;
    return c;
  }

  function construirDestinos() {
    tipo = new Uint8Array(cols * filas);
    faltanCol = new Int32Array(cols);
    rasgosDe = new Map();
    totalObjetivos = 0;
    if (!mascara || !foto) return;

    const esc = Math.min((W * AREA.w) / mascara.width, (H * AREA.h) / mascara.height);
    const mc = Math.max(1, Math.floor((mascara.width * esc) / CELDA));
    const mf = Math.max(1, Math.floor((mascara.height * esc) / CELDA));
    const c0 = Math.floor((cols - mc) / 2), f0 = Math.floor((filas - mf) / 2);
    const enPantalla = (c, f) => c >= 0 && f >= 0 && c < cols && f < filas;

    // --- 1) Contorno de cada persona (a nivel de celda de 12 px) ---
    const lab = leerPixeles(mascara, mc, mf, false);
    const et = (x, y) => Math.round(lab[(y * mc + x) * 4] / 32);
    const dentro = (x, y) => x >= 0 && y >= 0 && x < mc && y < mf;
    for (let y = 0; y < mf; y++) {
      for (let x = 0; x < mc; x++) {
        const l = et(x, y);
        if (!l) continue;
        // borde = junto al fondo o junto a alguien que está detrás (cada persona tiene su contorno)
        let borde = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (dentro(x + dx, y + dy) && et(x + dx, y + dy) < l) { borde = true; break; }
        }
        if (borde && enPantalla(c0 + x, f0 + y)) tipo[(c0 + x) * filas + (f0 + y)] = 1;
      }
    }

    // --- 2) Rasgos: bordes fuertes de la foto dentro de cada silueta (a nivel de dígito fino) ---
    const ms = mc * SUB, fs = mf * SUB;          // rejilla fina
    const pw = ms * 2, ph = fs * 2;              // la foto se analiza al doble de la rejilla fina
    const px = leerPixeles(foto, pw, ph, true);
    const lum = new Float32Array(pw * ph);
    for (let i = 0; i < pw * ph; i++) lum[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];

    // Sobel + supresión de no-máximos (líneas finas)
    const mag = new Float32Array(pw * ph), ang = new Uint8Array(pw * ph);
    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const i = y * pw + x;
        const gx = -lum[i - pw - 1] - 2 * lum[i - 1] - lum[i + pw - 1] + lum[i - pw + 1] + 2 * lum[i + 1] + lum[i + pw + 1];
        const gy = -lum[i - pw - 1] - 2 * lum[i - pw] - lum[i - pw + 1] + lum[i + pw - 1] + 2 * lum[i + pw] + lum[i + pw + 1];
        mag[i] = Math.hypot(gx, gy);
        const a = (Math.atan2(gy, gx) * 180 / Math.PI + 180) % 180;
        ang[i] = a < 22.5 || a >= 157.5 ? 0 : a < 67.5 ? 1 : a < 112.5 ? 2 : 3;
      }
    }
    const vecinos = [[1, 0], [1, 1], [0, 1], [-1, 1]];
    const fina = new Float32Array(ms * fs);
    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const i = y * pw + x, m = mag[i];
        if (!m) continue;
        const [dx, dy] = vecinos[ang[i]];
        if (m < mag[i + dy * pw + dx] || m < mag[i - dy * pw - dx]) continue;
        const j = ((y >> 1) * ms) + (x >> 1);
        if (m > fina[j]) fina[j] = m;
      }
    }

    // solo dentro de las siluetas y lejos de los bordes entre personas / fondo
    const labF = leerPixeles(mascara, ms, fs, false);
    const etF = (x, y) => (x < 0 || y < 0 || x >= ms || y >= fs) ? -1 : Math.round(labF[(y * ms + x) * 4] / 32);
    const candidatos = [];
    for (let y = 0; y < fs; y++) {
      for (let x = 0; x < ms; x++) {
        const l = etF(x, y);
        if (l <= 0) continue;
        let interior = true;
        for (let dy = -1; dy <= 1 && interior; dy++) for (let dx = -1; dx <= 1; dx++) {
          const q = etF(x + dx, y + dy);
          if (q !== -1 && q !== l) { interior = false; break; }
        }
        if (interior) candidatos.push(y * ms + x);
      }
    }
    if (candidatos.length) {
      const orden = candidatos.map(j => fina[j]).sort((a, b) => b - a);
      const umbral = Math.max(1, orden[Math.floor(orden.length * RASGOS_PORCENTAJE)] || 1);
      const maxM = orden[Math.floor(orden.length * 0.01)] || 1;
      const t = CELDA / SUB;
      for (const j of candidatos) {
        const m = fina[j];
        if (m < umbral) continue;
        const x = j % ms, y = (j / ms) | 0;
        const c = c0 + Math.floor(x / SUB), f = f0 + Math.floor(y / SUB);
        if (!enPantalla(c, f)) continue;
        const k = c * filas + f;
        const fuerza = Math.min(1, (m - umbral) / (maxM - umbral));
        const L = 42 + fuerza * 38; // más fuerte el borde -> más brillante
        const lista = rasgosDe.get(k) || [];
        lista.push({ x: c * CELDA + (x % SUB) * t + t / 2, y: f * CELDA + (y % SUB) * t + t / 2, color: `hsl(120,100%,${L | 0}%)` });
        rasgosDe.set(k, lista);
        if (!tipo[k]) tipo[k] = 2;
      }
    }

    for (let c = 0; c < cols; c++) for (let f = 0; f < filas; f++) {
      if (tipo[c * filas + f]) { faltanCol[c]++; totalObjetivos++; }
    }
  }

  // ---------- Gotas ----------
  let gotas = [];
  let fijosContorno = [];   // {c, f, d}
  let fijosRasgos = [];     // {x, y, color, d}
  let celdasFijas = [];     // índices de celda ya asentados (para soltarlos luego)
  let ocupado = new Uint8Array(0);

  function nuevaGota(c, fila, rapida) {
    return { c, f: fila, paso: rapida ? 2 : 1, lento: !rapida && Math.random() < 0.3 ? 2 : 1, espera: 0, d: Math.random() < 0.5 ? 1 : 0, extra: !!rapida };
  }

  function iniciarLluvia() {
    gotas = [];
    for (let c = 0; c < cols; c++) gotas.push(nuevaGota(c, -Math.floor(Math.random() * filas)));
    ctxLluvia.fillStyle = '#000';
    ctxLluvia.fillRect(0, 0, W, H);
  }

  function asentar(k, c, f, d) {
    ocupado[k] = 1;
    faltanCol[c]--;
    celdasFijas.push(k);
    if (tipo[k] === 1) fijosContorno.push({ c, f, d });
    const lista = rasgosDe.get(k);
    if (lista) {
      ctxRasgos.font = FONT_FINA;
      for (const r of lista) {
        r.d = Math.random() < 0.5 ? 1 : 0;
        ctxRasgos.fillStyle = r.color;
        ctxRasgos.fillText(r.d ? '1' : '0', r.x, r.y);
        fijosRasgos.push(r);
      }
    }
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
    let probFijar = 1;
    if (modo === 'armando') {
      // la lluvia se intensifica en las columnas que aún tienen huecos (cuantos más, más gotas)
      for (let c = 0; c < cols; c++) {
        const n = faltanCol[c];
        if (n > 0 && Math.random() < Math.min(0.9, 0.15 + n * 0.02)) gotas.push(nuevaGota(c, -1 - Math.floor(Math.random() * 4), true));
      }
      // al principio las gotas se detienen al azar (la figura aparece dispersa); al final, siempre
      probFijar = Math.min(1, 0.45 + transcurrido / DURACION_ARMADO);
    }

    const siguen = [];
    for (const g of gotas) {
      if (g.espera > 0) { g.espera--; siguen.push(g); continue; }
      if (tickN % g.lento !== 0) { siguen.push(g); continue; }

      let fija = false;
      for (let s = 0; s < g.paso; s++) {
        g.f++;
        g.d = Math.random() < 0.5 ? 1 : 0;
        if (modo === 'armando' && g.f >= 0 && g.f < filas) {
          const k = g.c * filas + g.f;
          if (tipo[k] && !ocupado[k] && Math.random() < probFijar) { asentar(k, g.c, g.f, g.d); fija = true; break; }
        }
        if (g.f >= 0) {
          ctxLluvia.fillStyle = Math.random() < 0.1 ? VERDE_CABEZA : VERDE;
          ctxLluvia.fillText(g.d ? '1' : '0', g.c * CELDA + CELDA / 2, g.f * CELDA + CELDA / 2);
        }
      }
      if (fija) continue; // la gota se quedó en la figura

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
      // red de seguridad: si algo quedó sin llenar mucho después del tiempo previsto, se completa
      if (transcurrido > DURACION_ARMADO * 1.6) {
        for (let c = 0; c < cols; c++) for (let f = 0; f < filas; f++) {
          const k = c * filas + f;
          if (tipo[k] && !ocupado[k]) asentar(k, c, f, Math.random() < 0.5 ? 1 : 0);
        }
      }
      if (celdasFijas.length >= totalObjetivos) modo = 'armada';
    }
  }

  // ---------- Transiciones ----------
  function limpiarFigura() {
    ocupado = new Uint8Array(cols * filas);
    faltanCol = new Int32Array(cols);
    for (let c = 0; c < cols; c++) for (let f = 0; f < filas; f++) if (tipo[c * filas + f]) faltanCol[c]++;
    fijosContorno = []; fijosRasgos = []; celdasFijas = [];
    ctxRasgos.clearRect(0, 0, W, H);
  }

  function empezarArmado(t) {
    modo = 'armando';
    inicioArmado = t;
    limpiarFigura();
    hint.classList.add('oculto');
  }

  function armarAlInstante() {
    modo = 'armada';
    limpiarFigura();
    for (let c = 0; c < cols; c++) for (let f = 0; f < filas; f++) {
      const k = c * filas + f;
      if (tipo[k]) asentar(k, c, f, Math.random() < 0.5 ? 1 : 0);
    }
  }

  function volverALluvia() {
    // cada celda asentada se suelta y sigue cayendo como gota normal
    for (const k of celdasFijas) {
      const g = nuevaGota(Math.floor(k / filas), k % filas, true);
      g.espera = Math.floor(Math.random() * 20);
      gotas.push(g);
    }
    fijosContorno = []; fijosRasgos = []; celdasFijas = [];
    ctxRasgos.clearRect(0, 0, W, H);
    modo = 'lluvia';
    hint.classList.remove('oculto');
  }

  function alternar() {
    if (!totalObjetivos) return;
    if (modo === 'lluvia') empezarArmado(performance.now());
    else volverALluvia();
  }

  // ---------- Bucle ----------
  let ultimoTick = 0, reloj = 0;
  function frame(t) {
    reloj = t;
    if (t - ultimoTick >= TICK) {
      ultimoTick = t - ultimoTick > TICK * 5 ? t : ultimoTick + TICK;
      pasoLluvia(t);
    }

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const alfaObjetivo = modo === 'lluvia' ? 1 : ALFA_LLUVIA_ARMADO;
    alfaLluvia += (alfaObjetivo - alfaLluvia) * 0.04;
    ctx.globalAlpha = alfaLluvia;
    ctx.drawImage(capaLluvia, 0, 0, W, H);
    ctx.globalAlpha = 1;

    // rasgos: siempre algunos dígitos cambian 0<->1 -> la figura "respira", se ve viva
    if (fijosRasgos.length) {
      ctxRasgos.font = FONT_FINA;
      const t6 = CELDA / SUB;
      for (let i = 0; i < 40; i++) {
        const r = fijosRasgos[(Math.random() * fijosRasgos.length) | 0];
        r.d ^= 1;
        ctxRasgos.clearRect(r.x - t6 / 2, r.y - t6 / 2, t6, t6);
        ctxRasgos.fillStyle = r.color;
        ctxRasgos.fillText(r.d ? '1' : '0', r.x, r.y);
      }
    }
    ctx.drawImage(capaRasgos, 0, 0, W, H);

    // contorno con brillo
    for (let i = 0; i < fijosContorno.length; i++) {
      const p = fijosContorno[i];
      if (Math.random() < 0.004) p.d ^= 1;
      const sp = sprites[p.d];
      ctx.drawImage(sp.c, p.c * CELDA + CELDA / 2 - sp.s / 2, p.f * CELDA + CELDA / 2 - sp.s / 2, sp.s, sp.s);
    }
    requestAnimationFrame(frame);
  }

  // ---------- Tamaño / responsive ----------
  function redimensionar() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    for (const [c, g] of [[canvas, ctx], [capaLluvia, ctxLluvia], [capaRasgos, ctxRasgos]]) {
      c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
      g.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    ctxRasgos.textAlign = 'center';
    ctxRasgos.textBaseline = 'middle';
    cols = Math.ceil(W / CELDA);
    filas = Math.ceil(H / CELDA);
    construirDestinos();
    crearSprites();
    iniciarLluvia();
    if (modo !== 'lluvia') armarAlInstante();
    else limpiarFigura();
  }

  let timerResize = 0;
  window.addEventListener('resize', () => {
    clearTimeout(timerResize);
    timerResize = setTimeout(redimensionar, 150);
  });

  // ---------- Entrada ----------
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); alternar(); }
    else if ((e.key === 'v' || e.key === 'V') && !e.repeat) location.href = 'foto-completa.html'; // otra versión
  });
  canvas.addEventListener('pointerdown', alternar);

  // ---------- Arranque ----------
  function cargar(src) {
    return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
  }
  Promise.all([cargar(MASCARA_SRC), cargar(FOTO_SRC)])
    .then(([m, f]) => {
      mascaraBase = m; fotoBase = f;
      if (!foto) { mascara = m; foto = f; redimensionar(); }
    })
    .catch(() => { hint.textContent = 'No se pudieron cargar las imágenes'; });

  // imagen configurable: para una imagen elegida, contorno y rasgos se calculan solos;
  // con null se vuelve a la foto de BTS y sus 7 siluetas trazadas a mano
  if (window.ImagenConfigurable) {
    window.ImagenConfigurable.iniciar(nueva => {
      if (nueva) { foto = nueva; mascara = mascaraAutomatica(nueva); }
      else { foto = fotoBase; mascara = mascaraBase; }
      modo = 'lluvia';
      redimensionar();
      if (totalObjetivos) empezarArmado(performance.now());
    });
  }

  redimensionar(); // la lluvia arranca aunque las imágenes aún no hayan cargado
  requestAnimationFrame(frame);
})();
