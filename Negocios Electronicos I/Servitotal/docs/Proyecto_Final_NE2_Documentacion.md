<div class="cover">
  <div class="cover-brand">SERVITOTAL</div>
  <h1 class="cover-title">Manual de usuario y documentación del proyecto final</h1>
  <h2 class="cover-subtitle">Plataforma web de gestión de restaurantes + ERP AureusERP</h2>
  <p class="cover-course">Negocios Electrónicos II</p>
  <p class="cover-institution">Instituto Tecnológico de Puebla</p>
  <div class="cover-meta">
    <p><strong>Equipo:</strong> Equipo 4</p>
    <p><strong>Integrantes:</strong> Alejandro Flores (UX/Producto) · Amauri Garcia (Arquitectura/Desarrollo)</p>
    <p><strong>Fecha:</strong> diciembre de 2026</p>
    <p><strong>Sitio web:</strong> https://servitotal.expando.mx</p>
    <p><strong>ERP:</strong> https://losportales-erp.expando.mx</p>
    <p><strong>Repositorio:</strong> https://github.com/amaauuuri/school/tree/main/Negocios%20Electronicos%20I/Servitotal</p>
  </div>
</div>

# Ficha del proyecto

| Elemento | Detalle |
|---|---|
| Nombre del negocio electrónico | Servitotal |
| Giro | Software por suscripción para restaurantes y franquicias |
| Sitio web | https://servitotal.expando.mx |
| ERP | AureusERP (sistema de gestión empresarial) |
| URL del ERP | https://losportales-erp.expando.mx |
| Repositorio GitHub | https://github.com/amaauuuri/school/tree/main/Negocios%20Electronicos%20I/Servitotal |
| Base de datos del sitio | Firebase |
| Base de datos del ERP | MySQL |
| Servidores | Hostinger (sitio web) y AWS Lightsail (ERP) |
| Inicio de sesión | Firebase (correo/contraseña y Google) |
| Cobro de suscripción | Stripe (modo de prueba para la demo) |
| Correos | Resend |
| Conexión con el ERP | Automática: ventas, productos, empleados, asistencias e inventario |
| Moneda | MXN |
| Impuesto | IVA 16 % |
| Materia | Negocios Electrónicos II |
| Institución | Instituto Tecnológico de Puebla |

> **Nota sobre datos sensibles:** Este documento no incluye contraseñas, claves de acceso, llaves privadas ni credenciales reales. Los datos de demostración se configuran directamente en el servidor al momento de la presentación.

# Índice

| Contenido | Contenido |
|---|---|
| 1. Propósito y alcance del manual | 8. Flujo completo de una venta |
| 2. Requisitos, roles y alcance | 9. Cómo se actualizan los datos |
| 3. Planes y suscripción | 10. Seguridad y accesos |
| 4. Cómo está organizado el sistema | 11. Cómo se envían los datos al ERP |
| 5. El ERP AureusERP | 12. Operación y mantenimiento |
| 6. Manual de usuario: Servitotal | 13. Estado final y siguientes pasos |
| 7. Manual de usuario: AureusERP | |

> La **justificación del cambio de ERP** se entrega en el documento independiente **Justificacion_Cambio_ERP.pdf**.

# 1. Propósito y alcance del manual

Este documento explica cómo usar Servitotal y su conexión con AureusERP. La presentación digital que acompaña al proyecto muestra el problema, la propuesta de valor, la arquitectura general y las capturas de pantalla del sistema. Por esa razón, este manual se concentra en los pasos de operación, la configuración, la seguridad y la forma en que los datos viajan entre el sitio web y el ERP.

El manual está dirigido a:

- Dueños y administradores de restaurantes.
- Personal de operación: meseros, cajeros y cocina.
- Responsables de la administración del ERP.

# 2. Requisitos, roles y alcance

## 2.1 Requisitos

- Un navegador actualizado: Chrome, Edge, Firefox o Safari.
- Conexión a internet.
- Una cuenta de administrador con el correo verificado.
- Acceso al panel de AureusERP.
- Para la demostración de pagos: Stripe en modo de prueba y la tarjeta 4242 4242 4242 4242.

## 2.2 Roles

| Rol | Acceso |
|---|---|
| Administrador | Configuración, menú, personal, reportes, integración y operación |
| Personal | Mesas, órdenes, caja y asistencia |
| ERP | Administración empresarial: ventas, facturas, pagos, empleados e inventario |

