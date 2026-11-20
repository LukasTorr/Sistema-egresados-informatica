import { Body, Controller, Get, HttpCode, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { PermiteContrasenaTemporal } from '../common/decorators/contrasena-temporal.decorator';
import { Public } from '../common/decorators/public.decorator';
import { UsuarioActual, UsuarioToken } from '../common/decorators/usuario-actual.decorator';
import { AuthService } from './auth.service';
import { ActivarCuentaDto } from './dto/activar-cuenta.dto';
import { CambiarContrasenaDto } from './dto/cambiar-contrasena.dto';
import { LoginDto } from './dto/login.dto';
import { LoginRespuestaDto } from './dto/login-respuesta.dto';
import { ConfirmarRecuperacionDto, SolicitarRecuperacionDto } from './dto/recuperar-contrasena.dto';

@ApiTags('HU-13 · Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Iniciar sesión',
    description:
      'Valida correo (o RUT, para egresados) y contraseña y devuelve un token JWT con el rol del usuario ' +
      '(ADMINISTRADOR, FUNCIONARIO o EGRESADO). Las credenciales incorrectas responden 401.',
  })
  @ApiOkResponse({ type: LoginRespuestaDto })
  @ApiUnauthorizedResponse({ description: 'Credenciales incorrectas o cuenta desactivada' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('activar-cuenta')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Activar la cuenta de un egresado ya registrado',
    description:
      'Para egresados registrados sin correo (los que tienen correo reciben su cuenta con una contraseña temporal). ' +
      'El egresado ingresa su RUT y una contraseña (y opcionalmente el correo que quiere usar). Solo funciona si la ' +
      'Secretaría ya lo registró con ese RUT y todavía no tiene cuenta.',
  })
  @ApiBadRequestResponse({ description: 'El RUT no corresponde a ningún egresado registrado' })
  @ApiConflictResponse({ description: 'El egresado ya tiene cuenta o el correo ya está en uso' })
  activarCuenta(@Body() dto: ActivarCuentaDto) {
    return this.authService.activarCuenta(dto);
  }

  @Public()
  @Post('recuperar-contrasena')
  @HttpCode(200)
  @ApiOperation({
    summary: '¿Olvidaste tu contraseña? Paso 1: enviar código',
    description:
      'Envía un código de 6 dígitos al correo de la cuenta (vence en 15 minutos). Responde siempre lo mismo, ' +
      'exista o no la cuenta. Máximo un código por minuto y 5 por hora.',
  })
  solicitarRecuperacion(@Body() dto: SolicitarRecuperacionDto) {
    return this.authService.solicitarRecuperacion(dto);
  }

  @Public()
  @Post('recuperar-contrasena/confirmar')
  @HttpCode(200)
  @ApiOperation({
    summary: '¿Olvidaste tu contraseña? Paso 2: código + contraseña nueva',
    description: 'Con el código correcto se cambia la contraseña. El código se invalida tras 5 intentos fallidos.',
  })
  @ApiBadRequestResponse({ description: 'Código incorrecto, vencido o sin intentos' })
  confirmarRecuperacion(@Body() dto: ConfirmarRecuperacionDto) {
    return this.authService.confirmarRecuperacion(dto);
  }

  @ApiBearerAuth()
  @PermiteContrasenaTemporal()
  @Get('perfil')
  @ApiOperation({ summary: 'Datos de la cuenta con la sesión iniciada' })
  perfil(@UsuarioActual() usuario: UsuarioToken) {
    return this.authService.perfil(usuario);
  }

  @ApiBearerAuth()
  @PermiteContrasenaTemporal()
  @Patch('contrasena')
  @ApiOperation({
    summary: 'Cambiar la contraseña propia',
    description:
      'Mientras la cuenta tenga una contraseña temporal, el resto de la API responde 403. Al cambiarla se ' +
      'devuelve un access_token nuevo que ya no tiene esa restricción.',
  })
  cambiarContrasena(
    @UsuarioActual() usuario: UsuarioToken,
    @Body() dto: CambiarContrasenaDto,
  ) {
    return this.authService.cambiarContrasena(usuario, dto);
  }
}
