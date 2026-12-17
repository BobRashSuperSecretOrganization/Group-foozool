export function Portrait({ slot, full = false }: { slot: number; full?: boolean }) {
  return <span aria-hidden="true" className={full ? "cg-fallback" : "cg-face"} style={{
    backgroundImage: `url(/figures/${full ? "figures" : "faces"}.webp)`,
    backgroundSize: "2000% 2100%",
    backgroundPosition: `${(slot % 20) * 100 / 19}% ${Math.floor(slot / 20) * 5}%`,
  }} />;
}