## 2.3 Alcance del manual

El manual documenta la operación completa: registro, suscripción, configuración del restaurante, menú, personal, asistencias, mesas, caja, reportes, conexión con el ERP, seguridad y mantenimiento. Las capturas visuales de cada pantalla se encuentran en la presentación digital adjunta.

# 3. Planes y suscripción

## 3.1 Planes disponibles

| Plan | Precio mensual | Mesas incluidas | Enfoque |
|---|---:|---:|---|
| Starter | $499 MXN | 8 | Cafeterías y restaurantes pequeños |
| Pro | $899 MXN | 25 | Restaurantes con varios meseros |
| Enterprise | $1,499 MXN | 50 | Operaciones de alto volumen y franquicias |

## 3.2 Flujo de suscripción

1. El administrador verifica su correo.
2. Elige un plan en la página de servicios.
3. Stripe procesa el pago.
4. El sistema verifica con Stripe que el pago se completó y que corresponde al usuario.
5. El plan se activa en la cuenta del restaurante.
6. Se envía un correo de bienvenida.

El paso a paso operativo del pago se explica en la sección 6.3.

# 4. Cómo está organizado el sistema

## 4.1 Partes del sistema

| Parte | Para qué sirve |
|---|---|
| Página web del restaurante | Interfaz para dueños y personal: mesas, menú, caja, personal y reportes |
| Inicio de sesión | Identifica al usuario y separa los permisos de administrador y personal |
| Base de datos del sitio | Guarda el menú, las órdenes, las ventas, el personal y los turnos |
| Servicios internos del sitio | Procesan pagos, activación de planes, mensajes de contacto y envío de datos al ERP |
| Cola de envíos pendientes | Guarda los datos que deben enviarse al ERP y evita que se pierdan |
| Tarea programada | Revisa cada minuto si hay envíos pendientes para el ERP |
| AureusERP | Administra productos, ventas, facturas, pagos, empleados e inventario |
| Stripe | Cobra la suscripción mensual |
| Resend | Envía correos de bienvenida, reportes y mensajes de contacto |

## 4.2 Tecnologías utilizadas

- **Interfaz web:** página moderna que funciona en el navegador.
- **Inicio de sesión y base de datos del sitio:** Firebase.
- **ERP:** AureusERP, con panel administrativo incluido.
- **Base de datos del ERP:** MySQL.
- **Pagos:** Stripe.
- **Correos:** Resend.
- **Servidores:** Hostinger para el sitio web y AWS Lightsail para el ERP.

## 4.3 Cómo viajan los datos

1. El usuario realiza una operación en el sitio: una venta, un producto, un empleado o una asistencia.
2. El sitio guarda la operación en su base de datos.
3. Al mismo tiempo, se registra un envío pendiente para el ERP.
4. El sitio intenta enviarlo de inmediato.
5. Si el ERP no responde, la tarea programada revisa los pendientes cada minuto y los reintenta con esperas cada vez mayores.
6. Si el error es definitivo, el envío queda marcado como error y puede reintentarse manualmente desde el panel de integración.
7. Cada envío tiene una clave única para que el ERP no duplique ventas, facturas o pagos.

# 5. El ERP AureusERP

AureusERP es un sistema de gestión empresarial de código abierto. Para este proyecto se utilizan los siguientes módulos:

| Módulo | Uso en el proyecto | Dónde se revisa en el ERP |
|---|---|---|
| Productos | Catálogo de platillos, código del producto, precio, categoría y estado | Productos |
| Ventas | Órdenes de venta con productos, mesero y totales | Órdenes de venta |
| Facturas | Factura generada a partir de la orden | Facturas |
| Pagos | Registro y conciliación del pago | Pagos y detalle de la factura |
| Empleados | Meseros, cocineros, cajeros y administradores | Empleados |
| Asistencias y turnos | Entradas, salidas y horas trabajadas | Turnos y asistencias |
| Inventario | Existencias por producto y sucursal | Inventario |
| Contabilidad | Impuestos, cuentas de caja/banco y términos de pago | Impuestos y cuentas |
| Contactos | Cliente general del restaurante y empresa | Contactos |

## 5.1 Productos

Servitotal envía al ERP:

