import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

export interface DatosAccesoEgresado {
  correo: string;
  nombres: string;
  rut: string;
  contrasena: string;
}

/**
 * Envío de correos a egresados por SMTP.
 * Queda desactivado hasta que se configure SMTP_HOST en el .env con la cuenta que entregue el cliente.
 */
@Injectable()
export class CorreoService implements OnModuleInit {
  private readonly logger = new Logger(CorreoService.name);
  private readonly transporte: Transporter | null;
  private readonly remitente: string;
  private readonly urlSistema: string;

  constructor(config: ConfigService) {
    this.urlSistema = (config.get<string>('URL_FRONTEND') || 'http://localhost:4200').replace(/\/+$/, '');
    const host = config.get<string>('SMTP_HOST')?.trim();
    this.remitente = config.get<string>('SMTP_REMITENTE') || config.get<string>('SMTP_USUARIO') || '';
    // SMTP_SEGURO: true/ssl/tls = conexión cifrada desde el inicio (puerto 465);
    // false/starttls = se cifra con STARTTLS (puerto 587, lo normal en Gmail, Outlook y Ethereal).
    const seguro = (config.get<string>('SMTP_SEGURO') ?? 'false').trim().toLowerCase();
    const usuario = config.get<string>('SMTP_USUARIO')?.trim();
    this.transporte = host
      ? createTransport({
          // Reutiliza conexiones (hasta 5) para que los envíos masivos no abran una conexión por correo.
          pool: true,
          host,
          port: Number(config.get('SMTP_PUERTO', 587)),
          secure: ['true', 'ssl', 'tls'].includes(seguro),
          requireTLS: seguro === 'starttls',
          auth: usuario ? { user: usuario, pass: config.get<string>('SMTP_CONTRASENA') } : undefined,
        })
      : null;
  }

  /** Al iniciar, deja en el log si el correo está desactivado o si el servidor SMTP rechaza la conexión. */
  onModuleInit() {
    if (!this.transporte) {
      this.logger.warn('Envío de correos DESACTIVADO: SMTP_HOST está vacío en backend/.env');
      return;
    }
    this.transporte
      .verify()
      .then(() => this.logger.log('Conexión SMTP verificada; los correos se enviarán'))
      .catch((e: Error) => this.logger.error(`El servidor SMTP rechazó la conexión: ${e.message}`));
  }

  get habilitado(): boolean {
    return this.transporte !== null;
  }

  /** Envía el mismo mensaje a varios destinatarios en copia oculta, en grupos de 50. Devuelve cuántos se enviaron. */
  async enviarMasivo(destinatarios: string[], asunto: string, texto: string): Promise<number> {
    if (!this.transporte || !destinatarios.length) return 0;
    let enviados = 0;
    for (let i = 0; i < destinatarios.length; i += 50) {
      const grupo = destinatarios.slice(i, i + 50);
      try {
        await this.transporte.sendMail({ from: this.remitente, to: this.remitente, bcc: grupo, subject: asunto, text: texto });
        enviados += grupo.length;
      } catch (e) {
        this.logger.error(`No se pudo enviar un grupo de ${grupo.length} correos: ${(e as Error).message}`);
      }
    }
    return enviados;
  }

  /** Envía un correo a un solo destinatario. Devuelve true si el servidor SMTP lo aceptó. */
  async enviar(destinatario: string, asunto: string, texto: string, html?: string): Promise<boolean> {
    if (!this.transporte) {
      this.logger.warn(`No se envió el correo a ${destinatario}: SMTP_HOST está vacío en backend/.env`);
      return false;
    }
    try {
      await this.transporte.sendMail({ from: this.remitente, to: destinatario, subject: asunto, text: texto, html });
      return true;
    } catch (e) {
      this.logger.error(`No se pudo enviar el correo a ${destinatario}: ${(e as Error).message}`);
      return false;
    }
  }

  /** Código de verificación para restablecer la contraseña. */
  enviarCodigoRecuperacion(correo: string, codigo: string, minutos: number): Promise<boolean> {
    const asunto = `${codigo} es tu código para restablecer la contraseña`;
    const texto = [
      'Recibimos una solicitud para restablecer la contraseña de tu cuenta en el Sistema de Seguimiento de ' +
        'Egresados ICCI.',
      '',
      `Tu código de verificación es: ${codigo}`,
      '',
      `Ingrésalo en la página de recuperación. Vence en ${minutos} minutos y solo se puede usar una vez.`,
      '',
      'Si no fuiste tú, ignora este correo: tu contraseña no cambiará.',
    ].join('\n');
    const html = `
      <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta en el Sistema de Seguimiento de
        Egresados ICCI.</p>
      <p>Tu código de verificación es:</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:6px;margin:12px 0">${escaparHtml(codigo)}</p>
      <p>Ingrésalo en la página de recuperación. Vence en ${minutos} minutos y solo se puede usar una vez.</p>
      <p style="color:#666">Si no fuiste tú, ignora este correo: tu contraseña no cambiará.</p>`;
    return this.enviar(correo, asunto, texto, html);
  }

  /** Correo con el usuario y la contraseña temporal de un egresado recién registrado. */
  enviarAccesoEgresado(datos: DatosAccesoEgresado): Promise<boolean> {
    const url = `${this.urlSistema}/login`;
    const asunto = 'Tu cuenta en el Sistema de Seguimiento de Egresados ICCI';
    const texto = [
      `Hola ${datos.nombres}:`,
      '',
      'La Secretaría del Departamento de Ingeniería en Computación e Informática creó tu cuenta en el ' +
        'Sistema de Seguimiento de Egresados.',
      '',
      `Usuario: tu RUT (${datos.rut}) o este correo (${datos.correo})`,
      `Contraseña temporal: ${datos.contrasena}`,
      '',
      `Ingresa en ${url}. La primera vez que entres te pediremos cambiar la contraseña por una propia.`,
      '',
      'Si no esperabas este correo, puedes ignorarlo.',
    ].join('\n');
    const html = `
      <p>Hola ${escaparHtml(datos.nombres)}:</p>
      <p>La Secretaría del Departamento de Ingeniería en Computación e Informática creó tu cuenta en el
        Sistema de Seguimiento de Egresados.</p>
      <p><strong>Usuario:</strong> tu RUT (${escaparHtml(datos.rut)}) o este correo (${escaparHtml(datos.correo)})<br />
        <strong>Contraseña temporal:</strong> <code style="font-size:16px">${escaparHtml(datos.contrasena)}</code></p>
      <p>Ingresa en <a href="${escaparHtml(url)}">${escaparHtml(url)}</a>. La primera vez que entres te pediremos
        cambiar la contraseña por una propia.</p>
      <p style="color:#666">Si no esperabas este correo, puedes ignorarlo.</p>`;
    return this.enviar(datos.correo, asunto, texto, html);
  }
}

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
