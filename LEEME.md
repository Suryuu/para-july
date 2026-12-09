# Para July · carta interactiva en acuarela

Versión nueva de la carta de cumpleaños de July (1 de octubre), en su propio repositorio, separada de la carta original.

Se publica con GitHub Pages en `https://suryuu.github.io/para-july/`.

## Estructura

```
index.html          La carta: sobre, lectura, amanecer, jardín y postal
favicon.svg         Icono de tulipán para la pestaña
assets/             Vista previa para WhatsApp (og-july.jpg) e icono (icono-tulipan.png)
css/                Estilos (tokens, base, escenas, interacciones)
js/                 Un módulo por acto, coordinados por main.js
imagenes/           Ilustración del grupo y personajes opcionales
```

No necesita instalar nada ni compilar: son archivos HTML, CSS y JavaScript normales.

## Activar GitHub Pages

En el repositorio: **Settings → Pages → Build and deployment → Source: Deploy from a branch**, rama `main`, carpeta `/ (root)`, **Save**. En 1 o 2 minutos aparece la dirección pública.

## Personajes (opcional)

Si subes estos archivos a la carpeta `imagenes/`, aparecen solos:

- `imagenes/cinnamoroll.png`
- `imagenes/hellokitty.png`
- `imagenes/mymelody.png`

Los nombres van en minúsculas y sin espacios. Si falta alguno, su espacio no se muestra.

## Música (opcional)

Si subes `musica.mp3` junto a `index.html`, sonará suavemente al abrir el sobre y aparecerá un botón "Música" para pausarla.

## Vista previa al compartir

`index.html` ya apunta a `https://suryuu.github.io/para-july/assets/og-july.jpg`, la dirección completa que necesita WhatsApp. Si algún día cambias el nombre del repositorio, actualiza esas líneas.

Mientras no existan `musica.mp3` o los PNG de personajes, el navegador puede mostrar avisos 404 en la consola. Son esperados y no afectan a la carta.