- El nombre y la descripción del platillo.
- El código del producto .
- El precio y la categoría.
- La disponibilidad.
- La unidad de medida y la empresa.

El ERP crea el producto si no existe o actualiza sus datos si ya existe. Así queda listo para venderse y, si aplica, para descontar inventario.

## 5.2 Ventas

Cada venta cerrada en Servitotal genera una orden de venta en el ERP con:

- El cliente o empresa de la sucursal.
- La fecha de la venta.
- Los productos, cantidades y precios.
- El mesero en la nota de la orden.
- El IVA del 16 %.
- La propina como una línea separada.

## 5.3 Facturas

El ERP crea la factura a partir de la orden y la contabiliza. Si la configuración contable impide crear la factura, la venta queda registrada y el panel de integración muestra el aviso correspondiente.

## 5.4 Pagos

Cuando la venta ya fue cobrada en el punto de venta, el ERP registra el pago automáticamente:

- Efectivo: se registra en la cuenta de caja.
- Tarjeta o transferencia: se registra en la cuenta de banco.

La factura queda como pagada y sin saldo pendiente.

## 5.5 Empleados

Servitotal sincroniza con el ERP:

- Nombre, correo y teléfono.
- Puesto: mesero, cocinero, cajero, administrador u otro.
- Sucursal.
- Estado activo o inactivo.

## 5.6 Asistencias y turnos

Cuando el empleado registra su entrada o salida en Servitotal:

- Se crea o actualiza el turno del día.
- Se calculan las horas trabajadas.
- El turno y la asistencia se envían al ERP.

## 5.7 Inventario

El ERP guarda las existencias por producto y sucursal. Servitotal puede consultar esas existencias y, si el bloqueo por inventario está activado, marcar un platillo como agotado. Las ventas descuentan existencias de los productos que se controlan en inventario.

## 5.8 Revisión del estado del ERP

El ERP tiene una pantalla de revisión que muestra:

- Si la base de datos responde.
- Qué tablas necesarias existen.
- Si están configurados la empresa, las categorías, las unidades, los términos de pago, las cuentas y los impuestos.
- Cuántos productos, empleados, ventas y facturas hay.
- Las últimas ventas registradas.
- Avisos de configuración faltante.

# 6. Manual de usuario: Servitotal

## 6.1 Registro y verificación de correo

1. Entrar a https://servitotal.expando.mx/registro.
2. Capturar nombre, nombre del restaurante, correo, teléfono y contraseña.
3. Crear la cuenta.
4. Revisar el correo de verificación enviado por Firebase.
5. Verificar el correo.
6. Iniciar sesión.

> **Nota:** El administrador debe verificar su correo antes de contratar el plan. El personal creado por el administrador puede iniciar sesión con el correo y la contraseña asignados.

## 6.2 Inicio de sesión

1. Entrar a la página de inicio de sesión.
2. Capturar correo electrónico y contraseña, o usar el botón de Google.
3. El sistema redirige según el rol:
    - Administrador: panel administrativo.
    - Personal: mapa de mesas.

> **Importante:** El inicio de sesión por teléfono se retiró. Usar correo electrónico.

## 6.3 Planes y pago con Stripe

1. Ir a la página de servicios.
2. Elegir Starter, Pro o Enterprise.
3. Si no hay sesión, el sistema lleva al registro.
4. Stripe abre la pasarela de pago.
5. Usar la tarjeta de prueba:
   - Número: 4242 4242 4242 4242.
   - Fecha: cualquier fecha futura.
   - CVC: cualquier valor de 3 dígitos.
6. Al completar el pago, Stripe regresa a la página de confirmación.
7. El sistema verifica con Stripe que el pago se completó y que corresponde al usuario.
8. El plan se activa y se envía el correo de bienvenida.

> **Seguridad:** La página de confirmación no confía en el plan que aparece en la dirección. La activación se valida directamente con Stripe.

## 6.4 Configuración del restaurante

En **Panel admin > Configuración** se puede cambiar:

- Nombre del restaurante.
- Dirección.
- Teléfono.
- Correo de contacto.
- Número de mesas permitido por el plan.
- IVA fijo del 16 %.
- Código QR del menú digital.
- Estado de la conexión con AureusERP.

## 6.5 Gestión de menú

En **Panel admin > Menú**:

