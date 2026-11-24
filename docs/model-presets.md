# Biblioteca de modelos

Las referencias de identidad de cada preset deben salir siempre de `modelos/{mujeres,hombres}/{persona}/TURNAROUNDS/`: usar juntos `*_face_turnaround.png` y `*_body_turnaround.png` de la misma persona. No reemplazar esas referencias por im谩genes de FOTOS ni por fichas. FOTOS solo aporta el retrato de presentaci贸n del selector.

Despu茅s de agregar o actualizar personas, ejecutar `node scripts/sync-model-presets.mjs`. El comando genera el cat谩logo y las im谩genes optimizadas en public/model-presets. Si falta una referencia, falla para evitar presets incompletos.

La selecci贸n aplica ambas referencias a la sesi贸n; no inicia una generaci贸n ni consume cr茅ditos. La biblioteca se comparte entre el armado de campa帽a y los controles de generaci贸n.

Se incluye un recorte frontal del primer panel del turnaround de rostro como referencia principal, seguido de las planchas de rostro y cuerpo. Al regenerar se recargan los archivos del personaje guardado, incluso para piezas existentes con modelPresetId. Se env?an todas las vistas de Shopify que admita el modelo despu?s de reservar las referencias de identidad y arte; no se aplica un tope adicional de cuatro fotos. No se garantiza identidad exacta sin validar el resultado.


## Transferencia estricta en dos pasos

Con un personaje de biblioteca seleccionado, el servidor usa Nano Banana Pro a 2K. Cada paso requiere una acci?n expl?cita y consume cr閐itos por separado.

1. Prueba de vestuario: solo referencias de cara/cuerpo del preset y fotos originales de Shopify, fondo neutro y luz uniforme. Se excluyen brief de campa馻 y referencias de arte.
2. Revisi?n: confirmar rostro, proporciones del cuerpo y fidelidad de la prenda. La aplicaci?n guarda la prueba aprobada asociada al ID de personaje y al ID del producto.
3. Escena: la prueba aprobada va como primera referencia. Se conserva persona, vestuario y pose; el brief se limita al ambiente y la luz. Cambiar personaje o producto invalida la asociaci?n y exige otra prueba.

Las pruebas no se aprueban como campa馻s finales ni se generan escenas autom?ticamente. No se lanza batch si hay pruebas de vestuario pendientes. Esto impone fuentes y revisi?n, no garantiza reproducci?n visual perfecta: Magnific sigue siendo un generador y todo resultado debe revisarse.


## Ajustes incrementales y recuperaci?n

Si hay una imagen generada y un texto de ajuste, se env?a esa imagen actual como primera referencia (`editSource`), sin repetir el brief inicial ni las referencias de arte. Las im?genes del preset y Shopify solo act?an como restricciones de identidad y construcci?n. Se conserva la etapa actual (prueba o campa馻), con Nano Banana Pro a 2K. El servidor rechaza referencias de ajuste asociadas a otro producto o personaje.

Antes de iniciar otra generaci髇 se guarda una instant?nea de composici?n, configuraci?n y tarea. Se conservan hasta tres versiones anteriores en el proyecto y la campa馻. Recuperar una versi髇 es local, no inicia ninguna tarea ni usa cr閐itos. Estas protecciones evitan perder el punto de partida, pero una edici?n generativa a?n puede introducir desviaciones que requieren revisi?n.


Los pedidos expl韈itos de expresi髇, sonrisa, mirada, gestos, pose, acci髇 o 醤gulo de c醡ara se permiten tanto en la escena como en ajustes incrementales. Se conservan identidad, proporciones anat髆icas y construcci髇 de la prenda; la articulaci髇, perspectiva y los pliegues pueden adaptarse al movimiento. Sin pedido expl韈ito se conserva la interpretaci髇 actual.
