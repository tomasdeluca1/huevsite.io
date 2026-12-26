import { BRAND } from "@/lib/brand";
import { renderOg } from "@/lib/og/render";
import { FitText, Mono, OG_SIZE, OG_CONTENT_TYPE, ON_ACCENT, OgCopy, OgPage, PANEL_WIDTH } from "@/lib/og/shared";

export const runtime = "edge";
export const alt = "Conectá tu agente a huevsite por MCP";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

const TEXT_WIDTH = PANEL_WIDTH - 72;

/** Un pedido y lo que hace el agente: `post_update` es una tool real del MCP. */
function Exchange() {
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 16, flex: 1, padding: "0 36px" }}>
        <Mono size={20} color={BRAND.color.textMuted}>vos</Mono>
        <FitText text="Publicá que ya salió la beta." width={TEXT_WIDTH} maxLines={3} max={46} min={32} lineHeight={1.05} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 16, flex: 1, padding: "0 36px", background: BRAND.color.accent }}>
        <Mono size={20} color={ON_ACCENT}>tu agente</Mono>
        <Mono size={40} color={ON_ACCENT}>post_update</Mono>
        <FitText text="Listo, el avance está en tu perfil." width={TEXT_WIDTH} maxLines={2} max={28} min={24} color={ON_ACCENT} lineHeight={1.18} />
      </div>
    </div>
  );
}

export default function Image() {
  return renderOg(() => (
    <OgPage label="MCP" path="mcp" panel={<Exchange />}>
      <OgCopy headline="Tu agente actualiza" accent="tu perfil." sub="Funciona con Cursor, VS Code, Claude y ChatGPT. Entrás con tu cuenta." />
    </OgPage>
  ));
}
