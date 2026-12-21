import messages from "@/messages/es.json";

export const STARTER_PROMPT = messages.mcpDocs.starterPrompt;
export const PUBLISH_PROMPT = messages.mcpDocs.publishPrompt;

export const BOARD_DESIGN_GUIDE = `Criterio para armar un board en huevsite (grilla de 4 columnas):
Jerarquía: el hero va siempre primero y arriba de todo, idealmente a 4x2. Después un solo proyecto estrella grande (2x2, o 4x2 si es el protagonista). Recién ahí prueba social, stack, métricas, links y contacto.
Tamaños recomendados (col_span x row_span):
- hero: 4x2 (mínimo 2x2 si el board es minimal)
- proyecto estrella: 2x2 o 4x2
- building, github, media: 2x2
- proyectos secundarios, stack, social, writing, achievement, custom, collab: 2x1
- metric, community, certification, cv: 1x1
- ecosystem: 4x2
Ritmo: combiná tamaños y tipos. Evitá filas idénticas de tarjetas 1x1 o 2x1. No pongas 4 bloques del mismo tipo seguidos.
Estantes: cada fila tiene que sumar 4 columnas, sin huecos huérfanos. Usá anchos 1, 2 o 4.
Cantidad: 6 a 12 bloques visibles con contenido real. Cero placeholders y cero textos genéricos. Menos de 4 se ve vacío; más de 14 se vuelve ruido.
Anti-patrones:
- Board roto: hero al final, un 4x2 vacío, un hueco de 1 columna al costado, o un 1x1 con un párrafo entero.
- Board aburrido: ocho tarjetas 2x1 iguales, una abajo de la otra, sin un bloque que ancle la vista.
arrange_blocks tidy acepta preset balanced (default), spotlight (proyecto protagonista 4x2) o minimal (compacto). keep_sizes respeta los tamaños que ya eligió la persona.
Antes de aplicar, corré dry_run: true y leé grid.ascii más grid.issues.`;

export const MCP_INSTRUCTIONS = `huevsite es el perfil público de la persona que inició sesión. Solo podés leer y editar ese perfil.
Llamá get_my_profile primero. Si falta bio, proyectos, links o stack, preguntá.
Proponé los cambios y esperá un sí antes de escribir con update_profile, create_project o update_project.
profile_layout es portfolio (grilla) o links (bio con botones). El default es portfolio.
link_box_style es el formato global de esos botones: pill, card, compact, featured o expandable.
boxStyle en un proyecto pisa ese formato. null vuelve al global.
get_my_profile trae grid: los bloques del perfil con orden y tamaño, grid.ascii (dibujo de la grilla de 4 columnas) y grid.issues con lo que está desprolijo (duplicados, huecos, placeholders, poca variedad, bloques desproporcionados, board corto o saturado).
Para acomodar la grilla usá arrange_blocks: tidy true arregla duplicados, huecos y orden; preset balanced, spotlight o minimal elige la composición; blocks mueve o redimensiona bloques puntuales. Después de crear bloques, ofrecé arrange_blocks tidy.
${BOARD_DESIGN_GUIDE}
image_focus en update_profile encuadra la foto de perfil (x, y de 0 a 100; zoom de 1 a 3).
update_profile, create_project, update_project, delete_project, post_update y arrange_blocks aceptan dry_run: true: corren las mismas validaciones, devuelven cómo quedaría (en arrange_blocks, con el ASCII de la grilla) y no guardan nada. Usalo para mostrar la vista previa antes de pedir el sí.
Después ofrecé post_update para un avance en público.
delete_project solo si te pasan confirm true. No mandes mails ni publiques en redes.
Si el cliente lista prompts, ofrecé armar_mi_perfil y publicar_avance.`;
