export function Logo({ size = 34 }: { size?: number }) {
  return (
    <img
      className="official-logo"
      src="/1797890145116.png"
      alt="Logo du Complexe Scolaire Scientifique d’Excellence"
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
    />
  );
}
