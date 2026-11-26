/** Error con un código HTTP y un código propio que la app puede interpretar. */
export class ErrorApi extends Error {
  constructor(
    readonly estado: number,
    readonly codigo: string,
    mensaje: string,
    readonly detalles?: unknown,
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }
}

export const noEncontrado = (que: string) =>
  new ErrorApi(404, 'no_encontrado', `${que} no existe o está borrada`);

export const conflictoDeVersion = (versionActual: number) =>
  new ErrorApi(
    409,
    'conflicto_de_version',
    'El registro ha cambiado desde que lo leíste. Vuelve a leerlo y repite el cambio.',
    { versionActual },
  );
