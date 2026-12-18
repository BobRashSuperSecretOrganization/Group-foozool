import type { CSSProperties } from "react";

const formatter = new Intl.NumberFormat();
const digits = Array.from({ length: 10 }, (_, digit) => formatter.format(digit));

export function RollingStat({ value }: { value: number }) {
  const parts = formatter.formatToParts(value);
  const formatted = parts.map(part => part.value).join("");
  const number = parts.filter(part => part.type === "integer" || part.type === "fraction")
    .flatMap(part => Array.from(part.value, digit => digits.indexOf(digit)));
  let place = 0;

  return <span className="cw-reel" style={{ "--reel-characters": Array.from(formatted).length } as CSSProperties}>
    <span className="cw-reel-value">{formatted}</span>
    <span className="cw-reel-display" aria-hidden="true">
      {parts.flatMap(({ type, value: text }, index) => {
        if (type !== "integer" && type !== "fraction") return <span key={index}>{text}</span>;
        return Array.from(text, (digit) => {
          const position = place++;
          const distance = Number(number.slice(0, position + 1).join(""));
          // Sample long rolls so large display digits never need a 20-glyph texture.
          const travel = distance < 10 ? distance : 10 + digits.indexOf(digit);
          const turns = Math.min(travel, 6);
          const down = value < 0;
          const style = {
            "--reel-start": down ? `${-turns * 1.12}em` : "0em",
            "--reel-end": down ? "0em" : `${-turns * 1.12}em`,
          } as CSSProperties;
          return <span className="cw-reel-digit" key={`${index}-${position}`}>
            <span className="cw-reel-strip" style={style}>
              {Array.from({ length: turns + 1 }, (_, step) =>
                <span key={step}>{digits[Math.round((down ? turns - step : step) * travel / (turns || 1)) % 10]}</span>
              )}
            </span>
          </span>;
        });
      })}
    </span>
  </span>;
}
