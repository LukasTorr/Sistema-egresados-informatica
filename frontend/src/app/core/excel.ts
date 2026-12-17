export type CeldaExcel = string | number | boolean | null;

export interface DatosExcel {
  columnas: string[];
  filas: CeldaExcel[][];
}

export async function crearExcel(datos: DatosExcel, nombreHoja: string): Promise<Blob> {
  const { Workbook } = await import('exceljs');
  const libro = new Workbook();
  const hoja = libro.addWorksheet(nombreHoja, { views: [{ state: 'frozen', ySplit: 1 }] });
  hoja.addRow(datos.columnas);
  hoja.addRows(datos.filas);
  hoja.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: datos.columnas.length },
  };
  hoja.columns.forEach((columna, indice) => {
    const largo = datos.filas.reduce(
      (maximo, fila) => Math.max(maximo, String(fila[indice] ?? '').length),
      datos.columnas[indice].length,
    );
    columna.width = Math.min(50, Math.max(14, largo + 2));
  });
  const buffer = await libro.xlsx.writeBuffer();
  return new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

export async function descargarExcel(
  datos: DatosExcel,
  nombreHoja: string,
  archivo: string,
): Promise<void> {
  const blob = await crearExcel(datos, nombreHoja);
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
