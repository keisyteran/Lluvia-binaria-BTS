# Lluvia binaria · BTS
# 

Animación web de una lluvia de unos y ceros (estilo código binario cayendo). Al presionar **Enter**, las mismas gotas que caen se van deteniendo y arman una imagen hecha solo de `0` y `1`.

Tiene dos versiones:

| Página | Qué arma |
|---|---|
| `index.html` | **Contornos:** los 7 integrantes de BTS de la foto como un dibujo de líneas, con el contorno de cada una en verde brillante y sus rasgos (ojos, cejas, boca, pelo, cuello de camisa, corbata…) con dígitos finos. |
| `foto-completa.html` | **Foto completa:** la foto entera, con fondo y colores reales, como un mosaico de dígitos. |

Ya armada, la imagen se ve "viva": los dígitos siguen cambiando entre 0 y 1.

## Controles

| Tecla / acción | Qué hace |
|---|---|
| **Enter** (o clic / toque en pantalla) | Arma la imagen con la lluvia; otra vez, la suelta y vuelve la lluvia. |
| **V** | Cambia entre la versión de contornos y la de foto completa. |
| **I** o botón **Cambiar imagen** | Elige otra imagen de tu computadora. |
| Arrastrar y soltar una imagen | También cambia la imagen. |
| Botón **Volver a BTS** | Regresa a la foto original. |

- La última imagen elegida se recuerda al recargar la página (se guarda en el navegador, en `localStorage`).
- Con una imagen propia, la versión de contornos calcula sola el contorno (separa figura y fondo usando el color de los bordes) y los rasgos. Sale mejor con fondos lisos.
- Las imágenes no se suben a ningún lado: todo se procesa en el navegador.
- Los botones se ocultan solos tras unos segundos sin mover el ratón.

## Cómo abrirla

- **En tu computadora:** abre `index.html` con doble clic (Chrome o Edge). No necesita servidor ni instalación.


## Estructura

```
index.html                  versión contornos
foto-completa.html          versión foto completa
js/
  lluvia-binaria.js         animación de contornos + rasgos
  lluvia-foto-completa.js   animación de la foto completa
  imagen-configurable.js    botón "Cambiar imagen", arrastrar y soltar, tecla I
img/
  imagen.jpg                foto original de BTS
  foto-data.js              la misma foto embebida (base64), para que funcione con doble clic
  siluetas-data.js          siluetas de las 7 personas embebidas (base64)
  siluetas.png              mapa de siluetas (un gris por persona) — fuente de siluetas-data.js
  siluetas-poligonos.json   contornos trazados a mano sobre imagen.jpg — fuente de siluetas.png
```

`foto-data.js` y `siluetas-data.js` existen porque los navegadores no dejan leer los píxeles de una imagen cargada desde un archivo local (`file://`); al llevar la imagen dentro del código, la página funciona también con doble clic.

## Ajustes rápidos

Al principio de cada archivo de `js/` hay una sección **Configuración** con los valores que se pueden cambiar: tamaño de los dígitos, velocidad de la lluvia, duración del armado (`DURACION_ARMADO`), colores, cantidad de rasgos (`RASGOS_PORCENTAJE`), etc.
