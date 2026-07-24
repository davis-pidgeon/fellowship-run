// Placement relics used everywhere a rank is shown: 1st crown, 2nd Phial of
// Galadriel, 3rd lembas bread, the rest a strand of Galadriel's hair.
export function rankIconSrc(i: number): string {
  return i === 0 ? "/crown.png"
    : i === 1 ? "/phial-of-galadriel.png"
    : i === 2 ? "/lemas-bread.png"
    : "/galadriel-hair.png";
}

export function RankIcon({ i, className = "rank-icon" }: { i: number; className?: string }) {
  return (
    <img
      className={className}
      src={rankIconSrc(i)}
      alt={`#${i + 1}`}
      onError={(e) => ((e.currentTarget as HTMLImageElement).style.display = "none")}
    />
  );
}
