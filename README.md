# LBDS Plugin Store

Mod del editor **Maker Studio** que trae el catálogo de [La Base de Sky](https://recursos.labasedesky.es) al proyecto abierto: instalar, actualizar, reparar y desinstalar plugins, gráficos y audio sin salir del editor.

El mod sigue el idioma del editor: se muestra en español si el editor está en español y en inglés en cualquier otro caso.

## Qué hace

- Diálogo **Tienda LBDS** con todos los recursos del catálogo, buscables y filtrables.
- Muestra el estado de cada recurso en tu proyecto: no instalado, instalado, instalado a mano o con actualización disponible.
- Instala, actualiza, reinstala, repara y desinstala desde el propio diálogo.
- Al hacer clic en la tarjeta se abre el **detalle** del recurso dentro del editor, con capturas ampliables, descripción, créditos, licencia, dependencias, novedades, instrucciones y los botones para instalarlo o actualizarlo sin tener que abrir la web.
- La pestaña **El Rincón de Kecleon** explora el banco de imágenes y audio sueltos del catálogo: búsqueda, filtro por etiqueta, vista de detalle con créditos y licencia, y un botón para añadir cada archivo al proyecto con la carpeta y el nombre editables (también permite actualizarlo o quitarlo). Si el archivo es tuyo, el detalle ofrece **Editar** y lleva a **Mis recursos**.
- La barra de filtros permite ordenar por nombre o por **más recientes** (última release publicada).
- En **Mis recursos** puedes editar la ficha de tus recursos sin salir del editor (nombre, descripción, instrucciones, etiquetas, créditos, licencia, web, URL de herramienta externa y capturas que conservar o subir), subir una versión nueva, vincular a GitLab los recursos enviados con Discord y gestionar **Mis imágenes y audio**: editar la ficha, reemplazar el archivo o pedir la baja.
- La pestaña **Enviar** acepta los tres tipos de la web (plugin, gráficos, audio y herramienta externa), con instrucciones en Markdown (puedes pegar o arrastrar imágenes, que se insertan como `docs/capturas/N.ext`), y botón **Vista previa** antes de enviar. La vista previa renderiza el Markdown y separa las imágenes de las instrucciones de las capturas; mientras escribes se guarda un borrador automático de los textos (las imágenes y el ZIP no se guardan). También permite enviar una **imagen o sonido suelto** al Rincón de Kecleon (desde el disco o el proyecto abierto), con nombre, descripción, etiquetas, créditos, licencia, carpeta y nombre de archivo sugeridos, vista previa y borrador automático sin el archivo.
- Al enviar o subir una versión con un ZIP propio, basta con la carpeta del plugin: se coloca en `Plugins/` y, si falta el `meta.txt`, se crea con el nombre, la versión y los créditos del formulario.
- Al enviar o editar puedes declarar qué partes están hechas con IA (código, gráficos, audio o textos). La tienda y El Rincón de Kecleon las marcan con **Hecho con IA** y permiten ocultarlas.
- Si enviaste sin cuenta, el código de gestión se guarda en el editor y sirve para entrar en **Mis recursos** (escribe **Usar código**); con solo el código, guardar cambios puede pedir la verificación de la web.
- Si una operación toca plugins, ofrece abrir el juego en modo debug para que se compilen.
- Al arrancar el editor avisa, una sola vez por proyecto, de cuántas actualizaciones hay pendientes. El aviso lleva un botón **Ver** que abre la tienda.

## Requisitos

- **Maker Studio 1.12.0 o superior** (API de mods 1.0.5).
- Un proyecto de **La Base de Sky**: con `Game.ini`, `Data/Scripts.rxdata` y carpeta `Plugins/`. El mod también comprueba la versión de LBDS del proyecto.

## Cómo se usa

Abre **Mods → Tienda LBDS…**, pulsa el botón **Tienda LBDS** de la barra de mods o usa **Ver** en el aviso de actualizaciones. La tienda aparece en un diálogo grande con cuatro pestañas: **Tienda**, **El Rincón de Kecleon**, **Enviar** y **Mis recursos** (esta última solo aparece con la sesión iniciada).

- La cabecera muestra el nombre del proyecto y la versión de LBDS detectada, y el botón **Actualizar lista** vuelve a leer el catálogo y el proyecto.
- La barra de filtros tiene búsqueda por nombre, descripción, etiquetas y autores (sin distinguir mayúsculas ni tildes), un filtro por estado y otro por tipo.
- Cada tarjeta indica el tipo, la versión, la descripción y el estado del recurso. Los botones disponibles dependen de ese estado: **Instalar**, **Actualizar a X**, **Reinstalar**, **Reparar instalación** o **Desinstalar**.
- **Ver en la web** abre la ficha del recurso en el catálogo.
- Mientras una operación está en marcha, los botones de acción de la tienda quedan desactivados. Los pasos de confirmación y de progreso se dibujan dentro del propio diálogo, encima del contenido.
- Al terminar una instalación o desinstalación que afecte a plugins, el último paso ofrece **Ejecutar en modo debug**. Si el juego ya está abierto, hay que cerrarlo y volver a abrirlo.

Si el proyecto abierto no es de La Base de Sky, la tienda solo lo avisa y no muestra el catálogo.

## Qué toca en el proyecto

El mod escribe **solo** dentro de las carpetas del recurso o archivo que instala (`Plugins/<plugin>`, `Graphics/…`, `Audio/…`, `PBS/…`, etc.). Además guarda un registro de lo instalado en `Plugins/.instalados/`, con el nombre del recurso, la versión y la huella de cada archivo.

Ese registro es lo que permite después actualizar, reparar o desinstalar sin tocar archivos ajenos. Antes de sobrescribir archivos que ya existían, el mod muestra cada archivo con su motivo, deja marcar cuáles reemplazar, ver los cambios línea a línea (en PNG, las dos imágenes lado a lado con zoom y visor a pantalla completa) y decidir entre reemplazar los seleccionados, conservar todos o cancelar. No modifica mapas, datos ni scripts del proyecto.

## Cómo compilarlo

```sh
npm ci
npm run build
```

El resultado queda en `dist/`: `index.js` (un único archivo ESM con `catalog-core` y `catalog-schema` incluidos), `manifest.json` y este `README.md`.

Para comprobar los tipos y las pruebas:

```sh
npm run typecheck
npm test
```

## Cómo instalarlo a mano

Copia la carpeta `dist/` completa como `com.dpertierra.lbds-plugin-store` en una de estas ubicaciones:

- en el proyecto: `<proyecto>/Plugins/MakerStudio/003_Editor/Mods/com.dpertierra.lbds-plugin-store/`;
- o global: `<APPDATA>/maker-studio/Mods/com.dpertierra.lbds-plugin-store/` (en Linux, `~/.local/share/maker-studio/Mods/` o la carpeta equivalente).

La carpeta debe contener `manifest.json` en la raíz y `index.js` al lado. Después, recarga los mods desde el editor o vuelve a abrirlo.
