import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';

/**
 * Envío de correos a egresados por SMTP.
 * Queda desactivado hasta que se configure SMTP_HOST en el .env con la cuenta que entregue el cliente.
 */
@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);
  private readonly transporte: Transporter | null;
  private readonly remitente: string;

  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST');
    this.remitente = config.get<string>('SMTP_REMITENTE') ?? config.get<string>('SMTP_USUARIO') ?? '';
    this.transporte = host
      ? createTransport({
          host,
          port: Number(config.get('SMTP_PUERTO', 587)),
          secure: config.get('SMTP_SEGURO', 'false') === 'true',
          auth: config.get('SMTP_USUARIO')
            ? { user: config.get<string>('SMTP_USUARIO'), pass: config.get<string>('SMTP_CONTRASENA') }
            : undefined,
        })
      : null;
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
}
