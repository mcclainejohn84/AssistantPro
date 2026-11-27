/**
 * Límites de peticiones por IP en las rutas delicadas (inicio de sesión, invitaciones…).
 * En las pruebas se multiplican para poder repetir el flujo muchas veces.
 */
export type Limite = (max: number, ventana?: string) => { config: { rateLimit: { max: number; timeWindow: string } } };

export const crearLimite =
  (multiplicador = 1): Limite =>
  (max, ventana = '1 minute') => ({ config: { rateLimit: { max: max * multiplicador, timeWindow: ventana } } });
