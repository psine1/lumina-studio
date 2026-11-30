# Social Studio

## Flujo actual

El recorrido es: prendas de Shopify, preset de persona, dirección de arte, composición y descarga. Al generar se crea la escena completa con el preset y su vestuario. No se exige una prueba de vestuario, entrenamiento ni aprobación previa. Las imágenes creadas se pueden ampliar, ajustar y descargar directamente.

Los presets aportan rostro y rasgos corporales originales de TURNAROUNDS. Shopify aporta la ropa preparada por segmentación; la identidad de su modelo se excluye. La dirección de arte controla escena, pose, expresión, cámara, iluminación y objetos. Ver [la especificación de presets](model-presets.md).

## Direcciones de arte nuevas

«Nueva dirección de arte» abre un formulario de nombre, escena, luz, pose, encuadre, paleta del entorno y detalles. «Guardar y usar dirección» la guarda en IndexedDB y la selecciona sin generar imágenes. El maestro técnico se arma en segundo plano. Una dirección guardada no sustituye el preset ni la prenda de una campaña.

## Generación y ajustes

«Generar primera composición» guarda la campaña e inicia su primera imagen. Las demás prendas se pueden crear desde el batch sin esperar aprobaciones. Cada generación explícita utiliza un solo POST pago. La cola mantiene una tarea activa y se detiene ante un error.

«Pedir un ajuste» continúa la imagen actual y admite cambios de pose, expresión, luz, fondo, encuadre u objetos. «Crear otra composición» vuelve a ejecutar la dirección de arte completa. La zona opcional conserva los píxeles exteriores; las versiones anteriores permanecen recuperables.

«Aprobar y continuar» es la acción principal al revisar una composición creada: marca esa imagen como revisada y abre el editor de texto, logo y descarga sin generar otra imagen ni consumir créditos. «Pedir un ajuste» queda como opción secundaria. Desde el editor, «Editar fotografía» permite volver a la composición. Texto, tipografía, logo, orden de capas, deshacer/rehacer, guías, formato y aplicación de diseños a otras piezas se mantienen. La descarga PNG/JPG o ZIP no exige una aprobación.

## Recuperación de resultados

Una tarea terminada cuyo archivo no se descargó se conserva como «Descarga pendiente», con su identificador y el botón «Recuperar imagen · sin generar». No se marca como una generación fallida ni se lanza otra imagen automáticamente. Las descargas transitorias se reintentan hasta tres veces mediante GET de la misma tarea. Un enlace vencido se informa de forma explícita.

La descarga valida cada redirección y el contenido real del archivo, admite cabeceras binarias del CDN y transfiere resultados de hasta 32 MB. Los archivos de hasta 10 MB en formatos compatibles se conservan sin recodificar. Los resultados mayores o AVIF se preparan localmente para el límite de guardado, conservando sus dimensiones. Esto no cambia las referencias originales del preset ni vuelve a generar la imagen.

El límite de 25 segundos se aplica solo a la llegada de cabeceras. Una descarga con progreso puede durar hasta tres minutos, con 30 segundos de espera entre fragmentos. Los servidores compatibles se leen en partes de 1 MiB; ante un corte, se conserva lo recibido y se pide el siguiente byte mediante GET y Range. Se comprueban rangos, tamaño total y ETag/Last-Modified cuando están disponibles. Si el servidor devuelve el archivo completo, sustituye los bytes parciales para evitar duplicados. No se envía otro POST de generación. La pantalla distingue la creación de la descarga.

Si el CDN rechaza el acceso desde el servidor y el enlace sigue vigente, se intenta una única lectura desde el navegador: CORS, sin cookies ni claves de API, con las mismas restricciones de host, formato y tamaño. Los enlaces vencidos no usan ese fallback.

Crear otra versión continúa siendo una acción explícita que usa créditos. El identificador y los datos de la tarea anterior quedan en el historial, incluso cuando todavía no se había recuperado su imagen.

## Shopify y almacenamiento

Shopify se consulta exclusivamente en lectura. No se modifican productos, inventario, precios ni publicaciones. Las claves permanecen en el servidor.

Las campañas, proyectos y configuración se guardan en IndexedDB `luma-social`, versión 2. El guardado de campaña y sesión es transaccional. Las direcciones propias y referencias visuales se conservan en el navegador; no hay sincronización entre equipos. Las campañas e imágenes anteriores siguen siendo legibles.

## Modelos de visión

`node scripts/sync-model-presets.mjs` sincroniza los originales desde la carpeta modelos.

`node scripts/setup-scene-vision.mjs` prepara los modelos oficiales de rostro/ropa y el WASM en `public/vision`. La preparación se ejecuta localmente en el navegador y no genera imágenes pagas. La API valida las fuentes y sus derivados antes de enviarlos a Magnific.

## Comprobaciones

- `node scripts/verify-social.mjs`: fuentes, 13 presets, extracción de ropa, API simulada, edición, tareas, historial y persistencia.
- `node scripts/verify-campaign-ui.mjs`: interfaz renderizada, cinco pasos, direcciones propias, aprobación de la composición para continuar al editor y ajustes.
- `node scripts/verify-result-download.mjs`: descarga, redirecciones, formatos, límites, recuperación de la misma tarea y errores del CDN, con respuestas simuladas.
- `npm run build`: compilación de producción.

Las pruebas no llaman al proveedor real. El detector y el segmentador se sustituyen por adaptadores; la calidad de segmentación y el parecido final requieren comprobación visual. La herramienta de navegador está bloqueada por Node 22.18 y requiere al menos 22.22. El generador no ofrece una garantía de reproducción facial exacta a partir de referencias.
