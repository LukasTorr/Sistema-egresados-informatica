# Informe de cambios, acreditación y respaldo de base de datos

- **Proyecto:** Sistema de Seguimiento de Egresados ICCI
- **Fecha:** 10 de diciembre de 2026
- **Uso:** resumen funcional para revisión con la contraparte y orientación técnica.

> Este informe compara el estado funcional descrito al inicio del trabajo con las ampliaciones realizadas en esta secuencia. No es un diff de commits: no se fijó un commit base único para certificar cada línea modificada. Las conclusiones sobre acreditación son orientación de producto y no reemplazan la revisión de la unidad de calidad ni de Asesoría Jurídica.

## 1. Resumen ejecutivo

El proyecto partía de una aplicación de gestión de egresados con registro, directorio, perfiles, ofertas, actividades, encuestas, comunicaciones, acceso por roles y métricas iniciales. Se ampliaron los flujos de actividad y encuesta, la trazabilidad de notificaciones, los gráficos y desgloses de métricas, y la carga de datos ficticios para demostración.

El sistema puede apoyar la recopilación y presentación de evidencia sobre egresados, empleabilidad declarada, actualización de perfiles y participación. No es un sistema oficial de acreditación ni genera por sí mismo un juicio CNA, una ficha oficial completa o un plan de mejora institucional.

## 2. Cambios realizados respecto del estado base

| Área | Estado base identificado | Ampliación implementada |
|---|---|---|
| Actividades y asistencia | Actividades con inscripción y registro de asistencia. | Se agregaron sesiones múltiples por actividad, cada una con horario y código propio. La asistencia se registra por sesión; la inscripción sigue a nivel de actividad. Se recalculan totales de cierre al cambiar inscripciones o asistencia. |
| Encuestas e informes | Encuestas de plataforma o enlace Forms e informe de cierre. | Se valida el término de la última sesión antes de responder encuestas `PLATAFORMA` asociadas. `FORMS` conserva el flujo externo. El informe muestra resultados internos junto con el desglose de asistencia por sesión y aclara que Forms almacena sus respuestas en el proveedor externo. |
| Métricas HU-11 | Tarjetas numéricas generales del directorio. | Se añadieron desgloses por especialidad, año de egreso, ciudad, situación laboral, rango salarial, contacto registrado, actualización reciente y participación. El endpoint permite filtrar por rango inclusivo de `anio_egreso_desde` / `anio_egreso_hasta`. |
| Panel HU-12 | Métricas sin los gráficos actuales. | Se incorporó Chart.js para gráficos de demografía, empleo, sueldos y actividad, conservando tarjetas y tablas. El filtro por cohorte se aplica automáticamente al escribir, tras una pausa breve; borrar ambos campos vuelve a todas las cohortes. |
| Exportación de métricas | Sin exportación agregada del panel. | El panel permite descargar los agregados visibles en CSV. Es evidencia complementaria para análisis interno, no una ficha oficial CNA ni reemplazo del informe de autoevaluación. |
| Contactabilidad | Contactos guardados en el perfil. | Se muestran conteos de correo/teléfono registrados y perfiles modificados en 12 meses. Un contacto registrado no demuestra que siga vigente; una modificación general no garantiza que haya sido una actualización laboral. |
| Notificaciones | Comunicaciones publicadas en el portal. | Se agregó persistencia de entregas por egresado, estado de lectura, destinos a recursos y apertura desde la campanita. Actividades, encuestas y ofertas pueden generar notificaciones al publicarse. |
| Ofertas | Publicación y consulta de ofertas. | Se agregó carga opcional de afiche con límites de tipo/tamaño y limpieza del archivo al reemplazarlo o eliminarlo. El egresado puede abrir el detalle de la oferta desde Inicio/listados y notificaciones. |
| Experiencia del egresado | Inicio, perfil y consulta de módulos. | Inicio presenta encuestas disponibles, diferencia avisos del departamento de notificaciones y facilita abrir destinos. El aviso de actualización laboral se calcula con fechas reales; guardar el perfil vuelve a cargar el estado desde el backend. |
| Datos ficticios | Seed base de administrador/especialidades. | Se agregó `npm run prisma:seed:demo`, separado del seed base, para cargar volumen de egresados y participación de demostración. |
| Documentación | Orientación general del repositorio. | Se actualizó `.github/copilot-instructions.md` con mapa de módulos, contratos, brechas y convenciones para cambios. |

