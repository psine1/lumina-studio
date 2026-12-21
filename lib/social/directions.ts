import type { GenerationSettings } from "./schema";

export type ArtDirection = {
  id?: string;
  summary?: string;
  recipe?: { scene: string; lighting: string; pose: string; camera: string; palette: string; details: string };
  name: string;
  instructions: string;
  approach: string;
  contentType: string;
  generationSettings?: GenerationSettings;
};

export const SURREALISM_FASHION: ArtDirection = {
  name: "Surrealism fashion",
  approach: "Surrealism fashion",
  contentType: "Campaña editorial",
  instructions: "Escena: Pradera nocturna con un caballo escultórico rojo | Estacionamiento vacío de noche con un objeto cotidiano a escala imposible | Jardín oscuro con una silla suspendida en el aire | Camino rural bajo cielo gris con una puerta sola en medio del campo\nIluminación: Flash directo duro cercano al eje de cámara, sin relleno de belleza, con caída hacia un fondo oscuro que conserva detalle. Piel sin quemar y brillo de tela controlado.\nPose y actitud: Gesto teatral con torsión del torso | Equilibrio inesperado sobre una pierna | Pose abstracta con los brazos en ángulo | Caminando con la mirada fuera de cuadro\nCámara y encuadre: Plano entero con cámara baja | Plano americano frontal | Plano entero lateral con espacio negativo | Plano medio en leve picado\nPaleta del entorno: Rojo carmín, negro profundo, blanco hueso, verdes apagados y acentos azul noche. El rojo pertenece al entorno o a los objetos.\nDetalles: Editorial de moda surrealista y cinematográfica, con tensión entre campo y ciudad y una sola idea surrealista. Grano analógico, contraste alto y desenfoque de movimiento selectivo con la prenda nítida.",
};

export const SOLAR_POETRY: ArtDirection = {
  name: "Solar poetry",
  approach: "Solar poetry",
  contentType: "Campaña editorial",
  instructions: "Escena: Patio de piedra donde una sombra larga prolonga la silueta | Terraza vacía con una cortina movida por el viento | Escalera escultórica de cal con un reflejo fragmentado en el muro | Muro de cal al sol con sombras geométricas\nIluminación: Sol rasante de primera o última hora, sombras largas y geométricas y altas luces controladas.\nPose y actitud: Paso suspendido, actitud íntima y segura | Giro sutil del torso con la mirada hacia la luz | De pie y en calma, apoyada en el muro | Sentada en un escalón, gesto natural\nCámara y encuadre: Plano entero asimétrico con espacio negativo | Plano americano | Plano entero desde abajo de la escalera | Plano medio de perfil\nPaleta del entorno: Arena, blanco hueso, terracota y miel, con acentos azul cielo. Estos tonos pertenecen al entorno.\nDetalles: Editorial de moda cinematográfica: poesía solar, intimidad y tensión entre cuerpo y arquitectura mediterránea. Grano analógico fino. La prenda domina sobre la escenografía.",
};

/** Earlier wording of the built-ins. A saved copy with this exact text is replaced by the current one. */
export const LEGACY_BUILT_IN_INSTRUCTIONS = [
  "Editorial de moda surrealista, cinematográfica y fotográfica, con tensión entre campo y ciudad. Atmósfera onírica, extraña y sofisticada: praderas nocturnas, jardines oscuros, caminos rurales y estacionamientos vacíos. Flash directo duro cercano al eje de cámara, sin relleno de belleza: misma fuente sobre piel, tela, suelo y objetos cercanos, con caída hacia el fondo. Piel sin quemar, brillo de tela controlado y sombras de contacto coherentes; ambiente oscuro con detalle o cielo gris. Grano analógico, contraste alto y desenfoque de movimiento selectivo, manteniendo la prenda nítida y legible. Paleta de rojo carmín, negro profundo, blanco hueso, verdes apagados y acentos azul noche. El rojo pertenece al entorno o a los objetos: conservar siempre el color real del producto. Una sola idea surrealista por imagen: un caballo escultórico rojo, una escala imposible, un objeto cotidiano fuera de contexto o una suspensión onírica. Elegir una escena por pieza, nunca un collage ni todas las ideas juntas. Gestos teatrales, poses abstractas/editoriales, torsiones y equilibrio inesperado, anatomía coherente; variar encuadres y puntos de vista según la prenda. La ropa es protagonista: preservar construcción, textura, silueta y detalles; no copiar los outfits de la referencia. Fotografía de campaña a sangre, sin texto ni logos nuevos. Mantener luz, tratamiento de color y clima compartidos entre piezas, variando escena y gesto.",
  "Editorial de moda cinematográfica y fotográfica: poesía solar, intimidad y tensión entre cuerpo y arquitectura mediterránea. Patios de piedra, muros de cal, escaleras escultóricas y terrazas vacías. Sol rasante de primera o última hora, sombras largas y geométricas, altas luces controladas y grano analógico fino. Paleta de arena, blanco hueso, terracota y miel, con acentos azul cielo; estos tonos pertenecen al entorno: conservar el color real del producto sin teñirlo de naranja. Un gesto poético por imagen: una sombra que prolonga la silueta, una cortina movida por el viento o un reflejo fragmentado. Elegir una sola escena por pieza, nunca un collage. Actitud íntima y segura, poses editoriales naturales, pasos suspendidos y giros sutiles; variar planos enteros, retratos y detalles con anatomía coherente. Encuadres asimétricos y espacio negativo; la prenda domina sobre la escenografía. Preservar construcción, textura, silueta, proporciones y detalles del producto; no copiar outfits de referencia. Fotografía de campaña a sangre, sin texto ni logos nuevos. Mantener luz, tratamiento de color y clima compartidos entre piezas, variando escena y gesto.",
];

// Built-ins are available even before local storage has been initialized.
export const BUILT_IN_DIRECTIONS = [SURREALISM_FASHION, SOLAR_POETRY];
