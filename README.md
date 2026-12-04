# Tablero FUNTOPIA

Página del tablero administrativo. Se actualiza sola cada noche.

`fuente/` tiene el código de la página y el script que la arma (`exportar_web.js`). La tarea de la noche reemplaza `fuente/index.html` con el del tablero de Claude, junta los datos y vuelve a generar `index.html`.
