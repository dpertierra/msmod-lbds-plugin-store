/** English messages for every template in `CORE_MESSAGES`. */
export const CORE_EN: Record<string, string> = {
  "Cerrar": "Close",
  "Se ha producido un error": "An error occurred",
  "No se ha encontrado el recurso en el catálogo.":
    "The resource was not found in the catalog.",
  "No se puede instalar {name}": "Cannot install {name}",
  "Cancelar": "Cancel",
  "Descarga total: {size}": "Total download: {size}",
  "Ten en cuenta:": "Keep in mind:",
  "Este recurso no tiene ZIP.": "This resource has no ZIP.",
  "Estos archivos los instaló {name} y este recurso trae su propia versión:":
    "These files were installed by {name} and this resource brings its own version:",
  "Estos archivos ya existen en tu proyecto y no los instaló {installer}, o los has cambiado:":
    "These files already exist in your project and were not installed by {installer}, or you have changed them:",
  "Elige qué archivos quieres reemplazar:":
    "Choose which files you want to replace:",
  "Lo instaló {name}": "Installed by {name}",
  "Ya existía o lo cambiaste": "It already existed or you changed it",
  "Reemplazarlos": "Replace them",
  "Conservar los actuales": "Keep the current ones",
  "Este plugin ya está instalado a mano en otra carpeta. Hay que borrarla para que el juego no lo cargue dos veces:":
    "This plugin is already installed by hand in another folder. It must be deleted so the game does not load it twice:",
  "Borrar y continuar": "Delete and continue",
  "{error}. La instalación ha quedado a medias: vuelve a intentarlo para repararla.":
    "{error}. The installation was left half-done: try again to repair it.",
  "Se ha instalado todo.": "Everything has been installed.",
  "Abre el juego en modo debug para que se compilen los plugins.":
    "Open the game in debug mode so the plugins are compiled.",
  "Listo": "Done",
  "Sí se instaló: {names}.": "It was installed: {names}.",
  "No se ha completado": "Not completed",
  "No se puede desinstalar": "Cannot uninstall",
  "Se borrará el archivo que instaló.":
    "The file it installed will be deleted.",
  "Se borrarán los {count} archivos que instaló.":
    "The {count} files it installed will be deleted.",
  "Desinstalar {name}": "Uninstall {name}",
  "Desinstalar": "Uninstall",
  "Desinstalando…": "Uninstalling…",
  "Has cambiado estos archivos desde que se instalaron:":
    "You have changed these files since they were installed:",
  "Borrarlos también": "Delete them too",
  "Conservarlos": "Keep them",
  "{error}.": "{error}.",
  "Abre el juego en modo debug para que se vuelvan a compilar los plugins.":
    "Open the game in debug mode so the plugins are compiled again.",
  "Se ha conservado 1 archivo que habías cambiado.":
    "Kept 1 file that you had changed.",
  "Se han conservado {count} archivos que habías cambiado.":
    "Kept {count} files that you had changed.",
  "Desinstalado": "Uninstalled",
  "Se ha conservado {path} porque también lo instaló {name}.":
    "{path} was kept because {name} also installed it.",
  "{version} o superior": "{version} or higher",
  "Este recurso no se puede instalar desde aquí.":
    "This resource cannot be installed from here.",
  '"{plugin}" necesita "{dep}" {requirement}, pero el catálogo tiene la versión {version}.':
    '"{plugin}" needs "{dep}" {requirement}, but the catalog has version {version}.',
  '"{plugin}" necesita "{dep}", que no está en el catálogo. Instálalo a mano antes.':
    '"{plugin}" needs "{dep}", which is not in the catalog. Install it by hand first.',
  '"{plugin}" necesita "{dep}", pero más de un recurso del catálogo publica ese nombre; instálalo a mano.':
    '"{plugin}" needs "{dep}", but more than one catalog resource publishes that name; install it by hand.',
  "La carpeta {dir} pertenece a otro recurso instalado ({id}) y no se puede borrar.":
    "The folder {dir} belongs to another installed resource ({id}) and cannot be deleted.",
  '"{plugin}" no es compatible con "{installed}", que está instalado. Desinstálalo antes.':
    '"{plugin}" is not compatible with "{installed}", which is installed. Uninstall it first.',
  '"{installed}", que está instalado, no es compatible con "{plugin}". Desinstálalo antes.':
    '"{installed}", which is installed, is not compatible with "{plugin}". Uninstall it first.',
  "{name} necesita La Base de Sky {required} o superior y este proyecto tiene la {version}.":
    "{name} requires La Base de Sky {required} or higher and this project has {version}.",
  "Este recurso se instaló a mano o no está instalado: no se sabe qué archivos borrar.":
    "This resource was installed by hand or is not installed: there is no way to know which files to delete.",
  '"{plugin}" necesita "{dep}" y dejará de funcionar.':
    '"{plugin}" needs "{dep}" and will stop working.',
  "Descargando {name}…": "Downloading {name}…",
  "No se pudo descargar {name}: {error}": "Could not download {name}: {error}",
  "El ZIP descargado no coincide con el del catálogo. No se ha instalado nada.":
    "The downloaded ZIP does not match the one in the catalog. Nothing has been installed.",
  "El ZIP de {name} no es válido: {error}":
    "The ZIP of {name} is not valid: {error}",
  "El ZIP de {name} no tiene nada que instalar.":
    "The ZIP of {name} has nothing to install.",
  "Instalación cancelada. No se ha cambiado nada.":
    "Installation cancelled. Nothing has been changed.",
  "Instalación cancelada: la carpeta antigua del plugin tiene que borrarse para que el juego no encuentre dos plugins con el mismo nombre.":
    "Installation cancelled: the old plugin folder must be deleted so the game does not find two plugins with the same name.",
  "Instalando {name}…": "Installing {name}…",
  "Se ha conservado {path} porque lo modificaste.":
    "{path} was kept because you modified it.",
  "Desinstalación cancelada. No se ha cambiado nada.":
    "Uninstallation cancelled. Nothing has been changed.",
  "No se puede instalar: {error}": "Cannot install: {error}",
  "Esta carpeta no es un proyecto de RPG Maker XP: no tiene Game.ini. Elige la carpeta donde está Game.exe.":
    "This folder is not an RPG Maker XP project: it has no Game.ini. Choose the folder where Game.exe is.",
  "Esta carpeta no parece un proyecto de RPG Maker XP: falta Data/Scripts.rxdata.":
    "This folder does not look like an RPG Maker XP project: Data/Scripts.rxdata is missing.",
  "Este proyecto no tiene carpeta Plugins: no parece de La Base de Sky.":
    "This project has no Plugins folder: it does not look like La Base de Sky.",
  "{path}: {error}": "{path}: {error}",
  "{path}: registro no válido, se ignora": "{path}: invalid record, ignored",
  "No se pudo leer la versión de La Base de Sky de este proyecto.":
    "Could not read the La Base de Sky version of this project.",
  "Si lo reinstalas desde aquí, a partir de entonces podrás actualizarlo y desinstalarlo con un clic.":
    "If you reinstall it from here, from then on you can update and uninstall it with one click.",
  "Instalar": "Install",
  "Actualizar": "Update",
  "Reinstalar": "Reinstall",
  "Reparar": "Repair",
  "No está instalado en tu proyecto.": "Not installed in your project.",
  "Instalado a mano": "Installed by hand",
  "Está instalado, pero no desde {installer}.":
    "It is installed, but not from {installer}.",
  "Instalación incompleta": "Incomplete installation",
  "La última instalación no terminó.": "The last installation did not finish.",
  "Reparar instalación": "Repair installation",
  "Instalado": "Installed",
  "Instalado (versión {version}).": "Installed (version {version}).",
  "Actualización disponible": "Update available",
  "Tienes una versión anterior instalada a mano; hay una nueva: {version}.":
    "You have an older version installed by hand; there is a new one: {version}.",
  "Actualizar a {version}": "Update to {version}",
  "Tienes la versión {current}; hay una nueva: {new}.":
    "You have version {current}; there is a new one: {new}.",
  "{action} {name}": "{action} {name}",
  "{action} {name} {version} (dependencia)":
    "{action} {name} {version} (dependency)",
  "{action} {name} {version}": "{action} {name} {version}",
  "y {count} más": "and {count} more",
  "dest: tiene que ser una sola línea": "dest: must be a single line",
  "dest: tiene que empezar por {root}": "dest: must start with {root}",
  "dest: como máximo 4 segmentos en total":
    "dest: at most 4 segments in total",
  "dest: el segmento {position} no puede estar vacío":
    "dest: segment {position} cannot be empty",
  "dest: el segmento {position} no puede ser . ni ..":
    "dest: segment {position} cannot be . or ..",
  "dest: el segmento {position} tiene que tener entre 1 y 60 caracteres":
    "dest: segment {position} must be 1 to 60 characters long",
  "dest: el segmento {position} no puede contener \\":
    "dest: segment {position} cannot contain \\",
  'dest: el segmento {position} no puede contener <>:"|?* ni caracteres de control':
    'dest: segment {position} cannot contain <>:"|?* or control characters',
  "dest: el segmento {position} no puede terminar en punto ni en espacio":
    "dest: segment {position} cannot end with a dot or a space",
  "filename: tiene que ser una sola línea": "filename: must be a single line",
  "filename: tiene que tener entre 1 y 80 caracteres":
    "filename: must be 1 to 80 characters long",
  'filename: no puede contener /, \\, caracteres de control ni <>:"|?*':
    'filename: cannot contain /, \\, control characters or <>:"|?*',
  "filename: tiene que terminar en {extensions}":
    "filename: must end in {extensions}",
  "filename: tiene que conservar la extensión del archivo guardado ({extension})":
    "filename: must keep the stored file extension ({extension})",
  "El archivo descargado no coincide con el del catálogo. No se ha instalado nada.":
    "The downloaded file does not match the one in the catalog. Nothing has been installed.",
  "El archivo no es válido: {error}": "The file is not valid: {error}",
  "El archivo es de tipo {actual} y la ficha dice {expected}.":
    "The file is of type {actual} and the entry says {expected}.",
  "ya hay un archivo distinto en {path}":
    "there is already a different file at {path}",
  "Este archivo no está instalado desde aquí: no se sabe qué archivo borrar.":
    "This file was not installed from here: there is no way to know which file to delete.",
  "Este archivo no está instalado: no se puede reparar.":
    "This file is not installed: it cannot be repaired.",
};