1. Agregar un platillo con nombre, descripción, precio, categoría, código del producto  y disponibilidad.
2. Guardar. El platillo se guarda en la base del sitio y se envía al ERP.
3. Editar un platillo.
4. Activar o desactivar su disponibilidad.
5. Eliminar un platillo.
6. Importar un archivo con varios platillos.
7. Usar **Enviar menú al ERP** para sincronizar todo el catálogo.

El estado de la sincronización se muestra en la parte superior del menú y en la tarjeta de integración.

## 6.6 Menú digital público con QR

1. En Configuración, localizar el código QR.
2. Escanearlo con un teléfono.
3. Se abre el menú digital sin necesidad de iniciar sesión.
4. La carta muestra nombre, descripción, precio y categorías.
5. Cualquier cambio de menú hecho por el administrador se refleja en la carta pública.

## 6.7 Personal

En **Panel admin > Configuración > Personal del Restaurante**:

1. Pulsar **Agregar miembro**.
2. Capturar nombre, correo, puesto y contraseña.
3. El sistema crea la cuenta y la asocia al restaurante.
4. El empleado se envía automáticamente al ERP.
5. Usar **Sincronizar al ERP** para reenviar todo el personal.
6. Revocar acceso a un empleado: se marca como inactivo, se bloquea su acceso y se envía la desactivación al ERP.

Puestos disponibles: mesero, cocinero, cajero, administrador u otro.

## 6.8 Asistencia y turnos

En **Operación > Asistencia**:

1. El empleado inicia sesión.
2. Pulsa **Registrar entrada**.
3. El sistema crea el turno del día.
4. Al terminar, pulsa **Registrar salida**.
5. Se calculan las horas trabajadas y se envían al ERP.

## 6.9 Mesas y comandas

1. Ir a **Operación > Mesas**.
2. El mapa muestra cada mesa con estado: disponible, ocupada o por pagar.
3. Seleccionar una mesa.
4. Pulsar **Tomar Orden**.
5. Agregar platillos desde el menú.
6. Ajustar cantidades.
7. Pulsar **Enviar a caja**.

La mesa cambia a **Por pagar** y la comanda queda disponible en Caja.

## 6.10 Caja y cobro

1. Ir a **Operación > Caja**.
2. Seleccionar la mesa con cuenta pendiente.
3. Revisar subtotal, IVA del 16 % y propina.
4. Elegir porcentaje de propina: 0 %, 10 %, 15 % o 20 %.
5. Elegir método de pago: efectivo, tarjeta o transferencia.
6. Pulsar **Cerrar mesa y cobrar**.

Resultado:

- La orden se marca como pagada.
- Se guarda la venta en el historial.
- Se registra el envío de la venta al ERP.
- El ERP crea la orden de venta, la factura y el pago, y deja la factura como pagada.
- El inventario se descuenta si el producto se controla en inventario.

## 6.11 Reportes y correo mensual

En **Panel admin > Reportes** se muestra:

- Ventas del día.
- Número de comandas.
- Ticket promedio.
- Platillos más vendidos.
- Ventas por hora.

En **Configuración** se puede enviar el **Reporte Financiero Mensual** al correo del administrador. El reporte incluye ventas, comandas, propinas y platillos más vendidos.

## 6.12 Integración con AureusERP

En **Configuración > Integración AureusERP** se muestra:

- Estado de la conexión: Conectado, ERP sin respuesta o Sin configurar.
- Envíos pendientes, reintentos, errores y completados.
- Últimos envíos con su estado y error.
- Revisión del ERP: base de datos, ventas, facturas, productos, empleados y última venta.
- Botones **Probar conexión**, **Procesar cola ahora** y **Reintentar fallidos**.

## 6.13 Contacto y mensajes

En la página pública de contacto:

1. Capturar nombre, correo, teléfono, restaurante y mensaje.
2. Pulsar **Enviar mensaje**.
3. El sistema valida los datos, limita los intentos y envía el mensaje por correo a Servitotal.
4. El usuario recibe confirmación en pantalla.

## 6.14 Cierre de sesión

Desde el menú de usuario, pulsar **Cerrar sesión**. La sesión se cierra y el usuario vuelve a la página pública.

# 7. Manual de usuario: AureusERP

## 7.1 Acceso al ERP

1. Abrir https://losportales-erp.expando.mx.
2. Iniciar sesión con el usuario administrador del ERP.
3. Verificar que estén disponibles los módulos de Productos, Ventas, Facturas, Pagos, Empleados e Inventario.

