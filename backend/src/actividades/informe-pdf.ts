import { existsSync } from 'fs';
import { resolve } from 'path';
import PDFDocument from 'pdfkit';

/** Datos que necesita el PDF del informe de cierre (HU-10). */
export interface DatosInformePdf {
  numero: string;
  fecha_cierre: Date | null;
  elaborado_por: string | null;
  actividad: {
    nombre: string;
    tipo: string;
    lugar: string | null;
    fecha_inicio: Date;
    fecha_termino: Date | null;
    cupo: number | null;
    objetivo: string;
    descripcion: string | null;
  };
  informe: {
    objetivo: string;
    flujo: string;
    resultados: string | null;
    observaciones: string | null;
  } | null;
  asistentes: { rut: string; nombre: string; anio_egreso: number | null }[];
  total_inscritos: number;
  encuestas: {
    titulo: string;
    modalidad: 'PLATAFORMA' | 'FORMS';
    url_forms: string | null;
    total_respuestas: number;
    preguntas: {
      orden: number;
      enunciado: string;
      conteo?: { opcion: string; cantidad: number }[];
      promedio?: number;
      textos?: string[];
    }[];
  }[];
  anexos: { tipo: 'INFORME' | 'EVIDENCIA'; nombre: string; descripcion: string | null }[];
}

const TIPOS: Record<string, string> = {
  ENCUENTRO_EGRESADOS: 'Encuentro de egresados',
  CHARLA: 'Charla',
  TALLER: 'Taller',
  SEMINARIO: 'Seminario',
  FERIA_LABORAL: 'Feria laboral',
  OTRO: 'Otro',
};

// Colores (los mismos de styles.css del frontend).
const AZUL = '#1b2a47';
const TINTA = '#1c2333';
const SUAVE = '#5b6476';
const LINEA = '#d9dde3';
const FONDO = '#f3f5f8';

// Las imágenes viven en backend/assets (el backend se ejecuta desde la carpeta backend).
const CARPETA_ASSETS = resolve(process.cwd(), 'assets');
const ESCUDO = resolve(CARPETA_ASSETS, 'escudo-uta.png');
const LOGO_ICCI = resolve(CARPETA_ASSETS, 'logo-icci.png');

const ZONA = 'America/Santiago';

