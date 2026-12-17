"use client";

import React, { useMemo } from "react";
import { parseGenshinRichText } from "@/lib/genshin-notes";

interface GenshinRichTextProps {
  text: string;
  accentColor?: string;
  className?: string;
}

function GenshinRichText({
  text,
  accentColor = "#9ed8e9",
  className = "",
}: GenshinRichTextProps) {
  const paragraphs = useMemo(() => parseGenshinRichText(text), [text]);

  if (!paragraphs.length) return null;

  return (
    <div className={`space-y-1.5 text-[11px] leading-relaxed text-[#c6cfdd] ${className}`.trim()}>
      {paragraphs.map((segments, pIdx) => (
        <p key={pIdx} className="m-0">
          {segments.map((seg, sIdx) => {
            if (seg.tone === "gold") {
              return (
                <span key={sIdx} className="font-semibold text-[#f3d48c]">
                  {seg.text}
                </span>
              );
            }
            if (seg.tone === "highlight") {
              return (
                <span key={sIdx} className="font-semibold" style={{ color: accentColor }}>
                  {seg.text}
                </span>
              );
            }
            return <React.Fragment key={sIdx}>{seg.text}</React.Fragment>;
          })}
        </p>
      ))}
    </div>
  );
}

export default React.memo(GenshinRichText);
