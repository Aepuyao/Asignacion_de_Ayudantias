import { headers } from "next/headers";

/** Origen del sitio (protocolo y dominio) según la petición actual. */
export async function origen(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const protocolo =
    h.get("x-forwarded-proto") ??
    (host?.startsWith("localhost") ? "http" : "https");
  return `${protocolo}://${host}`;
}