## 7.2 Productos

1. Ir al módulo de Productos.
2. Buscar el platillo por nombre, código o código de barras.
3. Verificar precio, categoría, unidad de medida y estado.
4. Confirmar que los productos enviados desde Servitotal aparecen en el catálogo.

## 7.3 Ventas

1. Ir a Ventas > Órdenes de venta.
2. Abrir la venta más reciente.
3. Verificar cliente, fecha, productos, mesero en la nota y totales.
4. Confirmar que el IVA es del 16 %.
5. Confirmar que la propina aparece como una línea separada si aplica.

## 7.4 Facturas

1. Ir a Facturas.
2. Abrir la factura vinculada a la venta.
3. Verificar que esté contabilizada.
4. Verificar que el estado de pago sea **Pagada**.
5. Verificar que el saldo pendiente sea 0.

## 7.5 Pagos

1. Ir al módulo de Pagos o al detalle de la factura.
2. Verificar el pago registrado.
3. Confirmar la cuenta utilizada:
   - Caja para efectivo.
   - Banco para tarjeta o transferencia.

## 7.6 Empleados

1. Ir al módulo de Empleados.
2. Buscar al empleado por nombre o código.
3. Verificar puesto, correo, teléfono, sucursal y estado.
4. Confirmar que los empleados creados en Servitotal aparecen en el ERP.

## 7.7 Asistencias y turnos

1. Revisar el módulo de turnos y asistencias o el registro correspondiente.
2. Confirmar entrada, salida, horas y sucursal.
3. Verificar que el envío de asistencia esté completado en Servitotal.

## 7.8 Inventario

1. Ir al módulo de Inventario.
2. Buscar el producto.
3. Verificar la cantidad disponible por ubicación o sucursal.
4. Realizar una venta en Servitotal y confirmar el descuento si el producto se controla en inventario.

## 7.9 Verificación de datos desde Servitotal

| Dato | Dónde se captura en Servitotal | Dónde se verifica en el ERP |
|---|---|---|
| Platillo | Menú | Productos |
| Venta | Caja al cerrar mesa | Órdenes de venta |
| Factura | Caja al cerrar mesa | Facturas |
| Pago | Caja al cerrar mesa | Pagos / Factura pagada |
| Empleado | Configuración > Personal | Empleados |
| Turno | Asistencia | Turnos |
| Asistencia | Asistencia | Asistencias |
| Inventario | Venta con producto inventariable | Inventario |

# 8. Flujo completo de una venta

## 8.1 Datos de ejemplo

| Concepto | Valor |
|---|---|
| Restaurante | Los Portales (Sucursal Cholula) |
| Mesa | 3 |
| Mesero | Amauri Garcia |
| Platillo 1 | 2 × Tacos al pastor a $100.00 |
| Platillo 2 | 1 × Agua de horchata a $35.00 |
| Subtotal | $235.00 |
| IVA 16 % | $37.60 |
| Propina 10 % | $23.50 |
| Total | $296.10 |
| Método de pago | Tarjeta |

## 8.2 Pasos

| Paso | Acción | Resultado esperado |
|---:|---|---|
| 1 | Iniciar sesión como administrador | Entra al panel |
| 2 | Verificar suscripción activa | Acceso al panel |
| 3 | Crear o verificar platillos | Menú actualizado |
| 4 | Verificar producto en el ERP | Producto visible |
| 5 | Crear empleado mesero | Empleado en el ERP |
| 6 | Registrar entrada del mesero | Turno abierto |
| 7 | Abrir mesa 3 | Mesa ocupada |
| 8 | Agregar 2 tacos y 1 horchata | Carrito con total |
| 9 | Enviar a caja | Mesa por pagar |
| 10 | Cobrar con tarjeta y propina del 10 % | Venta cerrada |
| 11 | Revisar la cola de envíos | Envío completado |
| 12 | Revisar la orden de venta en el ERP | Venta con total $296.10 |
| 13 | Revisar la factura | Pagada, sin saldo |
| 14 | Revisar el pago | Pago en banco |
| 15 | Revisar el inventario | Existencias descontadas, si aplica |
| 16 | Registrar salida del mesero | Horas calculadas |

# 9. Cómo se actualizan los datos

