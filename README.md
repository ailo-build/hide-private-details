# Tapa tus datos antes de compartir

Tapa lo privado en un PDF o una foto y guarda una copia donde ya no está. Tu archivo no sale de tu dispositivo.

<sub><a href="README.en.md">English</a></sub>

![Un estado de cuenta inventado con el correo y el teléfono tapados](docs/screen-es.webp)

## Empezar

Necesitas Node 20 o superior. No hay nada que instalar:

```
npm start
```

Abre la dirección que aparece, casi siempre <http://localhost:8080>.

## Tu propia copia

Son solo archivos, sin servidor ni cuentas. Súbelos a cualquier hosting, incluso dentro de una carpeta de un sitio que ya tengas. En GitHub Pages funciona tal cual.

Después de la primera visita también abre sin conexión. Los navegadores solo lo permiten con `https`.

## Qué puedes cambiar

| Qué | Dónde |
|---|---|
| Cada palabra de la pantalla, en español e inglés | `app/tachar/textos.json` |
| Los colores de la página | `app/base/base.css` y el principio de `app/taller/taller.css` |
| Qué propone tapar: cuentas, correos, teléfonos | `app/tachar/core/find.js` |
| Cómo se dibujan y se mueven las cajas | `app/tachar/core/covers.js` |
| Cómo se hace la copia y cómo se revisa | `app/tachar/core/build.js` |
| Cómo se reconoce un código QR | `app/tachar/core/qr.js` |
| El ejemplo inventado | `app/tachar/example.js` |

## Conviene saber

- La copia está hecha de imágenes: lo tapado no queda debajo, y su texto ya no se puede seleccionar ni buscar.
- Antes de guardar, busca en la copia lo que tapaste y comprueba que cada caja sea negra. Si algo falla, no la entrega.
- Las propuestas pueden dejar algo fuera. Revisa cada página: lo que no tapas sigue ahí.
- En una foto o un PDF escaneado no encuentra palabras. Ahí se tapa a mano.
- No guarda nada: al cerrar la página, todo se olvida. Tu archivo original no cambia.
- Abre hasta 200 páginas a la vez.
- La página no puede hablar con otros sitios.

## Créditos y licencia

Los PDF se abren con pdf.js, de [@mozilla](https://github.com/mozilla/pdf.js), y la copia se escribe con pdf-lib, en la versión de [@cantoo-scribe](https://github.com/cantoo-scribe/pdf-lib). La letra es Geist, de [@vercel](https://github.com/vercel/geist-font). Todo lo incluido, con su licencia, está en [THIRD_PARTY.md](THIRD_PARTY.md). Lo demás es MIT.
