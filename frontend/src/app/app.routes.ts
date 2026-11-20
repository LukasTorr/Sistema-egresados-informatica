import { Routes } from '@angular/router';
import { rolGuard } from './core/guards/rol.guard';

const layout = () =>
  import('./features/layout/panel-layout.component').then(
    (m) => m.PanelLayoutComponent,
  );

const ajustes = (area: string) => ({
  path: 'ajustes',
  loadComponent: () =>
    import('./features/ajustes/ajustes.component').then((m) => m.AjustesComponent),
  title: `Ajustes | ${area} ICCI`,
});

// Páginas de gestión que comparten la Jefatura de Carrera y la Secretaría.
const paginasGestion = (area: string): Routes => [
  {
    path: 'directorio',
    loadComponent: () =>
      import('./features/gestion/directorio/directorio.component').then((m) => m.DirectorioComponent),
    title: `Directorio | ${area} ICCI`,
  },
  {
    path: 'ofertas',
    loadComponent: () =>
      import('./features/gestion/ofertas/ofertas.component').then((m) => m.OfertasComponent),
    title: `Ofertas laborales | ${area} ICCI`,
  },
  {
    path: 'registrar',
    loadComponent: () =>
      import('./features/secretaria/registrar/registrar-egresado.component').then(
        (m) => m.RegistrarEgresadoComponent,
      ),
    title: `Registrar egresado | ${area} ICCI`,
  },
  {
    path: 'carga-masiva',
    loadComponent: () =>
      import('./features/secretaria/carga-masiva/carga-masiva.component').then(
        (m) => m.CargaMasivaComponent,
      ),
    title: `Carga masiva | ${area} ICCI`,
  },
  {
    path: 'comunicaciones',
    loadComponent: () =>
      import('./features/secretaria/comunicaciones/comunicaciones.component').then(
        (m) => m.ComunicacionesComponent,
      ),
    title: `Comunicaciones | ${area} ICCI`,
  },
  {
    path: 'actividades',
    loadComponent: () =>
      import('./features/gestion/actividades/actividades.component').then((m) => m.ActividadesComponent),
    title: `Actividades | ${area} ICCI`,
  },
  {
    path: 'actividades/:id',
    loadComponent: () =>
      import('./features/gestion/actividades/actividad-detalle.component').then(
        (m) => m.ActividadDetalleComponent,
      ),
    title: `Actividad | ${area} ICCI`,
  },
  {
    path: 'actividades/:id/informe',
    loadComponent: () =>
      import('./features/gestion/informes/informe-consolidado.component').then(
        (m) => m.InformeConsolidadoComponent,
      ),
    title: `Informe de cierre | ${area} ICCI`,
  },
  {
    path: 'informes',
    loadComponent: () =>
      import('./features/gestion/informes/informes.component').then((m) => m.InformesComponent),
    title: `Informes de cierre | ${area} ICCI`,
  },
  {
    path: 'encuestas',
    loadComponent: () =>
      import('./features/gestion/encuestas/encuestas.component').then((m) => m.EncuestasComponent),
    title: `Encuestas | ${area} ICCI`,
  },
  {
    path: 'encuestas/:id',
    loadComponent: () =>
      import('./features/gestion/encuestas/resultados-encuesta.component').then(
        (m) => m.ResultadosEncuestaComponent,
      ),
    title: `Resultados de encuesta | ${area} ICCI`,
  },
];

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  {
    path: 'login',
    loadComponent: () =>
      import('./features/auth/login/login.component').then(
        (m) => m.LoginComponent,
      ),
    title: 'Iniciar sesión | Sistema de Egresados ICCI',
  },
  {
    path: 'registro',
    loadComponent: () =>
      import('./features/auth/register/register.component').then(
        (m) => m.RegisterComponent,
      ),
    title: 'Activar cuenta | Sistema de Egresados ICCI',
  },
  {
    path: 'recuperar-clave',
    loadComponent: () =>
      import('./features/auth/recuperar/recuperar-clave.component').then(
        (m) => m.RecuperarClaveComponent,
      ),
    title: 'Recuperar contraseña | Sistema de Egresados ICCI',
  },

  // La zona de Administración se unió a la de Jefatura de Carrera.
  { path: 'admin', redirectTo: 'jefatura' },
  { path: 'admin/:pagina', redirectTo: 'jefatura/:pagina' },

  // ---- Jefatura de carrera: todos los permisos ----
  {
    path: 'jefatura',
    canActivate: [rolGuard(['jefe_carrera', 'administrador'])],
    loadComponent: layout,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/jefatura/inicio/jefatura-inicio.component').then(
            (m) => m.JefaturaInicioComponent,
          ),
        title: 'Panel de métricas | Jefatura ICCI',
      },
      ...paginasGestion('Jefatura'),
      {
        path: 'funcionarios',
        loadComponent: () =>
          import('./features/secretaria/usuarios/usuarios.component').then((m) => m.UsuariosComponent),
        title: 'Cuentas del personal | Jefatura ICCI',
      },
      ajustes('Jefatura'),
      { path: '**', redirectTo: '' },
    ],
  },

  // ---- Secretaría ----
  {
    path: 'secretaria',
    canActivate: [rolGuard(['secretaria'])],
    loadComponent: layout,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/secretaria/inicio/secretaria-inicio.component').then((m) => m.SecretariaInicioComponent),
        title: 'Inicio | Secretaría ICCI',
      },
      ...paginasGestion('Secretaría'),
      ajustes('Secretaría'),
      { path: '**', redirectTo: '' },
    ],
  },

  // ---- Egresado ----
  {
    path: 'egresado',
    canActivate: [rolGuard(['egresado'])],
    loadComponent: layout,
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./features/egresado/inicio/egresado-inicio.component').then(
            (m) => m.EgresadoInicioComponent,
          ),
        title: 'Inicio | Egresado ICCI',
      },
      {
        path: 'perfil',
        loadComponent: () =>
          import('./features/dashboard/perfil/perfil.component').then(
            (m) => m.PerfilComponent,
          ),
        title: 'Mi perfil | Egresado ICCI',
      },
      {
        path: 'ofertas',
        loadComponent: () =>
          import('./features/egresado/ofertas/mis-ofertas.component').then((m) => m.MisOfertasComponent),
        title: 'Ofertas laborales | Egresado ICCI',
      },
      {
        path: 'actividades',
        loadComponent: () =>
          import('./features/egresado/actividades/mis-actividades.component').then(
            (m) => m.MisActividadesComponent,
          ),
        title: 'Actividades | Egresado ICCI',
      },
      {
        path: 'encuestas',
        loadComponent: () =>
          import('./features/egresado/encuestas/mis-encuestas.component').then(
            (m) => m.MisEncuestasComponent,
          ),
        title: 'Encuestas | Egresado ICCI',
      },
      {
        path: 'encuestas/:id',
        loadComponent: () =>
          import('./features/egresado/encuestas/responder-encuesta.component').then(
            (m) => m.ResponderEncuestaComponent,
          ),
        title: 'Responder encuesta | Egresado ICCI',
      },
      ajustes('Egresado'),
      { path: '**', redirectTo: '' },
    ],
  },

  { path: 'dashboard', redirectTo: 'egresado' },
  { path: '**', redirectTo: 'login' },
];