La tarea solicita demostrar que funciona la actualización de datos realizada desde el ERP o desde la base de datos que utiliza el sitio web. El proyecto permite demostrarlo en ambos sentidos.

## 9.1 Cambios en el sitio que se ven al instante

El sitio se actualiza en tiempo real: cuando cambia un dato, la pantalla se actualiza sin recargar.

| Acción | Dónde se modifica | Resultado visible |
|---|---|---|
| Cambiar la disponibilidad de un platillo | Menú del restaurante | El platillo aparece o desaparece del menú público y del punto de venta |
| Crear una orden | Órdenes del sitio | La mesa cambia a ocupada y la comanda aparece en Caja |
| Cambiar el estado a “por pagar” | Órdenes del sitio | La mesa cambia a Por pagar |
| Cerrar la venta | Órdenes e historial de ventas | La mesa vuelve a disponible y la venta aparece en reportes |
| Crear un empleado | Personal | El empleado aparece en la lista del personal |
| Registrar un turno | Turnos del personal | La asistencia muestra entrada, salida y horas |

**Prueba recomendada para la presentación:**

1. Abrir el menú público en un teléfono.
2. Desde el panel de administración, desactivar un platillo.
3. El platillo desaparece del menú público sin recargar.
4. Volver a activarlo y aparece de nuevo.

## 9.2 Cambios en el ERP que se reflejan en el sitio

El ERP puede consultarse para conocer las existencias reales de cada producto. El sitio puede mostrar esa disponibilidad y marcar productos agotados.

Para demostrarlo:

1. En el ERP, ajustar la existencia de un producto que se controle en inventario.
2. Consultar la disponibilidad desde el sitio.
3. Observar el cambio en la cantidad disponible.
4. Si el bloqueo por inventario está activado en la configuración, el punto de venta marca el platillo como agotado cuando la existencia llega a cero.

> **Nota:** El bloqueo por inventario está desactivado por defecto para evitar falsos agotados. Se activa en la configuración del servidor y requiere existencias iniciales en el ERP.

## 9.3 Datos que el sitio envía al ERP

| Acción en Servitotal | Acción enviada al ERP | Resultado en el ERP |
|---|---|---|
| Guardar un platillo | Alta o actualización de producto | Producto creado o actualizado |
| Eliminar un platillo | Baja de producto | Producto eliminado o archivado |
| Crear un empleado | Alta o actualización de empleado | Empleado creado o actualizado |
| Registrar entrada o salida | Asistencia y turno | Turno y asistencia registrados |
| Cerrar una mesa | Venta completa | Orden de venta, factura, pago e inventario |
| Consumo manual | Descuento de inventario | Existencias descontadas |

# 10. Seguridad y accesos

## 10.1 Inicio de sesión y roles

- El inicio de sesión se realiza con Firebase.
- El administrador debe verificar su correo.
- El personal es creado por el administrador y puede iniciar sesión con la contraseña asignada.
- El personal no puede acceder a las pantallas de administración.
- Cuando se revoca el acceso a un empleado, se marca como inactivo y se bloquea en la base de datos, en los servicios y en la pantalla.

## 10.2 Reglas de acceso a los datos

Las reglas de la base de datos:

- Permiten la lectura pública únicamente del menú.
- Limitan la edición del restaurante y del menú al dueño.
- Impiden que un usuario cambie su propio rol, restaurante o estado.
- Permiten al dueño administrar a su personal.
- Bloquean a los usuarios inactivos.
- Limitan los envíos al ERP según el rol.

## 10.3 Protección de la conexión con el ERP

- El ERP solo acepta solicitudes del servidor del sitio mediante una clave de acceso.
- La clave se guarda en el servidor, nunca en el navegador.
- Cada envío tiene una clave única para evitar duplicados.
- Los servicios internos del sitio verifican la sesión del usuario.
- La tarea programada que procesa los envíos requiere una clave secreta.
- Los servicios de integración validan que el usuario pertenezca al restaurante y esté activo.

## 10.4 Pagos

- El pago exige una sesión iniciada.
- El usuario se toma de la sesión verificada, no de los datos que envía el navegador.
- La activación consulta la sesión real en Stripe.
- Se valida que la sesión pertenezca al usuario y que el pago esté confirmado.
- La página de confirmación no confía en el plan que aparece en la dirección.

## 10.5 Correo y contacto

