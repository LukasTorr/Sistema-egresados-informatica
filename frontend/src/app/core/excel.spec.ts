import { crearExcel } from './excel';

describe('Exportación Excel', () => {
  it('conserva datos como texto seguro y genera una hoja filtrable', async () => {
    const archivo = await crearExcel({
      columnas: ['RUT', 'Nombre', 'Teléfono', 'Cantidad'],
      filas: [
        ['12345678-5', '=2+2', '+56912345678', 7],
        ['98765432-1', 'María; "Ana"', null, 0],
      ],
    }, 'Egresados');
    const { Workbook, ValueType } = await import('exceljs');
    const libro = new Workbook();
    await libro.xlsx.load(await archivo.arrayBuffer());
    const hoja = libro.getWorksheet('Egresados');
    expect(hoja).toBeDefined();
    expect(hoja!.rowCount).toBe(3);
    expect(hoja!.getCell('A2').value).toBe('12345678-5');
    expect(hoja!.getCell('B2').value).toBe('=2+2');
    expect(hoja!.getCell('B2').type).toBe(ValueType.String);
    expect(hoja!.getCell('C2').value).toBe('+56912345678');
    expect(hoja!.getCell('B3').value).toBe('María; "Ana"');
    expect(hoja!.getCell('D2').value).toBe(7);
    expect(hoja!.views[0].state).toBe('frozen');
    expect(hoja!.autoFilter).toBeTruthy();
    expect(hoja!.getCell('A1').fill).toBeUndefined();
    expect(hoja!.getCell('A1').font).toEqual(hoja!.getCell('A2').font);
  }, 30000);
});
