<div class="cover">
  <div class="cover-brand">SERVITOTAL</div>
  <h1 class="cover-title">Justificación del cambio de ERP</h1>
  <h2 class="cover-subtitle">De Oracle NetSuite a AureusERP</h2>
  <p class="cover-course">Negocios Electrónicos II</p>
  <p class="cover-institution">Instituto Tecnológico de Puebla</p>
  <div class="cover-meta">
    <p><strong>Equipo:</strong> Equipo 4</p>
    <p><strong>Integrantes:</strong> Alejandro Flores (UX/Producto) · Amauri Garcia (Arquitectura/Desarrollo)</p>
    <p><strong>Fecha:</strong> diciembre de 2026</p>
    <p><strong>Documento:</strong> Justificación del cambio de ERP</p>
    <p><strong>Repositorio:</strong> https://github.com/amaauuuri/school/tree/main/Negocios%20Electronicos%20I/Servitotal</p>
  </div>
</div>

# Justificación del cambio de ERP

## 1. Propósito

El presente documento deja constancia de la justificación técnica y académica del cambio de sistema de gestión empresarial (ERP) para el proyecto Servitotal: de Oracle NetSuite a AureusERP. Se explican los antecedentes de la decisión, los criterios utilizados, la comparación de alternativas, la decisión final y la evidencia de la implementación.

## 2. Antecedentes

En la primera versión del planteamiento se consideró Oracle NetSuite como ERP del proyecto. Durante el análisis se identificaron limitaciones para el alcance académico y para el modelo de negocio propuesto:

- Es una solución comercial con costo elevado.
- Su licenciamiento y sus módulos dependen de un proveedor.
- Buena parte de la configuración y de los datos queda en una plataforma cerrada.
- El proyecto requiere control sobre la instalación, la configuración y los datos para la demostración.

Por esta razón se evaluaron alternativas de código abierto que pudieran instalarse en un servidor propio. La opción seleccionada fue **AureusERP**, por los siguientes motivos:

- Cuenta con licencia MIT, que permite uso, modificación y distribución.
- Se puede instalar en un servidor propio, sin depender de un proveedor externo.
- Está construido con tecnologías modernas y documentadas, y usa una base de datos MySQL.
- Incluye módulos de ERP para productos, ventas, facturación, pagos, empleados, asistencias, inventario y contabilidad.
- Se desplegó en un servidor virtual de AWS Lightsail.
- Expone servicios web que permiten conectarlo con la plataforma Servitotal.

## 3. Criterios de evaluación

| Criterio | Qué se valoró |
|---|---|
| Costo y licenciamiento | Que el ERP no implicara costos de licencia incompatibles con el alcance académico |
| Propiedad y control | Que el código, la configuración y los datos pudieran residir en infraestructura propia |
| Cobertura funcional | Que incluyera los módulos necesarios: productos, ventas, facturas, pagos, empleados, asistencias e inventario |
| Compatibilidad técnica | Que se integrara con la plataforma mediante servicios web y una base de datos conocida |
| Escalabilidad y mantenimiento | Que pudiera crecer y mantenerse con tecnologías documentadas |

## 4. Comparación de alternativas

| Criterio | Oracle NetSuite | AureusERP | Motivo de la decisión |
|---|---|---|---|
| Costo y licenciamiento | Solución comercial con costo elevado | Código abierto con licencia MIT | AureusERP se adapta mejor al presupuesto académico |
| Propiedad y control | Plataforma del proveedor | Instalación en servidor propio | Permite controlar la configuración y los datos |
| Cobertura funcional | Amplia, orientada a empresas | Módulos suficientes para el proyecto | Cubre las operaciones del restaurante |
| Compatibilidad técnica | Integración sujeta al proveedor | Servicios web y MySQL | Facilita la conexión con Servitotal |
| Escalabilidad y mantenimiento | Depende del proveedor | Tecnologías documentadas y comunidad de código abierto | Mayor margen de ajuste y aprendizaje |

## 5. Decisión

Se decidió adoptar **AureusERP** como ERP del proyecto y retirar a Oracle NetSuite del planteamiento. La decisión se apoya en que AureusERP cumple los criterios de costo, control, cobertura funcional y compatibilidad técnica, y en que permite demostrar la integración de forma completa.

La conexión entre Servitotal y AureusERP se implementó con los siguientes elementos:

- Cola de envíos en la base del sitio para no perder las operaciones si el ERP no responde.
- Tarea programada en el servidor para procesar los envíos pendientes.
- Claves únicas para evitar ventas, facturas o pagos duplicados.
- Clave de acceso entre el servidor del sitio y el ERP.
- Reintentos automáticos y registro de errores definitivos.
- Registros de auditoría para revisar lo enviado y lo recibido.
- Módulos de empleados, turnos, asistencias e inventario.

## 6. Evidencia de la implementación

| Elemento | Evidencia |
|---|---|
| Puesta en marcha | AureusERP instalado y funcionando en AWS Lightsail |
| Catálogo | Servicios de conexión para productos |
| Ventas | Servicios de conexión para órdenes de venta |
| Facturación y pagos | Servicios de conexión para facturas y pagos |
| Empleados | Servicios de conexión para empleados |
| Inventario | Servicios de conexión para inventario |
| Estado del sistema | Revisión de estado del ERP |
| Flujo completo | Orden en Servitotal → orden de venta en el ERP → factura → pago → inventario |
| Seguridad | Credenciales protegidas fuera del repositorio |

## 7. Conclusión

El cambio de Oracle NetSuite a AureusERP permite cumplir el objetivo del proyecto con mayor control técnico y menores costos. AureusERP cubre las operaciones del restaurante, se integra con Servitotal mediante servicios web y deja evidencia verificable del flujo completo de una venta: orden, factura, pago e inventario. La decisión responde a criterios académicos y de negocio, y deja una base escalable para futuras etapas del proyecto.

<div class="doc-footer">Justificación del cambio de ERP · Servitotal · Negocios Electrónicos II · Instituto Tecnológico de Puebla · 2026</div>
