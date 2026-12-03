export function profileInitials(name: string): string {
  const parts = name.normalize("NFC").trim().split(/\s+/u).filter(Boolean);
  if (!parts.length) return "A";
  const first = Array.from(parts[0])[0];
  const last = parts.length > 1 ? Array.from(parts.at(-1)!)[0] : "";
  return (first + last).toLocaleUpperCase("es");
}