export function fechaLarga(fecha: Date): string {
  return fecha.toLocaleDateString('es-CL', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' });
}

function fechaHora(fecha: Date | null): string {
  if (!fecha) return '—';
  return fecha.toLocaleString('es-CL', {
    timeZone: ZONA,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function generarPdfInforme(d: DatosInformePdf): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 50, bottom: 60, left: 56, right: 56 },
    bufferPages: true,
    info: {
      Title: `Informe de cierre: ${d.actividad.nombre}`,
      Author: 'Universidad de Tarapacá · ICCI',
      Subject: 'Informe de cierre de actividad',
    },
  });
  const partes: Buffer[] = [];
  doc.on('data', (p: Buffer) => partes.push(p));
  const listo = new Promise<Buffer>((ok, falla) => {
    doc.on('end', () => ok(Buffer.concat(partes)));
    doc.on('error', falla);
  });

  const izq = doc.page.margins.left;
  const ancho = doc.page.width - izq - doc.page.margins.right;
  const limiteInferior = () => doc.page.height - doc.page.margins.bottom;
  const asegurar = (alto: number) => {
    if (doc.y + alto > limiteInferior()) doc.addPage();
  };

  // ---------- Encabezado institucional ----------
  const yCab = 40;
  if (existsSync(ESCUDO)) doc.image(ESCUDO, izq, yCab, { height: 56 });
  if (existsSync(LOGO_ICCI)) doc.image(LOGO_ICCI, izq + ancho - 110, yCab + 12, { width: 110 });
  doc
    .fillColor(TINTA)
    .font('Helvetica-Bold')
    .fontSize(11)
    .text('UNIVERSIDAD DE TARAPACÁ', izq, yCab + 14, { width: ancho, align: 'center' });
  doc
    .font('Helvetica')
    .fontSize(9)
    .text('Departamento de Ingeniería en Computación e Informática', izq, yCab + 29, { width: ancho, align: 'center' });
  const yLinea = yCab + 66;
  doc.moveTo(izq, yLinea).lineTo(izq + ancho, yLinea).lineWidth(1).strokeColor(AZUL).stroke();

  // ---------- Título ----------
  doc.y = yLinea + 24;
  doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(13).text('INFORME DE CIERRE DE ACTIVIDAD', izq, doc.y, {
    width: ancho,
    align: 'center',
  });
  doc.moveDown(0.3);
  doc.font('Helvetica').fontSize(11).text(d.actividad.nombre, izq, doc.y, { width: ancho, align: 'center' });
  doc.moveDown(1.2);
  doc
    .fontSize(9)
    .text(`Informe N.º ${d.numero}`, izq, doc.y, { width: ancho, align: 'right' })
    .text(`Arica, ${fechaLarga(d.fecha_cierre ?? new Date())}`, izq, doc.y, { width: ancho, align: 'right' });
  doc.moveDown(1);

  // ---------- Utilidades de maquetación ----------
  let seccion = 0;
  const titulo = (texto: string) => {
    asegurar(60);
    seccion += 1;
    doc.moveDown(0.4);
    doc
      .fillColor(TINTA)
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(`${seccion}. ${texto.toUpperCase()}`, izq, doc.y, { width: ancho });
    doc.moveDown(0.5);
  };
  const parrafo = (texto: string | null | undefined, vacio = 'Sin información registrada.') => {
    const t = texto?.trim();
    doc
      .fillColor(TINTA)
      .font('Helvetica')
      .fontSize(10)
      .text(t || vacio, izq, doc.y, { width: ancho, align: 'justify', lineGap: 2 });
    doc.moveDown(0.8);
  };

  // Tabla con bordes finos; repite el encabezado al cambiar de página.
  // Sin títulos de columna, la primera columna se escribe en negrita (tabla de datos).
  const tabla = (columnas: { titulo?: string; ancho: number; alinear?: 'left' | 'center' | 'right' }[], filas: string[][]) => {
    const relleno = 6;
    const conCabecera = columnas.some((c) => c.titulo);
    const celda = (x: number, y: number, w: number, h: number) =>
      doc.rect(x, y, w, h).lineWidth(0.5).strokeColor(LINEA).stroke();
    const dibujarCabecera = () => {
      if (!conCabecera) return;
      const y = doc.y;
      doc.rect(izq, y, ancho, 18).fill(FONDO);
      let x = izq;
      for (const c of columnas) {
        celda(x, y, c.ancho, 18);
        doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(9).text(c.titulo ?? '', x + relleno, y + 5, {
          width: c.ancho - relleno * 2,
          align: c.alinear ?? 'left',
        });
        x += c.ancho;
      }
      doc.y = y + 18;
    };
    asegurar(40);
    dibujarCabecera();
    for (const fila of filas) {
      doc.font('Helvetica').fontSize(9);
      const alto =
        Math.max(...fila.map((v, j) => doc.heightOfString(v, { width: columnas[j].ancho - relleno * 2 }))) + 10;
      if (doc.y + alto > limiteInferior()) {
        doc.addPage();
        dibujarCabecera();
      }
      const y = doc.y;
      let x = izq;
      fila.forEach((v, j) => {
        celda(x, y, columnas[j].ancho, alto);
        doc
          .fillColor(TINTA)
          .font(!conCabecera && j === 0 ? 'Helvetica-Bold' : 'Helvetica')
          .fontSize(9)
          .text(v, x + relleno, y + 5, { width: columnas[j].ancho - relleno * 2, align: columnas[j].alinear ?? 'left' });
        x += columnas[j].ancho;
      });
      doc.y = y + alto;
    }
    doc.x = izq;
    doc.moveDown(1);
  };
  // ---------- 1. Datos de la actividad ----------
  titulo('Datos de la actividad');
  const a = d.actividad;
  tabla(
    [{ ancho: 140 }, { ancho: ancho - 140 }],
    [
      ['Tipo de actividad', TIPOS[a.tipo] ?? a.tipo],
      ['Inicio', fechaHora(a.fecha_inicio)],
      ['Término', fechaHora(a.fecha_termino)],
      ['Lugar', a.lugar ?? '—'],
      ['Cupo', a.cupo != null ? String(a.cupo) : 'Sin límite'],
    ],
  );

  // ---------- 2. Objetivo ----------
  titulo('Objetivo');
  parrafo(d.informe?.objetivo ?? a.objetivo);
  if (a.descripcion?.trim()) {
    parrafo(a.descripcion);
  }

  // ---------- 3. Desarrollo ----------
  titulo('Flujo de la actividad');
  parrafo(d.informe?.flujo, 'Pendiente: el flujo de la actividad aún no se ha registrado.');

  // ---------- 4. Asistencia ----------
  titulo('Asistencia');
  const asistieron = d.asistentes.length;
  const porcentaje = d.total_inscritos ? Math.round((asistieron / d.total_inscritos) * 100) : 0;
  parrafo(
    `Inscritos: ${d.total_inscritos}. Asistentes: ${asistieron}. Porcentaje de asistencia: ${porcentaje} %.`,
  );
  if (asistieron) {
    tabla(
      [
        { titulo: 'N.º', ancho: 36, alinear: 'center' },
        { titulo: 'RUT', ancho: 100 },
        { titulo: 'Nombre', ancho: ancho - 36 - 100 - 90 },
        { titulo: 'Año de egreso', ancho: 90, alinear: 'center' },
      ],
      d.asistentes.map((r, i) => [String(i + 1), r.rut, r.nombre, r.anio_egreso != null ? String(r.anio_egreso) : '—']),
    );
  } else {
    parrafo(null, 'No hay asistentes registrados.');
  }

  // ---------- 5. Encuestas ----------
  titulo('Resultados de encuestas');
  if (!d.encuestas.length) parrafo(null, 'La actividad no tiene encuestas asociadas.');
  for (const e of d.encuestas) {
    asegurar(50);
    doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(10).text(e.titulo, izq, doc.y, { width: ancho });
    doc.moveDown(0.2);
    if (e.modalidad === 'FORMS') {
      parrafo(`Encuesta aplicada en Google Forms. Los resultados están en el formulario: ${e.url_forms ?? '—'}`);
      continue;
    }
    const tasa = asistieron ? ` (${Math.round((e.total_respuestas / asistieron) * 100)}% de los asistentes)` : '';
    doc.fillColor(SUAVE).font('Helvetica').fontSize(9).text(`${e.total_respuestas} respuesta(s)${tasa}`, izq, doc.y);
    doc.moveDown(0.4);
    for (const p of e.preguntas) {
      asegurar(36);
      doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(9.5).text(`${p.orden}. ${p.enunciado}`, izq + 8, doc.y, {
        width: ancho - 8,
      });
      doc.font('Helvetica').fontSize(9).fillColor(TINTA);
      if (p.textos) {
        if (!p.textos.length) doc.fillColor(SUAVE).text('Sin respuestas.', izq + 16, doc.y, { width: ancho - 16 });
        for (const t of p.textos) doc.text(`- ${t}`, izq + 16, doc.y, { width: ancho - 16 });
      } else {
        const conteo = (p.conteo ?? []).map((c) => `${c.opcion}: ${c.cantidad}`).join('; ');
        const prom = p.promedio !== undefined ? `; promedio: ${p.promedio}` : '';
        doc.text(conteo + prom, izq + 16, doc.y, { width: ancho - 16 });
      }
      doc.moveDown(0.5);
    }
    doc.moveDown(0.5);
  }

  // ---------- 6 y 7. Resultados y observaciones ----------
  titulo('Resultados');
  parrafo(d.informe?.resultados);
  titulo('Observaciones');
  parrafo(d.informe?.observaciones);

  // ---------- 8. Anexos ----------
  if (d.anexos.length) {
    titulo('Anexos');
    tabla(
      [
        { titulo: 'Tipo', ancho: 80 },
        { titulo: 'Archivo', ancho: (ancho - 80) / 2 },
        { titulo: 'Descripción', ancho: (ancho - 80) / 2 },
      ],
      d.anexos.map((x) => [x.tipo === 'INFORME' ? 'Informe' : 'Evidencia', x.nombre, x.descripcion ?? '—']),
    );
  }

  // ---------- Firmas ----------
  asegurar(110);
  const yFirma = doc.y + 40;
  const anchoFirma = (ancho - 60) / 2;
  const firmas: [string, string][] = [
    [d.elaborado_por ?? '', 'Responsable del informe'],
    ['', 'V.º B.º Jefatura de Carrera'],
  ];
  firmas.forEach(([nombre, cargo], i) => {
    const x = izq + i * (anchoFirma + 60);
    doc.moveTo(x, yFirma).lineTo(x + anchoFirma, yFirma).lineWidth(0.8).strokeColor(TINTA).stroke();
    if (nombre) doc.fillColor(TINTA).font('Helvetica-Bold').fontSize(9).text(nombre, x, yFirma + 6, { width: anchoFirma, align: 'center' });
    doc
      .fillColor(SUAVE)
      .font('Helvetica')
      .fontSize(8.5)
      .text(cargo, x, yFirma + (nombre ? 19 : 6), { width: anchoFirma, align: 'center' });
  });

  // ---------- Número de página ----------
  const rango = doc.bufferedPageRange();
  for (let i = rango.start; i < rango.start + rango.count; i++) {
    doc.switchToPage(i);
    const fondo = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // permite escribir dentro del margen inferior sin abrir otra página
    doc
      .fillColor(SUAVE)
      .font('Helvetica')
      .fontSize(8)
      .text(`Página ${i - rango.start + 1} de ${rango.count}`, izq, doc.page.height - 40, {
        width: ancho,
        align: 'center',
        lineBreak: false,
      });
    doc.page.margins.bottom = fondo;
  }

  doc.end();
  return listo;
}
