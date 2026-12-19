/*
 * Imagen configurable para la lluvia binaria (compartido por index.html y foto-completa.html).
 *  - Botón "Cambiar imagen" (o tecla I) -> elige una imagen de tu computadora.
 *  - También se puede arrastrar y soltar una imagen sobre la página.
 *  - Botón "Volver a BTS" -> vuelve a la foto por defecto.
 *  - La última imagen elegida se recuerda (localStorage) al recargar o al cambiar de versión.
 *  - Los botones se ocultan solos tras unos segundos sin mover el ratón.
 * Todo ocurre en el navegador: no se sube nada a ningún servidor y funciona con doble clic.
 *
 * Uso: ImagenConfigurable.iniciar(alCambiar)  ->  alCambiar(imagen | null)
 *      (null = usar la foto de BTS por defecto)
 */
(() => {
  'use strict';

  const CLAVE = 'lluviaBinaria.imagen';
  const LADO_MAX = 1600;        // la imagen se reduce a este lado máximo (rendimiento y espacio)
  const OCULTAR_TRAS = 3000;    // ms sin mover el ratón para ocultar los botones

  const css = `
    #ic-panel { position: fixed; top: 12px; right: 12px; display: flex; gap: 8px; z-index: 10;
      transition: opacity .5s ease; font: 12px/1 Consolas, "Courier New", monospace; }
    #ic-panel.ic-oculto { opacity: 0; pointer-events: none; }
    #ic-panel button { background: rgba(0,20,0,.75); color: #6f6; border: 1px solid #2a2; border-radius: 4px;
      padding: 7px 10px; cursor: pointer; font: inherit; letter-spacing: .05em; }
    #ic-panel button:hover { background: rgba(0,60,0,.9); color: #bfb; }
    #ic-soltar { position: fixed; inset: 0; z-index: 20; display: none; align-items: center; justify-content: center;
      background: rgba(0,0,0,.7); border: 3px dashed #3f3; color: #6f6;
      font: 20px Consolas, "Courier New", monospace; letter-spacing: .15em; pointer-events: none; }
    #ic-soltar.ic-visible { display: flex; }
    #ic-aviso { position: fixed; top: 54px; right: 12px; z-index: 10; color: #9f9; background: rgba(0,20,0,.8);
      border: 1px solid #2a2; border-radius: 4px; padding: 6px 10px; font: 12px Consolas, "Courier New", monospace;
      opacity: 0; transition: opacity .4s ease; pointer-events: none; max-width: 60vw; }
    #ic-aviso.ic-visible { opacity: 1; }
  `;

  function crearUI() {
    const estilo = document.createElement('style');
    estilo.textContent = css;
    document.head.appendChild(estilo);

    const panel = document.createElement('div');
    panel.id = 'ic-panel';
    panel.innerHTML = '<button id="ic-cambiar" tabindex="-1" title="Tecla I · también puedes arrastrar una imagen">Cambiar imagen (I)</button>' +
                      '<button id="ic-bts" tabindex="-1" title="Volver a la foto de BTS">Volver a BTS</button>';
    const entrada = document.createElement('input');
    entrada.type = 'file';
    entrada.accept = 'image/*';
    entrada.style.display = 'none';
    const soltar = document.createElement('div');
    soltar.id = 'ic-soltar';
    soltar.textContent = 'SUELTA LA IMAGEN AQUÍ';
    const aviso = document.createElement('div');
    aviso.id = 'ic-aviso';
    document.body.append(panel, entrada, soltar, aviso);
    return { panel, entrada, soltar, aviso, btnCambiar: panel.querySelector('#ic-cambiar'), btnBts: panel.querySelector('#ic-bts') };
  }

  function cargarImagen(src) {
    return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = mal; i.src = src; });
  }

  // reduce la imagen (si es grande) y la devuelve como JPEG en data URL (se puede guardar y cargar)
  async function normalizar(img) {
    const k = Math.min(1, LADO_MAX / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * k));
    c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext('2d');
    g.fillStyle = '#000';               // fondo negro para PNG con transparencia
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.9);
  }

  function iniciar(alCambiar) {
    const ui = crearUI();
    let timerAviso = 0, timerOcultar = 0;

    const avisar = (texto) => {
      ui.aviso.textContent = texto;
      ui.aviso.classList.add('ic-visible');
      clearTimeout(timerAviso);
      timerAviso = setTimeout(() => ui.aviso.classList.remove('ic-visible'), 3500);
    };
    const mostrarPanel = () => {
      ui.panel.classList.remove('ic-oculto');
      clearTimeout(timerOcultar);
      timerOcultar = setTimeout(() => ui.panel.classList.add('ic-oculto'), OCULTAR_TRAS);
    };
    const actualizarBotones = (personal) => { ui.btnBts.style.display = personal ? '' : 'none'; };

    async function usarArchivo(archivo) {
      if (!archivo || !/^image\//.test(archivo.type)) { avisar('Ese archivo no es una imagen'); return; }
      try {
        const original = await cargarImagen(URL.createObjectURL(archivo));
        const datos = await normalizar(original);
        URL.revokeObjectURL(original.src);
        const img = await cargarImagen(datos);
        let guardada = true;
        try { localStorage.setItem(CLAVE, datos); } catch (e) { guardada = false; }
        actualizarBotones(true);
        alCambiar(img);
        avisar(`Imagen: ${archivo.name}` + (guardada ? '' : ' (no se pudo recordar: es muy grande)'));
      } catch (e) {
        avisar('No se pudo abrir la imagen');
      }
    }

    function volverABts() {
      try { localStorage.removeItem(CLAVE); } catch (e) { /* sin almacenamiento */ }
      actualizarBotones(false);
      alCambiar(null);
      avisar('Imagen: foto de BTS');
    }

    ui.btnCambiar.addEventListener('click', () => { ui.btnCambiar.blur(); ui.entrada.click(); });
    ui.btnBts.addEventListener('click', () => { ui.btnBts.blur(); volverABts(); });
    ui.entrada.addEventListener('change', () => { usarArchivo(ui.entrada.files[0]); ui.entrada.value = ''; });

    // arrastrar y soltar
    let arrastres = 0;
    window.addEventListener('dragenter', e => { e.preventDefault(); arrastres++; ui.soltar.classList.add('ic-visible'); });
    window.addEventListener('dragover', e => e.preventDefault());
    window.addEventListener('dragleave', () => { if (--arrastres <= 0) { arrastres = 0; ui.soltar.classList.remove('ic-visible'); } });
    window.addEventListener('drop', e => {
      e.preventDefault();
      arrastres = 0;
      ui.soltar.classList.remove('ic-visible');
      usarArchivo(e.dataTransfer.files[0]);
    });

    // tecla I
    window.addEventListener('keydown', e => {
      if ((e.key === 'i' || e.key === 'I') && !e.repeat) ui.entrada.click();
    });

    // botones visibles solo al mover el ratón
    window.addEventListener('mousemove', mostrarPanel);
    mostrarPanel();

    // imagen recordada de la vez anterior
    let guardada = null;
    try { guardada = localStorage.getItem(CLAVE); } catch (e) { /* sin almacenamiento */ }
    actualizarBotones(!!guardada);
    if (guardada) {
      cargarImagen(guardada).then(img => alCambiar(img)).catch(() => volverABts());
    }
  }

  window.ImagenConfigurable = { iniciar };
})();