- Los servicios de correo verifican la sesión del usuario.
- El formulario de contacto tiene validación, un campo trampa contra spam y un límite de intentos.
- Los correos se envían a la dirección configurada, no a direcciones arbitrarias.

## 10.6 Credenciales

- Las credenciales se guardan en el archivo de configuración del servidor.
- No se suben al repositorio.
- Las llaves de acceso están excluidas del repositorio.
- No se exponen claves de Stripe, Resend, Firebase ni del ERP en el navegador.

# 11. Cómo se envían los datos al ERP

## 11.1 Pasos del envío

1. La operación se guarda en la base de datos del sitio.
2. En la misma operación se guarda un aviso de envío pendiente.
3. El sitio intenta enviarlo al ERP de inmediato.
4. Una tarea programada revisa cada minuto los envíos pendientes.
5. Si el ERP no responde, el envío se reintenta con esperas cada vez mayores.
6. Si se agotan los intentos, el envío queda como error definitivo y puede reintentarse manualmente.

## 11.2 Estados de un envío

| Estado | Significado |
|---|---|
| Pendiente | Envío nuevo listo para procesarse |
| En proceso | El envío está siendo atendido |
| Reintento | Falló temporalmente y se volverá a intentar |
| Completado | El ERP recibió y procesó el envío |
| Error definitivo | Se agotaron los intentos o el error no se puede reintentar |

## 11.3 Acciones que se envían al ERP

| Acción | Origen | Destino |
|---|---|---|
| Alta o actualización de producto | Menú | Productos del ERP |
| Baja de producto | Menú | Productos del ERP |
| Alta o actualización de empleado | Personal | Empleados del ERP |
| Asistencia | Asistencia | Asistencias |
| Turno | Asistencia | Turnos |
| Venta completada | Caja | Ventas, facturas, pagos e inventario |
| Consumo de inventario | Ajuste manual | Inventario |

## 11.4 Cómo se evitan duplicados

- Cada envío tiene una clave única.
- El ERP recibe esa clave y evita duplicar ventas, facturas o pagos.
- La venta usa el identificador de la orden del sitio como referencia estable.

## 11.5 Revisión del estado

- La tarjeta de integración muestra contadores y los últimos errores.
- El ERP tiene una pantalla de revisión con el estado de la base de datos, las tablas, la configuración y los conteos.
- El equipo técnico puede revisar los registros del sitio, del ERP y de la cola de envíos.

# 12. Operación y mantenimiento

## 12.1 Configuración del servidor

El equipo técnico configura en el servidor:

- La dirección y la clave de acceso del ERP.
- La sucursal por defecto.
- Las credenciales de Firebase para procesar la cola y activar suscripciones.
- La clave de Stripe para los pagos.
- La clave de Resend para los correos.
- El correo de contacto.
- El bloqueo por inventario, si se desea activar.

## 12.2 Registros de actividad

El equipo técnico puede revisar:

- Los registros del sitio web.
- Los registros del ERP.
- Los registros de la cola de envíos.
- El diagnóstico de la integración desde el panel de administración.

## 12.3 Respaldos

- La base del sitio se respalda desde Firebase.
- La base del ERP se respalda con una copia de seguridad programada.
- Las credenciales y llaves se guardan en un lugar seguro fuera del repositorio.

## 12.4 Actualizaciones

1. Hacer un respaldo.
2. Actualizar el sitio y el ERP con la nueva versión.
3. Instalar dependencias y compilar el sitio.
4. Aplicar los cambios de base de datos del ERP.
5. Reiniciar los procesos.
6. Verificar la revisión de estado del ERP y la tarjeta de integración.

# 13. Estado final y siguientes pasos

La versión final de Servitotal cubre el ciclo completo del restaurante: registro, suscripción, configuración, menú, personal, asistencias, mesas, órdenes, caja, reportes y conexión con AureusERP. La integración no solo envía la venta: también crea la factura, registra el pago, actualiza el inventario y devuelve el estado a la plataforma mediante la cola de envíos.

Siguientes pasos sugeridos:

- Facturación fiscal electrónica (CFDI) ante el SAT.
- Aplicación móvil para meseros.
- Programa de lealtad para clientes.
- Reportería avanzada por sucursal y comparativos entre periodos.

<div class="doc-footer">Servitotal · Negocios Electrónicos II · Instituto Tecnológico de Puebla · 2026</div>
