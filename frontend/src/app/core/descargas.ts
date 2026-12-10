import { HttpErrorResponse } from '@angular/common/http';
import { Observable, catchError, from, switchMap, throwError } from 'rxjs';

/** Guarda un archivo recibido del backend con el nombre indicado. */
export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Nombre de archivo sin tildes ni espacios a partir de un texto. */
export function nombreArchivo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

/**
 * En las peticiones con responseType 'blob' el error del backend también llega como Blob:
 * lo convierte a JSON para que mensajeError() muestre el mensaje real.
 */
export function errorBlobAJson<T>(fuente: Observable<T>): Observable<T> {
  return fuente.pipe(
    catchError((err: HttpErrorResponse) => {
      if (!(err.error instanceof Blob)) return throwError(() => err);
      return from(err.error.text()).pipe(
        switchMap((texto) => {
          let cuerpo: unknown = texto;
          try {
            cuerpo = JSON.parse(texto);
          } catch {}
          return throwError(() => ({ ...err, status: err.status, error: cuerpo }));
        }),
      );
    }),
  );
}
