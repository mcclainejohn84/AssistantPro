/**
 * Trabajo que sigue después de responder (traducir temas, sincronizar con Google…). En Node basta
 * con lanzarlo; en Cloudflare Workers hay que avisar con `waitUntil`, o se corta al responder.
 * Aquí se apunta todo para que el Worker pueda esperarlo.
 */
const enMarcha = new Set<Promise<unknown>>();

export function enSegundoPlano(trabajo: Promise<unknown>): void {
  const seguro = trabajo.catch(() => undefined).finally(() => enMarcha.delete(seguro));
  enMarcha.add(seguro);
}

/** Se resuelve cuando ha terminado todo lo lanzado (también lo que se lance mientras tanto). */
export async function trabajoPendiente(): Promise<void> {
  while (enMarcha.size > 0) await Promise.allSettled([...enMarcha]);
}