### Datos de demostración

El seed independiente crea 96 egresados ficticios y 20 actividades (18 pasadas y 2 futuras), con variedad de cohortes, ciudades, estados laborales, rangos salariales, inscripciones, asistencias, informes y encuestas `PLATAFORMA` con respuestas. Es idempotente para sus registros identificados y comprueba colisiones en sus RUT/códigos reservados.

Está orientado principalmente a mostrar métricas, actividades e informes. No equivale a datos reales ni pretende cubrir todos los flujos con registros demo de cada módulo. No se debe ejecutar sobre producción.

## 3. Qué significa “acreditación” en el contexto chileno

La CNA de Chile distingue acreditación institucional, de carreras/programas de pregrado y de postgrado. La acreditación institucional evalúa integralmente a la institución autónoma e incluye una muestra intencionada de carreras y programas. Por eso, para una carrera de Ingeniería en Computación e Informática, el sistema puede servir como evidencia de seguimiento de la carrera dentro de la evaluación institucional; no se debe asumir que la carrera tiene automáticamente el mismo proceso obligatorio de acreditación individual que Medicina, Odontología o Pedagogía.

El marco institucional universitario considera cinco dimensiones:

1. Docencia y resultados del proceso formativo.
2. Gestión estratégica y recursos institucionales.
3. Aseguramiento interno de la calidad.
4. Vinculación con el medio.
5. Investigación, creación y/o innovación.

Las dimensiones 1, 2 y 3 son obligatorias desde la entrada en vigencia del nuevo marco; la dimensión 4 pasó a ser obligatoria desde el 30 de mayo de 2025 y la dimensión 5 es voluntaria. La aplicación debe apoyar los criterios que la Universidad determine pertinentes y no presentar su tablero como una “nota CNA”.

El proceso de acreditación comprende **autoevaluación, evaluación externa y pronunciamiento**. La autoevaluación requiere análisis contextualizado, evidencia y juicios evaluativos; los datos por sí solos no prueban calidad. Los criterios universitarios conectan revisión curricular y perfil de egreso con resultados formativos, el medio laboral pertinente y la retroalimentación de titulados y graduados.

Algunas fichas CNA de carreras específicas solicitan indicadores por las cinco últimas cohortes, empleo en actividad afín y tiempo de inserción. Son referencias útiles para diseñar el seguimiento, pero las fichas de Pedagogía o Medicina/Odontología no deben tratarse como requisitos automáticos para ICCI.

### Referencias oficiales consultadas

