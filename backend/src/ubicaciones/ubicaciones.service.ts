import { Injectable } from '@nestjs/common';
import { readFileSync } from 'fs';
import { join } from 'path';
import * as paises from 'i18n-iso-countries';

interface CiudadCatalogo {
  name: string;
  country: string;
  adminCode: string;
}

export interface Region {
  codigo: string;
  nombre: string;
}

const REGIONES_CHILE: Record<string, string> = {
  '01': 'Valparaíso', '02': 'Aysén', '03': 'Antofagasta', '04': 'La Araucanía',
  '05': 'Atacama', '06': 'Biobío', '07': 'Coquimbo', '08': "O'Higgins",
  '10': 'Magallanes y de la Antártica Chilena', '11': 'Maule',
  '12': 'Metropolitana de Santiago', '14': 'Los Lagos', '15': 'Tarapacá',
  '16': 'Arica y Parinacota', '17': 'Los Ríos', '18': 'Ñuble',
};

// eslint-disable-next-line @typescript-eslint/no-require-imports
paises.registerLocale(require('i18n-iso-countries/langs/es.json'));

@Injectable()
export class UbicacionesService {
  private regionesPorPais?: Map<string, Region[]>;
  private ciudadesPorRegion?: Map<string, Map<string, string[]>>;

  listarPaises() {
    return Object.entries(paises.getNames('es'))
      .map(([codigo, nombre]) => ({ codigo, nombre }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  paisValido(codigo: string) {
    return paises.isValid(codigo);
  }

  listarRegiones(pais: string): Region[] {
    if (!this.regionesPorPais) {
      const regiones = new Map<string, Region[]>();
      const texto = readFileSync(join(__dirname, 'admin1CodesASCII.txt'), 'utf8');
      for (const linea of texto.split(/\r?\n/)) {
        const [clave, nombre] = linea.split('\t');
        if (!clave || !nombre || clave.length < 4 || clave[2] !== '.') continue;
        const paisCodigo = clave.slice(0, 2);
        const codigo = clave.slice(3);
        const lista = regiones.get(paisCodigo) ?? [];
        lista.push({ codigo, nombre: paisCodigo === 'CL' ? (REGIONES_CHILE[codigo] ?? nombre) : nombre });
        regiones.set(paisCodigo, lista);
      }
      for (const lista of regiones.values()) lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      this.regionesPorPais = regiones;
    }
    return this.regionesPorPais.get(pais.toUpperCase()) ?? [];
  }

  regionValida(pais: string, region: string): boolean {
    return this.listarRegiones(pais).some((item) => item.codigo === region);
  }

  listarCiudades(pais: string, region?: string): string[] {
    const regiones = this.indice().get(pais.toUpperCase());
    if (!regiones) return [];
    if (region) return regiones.get(region) ?? [];
    return Array.from(new Set(Array.from(regiones.values()).flat())).sort((a, b) => a.localeCompare(b, 'es'));
  }

  ciudadValida(pais: string, ciudad: string, region?: string | null): string | null {
    const buscada = this.normalizar(ciudad);
    return this.listarCiudades(pais, region ?? undefined).find((c) => this.normalizar(c) === buscada) ?? null;
  }

  private indice(): Map<string, Map<string, string[]>> {
    if (!this.ciudadesPorRegion) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const todas: CiudadCatalogo[] = require('all-the-cities');
      const mapa = new Map<string, Map<string, Set<string>>>();
      for (const { name, country, adminCode } of todas) {
        const regiones = mapa.get(country) ?? new Map<string, Set<string>>();
        const ciudades = regiones.get(adminCode ?? '') ?? new Set<string>();
        ciudades.add(name);
        regiones.set(adminCode ?? '', ciudades);
        mapa.set(country, regiones);
      }
      this.ciudadesPorRegion = new Map(
        Array.from(mapa, ([pais, regiones]) => [
          pais,
          new Map(Array.from(regiones, ([codigo, ciudades]) => [
            codigo, Array.from(ciudades).sort((a, b) => a.localeCompare(b, 'es')),
          ])),
        ]),
      );
    }
    return this.ciudadesPorRegion;
  }

  private normalizar(texto: string) {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  }
}
