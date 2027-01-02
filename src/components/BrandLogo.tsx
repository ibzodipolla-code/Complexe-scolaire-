export function Logo({ size = 34 }: { size?: number }) {
  return (
    <img
      className="official-logo"
      src="/logo-96.webp"
      alt="Logo du Complexe Scolaire Scientifique d’Excellence"
      width={size}
      height={size}
      decoding="async"
      referrerPolicy="no-referrer"
      style={{ width: size, height: size }}
    />
  );
}