- [CNA: Acreditación institucional](https://www.cnachile.cl/acreditacion/acreditacion-institucional/)
- [CNA: Acreditación de pregrado](https://www.cnachile.cl/acreditacion/acreditacion-pregrado/)
- [CNA: Proceso de acreditación y sus etapas](https://www.cnachile.cl/acreditacion/proceso-de-acreditacion-y-sus-etapas/)
- [CNA: Criterios y estándares del subsistema universitario](https://www.cnachile.cl/wp-content/uploads/2026/09/CyE-INSTITUCIONAL-SUBSISTEMA-UNIVERSITARIO-b41cda44.pdf)
- [CNA: Orientaciones para el subsistema universitario](https://www.cnachile.cl/wp-content/uploads/2026/09/ORIENTACIONES-PARA-EL-SUBSISTEMA-UNIVERSITARIO-9a95b0b5.pdf)
- [CNA: Ficha de datos de carreras de Medicina y Odontología](https://www.cnachile.cl/wp-content/uploads/2026/11/Ficha-de-Datos-Carreras-de-Medicina-y-Odontologia-bb04a15e.xls), como ejemplo sectorial de indicadores por cohorte.

## 4. Qué puede demostrar hoy el sistema y qué falta

### Evidencia que puede apoyar hoy

- Distribución de egresados por año registrado, especialidad y ciudad.
- Estado laboral declarado y distribución de rangos de sueldo declarados.
- Cobertura de correo/teléfono registrados y fecha de modificación general del perfil.
- Participación en actividades, asistencia por sesión, informes de cierre y respuestas de encuestas internas.
- Exportación CSV agregada del conjunto visible y filtro de cohortes en el panel.

### Límites que deben explicarse al cliente

- `anio_egreso` no equivale necesariamente a fecha oficial de titulación.
- `situacion_laboral.fecha_inicio` existe, pero no basta para afirmar el tiempo de inserción posterior a titularse si falta fecha de titulación o el historial laboral está incompleto.
- No existe una variable que confirme si el cargo es afín a la carrera.
- Las encuestas actuales no evalúan sistemáticamente competencias versionadas del perfil de egreso ni miden una tasa de respuesta por invitación.
- No hay encuesta específica a empleadores con trazabilidad de población invitada y respuestas.
- La participación en actividades registra asistencia, no roles estructurados de mentor, charlista o centro de práctica.
- La tasa de egresados con alguna respuesta no es la tasa de respuesta de una encuesta concreta; para esta última se requiere conocer quién era elegible y quién fue invitado.
- Los datos de demo son ficticios y nunca deben presentarse como resultados institucionales.
- Los filtros excluyen egresados sin año cuando se informa un rango. El promedio de asistencia de informes de cierre sigue global porque el informe no conserva desglose por cohorte.

## 5. Propuesta de siguiente etapa para conversar con la cliente

### Etapa A: acordar propósito y gobernanza

1. Confirmar con la unidad de calidad/acreditación qué procesos se evalúan: acreditación institucional, muestra intencionada, autoevaluación interna u otra finalidad.
2. Nombrar a la unidad responsable de los datos y aprobar qué roles podrán ver información individual y cuál solo agregados.
3. Definir los indicadores, cohortes, denominadores, periodicidad, plazos de retención y metas institucionales antes de añadir semáforos.
4. Revisar aviso de privacidad existente y base legal para cada uso; no asumir que los datos recopilados para un propósito pueden reutilizarse sin análisis.

### Etapa B: completar el seguimiento laboral

1. Registrar fecha oficial de titulación, separada del año de egreso.
2. Mejorar la historia de empleos con fechas y marcar si la información es actual/autodeclarada.
3. Incorporar una pregunta explícita y periódica de pertinencia del empleo respecto de la carrera y el fundamento de la respuesta.
4. Registrar elegibilidad, invitación, canal, respuesta y fecha para calcular tasas de respuesta válidas.
5. Desglosar resultados por cohorte, con tamaño de base y faltantes a la vista.

### Etapa C: retroalimentación y mejora

1. Versionar competencias del perfil de egreso y asociar preguntas a esas competencias.
2. Diseñar cuestionarios separados para egresados y empleadores, con metodología, propósito y manejo de respuestas.
3. Vincular hallazgos con acciones de mejora, responsable, plazo, evidencia de avance y evaluación posterior del resultado.
4. Agregar roles estructurados de mentoría, charlas y centros de práctica para medir bidireccionalidad.

Las etapas B y C requieren cambios de esquema, migraciones y trabajo de backend/frontend. La Etapa A debe preceder a la recolección nueva para definir acceso, datos y cumplimiento institucional.

## 6. Permisos, privacidad y resguardos para datos nuevos

La Ley chilena N.º 21.719 tiene vigencia desde el 1 de diciembre de 2026. Para órganos públicos, su artículo 20 contempla tratamiento sin consentimiento cuando se realiza para cumplir funciones legales dentro de sus competencias; esto no habilita automáticamente cualquier uso nuevo. La Universidad debe confirmar con Asesoría Jurídica/privacidad cuál es la base legal aplicable al seguimiento, contacto, investigación, publicación y comunicación a terceros.

Si la base aplicable es el consentimiento, este debe ser libre, informado, específico e inequívoco, y debe quedar evidencia de la finalidad aceptada. Los rangos salariales pueden revelar situación socioeconómica, que la Ley 21.719 incluye entre datos sensibles; deben tratarse con acceso y resguardo reforzados. Las respuestas abiertas también pueden contener datos personales no solicitados.

Antes de ejecutar una investigación con participación humana o publicar resultados académicos, solicitar al Comité Ético-Científico de UTA que determine si corresponde revisión ética. Una consulta interna de calidad no debe etiquetarse automáticamente como investigación ni quedar automáticamente exenta: corresponde validarlo con la institución.

Medidas recomendadas:

- Recoger solo datos necesarios y explicar el propósito antes de la encuesta.
- Separar respuestas voluntarias de contactos operativos y permitir no responder cuando corresponda.
- Restringir acceso a registros identificables; entregar a Jefatura informes agregados.
- Auditar accesos y exportaciones, definir retención/eliminación y canales de atención de derechos.
- Revisar los contratos y condiciones de terceros si se usan Forms, correo u otros servicios externos.
- Evitar exportar RUT, correos, texto libre o grupos pequeños cuando no se necesitan; agregados no siempre evitan reidentificación.

Referencias: [Ley 21.719 en LeyChile/BCN, versión vigente al 1-12-2026](https://www.bcn.cl/leychile/navegar?i=1209272&f=2026-12-01) y [Reglamento del Comité Ético-Científico UTA](https://www.uta.cl/wp-content/uploads/2019/01/Reglamento-Interno-CEC-UTA-y-ANEXOS.pdf). Este resumen no reemplaza asesoría jurídica.

## 7. Cómo exportar y compartir la base de datos MySQL

### Recomendación antes de enviarla

Para una demostración al cliente, es preferible exportar una base con datos ficticios del `seed-demo`. La base real puede contener RUT, correos, teléfonos, salarios y situaciones laborales personales. No se debe enviar una copia real por correo o mensajería sin aprobación institucional, base legal, minimización y canal seguro.

El archivo SQL contiene **estructura y datos**. No contiene por sí mismo la configuración de `.env`, contraseñas de MySQL, archivos externos de `uploads` ni necesariamente cuentas/privilegios del servidor MySQL.

### Exportar con `mysqldump` en Windows

1. Asegura que MySQL esté iniciado y que `backend/.env` apunte a la base que deseas exportar.
2. Abre **Símbolo del sistema (CMD)** para evitar que PowerShell antiguo altere la codificación de la redirección.
3. Ejecuta este comando desde una carpeta segura de respaldo (cambia el nombre de usuario/base si corresponde):

```cmd
mysqldump --single-transaction --routines --triggers --events --default-character-set=utf8mb4 -u root -p --databases sistema_egresados > sistema_egresados_demo.sql
```

`-p` solicita la contraseña de forma interactiva: no la escribas en el comando ni la compartas. Si `mysqldump` no se reconoce, ejecuta el binario desde la carpeta `bin` de MySQL o agrega esa carpeta al `PATH`.

Para generar primero una base de demostración limpia en desarrollo, con MySQL accesible:

```cmd
cd backend
npx prisma migrate reset --force
npm run prisma:seed:demo
```

**Advertencia:** `migrate reset --force` borra todos los datos de la base configurada. La configuración Prisma ejecuta el seed base durante el reset; luego `seed:demo` agrega los datos ficticios. Verifica host y nombre de base antes de ejecutar. No uses esto en producción.

### Importar el archivo en otro MySQL

El dump creado con `--databases` incluye la instrucción para crear/seleccionar la base:

```cmd
mysql -u root -p < sistema_egresados_demo.sql
```

Si el destino es una máquina de desarrollo, se puede importar primero y luego configurar su `backend/.env` con la URL local correspondiente. No se deben incluir ni reutilizar las credenciales del servidor origen.

### Compartir el archivo

- Comprueba que sea demo o que exista aprobación para compartir los datos reales.
- Guarda el SQL en una ubicación controlada y utiliza el canal institucional aprobado; cifra el archivo/paquete y comunica la clave por un canal separado.
- No adjuntes `.env`, credenciales, tokens ni claves SMTP.
- Si existen archivos de ofertas o evidencias en `uploads`, el SQL no los incluye; confirma si se necesitan y compártelos separadamente con el mismo resguardo.

## 8. Verificación técnica al cierre de este informe

- `npm run build` en `backend`: correcto tras el filtrado de métricas por cohorte.
- `npm run build` en `frontend`: correcto tras los cambios del panel y el filtro automático.
- La consulta funcional contra MySQL no se pudo validar en la última comprobación porque el servidor local de base de datos no estaba disponible.
