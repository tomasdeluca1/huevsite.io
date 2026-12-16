import * as React from "react";
import { label, link, panel } from "./EmailParts";

// Curated by issue, not a live feed: only include videos relevant to builders.
const picks: Record<
  string,
  { id: string; title: string; note: string; related?: { id: string; title: string } }
> = {
  "2026-12": {
    id: "v01qi9_h1hc",
    title: "Es momento de enfocar",
    note: "Después de dos años abriendo proyectos, decidí quedarme con uno o dos. Probá hacer lo mismo con tu perfil: si alguien viera un solo proyecto tuyo, ¿cuál elegirías? Ponelo primero.",
    related: { id: "HIhbzwstPyc", title: "La nominación de huevsite a los Premios tech.la" },
  },
};

export function DigestVideo({ month }: { month?: string }) {
  const video = month && picks[month];
  if (!video) {
    return (
      <div style={panel}>
        <div style={label}>Huevo en Público</div>
        <p>En YouTube te cuento cómo elijo qué construir y comparto charlas con otros builders.</p>
        <a href="https://www.youtube.com/@huevsite/videos" style={link}>
          Ver los videos de Tomás →
        </a>
      </div>
    );
  }

  const href = "https://www.youtube.com/watch?v=" + video.id;
  return (
    <div style={panel}>
      <div style={label}>Huevo en Público · YouTube</div>
      <h2 style={{ color: "white", fontSize: 22, margin: "8px 0 12px", lineHeight: 1.25 }}>{video.title}</h2>
      <a href={href}>
        <img
          src={`https://i.ytimg.com/vi/${video.id}/mqdefault.jpg`}
          width={320}
          alt={video.title}
          style={{ display: "block", maxWidth: "100%", height: "auto", borderRadius: 8 }}
        />
      </a>
      <p>{video.note}</p>
      <a
        href={href}
        style={{
          ...link,
          display: "inline-block",
          border: "1px solid",
          borderRadius: 8,
          padding: "10px 16px",
        }}
      >
        ▶ Ver el video en YouTube
      </a>
      {video.related && (
        <div style={{ marginTop: 16 }}>
          También en el canal:{" "}
          <a href={"https://www.youtube.com/watch?v=" + video.related.id} style={{ color: "white" }}>
            {video.related.title} →
          </a>
        </div>
      )}
    </div>
  );
}
