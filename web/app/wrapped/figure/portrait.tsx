export function Portrait({ slot, full = false }: { slot: number; full?: boolean }) {
  return <img alt="" draggable={false} className={full ? "cg-fallback" : "cg-face"}
    src={`/figures/${full ? "full" : "faces"}/${slot}.webp`} />;
}
