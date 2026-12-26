// Zonas horarias que se ofrecen: una opción por zona, con sus ciudades. La diferencia con UTC se calcula, porque en
// algunas cambia dos veces al año.
export const TIMEZONE_GROUPS: { group: string; zones: { zone: string; cities: string }[] }[] = [
  {
    group: "México",
    zones: [
      { zone: "America/Cancun", cities: "Cancún" },
      { zone: "America/Mexico_City", cities: "Ciudad de México, Guadalajara, Puebla, Querétaro, León" },
      { zone: "America/Monterrey", cities: "Monterrey" },
      { zone: "America/Merida", cities: "Mérida" },
      { zone: "America/Chihuahua", cities: "Chihuahua" },
      { zone: "America/Hermosillo", cities: "Hermosillo" },
      { zone: "America/Mazatlan", cities: "Mazatlán, La Paz" },
      { zone: "America/Tijuana", cities: "Tijuana, Mexicali" },
    ],
  },
  {
    group: "Estados Unidos",
    zones: [
      { zone: "America/New_York", cities: "Nueva York, Miami, Boston" },
      { zone: "America/Chicago", cities: "Chicago, Houston, Dallas" },
      { zone: "America/Denver", cities: "Denver, Salt Lake City" },
      { zone: "America/Phoenix", cities: "Phoenix" },
      { zone: "America/Los_Angeles", cities: "Los Ángeles, San Francisco, Seattle" },
      { zone: "America/Anchorage", cities: "Anchorage" },
      { zone: "Pacific/Honolulu", cities: "Honolulu" },
    ],
  },
  {
    group: "Latinoamérica",
    zones: [
      { zone: "America/Bogota", cities: "Bogotá" },
      { zone: "America/Lima", cities: "Lima" },
      { zone: "America/Santiago", cities: "Santiago de Chile" },
      { zone: "America/Argentina/Buenos_Aires", cities: "Buenos Aires" },
      { zone: "America/Sao_Paulo", cities: "São Paulo" },
    ],
  },
  { group: "Europa", zones: [{ zone: "Europe/Madrid", cities: "Madrid" }, { zone: "Europe/London", cities: "Londres" }, { zone: "Europe/Paris", cities: "París, Berlín" }] },
];

const ALL = TIMEZONE_GROUPS.flatMap((group) => group.zones);

export function isTimezone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !zone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** «UTC-5» en la fecha dada. */
export function utcOffset(zone: string, at = new Date()): string {
  if (!isTimezone(zone)) return "";
  const name = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(at).find((part) => part.type === "timeZoneName")?.value ?? "";
  return name === "GMT" ? "UTC" : name.replace("GMT", "UTC");
}

/** Nombre corto para leer: «Cancún (UTC-5)». */
export function timezoneLabel(zone: string, at = new Date()): string {
  const cities = ALL.find((item) => item.zone === zone)?.cities.split(",")[0] ?? zone.split("/").pop()?.replaceAll("_", " ") ?? zone;
  const offset = utcOffset(zone, at);
  return offset ? `${cities} (${offset})` : cities;
}

/** Las opciones del desplegable. Si la guardada no está en la lista, se añade para no cambiarla sin querer. */
export function timezoneOptions(current: string): { group: string; zones: { zone: string; cities: string }[] }[] {
  if (!current || ALL.some((item) => item.zone === current)) return TIMEZONE_GROUPS;
  return [{ group: "La que usa ahora", zones: [{ zone: current, cities: timezoneLabel(current).replace(/ \(.*/, "") }] }, ...TIMEZONE_GROUPS];
}
