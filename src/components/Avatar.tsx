interface AvatarProps {
  name: string;
  src?: string;
  size?: number;
}

export default function Avatar({ name, src, size = 36 }: AvatarProps) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      title={name}
    >
      {src ? <img src={src} alt={name} /> : initials || "?"}
    </span>
  );
}
