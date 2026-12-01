# Presets y composición directa

Actualizado: 30/11/2026. El flujo activo usa `preset-scene-v1`.

## Fuentes de verdad

Los presets se extraen de `modelos/{mujeres,hombres}/{persona}/TURNAROUNDS`. El catálogo contiene 13 personas y se actualiza con `node scripts/sync-model-presets.mjs`. Las fotos de FOTOS no se usan para generar identidad.

Cada composición con una persona usa el rostro frontal original, el cuerpo frontal y el turnaround corporal del preset. La cara frontal es la única autoridad facial; las cabezas de las referencias corporales se ocultan. Los archivos originales se transportan y verifican contra el manifiesto: el rostro se sube sin cambiar sus bytes.

El preset seleccionado define el rostro, pelo, detalles de piel, complexión y proporciones. No se adopta la persona de Shopify ni una prueba generada, entrenamiento nativo o vestuario aprobado de una versión anterior.

## Recorrido

1. Seleccionar prendas de Shopify.
2. Elegir un preset, o «Solo la prenda».
3. Elegir una dirección de arte o crear una nueva.
4. Generar directamente la primera composición con esa dirección.
5. Ajustar las imágenes creadas y descargar la campaña.

No hay pruebas de vestuario, entrenamientos, confirmación previa de referencias ni aprobación de la primera imagen para continuar. El batch crea las composiciones pendientes y permite abrir cualquier pieza. La descarga no exige marcar una aprobación.

Individual y lote usan el mismo armado de solicitud y el mismo modelo a 2K. Las configuraciones de cada pieza son independientes: comparten el preset y la dirección elegidos, pero las fotos de la prenda quedan vinculadas a su producto. Las pruebas comparan la primera pieza y las siguientes con sus equivalentes individuales, incluidos bytes del rostro, prompt, roles, resolución y relación de aspecto; esto valida las entradas, no la fidelidad visual de una salida generada.

## Ropa de Shopify

Por defecto se usa únicamente la foto principal elegida. Las vistas adicionales se seleccionan explícitamente y deben mostrar la misma prenda y el mismo color.

Antes del envío, la preparación local usa el modelo SelfieMulticlass de MediaPipe para separar ropa de piel, rostro, pelo y fondo. Conserva los colores muestreados de los píxeles de ropa, sin inventar textura ni cambiar su paleta. Una foto de producto sin persona detectada puede conservarse completa. Las referencias resultantes se congelan como PNG para esa solicitud; los originales no se sobrescriben.

La segmentación no es un parser de cada prenda individual: una foto con varias prendas puede conservar más de una. El nombre del producto guía qué transferir; una foto centrada en la prenda o de producto aporta evidencia más clara. Transparencias, accesorios y bordes complejos requieren evaluar resultados reales.

El servidor exige la preparación de todas las fuentes, valida roles, índices y huellas, protege el rostro original y comprueba los originales locales antes de subir derivados. Una preparación fallida se detiene sin iniciar una tarea paga; no hay un fallback que envíe a la persona completa de Shopify.

## Dirección de arte

La dirección controla escena, pose, expresión, cámara, iluminación y objetos. Rostro/cuerpo y vestuario siguen sus fuentes separadas. El generador recibe un maestro breve con esas prioridades y crea la fotografía integrada; no se pega un recorte de la modelo sobre un fondo.

«Nueva dirección de arte» permite guardar nombre, escena, luz, pose, encuadre, paleta del entorno y detalles. La receta se guarda en la biblioteca local y se puede reutilizar. El usuario no edita el prompt técnico completo. Las nuevas direcciones no almacenan ni adoptan el casting de otra campaña.

## Ajustes

«Pedir un ajuste» parte de la imagen actual. Puede cambiar pose, expresión, mirada, fondo, encuadre, luz u objetos conservando las fuentes del preset y la prenda. El brief original no se vuelve a ejecutar en cada ajuste. Una nueva composición sí vuelve a usar la dirección completa.

La zona opcional limita un ajuste y conserva los píxeles exteriores. Para cambios generales de pose o encuadre hay que quitar esa zona. Las versiones anteriores y sus configuraciones siguen recuperables.

## Archivos de visión locales

`node scripts/setup-scene-vision.mjs` instala en `public/vision` los modelos oficiales y el WASM de la versión instalada de MediaPipe. El manifiesto guarda fuentes, tamaños y SHA-256. La preparación carga esos archivos desde la propia app; no manda fotografías a Google ni crea tareas de Magnific.

## Tareas y compatibilidad

Una generación o ajuste explícito hace un solo POST pago, sin reintentos ni reparaciones automáticas. El identificador deduplica solicitudes repetidas. Consultar una tarea enviada nunca inicia otra generación.

Las campañas, imágenes, capas y solicitudes antiguas siguen siendo legibles. Las pruebas antiguas no se convierten en una nueva identidad ni bloquean la generación directa. El código de composición por recorte se conserva exclusivamente para recuperar tareas históricas; las solicitudes nuevas no lo utilizan.

## Verificación y límites

Las pruebas cubren los 13 presets, originales y huellas, separación de fuentes, máscara de ropa, envío directo con dirección, edición incremental, ausencia de aprobaciones, cola independiente, idempotencia, historial y persistencia de direcciones. El proveedor y la inferencia visual se sustituyen por adaptadores en las pruebas.

Los modelos locales, sus sumas de comprobación y las categorías del segmentador se verificaron. La inferencia real en navegador y la fidelidad de una salida real siguen pendientes: la herramienta de navegador requiere Node 22.22 o posterior y el entorno tiene 22.18. Una referencia correcta y un prompt no garantizan reproducción facial idéntica por parte de un generador.
