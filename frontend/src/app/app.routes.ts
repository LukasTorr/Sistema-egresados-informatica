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
});

// Páginas de gestión que comparten la Jefatura de Carrera y la Secretaría.
const paginasGestion = (area: string): Routes => [
  {
    path: 'directorio',
    loadComponent: () =>
      import('./features/gestion/directorio/directorio.component').then((m) => m.DirectorioComponent),
  },
  {
    path: 'ofertas',
    loadComponent: () =>
      import('./features/gestion/ofertas/ofertas.component').then((m) => m.OfertasComponent),
  },
  {
    path: 'registrar',
    loadComponent: () =>
      import('./features/secretaria/registrar/registrar-egresado.component').then(
        (m) => m.RegistrarEgresadoComponent,
      ),
  },
  {
    path: 'carga-masiva',
    loadComponent: () =>
      import('./features/secretaria/carga-masiva/carga-masiva.component').then(
        (m) => m.CargaMasivaComponent,
      ),
  },
  {
    path: 'comunicaciones',
    loadComponent: () =>
      import('./features/secretaria/comunicaciones/comunicaciones.component').then(
        (m) => m.ComunicacionesComponent,
      ),
  },
  {
    path: 'actividades',
    loadComponent: () =>
      import('./features/gestion/actividades/actividades.component').then((m) => m.ActividadesComponent),
  },
  {
    path: 'actividades/:id',
    loadComponent: () =>
      import('./features/gestion/actividades/actividad-detalle.component').then(
        (m) => m.ActividadDetalleComponent,
      ),
  },
  {
    path: 'actividades/:id/informe',
    loadComponent: () =>
      import('./features/gestion/informes/informe-consolidado.component').then(
        (m) => m.InformeConsolidadoComponent,
      ),
  },
  {
    path: 'informes',
    loadComponent: () =>
      import('./features/gestion/informes/informes.component').then((m) => m.InformesComponent),
  },
  {
    path: 'encuestas',
    loadComponent: () =>
      import('./features/gestion/encuestas/encuestas.component').then((m) => m.EncuestasComponent),
  },
  {
    path: 'encuestas/:id',
    loadComponent: () =>
      import('./features/gestion/encuestas/resultados-encuesta.component').then(
        (m) => m.ResultadosEncuestaComponent,
      ),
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
  },
  {
    path: 'recuperar-clave',
    loadComponent: () =>
      import('./features/auth/recuperar/recuperar-clave.component').then(
        (m) => m.RecuperarClaveComponent,
      ),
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
      },
      ...paginasGestion('Jefatura'),
      {
        path: 'funcionarios',
        loadComponent: () =>
          import('./features/secretaria/usuarios/usuarios.component').then((m) => m.UsuariosComponent),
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
      },
      {
        path: 'perfil',
        loadComponent: () =>
          import('./features/dashboard/perfil/perfil.component').then(
            (m) => m.PerfilComponent,
          ),
      },
      {
        path: 'ofertas',
        loadComponent: () =>
          import('./features/egresado/ofertas/mis-ofertas.component').then((m) => m.MisOfertasComponent),
      },
      {
        path: 'actividades',
        loadComponent: () =>
          import('./features/egresado/actividades/mis-actividades.component').then(
            (m) => m.MisActividadesComponent,
          ),
      },
      {
        path: 'encuestas',
        loadComponent: () =>
          import('./features/egresado/encuestas/mis-encuestas.component').then(
            (m) => m.MisEncuestasComponent,
          ),
      },
      {
        path: 'encuestas/:id',
        loadComponent: () =>
          import('./features/egresado/encuestas/responder-encuesta.component').then(
            (m) => m.ResponderEncuestaComponent,
          ),
      },
      {
        path: 'notificaciones/:tipo/:id',
        loadComponent: () =>
          import('./features/egresado/notificaciones/detalle-notificacion.component').then(
            (m) => m.DetalleNotificacionComponent,
          ),
      },
      ajustes('Egresado'),
      { path: '**', redirectTo: '' },
    ],
  },

  { path: 'dashboard', redirectTo: 'egresado' },
  { path: '**', redirectTo: 'login' },
];
