import index from "../assets/logos/index.json";

const files = import.meta.glob("../assets/logos/*.{svg,png,jpg,webp}", {
  eager: true, query: "?url", import: "default",
}) as Record<string, string>;
const urls = new Map(Object.entries(files).map(([p, u]) => [p.split("/").pop()!, u]));
const logos = index.logos as Record<string, string>;

export const logoUrl = (name: string): string | undefined => (logos[name] ? urls.get(logos[name]) : undefined);

// AA logo if we have one, otherwise the creator's name as text.
export function CreatorLogo({ name }: { name: string }) {
  const url = logoUrl(name);
  return url ? (
    <img class="logo-img" src={url} alt={name} title={name} width="32" height="32" loading="lazy" />
  ) : (
    <span class="logo-text">{name}</span>
  );
}
