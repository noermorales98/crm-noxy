"use client";

import { useId } from "react";
import { initials, textOn } from "@/src/lib/report-branding";
import { PAGE, type Op } from "@/src/lib/report-cover";
import type { PdfImage } from "@/src/lib/video-report-pdf";

const PT = 0.3528; // 1 pt en mm

/** Portada dibujada en SVG con las mismas formas que el PDF: lo que se ve aquí es lo que se descarga. */
export function CoverPreview({ ops, agency, client, clientName, accent, className = "", label }: {
  ops: Op[]; agency: PdfImage | null; client: PdfImage | null; clientName: string; accent: string; className?: string; label: string;
}) {
  const clip = useId();
  return (
    <svg viewBox={`0 0 ${PAGE.w} ${PAGE.h}`} role="img" aria-label={label} className={`block bg-white ${className}`} style={{ fontFamily: "Helvetica, Arial, sans-serif" }}>
      <defs><clipPath id={clip}><rect width={PAGE.w} height={PAGE.h} /></clipPath></defs>
      <g clipPath={`url(#${clip})`}>
        {ops.map((o, i) => {
          switch (o.k) {
            case "rect": return <rect key={i} x={o.x} y={o.y} width={o.w} height={o.h} rx={o.r} fill={o.fill} opacity={o.opacity} />;
            case "circle": return <circle key={i} cx={o.cx} cy={o.cy} r={o.r} fill={o.fill ?? "none"} stroke={o.stroke} strokeWidth={o.width} opacity={o.opacity} />;
            case "poly": return <polygon key={i} points={o.pts.map(p => p.join(",")).join(" ")} fill={o.fill} opacity={o.opacity} />;
            case "line": return <line key={i} x1={o.x1} y1={o.y1} x2={o.x2} y2={o.y2} stroke={o.stroke} strokeWidth={o.width} opacity={o.opacity} />;
            case "text": return (
              <text key={i} x={o.x} y={o.y} fontSize={o.size * PT} fontWeight={o.bold ? 700 : 400} fill={o.color}
                textAnchor={o.align === "center" ? "middle" : o.align === "right" ? "end" : "start"}>{o.caps ? o.text.toUpperCase() : o.text}</text>
            );
            case "logo": {
              const img = o.slot === "agency" ? agency : client;
              if (img) return <image key={i} href={img.data} x={o.x} y={o.y} width={o.w} height={o.h} preserveAspectRatio={o.align === "center" ? "xMidYMid meet" : "xMinYMid meet"} />;
              if (o.slot === "agency") return null;
              const r = Math.min(o.w, o.h) / 2;
              return (
                <g key={i}>
                  <circle cx={o.x + o.w / 2} cy={o.y + o.h / 2} r={r} fill={accent} />
                  <text x={o.x + o.w / 2} y={o.y + o.h / 2 + r * 0.28} fontSize={r * 2.2 * PT} fontWeight={700} fill={textOn(accent)} textAnchor="middle">{initials(clientName)}</text>
                </g>
              );
            }
          }
        })}
      </g>
    </svg>
  );
}
