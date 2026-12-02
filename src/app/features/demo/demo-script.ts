import { DemoLogin, DemoStep } from './demo-script.model';

const TIENDA: DemoLogin = { profile: 'Tienda', user: 'admin@donjose.pe', password: 'TiendaDonJose2026!' };
const MARIA: DemoLogin = { profile: 'Cliente', user: 'maria.mendoza', password: 'ClienteMaria2026!' };
const ADMIN: DemoLogin = { profile: 'Admin.', user: 'admin@credi.pe', password: 'AdminCredi2026!' };

/** Live cut-off of CLI-005 (Luis), generated during the demo. Figures come from the backend engine. */
const LUIS = {
  capital: '127.10',
  interes: '1.04',
  total: '128.14',
};

/**
 * Presenter script for the live demo. Index in this array is the step number used for automatic
 * restore points (`paso-<index>`). Figures match the expo data with system date 03/12/2026.
 */
export const DEMO_SCRIPT: readonly DemoStep[] = [
  {
    id: 'preparacion',
    section: 'Antes de empezar',
    title: 'Dejar todo listo (no se comparte)',
    window: 'preparacion',
    say: 'Preparo la consola y las ventanas antes de compartir. Verifico la fecha y los datos de la demo porque de ellos dependen los cortes, los vencimientos y los intereses.',
    actions: [
      {
        id: 'clave',
        do: 'En esta consola pulsa "Clave demo" y pega la clave (solo la primera vez en esta computadora).',
        say: 'Habilito los controles de la demo desde aquí. Así puedo preparar el caso de crédito antes de mostrar la pantalla de la bodega.',
        show: [],
      },
      {
        id: 'servidor',
        do: 'Espera "Servidor listo" (si no aparece, pulsa "Despertar servidor"; Render tarda hasta 1 minuto).',
        say: 'Espero a que responda el servidor y reviso la fecha de Lima. Esa fecha determina cuáles son las deudas que ya se pueden cobrar.',
        show: ['Fecha del sistema 03/12/2026 con la hora real'],
      },
      {
        id: 'reiniciar',
        do: 'Pulsa "Reiniciar demo" y confirma: partes de los datos de la expo.',
        say: 'Restauro los datos de la exposición. Así parto de los saldos y las compras previstos para explicar cómo cambia el crédito después de cada operación.',
        show: [],
      },
      {
        id: 'ventanas',
        do: 'Ventana 1 (la que compartes): pestaña 1 "Tienda" y pestaña 2 "María", ambas en /login. '
          + 'Ventana 2: esta consola, en la segunda pantalla.',
        say: 'Dejo "Recordar sesión" desmarcado para que cada pestaña conserve su propia sesión. Así puedo comparar el cobro que registra la tienda con el saldo que consulta María.',
        show: [],
      },
      {
        id: 'compartir',
        do: 'Comparte solo la Ventana 1, deja activa la pestaña "Tienda" y pon el zoom al 110 %.',
        say: 'Dejo visible la pestaña de la tienda. Ajusto el zoom para que se lean los importes y las fechas de vencimiento desde el público.',
        show: [],
      },
    ],
    show: ['Servidor listo · 03/12/2026 · hora real'],
    minutes: 3,
  },
  {
    id: 'login-tienda',
    section: 'Inicio',
    title: 'Entrar como la bodega',
    window: 'tienda',
    route: '/login',
    login: TIENDA,
    say: 'Buenas tardes. Voy a mostrar cómo la bodega vende al crédito y cómo el sistema calcula intereses, cortes y pagos. '
      + 'Para seguir las fechas del caso, tomaremos el 3 de diciembre como el día de hoy.',
    actions: [
      {
        id: 'perfiles',
        do: 'Pestaña "Tienda": se abre el login.',
        say: 'En el acceso aparecen los perfiles de tienda, cliente y administrador. Cada perfil tiene su función en el crédito, desde registrar la venta hasta consultar el saldo o publicar los topes.',
        show: ['Perfiles: Tienda · Cliente · Admin.'],
      },
      {
        id: 'credenciales',
        do: 'Se cargan las credenciales de la bodega.',
        fields: [
          { label: 'Perfil', value: 'Tienda' },
          { label: 'Usuario o correo', value: TIENDA.user },
          { label: 'Contraseña', value: TIENDA.password },
        ],
        press: 'Iniciar sesión',
        say: 'Se cargan los datos de acceso de Bodega Don José. Al iniciar sesión entro al perfil que gestiona las líneas de crédito y registra los cobros.',
        show: [],
      },
    ],
    show: ['Un login, tres perfiles: Tienda · Cliente · Admin.'],
    ifAsked: [
      {
        q: '¿Qué fecha usa el sistema?',
        a: 'La fecha y hora reales de Lima. Todos los cálculos se hacen al día de hoy, 03/12/2026.',
      },
    ],
    minutes: 1,
  },
  {
    id: 'clientes-exigible-hoy',
    section: 'Tienda · Clientes',
    title: 'Cuánto cobrar hoy a cada cliente',
    window: 'tienda',
    route: '/store/clients',
    say: 'Lo primero que la bodega necesita saber es a quién cobrarle hoy. Cada tarjeta separa lo exigible '
      + 'hoy de lo que vence más adelante.',
    actions: [
      {
        id: 'tarjetas',
        do: 'Se abre "Clientes".',
        say: 'La tarjeta de María muestra S/ 143.19 exigibles y «Pago día 28». Su lista venció el 28 de noviembre, hace 5 días. '
          + 'Jorge supera los 30 días de atraso, por eso está bloqueado. Carlos y Elena están al día.',
        show: [
          'María (CLI-001): Exigible hoy S/ 143.19 · "Con atraso · 5 d"',
          'Jorge (CLI-003): S/ 313.74 · Bloqueado',
          'Carlos y Elena: S/ 0.00 · "Al día"',
        ],
      },
      {
        id: 'con-atraso',
        do: 'Se aplica el filtro "Con atraso".',
        say: 'Este filtro deja a la vista las cuentas que ya tienen atraso. La bodega puede empezar por quienes ya tienen un pago pendiente de vencimientos anteriores.',
        show: ['María: Exigible hoy S/ 143.19 · con atraso 5 días'],
      },
      {
        id: 'bloqueados',
        do: 'Se aplica el filtro "Bloqueados".',
        say: 'Ahora se muestran los clientes bloqueados. El saldo de Jorge sigue pendiente de cobro y su estado le impide hacer otra compra a crédito.',
        show: ['Jorge: S/ 313.74 · bloqueado'],
      },
      {
        id: 'todos',
        do: 'Se vuelve al filtro "Todos".',
        say: 'Volvemos a la cartera completa. Así se pueden comparar los casos vencidos con los clientes que están al día.',
        show: [],
      },
    ],
    show: [
      'María: Exigible hoy S/ 143.19 · con atraso 5 días',
      'Jorge: S/ 313.74 · bloqueado',
      'Carlos, Elena y Luis: S/ 0.00',
    ],
    ifAsked: [
      {
        q: '¿Qué significa "exigible hoy"?',
        a: 'Es lo que el cliente ya está obligado a pagar a la fecha: las listas cuya fecha de pago ya llegó, '
          + 'con sus intereses calculados hasta hoy. No incluye cuotas ni compras que vencen después.',
      },
      {
        q: '¿Por qué María tiene 143.19 si debe más?',
        a: 'Su deuda total es 425.17, pero hoy solo le es exigible la lista que venció el 28/11 (143.19). '
          + 'Lo siguiente vence el 28/12: S/ 128.61; el resto son cuotas posteriores.',
      },
      {
        q: '¿Cuándo se bloquea un cliente?',
        a: 'Automáticamente cuando tiene más de 30 días de atraso, o si la tienda lo bloquea a mano. '
          + 'Jorge venció el 28/09: hoy lleva 66 días.',
      },
    ],
    covers: ['Verificación f', 'Prueba 8'],
    minutes: 1.5,
  },
  {
    id: 'nuevo-cliente-topes-bcrp',
    section: 'Tienda · Nuevo cliente',
    title: 'Topes BCRP y tasa nominal',
    window: 'tienda',
    route: '/store/clients/new',
    say: 'Al dar de alta un cliente se pactan la línea, el día de corte, el día de pago y las tasas. '
      + 'Voy a mostrar cómo el formulario valida la identidad y compara las tasas con los topes del BCRP.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Nuevo cliente".',
        say: 'Este formulario reúne los datos del cliente y las condiciones del crédito. Aquí queda definida la base con la que se evaluarán sus compras y sus pagos.',
        show: [],
      },
      {
        id: 'dni',
        do: 'Se escribe un DNI incompleto.',
        fields: [{ label: 'DNI / CE', value: '1234' }],
        say: 'Ingresamos un DNI incompleto y el formulario pide exactamente 8 dígitos. La validación ayuda a que la línea y las compras queden asociadas al cliente correcto.',
        show: ['"el DNI debe tener exactamente 8 dígitos numéricos"'],
      },
      {
        id: 'tope-compensatorio',
        do: 'Se carga una tasa compensatoria efectiva anual de 500 %.',
        fields: [
          { label: 'Tasa compensatoria', value: 'Efectiva · Anual · 500' },
        ],
        say: 'La compensatoria es el interés por usar el crédito. Al ingresar 500 % anual, aparece el aviso de que la tasa supera el tope vigente del BCRP.',
        show: ['"Supera el tope BCRP vigente (114.68 %)"'],
      },
      {
        id: 'tope-moratorio',
        do: 'Se carga una tasa moratoria por encima del tope.',
        fields: [{ label: 'Tasa moratoria', value: 'Efectiva · Anual · 36' }],
        say: 'La moratoria se aplica cuando ya venció el pago. Tiene su propio tope, de 17.20 %, y el formulario advierte que la tasa ingresada lo supera.',
        show: ['"Mora (36.00 %) supera tope BCRP (17.20 %)"'],
      },
      {
        id: 'tasa-nominal',
        do: 'La compensatoria pasa a nominal con capitalización diaria.',
        fields: [
          { label: 'Tasa compensatoria', value: 'Nominal · Anual · 36' },
          { label: 'Capitalización', value: 'Diaria' },
        ],
        say: 'La tasa nominal anual se convierte a su equivalente efectiva usando la capitalización diaria. Con esa TEA el sistema puede comparar la tasa con el tope y derivar la tasa para las cuotas.',
        show: ['TNA 36 % cap. diaria → TEA equivalente 43.3071610 %'],
      },
      {
        id: 'ayuda',
        do: 'Abre un "?" de ayuda de las tasas.',
        say: 'La ayuda explica qué significa el dato que se está pactando. Sirve para distinguir el costo del crédito de la penalidad por pagar tarde antes de guardar.',
        show: [],
      },
      {
        id: 'salir',
        do: 'Se vuelve a "Clientes" sin guardar.',
        say: 'Volvemos a la lista de clientes. Los datos que acabamos de probar eran de validación, así que la cartera queda tal como estaba.',
        show: [],
      },
    ],
    show: ['Topes: compensatoria 114.68 % · moratoria 17.20 %', 'TNA 36 % cap. diaria → TEA 43.3071610 %'],
    ifAsked: [
      {
        q: '¿De dónde salen los topes?',
        a: 'Del BCRP, que fija la tasa máxima para créditos de consumo por semestre. El administrador los '
          + 'publica: hoy rigen 114.68 % compensatoria y 17.20 % moratoria, del 01/11/2026 al 30/04/2027.',
      },
      {
        q: '¿Por qué 17.20 % y no 17.202 %?',
        a: 'El tope moratorio es el 15 % del compensatorio. Lo truncamos a dos decimales para no excederlo nunca.',
      },
      {
        q: '¿Cómo se pasa de nominal a efectiva?',
        a: 'TEA = (1 + TNA/m)^m − 1, con m periodos de capitalización en el año comercial de 360 días. '
          + 'Con capitalización diaria: (1 + 0.36/360)^360 − 1 = 43.3071610 %.',
      },
    ],
    covers: ['Prueba 1', 'Prueba 3'],
    minutes: 2,
  },
  {
    id: 'elena-tasa-nominal',
    section: 'Tienda · Clientes',
    title: 'Elena: tasa nominal con capitalización diaria',
    window: 'tienda',
    route: '/store/clients',
    say: 'Elena pactó una tasa nominal anual del 24 % con capitalización diaria. Veamos cómo se expresa ese acuerdo en la tasa anual y en la tasa mensual que se usa para sus cuotas.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Editar condiciones" de Elena (CLI-004).',
        say: 'Abrimos la ficha de Elena desde la lista de clientes. Aquí se pueden consultar las condiciones que respaldan sus compras a crédito.',
        show: [],
      },
      {
        id: 'tasas',
        do: 'Se baja a "Tasas pactadas".',
        say: 'En el bloque de tasas se ve la TEA equivalente de la tasa nominal. La TEM expresa ese mismo costo en un periodo mensual y es la que se usa para calcular sus cuotas.',
        show: ['TNA 24 % cap. diaria → TEA equivalente 27.1147500 %', 'TEM equivalente (360/30) 2.0194542 %'],
      },
      {
        id: 'salir',
        do: 'Se vuelve a "Clientes" sin guardar.',
        say: 'Regresamos a Clientes después de consultar las tasas. En la venta veremos cómo se aplican esas condiciones de Elena a una compra concreta.',
        show: [],
      },
    ],
    show: ['TEA equivalente 27.1147500 %', 'TEM equivalente 2.0194542 %'],
    ifAsked: [
      { q: '¿Por qué la tarjeta dice 27.11 %?', a: 'Es la misma TEA redondeada a dos decimales para mostrarla.' },
      {
        q: '¿Cómo sale la TEM?',
        a: 'TEM = (1 + TEA)^(30/360) − 1 = 2.0194542 %, con mes comercial de 30 días.',
      },
    ],
    covers: ['Prueba 3'],
    minutes: 1,
  },
  {
    id: 'catalogo-doble-precio',
    section: 'Tienda · Catálogo',
    title: 'Precio al contado y precio a crédito',
    window: 'tienda',
    route: '/store/catalog',
    say: 'Cada producto tiene un precio al contado y otro a crédito. Antes de armar la venta, veamos qué importe del catálogo se toma como base para financiar.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Catálogo".',
        say: 'Aquí está el catálogo de la bodega. La ficha de cada producto permite comparar los precios antes de decidir cuánto se financiará.',
        show: [],
      },
      {
        id: 'ele-003',
        do: 'Se busca ELE-003.',
        fields: [{ label: 'Buscar', value: 'ELE-003' }],
        say: 'La ficha del frigobar muestra 510.00 al contado y 540.00 a crédito. En una venta financiada, los 540.00 son el importe que se compara con el disponible del cliente.',
        show: ['ELE-003 Frigobar 93 L: Contado 510.00 · Crédito 540.00'],
      },
      {
        id: 'can-001',
        do: 'Se busca CAN-001.',
        fields: [{ label: 'Buscar', value: 'CAN-001' }],
        say: 'Ahora buscamos la canasta CAN-001, cuyo precio a crédito es 180.00. Ese será el capital de partida cuando armemos la compra en cuotas de Elena.',
        show: ['CAN-001: Crédito 180.00'],
      },
    ],
    show: ['ELE-003: 510.00 / 540.00', 'CAN-001: 180.00'],
    ifAsked: [
      {
        q: '¿Hay productos caros?',
        a: 'Sí, de S/ 150 a más de S/ 500: CAN-001 180, ELE-001 240, ELE-002 420 y ELE-003 540.',
      },
    ],
    covers: ['Prueba 2'],
    minutes: 1,
  },
  {
    id: 'pos-bloqueos',
    section: 'Tienda · Vender',
    title: 'La línea se controla en vivo',
    window: 'tienda',
    route: '/store/pos',
    say: 'Ya vimos cuál es el precio a crédito en el catálogo. Ahora veamos cómo el punto de venta compara ese importe con la línea disponible mientras armamos el carrito.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Vender".',
        say: 'Este es el punto de venta de la bodega. La validación del crédito empieza cuando identificamos al cliente y vamos armando su compra.',
        show: [],
      },
      {
        id: 'carlos',
        do: 'Se elige a Carlos Ramos.',
        fields: [{ label: 'Cliente', value: 'Carlos Ramos' }],
        say: 'Al elegir a Carlos, aparece su disponible de S/ 800.00. Ese es el monto de la línea que todavía puede usar para comprar a crédito.',
        show: ['Carlos: disponible S/ 800.00'],
      },
      {
        id: 'producto',
        do: 'Se busca ELE-003 y se agrega al carrito.',
        fields: [{ label: 'Buscar producto', value: 'ELE-003' }],
        say: 'Agregamos al carrito el frigobar que vimos en el catálogo. Su precio a crédito es S/ 540.00 y cabe dentro del disponible de Carlos.',
        show: ['ELE-003: S/ 540.00 a crédito'],
      },
      {
        id: 'cantidad',
        do: 'La cantidad pasa a 2.',
        fields: [{ label: 'Cantidad (fila del carrito)', value: '2' }],
        say: 'Con dos frigobares, el total sube a 1,080 soles. Como excede el disponible, aparece la advertencia y se deshabilita el registro de la compra.',
        show: ['Carlos: disponible S/ 800.00 → 2 × 540 lo supera', '"Linea insuficiente" · botón deshabilitado'],
      },
      {
        id: 'cantidad-uno',
        do: 'La cantidad vuelve a 1.',
        fields: [{ label: 'Cantidad (fila del carrito)', value: '1' }],
        say: 'Al volver a una unidad, la compra vuelve a entrar en la línea. La alerta se retira porque el precio a crédito queda por debajo del disponible.',
        show: ['1 × S/ 540.00'],
      },
      {
        id: 'cancelar',
        do: 'Descarta el carrito de prueba.',
        press: 'Cancelar',
        say: 'Cancelo este carrito de prueba. Como la compra queda sin registrar, Carlos conserva su línea disponible.',
        show: [],
      },
      {
        id: 'jorge',
        do: 'Se elige a Jorge Benítez.',
        fields: [{ label: 'Cliente', value: 'Jorge Benítez' }],
        say: 'Ahora elegimos a Jorge y aparece el aviso de cliente bloqueado. El bloqueo viene de su estado de cobranza y se aplica antes de agregar un producto.',
        show: ['"Cliente BLOQUEADO"'],
      },
    ],
    show: ['Carlos: disponible S/ 800.00 → 2 × 540 lo supera', 'Jorge: "Cliente BLOQUEADO"'],
    ifAsked: [
      {
        q: '¿Y María, que también tiene atraso?',
        a: 'María lleva 5 días de atraso: puede seguir comprando dentro de su disponible (74.83). '
          + 'El bloqueo automático es con más de 30 días.',
      },
      {
        q: '¿La línea considera intereses?',
        a: 'Sí: el disponible descuenta toda la deuda vigente, incluidos los intereses ya generados.',
      },
    ],
    covers: ['Prueba 4', 'Prueba 6c'],
    minutes: 1.5,
  },
  {
    id: 'pos-compra-en-cuotas',
    section: 'Tienda · Vender',
    title: 'Compra en 3 cuotas con gracia',
    window: 'tienda',
    route: '/store/pos',
    say: 'Seguimos en Vender con una compra en cuotas. Elena se lleva la canasta CAN-001 de 180 soles y vamos a revisar cómo la gracia modifica el cronograma de 3 cuotas.',
    actions: [
      {
        id: 'cliente',
        do: 'Se elige a Elena Vargas en "Vender".',
        fields: [{ label: 'Cliente', value: 'Elena Vargas' }],
        say: 'Elegimos a Elena en el mismo punto de venta. La compra va a usar sus condiciones pactadas de tasa, corte y pago.',
        show: [],
      },
      {
        id: 'producto',
        do: 'Se busca CAN-001 y se agrega al carrito.',
        fields: [{ label: 'Buscar producto', value: 'CAN-001' }],
        say: 'Agregamos la canasta que vimos en el catálogo. Sus S/ 180.00 a crédito son el capital de partida del financiamiento.',
        show: ['CAN-001: S/ 180.00 a crédito'],
      },
      {
        id: 'modalidad',
        do: 'Se elige "En cuotas".',
        fields: [{ label: 'Modalidad de pago', value: 'En cuotas' }],
        say: 'Seleccionamos la modalidad en cuotas y aparecen las opciones del plan. Con esta modalidad el capital se va amortizando en los pagos del cronograma.',
        show: [],
      },
      {
        id: 'cuotas',
        do: 'Se fija el número de cuotas en 3.',
        fields: [{ label: 'Numero de cuotas', value: '3' }],
        say: 'Dejamos el plan en 3 cuotas. El número de pagos determina en cuántos vencimientos se reparte el capital y cuánto se amortiza en cada uno.',
        show: ['3 cuotas'],
      },
      {
        id: 'gracia',
        do: 'Se deja activada la gracia hasta el pago del ciclo.',
        fields: [{ label: 'Aplicar periodo de gracia hasta pago del ciclo', value: 'Sí' }],
        say: 'La casilla de gracia hasta el pago del ciclo queda marcada. El resumen muestra 3 cuotas de S/ 63.49.',
        show: ['3 × S/ 63.49'],
      },
      {
        id: 'auditoria',
        do: 'Se baja al panel "Auditoría financiera (Método francés)".',
        say: 'Hoy es 3 de diciembre y el ciclo corta el 17. El panel muestra cómo se suma al capital el interés de los 25 días de gracia hasta el 28 de diciembre. '
          + 'El método francés usa ese saldo y la TEM para calcular la cuota fija. La TCEA recoge el costo del plan según las fechas de pago.',
        show: [
          'Fin de gracia 28/12/2026 (25 días) → P\' = S/ 183.02',
          'TEM 2.0194542 % · cuota R = S/ 63.49',
          'TCEA (sin comisiones) 26.7691901 %',
        ],
      },
      {
        id: 'cronograma',
        do: 'Se abre el cronograma de cuotas.',
        say: 'El cronograma muestra tres cuotas iguales de S/ 63.49, con vencimientos el 28 de enero, febrero y marzo. En cada fila podemos ver cuánto va a interés, cuánto a capital y cómo el saldo llega a cero.',
        show: ['3 × S/ 63.49 · 28/01, 28/02 y 28/03/2027 · saldo final 0.00'],
      },
      {
        id: 'registrar',
        do: 'Revisa el cronograma antes de registrar la compra.',
        press: 'Registrar compra a credito',
        say: 'Con el cronograma revisado, registro la compra. A partir de ese momento, los pagos programados forman parte de las obligaciones de Elena.',
        show: [],
      },
      {
        id: 'ticket',
        do: 'Se muestra la confirmación con el ticket de la compra.',
        say: 'La confirmación muestra el ticket REC-9106. Con ese código se puede relacionar el financiamiento que acabamos de registrar con su estado de cuenta.',
        show: ['Compra registrada · REC-9106'],
      },
    ],
    show: ['P\' = S/ 183.02', '3 × S/ 63.49', 'TCEA 26.7691901 %', 'REC-9106'],
    ifAsked: [
      {
        q: '¿Qué es el periodo de gracia?',
        a: 'Los días entre la compra y la primera fecha de pago del ciclo. No se paga nada, pero el capital '
          + 'gana interés: P\' = 180 × (1 + TED)^25 = 183.02.',
      },
      {
        q: '¿Cómo sale la cuota?',
        a: 'Método francés: R = P\' · i / (1 − (1 + i)^−n), con i = TEM 2.0194542 % y n = 3. Da 63.49.',
      },
      {
        q: '¿Por qué la TCEA no es igual a la TEA?',
        a: 'La TCEA es la TIR de los pagos en sus fechas reales, en base 360. Refleja el costo efectivo del '
          + 'cronograma completo, con la gracia incluida; aquí no hay comisiones.',
      },
      {
        q: '¿Qué es el saldo insoluto?',
        a: 'El capital que falta pagar después de cada cuota. En la última llega a 0.00.',
      },
    ],
    covers: ['Prueba 5', 'Verificación b'],
    mutates: true,
    minutes: 2.5,
  },
  {
    id: 'simulador-motor-local',
    section: 'Tienda · Simulador',
    title: 'Mismo resultado al céntimo, con o sin internet',
    window: 'tienda',
    route: '/store/simulator',
    say: 'El simulador permite probar un financiamiento antes de registrar una venta. Vamos a fijar los parámetros y revisar el cronograma que resulta de esas condiciones.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Simulador".',
        say: 'Abrimos el formulario de simulación. Aquí podemos revisar cuánto costaría un crédito antes de afectar la línea de un cliente.',
        show: [],
      },
      {
        id: 'cliente',
        do: 'Se elige "Parámetros personalizados (simulación libre)".',
        fields: [{ label: 'Cliente', value: 'Parámetros personalizados (simulación libre)' }],
        say: 'Dejamos seleccionada la simulación libre. Así podemos ingresar una tasa para este ejercicio sin tomar las condiciones pactadas de un cliente.',
        show: [],
      },
      {
        id: 'tasa',
        do: 'Se fija la tasa efectiva mensual en 0.50 %.',
        fields: [{ label: 'Tipo tasa · Plazo tasa · Tasa (%)', value: 'Efectiva · Mensual · 0.50' }],
        say: 'Ingresamos una tasa efectiva de 0.50 % mensual. Como la tasa ya corresponde al periodo de las cuotas, el cálculo puede usarla directamente como TEM.',
        show: ['Tasa efectiva mensual ingresada: 0.50 %'],
      },
      {
        id: 'monto',
        do: 'Se ingresa el monto de 501.',
        fields: [{ label: 'Monto', value: '501' }],
        say: 'Ingresamos S/ 501 como monto a financiar. Este es el capital inicial sobre el que se calcula el interés de la primera cuota.',
        show: ['Monto ingresado: S/ 501'],
      },
      {
        id: 'cuotas',
        do: 'Se fija el número de cuotas en 3.',
        fields: [{ label: 'Cuotas', value: '3' }],
        say: 'Fijamos el plazo en 3 cuotas. Con el monto y la TEM ya definidos, este dato completa el cálculo de la cuota del método francés.',
        show: ['3 cuotas'],
      },
      {
        id: 'gracia',
        do: 'Se deja desactivada la gracia del ciclo.',
        fields: [{ label: 'Aplicar dias de gracia del ciclo', value: 'No' }],
        say: 'Para este ejercicio dejamos la gracia desactivada. Las cuotas se calculan a partir del monto ingresado, sin sumarle interés por un periodo previo de gracia.',
        show: [],
      },
      {
        id: 'calcular',
        do: 'Revisa los parámetros ingresados.',
        press: 'Calcular cronograma',
        say: 'Con los parámetros listos, calculo el cronograma. El motor distribuye cada cuota entre interés sobre el saldo y amortización del capital.',
        show: [],
      },
      {
        id: 'cronograma',
        do: 'Se muestra el cronograma calculado.',
        say: 'El navegador calcula este cronograma localmente. El cronograma muestra S/ 2.51 de interés en la primera cuota y un total de S/ 506.02.',
        show: ['TEM 0.5000000 %', 'Interés cuota 1 = 2.51 · última cuota 168.68 · total 506.02'],
      },
    ],
    show: ['2.51 · 168.68 · 506.02'],
    ifAsked: [
      {
        q: '¿Cómo sabes que los dos motores coinciden?',
        a: 'Ambos usan año comercial 360/30 y redondeo HALF_UP, y hay pruebas automáticas que los comparan.',
      },
    ],
    covers: ['Verificación c'],
    minutes: 1.5,
  },
  {
    id: 'modo-sin-conexion',
    section: 'Tienda · Sin conexión',
    title: 'Vender aunque se caiga el internet',
    window: 'tienda',
    route: '/store/pos',
    say: 'Vamos a simular una caída de internet en la bodega. Veremos cómo queda una venta de pago único en la cola local y qué ocurre cuando vuelve la conexión.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Vender".',
        say: 'Abrimos Vender con la conexión activa. Así la pantalla puede cargar los clientes y productos que usaremos durante el corte de red.',
        show: [],
      },
      {
        id: 'offline',
        do: 'F12 → pestaña "Network" → "Offline".',
        say: 'Ahora simulo la caída de la conexión. El aviso indica que se pueden consultar los datos locales y preparar una compra con ellos.',
        show: ['Banner "Modo sin conexion activo. Lectura local disponible."'],
      },
      {
        id: 'cliente',
        do: 'Se elige a Elena Vargas.',
        fields: [{ label: 'Cliente', value: 'Elena Vargas' }],
        say: 'Elegimos a Elena con los datos que quedaron disponibles localmente. Su condición de crédito sirve de base para preparar la compra mientras estamos sin conexión.',
        show: [],
      },
      {
        id: 'producto',
        do: 'Se busca LAC-003 y se agrega al carrito.',
        fields: [{ label: 'Buscar producto', value: 'LAC-003' }],
        say: 'Buscamos el producto en la copia local del catálogo. El carrito toma de allí el precio a crédito y lo incorpora a la compra pendiente.',
        show: [],
      },
      {
        id: 'modalidad',
        do: 'Se selecciona "Pago unico".',
        fields: [{ label: 'Modalidad de pago', value: 'Pago unico' }],
        say: 'Dejamos la compra en pago único. El importe se llevará al ciclo de Elena para pagarse en la fecha que le corresponda.',
        show: [],
      },
      {
        id: 'encolar',
        do: 'Revisa la compra de pago único.',
        press: 'Guardar compra en cola offline',
        say: 'Guardo la compra en la cola local. Queda pendiente de que el servidor revise los datos de crédito cuando recupere la conexión.',
        show: [],
      },
      {
        id: 'pendiente',
        do: 'Se muestra el indicador de la cola offline.',
        say: 'El indicador muestra que hay una venta pendiente. Ese estado le permite a la tienda distinguir una compra guardada localmente de una ya registrada.',
        show: ['Chip "1 pendiente"'],
      },
      {
        id: 'online',
        do: 'Network → "No throttling".',
        say: 'Restablezco la conexión para que salga la compra de la cola. El servidor vuelve a validar la línea y el precio antes de registrarla.',
        show: [],
      },
      {
        id: 'sincronizada',
        do: 'Se muestra la confirmación de sincronización. Si la venta sigue en cola, pulsa "Sincronizar ahora".',
        say: 'La confirmación indica que la compra se envió y quedó registrada con el ticket REC-9107. Ahora esa venta puede incorporarse a las obligaciones del ciclo de Elena.',
        show: ['Venta sincronizada: Ticket REC-9107 confirmado'],
      },
    ],
    show: ['1 pendiente → sincronizada · REC-9107'],
    ifAsked: [
      {
        q: '¿Qué pasa si la venta ya no es válida al sincronizar?',
        a: 'El servidor vuelve a validar línea y precios; la cola acepta ventas de hasta 72 horas.',
      },
    ],
    covers: ['Modo offline'],
    optional: true,
    mutates: true,
    minutes: 2,
  },
  {
    id: 'listas-al-corte',
    section: 'Tienda · Listas al corte',
    title: 'Corte en vivo y la lista de María',
    window: 'tienda',
    route: '/store/cutoffs',
    say: 'El corte cierra el ciclo de compras y reúne lo que corresponde cobrar en una lista. La fecha de pago pactada indica cuándo vence esa lista. Veremos cómo se genera la de Luis y luego revisaremos la de María.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Listas al corte".',
        say: 'Esta pantalla organiza las listas por fecha de corte. Desde aquí se puede revisar lo que entró en cada ciclo y cuándo corresponde cobrarlo.',
        show: [],
      },
      {
        id: 'ciclo-luis',
        do: 'Se selecciona el corte del 02/12/2026.',
        fields: [{ label: 'Corte', value: '02/12/2026' }],
        say: 'Seleccionamos el corte de Luis, que cierra los días 2 a las 23:59. El ciclo cerró anoche y su lista todavía está por generarse.',
        show: ['Corte 02/12/2026'],
      },
      {
        id: 'generar',
        do: 'Revisa el corte seleccionado antes de generar sus listas.',
        press: 'Actualizar corte del 02/12/2026',
        say: 'Al generar la lista, el sistema reúne las compras del ciclo de Luis. Para cada compra calcula el interés compensatorio hasta el 12 de diciembre, que es su fecha de pago.',
        show: [],
      },
      {
        id: 'luis',
        do: 'Se abre el detalle de la lista de Luis (CLI-005).',
        say: 'La primera compra muestra S/ 72.90 de capital y S/ 0.76 de interés, y la segunda S/ 54.20 de capital y S/ 0.28 de interés. '
          + `Al sumar esas dos líneas, obtenemos S/ ${LUIS.capital} de capital y S/ ${LUIS.interes} de interés. El total a pagar que muestra la lista es S/ ${LUIS.total}.`,
        show: [
          'REC-9052: 72.90 + 0.76 (22 días) · REC-9098: 54.20 + 0.28 (11 días)',
          `Luis (CLI-005): total S/ ${LUIS.total} · Pagar hasta el 12/12/2026`,
        ],
      },
      {
        id: 'ciclo-maria',
        do: 'Se selecciona el corte del 17/11/2026.',
        fields: [{ label: 'Corte', value: '17/11/2026' }],
        say: 'Ahora consultamos el corte del 17 de noviembre. El selector nos lleva al ciclo en el que quedaron agrupadas las obligaciones de María con vencimiento el 28 de noviembre.',
        show: ['Corte 17/11/2026'],
      },
      {
        id: 'maria',
        do: 'Se abre el detalle de la lista de María (CLI-001).',
        say: 'En el detalle vemos que su lista venció el 28 de noviembre. La pantalla muestra las tasas de esa lista y el total actualizado con los intereses del atraso.',
        show: ['Pagar hasta el 28/11/2026 · TEA 18.50 % · mora TEA 3.50 %', 'Total a pagar hoy S/ 143.19'],
      },
    ],
    show: [`Luis: lista generada en vivo · S/ ${LUIS.total} al 12/12`, 'María: S/ 143.19'],
    ifAsked: [
      {
        q: '¿Qué es el corte?',
        a: 'El cierre del ciclo de compras de un cliente, en su día y hora de corte. Lo comprado hasta ese '
          + 'momento entra en la lista; lo comprado después, en la del siguiente ciclo.',
      },
      {
        q: '¿Cuándo vence una lista?',
        a: 'En el día de pago pactado. María corta el 17 y paga el 28; Luis corta el 2 y paga el 12.',
      },
      {
        q: '¿Si Luis compra hoy?',
        a: 'Esa compra ya es del siguiente ciclo: corte el 02/01/2027 y pago el 12/01/2027.',
      },
      {
        q: '¿Por qué la lista de Luis no es exigible hoy?',
        a: 'Porque su fecha de pago es el 12/12. Hasta ese día está "por vencer" y no genera mora.',
      },
      {
        q: '¿Cómo sale el interés de Luis?',
        a: 'Cada compra al pago único gana interés compensatorio a su TEA de 18.50 % desde su fecha hasta el '
          + '12/12: REC-9052 del 20/11 (22 días) da 0.76 y REC-9098 del 01/12 (11 días) da 0.28.',
      },
    ],
    covers: ['Prueba 8'],
    mutates: true,
    minutes: 2,
  },
  {
    id: 'estado-de-cuenta',
    section: 'Tienda · Cuentas',
    title: 'Estado de cuenta y PDF',
    window: 'tienda',
    route: '/store/accounts',
    say: 'En el estado de cuenta podemos ver cuánto debe el cliente y cuándo le toca pagar. Vamos a comprobarlo con María y a revisar cómo se presenta la misma información en el PDF.',
    actions: [
      {
        id: 'abrir',
        do: 'Se abre "Cuentas".',
        say: 'Abrimos la pantalla de estados de cuenta. Aquí se separan los importes que se pueden cobrar hoy de los que tienen vencimientos futuros.',
        show: [],
      },
      {
        id: 'maria',
        do: 'Se selecciona a María Mendoza.',
        fields: [{ label: 'Cliente consultado', value: 'María Mendoza' }],
        say: 'Para María vemos S/ 143.19 exigibles hoy y S/ 128.61 por vencer el 28 de diciembre. Su disponible toma en cuenta toda la deuda vigente, incluidas las obligaciones por vencer.',
        show: [
          'TOTAL A PAGAR HOY S/ 143.19',
          'Por vencer S/ 128.61 · Vence 28/12/2026 · Proyectado · 2 obligaciones',
          'Línea 500.00 · Disponible 74.83',
        ],
      },
      {
        id: 'pdf',
        do: 'Revisa el estado de cuenta antes de exportarlo.',
        press: 'PDF',
        say: 'Exporto el estado de cuenta a PDF. La bodega puede entregar al cliente el detalle de lo exigible y del siguiente vencimiento en un documento.',
        show: [],
      },
      {
        id: 'documento',
        do: 'Abre el PDF que se descargó.',
        say: 'En el documento figura el próximo vencimiento del 28 de diciembre por S/ 128.61. Es el mismo importe proyectado que acabamos de ver en Cuentas.',
        show: ['"Próximo vencimiento (28/12/2026): S/ 128.61"'],
      },
    ],
    show: ['Hoy S/ 143.19', 'Por vencer S/ 128.61 al 28/12', 'Disponible 74.83'],
    ifAsked: [
      {
        q: '¿Qué es "por vencer"?',
        a: 'Lo que ya está programado pero cuya fecha de pago aún no llega: la cuota 2 de REC-8102 (103.84) '
          + 'y la cuota 1 de REC-8921 (24.77), que vencen el 28/12.',
      },
      {
        q: '¿Por qué dice "proyectado"?',
        a: 'Porque esa lista se genera recién en el corte del 17/12; mientras tanto se muestra la proyección.',
      },
      {
        q: '¿Cómo sale el disponible?',
        a: 'Línea 500.00 menos toda la deuda vigente de María (425.17) = 74.83.',
      },
    ],
    covers: ['Prueba 8', 'Verificación e'],
    minutes: 1.5,
  },
  {
    id: 'portal-maria',
    section: 'Cliente · Portal',
    title: 'Lo que ve María',
    window: 'cliente',
    route: '/login',
    login: MARIA,
    say: 'Ahora pasamos a la vista de María. Vamos a comparar los saldos que vio la bodega con la información que ella puede consultar desde su celular o computadora.',
    actions: [
      {
        id: 'pestana',
        do: 'Cambia a la pestaña "María". Se abre la pantalla de inicio de sesión.',
        say: 'Pasamos a la pestaña de María para entrar como cliente. Desde ese perfil ella puede revisar sus vencimientos y las condiciones de su crédito.',
        show: [],
      },
      {
        id: 'credenciales',
        do: 'Se cargan las credenciales de María.',
        fields: [
          { label: 'Perfil', value: 'Cliente' },
          { label: 'Usuario o correo', value: MARIA.user },
          { label: 'Contraseña', value: MARIA.password },
        ],
        press: 'Iniciar sesión',
        say: 'Se cargan los datos de acceso de María. Al entrar, la clienta puede consultar su propia cuenta y preparar el pago según sus fechas.',
        show: [],
      },
      {
        id: 'resumen',
        do: 'Señala las tarjetas de arriba y "Mis condiciones".',
        say: 'El portal le muestra a María los mismos S/ 143.19 por pagar hoy. También le indica qué importe vence después y cuánto crédito puede usar para otra compra.',
        show: [
          'Debes pagar hoy S/ 143.19 (mora 0.07 · compensatorio 5.09 · capital 138.03)',
          'Por vencer S/ 128.61 · vence 28/12/2026',
          'Crédito disponible S/ 74.83 de una línea de 500.00',
        ],
      },
    ],
    show: ['Hoy S/ 143.19', 'Por vencer S/ 128.61', 'Disponible 74.83'],
    covers: ['Prueba 9', 'Verificación e'],
    minutes: 1.5,
  },
  {
    id: 'cobranza-detalle',
    section: 'Tienda · Cobrar',
    title: 'Mora y compensatorio en paralelo',
    window: 'tienda',
    route: '/store/collections',
    say: 'Volvemos a la tienda para revisar el cobro de María. Antes de registrar el pago, veremos cómo se compone la deuda y cómo cambia si movemos la fecha de evaluación.',
    actions: [
      {
        id: 'abrir',
        do: 'Vuelve a la pestaña "Tienda". Se abre "Cobrar".',
        say: 'Abrimos Cobrar en la pestaña de la tienda. Desde aquí podemos revisar la deuda vencida y verificar su cálculo antes de recibir el pago.',
        show: [],
      },
      {
        id: 'maria',
        do: 'Se busca por DNI y se selecciona a María.',
        fields: [{ label: 'Cliente a cobrar', value: 'María' }],
        say: 'Al seleccionar a María se carga su lista vencida. Podemos revisar las obligaciones que la componen y las tasas con las que se calcularon los intereses.',
        show: ['Tasas: "TEA 18.50%" · "Mora: TEA 3.50%"'],
      },
      {
        id: 'imputacion',
        do: 'Se baja a la tarjeta "Imputación".',
        say: 'La tarjeta separa el capital del interés compensatorio y de la mora. Después del vencimiento sigue corriendo el compensatorio por el uso del crédito y se suma la mora por el atraso.',
        show: ['Mora 0.07 + comp. 4.75 + atraso (5 días) 0.34 + capital 138.03 = S/ 143.19'],
      },
      {
        id: 'puntual',
        do: 'Se cambia la fecha de evaluación al día del vencimiento.',
        fields: [{ label: 'Fecha de evaluación', value: '28/11/2026' }],
        press: 'Recalcular',
        say: 'Ponemos la fecha de evaluación en el 28 de noviembre, el día del vencimiento. Al recalcular con esa fecha, podemos ver cuánto habría pagado María si llegaba a tiempo.',
        show: [],
      },
      {
        id: 'total-puntual',
        do: 'Se muestra el total al vencimiento.',
        say: 'El total puntual es S/ 142.78 y la mora figura en cero. El importe ya incluye el compensatorio generado por el crédito hasta ese día.',
        show: ['Al 28/11: S/ 142.78 · mora 0.00'],
      },
      {
        id: 'tarde',
        do: 'Se cambia la fecha de evaluación a 15 días después del vencimiento.',
        fields: [{ label: 'Fecha de evaluación', value: '13/12/2026' }],
        press: 'Recalcular',
        say: 'Ahora colocamos el 13 de diciembre como fecha de evaluación. Al recalcular simulamos un pago con 15 días de atraso.',
        show: [],
      },
      {
        id: 'total-tarde',
        do: 'Se muestra el total con 15 días de atraso.',
        say: 'En esa fecha el total llega a S/ 143.99. La diferencia refleja el compensatorio adicional y la mora que se acumulan mientras el capital sigue pendiente.',
        show: ['Al 13/12 (15 días de atraso): S/ 143.99'],
      },
      {
        id: 'hoy',
        do: 'Se devuelve la fecha de evaluación al día de hoy.',
        fields: [{ label: 'Fecha de evaluación', value: '03/12/2026' }],
        press: 'Recalcular',
        say: 'Volvemos a la fecha de hoy para preparar el cobro real. Recalcular con esa fecha devuelve los intereses a los días que efectivamente han transcurrido.',
        show: [],
      },
      {
        id: 'total-hoy',
        do: 'Se muestra el total de hoy.',
        say: 'El total exigible de hoy vuelve a S/ 143.19. Este es el importe que vamos a llevar al ticket y al registro del pago.',
        show: ['Hoy: S/ 143.19'],
      },
    ],
    show: ['0.07 + 4.75 + 0.34 + 138.03 = 143.19', '28/11 → 142.78', '13/12 → 143.99'],
    ifAsked: [
      {
        q: '¿Qué es el interés compensatorio?',
        a: 'El precio por usar el dinero del crédito, a la tasa pactada (TEA 18.50 % para María). '
          + 'Corre desde la compra hasta el pago, incluso después del vencimiento.',
      },
      {
        q: '¿Qué es el interés moratorio?',
        a: 'La penalidad por pagar tarde, a la tasa moratoria pactada (TEA 3.50 %). Corre solo desde el día '
          + 'siguiente al vencimiento y se suma al compensatorio.',
      },
      {
        q: '¿Qué ítems tiene la lista de María?',
        a: 'La cuota 1/3 de REC-8102 (51 días hasta el vencimiento + 5 de atraso) y la compra REC-8840 '
          + '(24 días + 5 de atraso).',
      },
      {
        q: '¿Tiene que pagar también lo del 28/12?',
        a: 'No. Pagar lo vencido nunca obliga a adelantar lo que vence después.',
      },
    ],
    covers: ['Prueba 6a', 'Prueba 6b', 'Prueba 6d'],
    minutes: 2.5,
  },
  {
    id: 'ticket-pendiente',
    section: 'Tienda · Cobrar',
    title: 'Imprimir el ticket antes de cobrar',
    window: 'tienda',
    route: '/store/collections',
    say: 'Antes de cobrar, la bodega puede mostrarle al cliente el detalle de la deuda. Vamos a revisar la vista de impresión del ticket con el importe exigible de María.',
    actions: [
      {
        id: 'imprimir',
        do: 'Abre la vista de impresión, muestra el detalle y ciérrala con "Cancelar".',
        press: 'Imprimir ticket',
        say: 'Abro la vista de impresión desde el cobro actual. El ticket muestra los S/ 143.19, las tasas y los ítems de la lista, en un formato sin el menú ni la cabecera. Cierro la vista para seguir con el registro del pago.',
        show: ['Total exigible en Cobrar: S/ 143.19'],
      },
    ],
    show: ['Ticket S/ 143.19'],
    covers: ['Verificación d'],
    minutes: 0.5,
  },
  {
    id: 'cobro-maria',
    section: 'Tienda · Cobrar',
    title: 'Cobrar por Yape con imputación de ley',
    window: 'tienda',
    route: '/store/collections',
    say: 'María va a pagar por Yape el total vencido. Veremos cómo se registra la transferencia, cómo se aplica el dinero a la deuda y qué saldo queda en su portal.',
    actions: [
      {
        id: 'medio',
        do: 'Se elige "Yape / Plin" como medio de pago.',
        fields: [{ label: 'Medio de pago', value: 'Yape / Plin' }],
        say: 'Elegimos Yape o Plin como medio de pago. Aparece el campo para identificar la transferencia y vincularla con el cobro de la lista.',
        show: ['Disponible tras el cobro S/ 218.02 (proyectado)'],
      },
      {
        id: 'operacion',
        do: 'Se escribe el número de operación.',
        fields: [{ label: 'N.º de operación', value: '778219' }],
        say: 'Ingresamos el número de operación de la transferencia. Esa referencia permite identificar el abono que la tienda está registrando para María.',
        show: [],
      },
      {
        id: 'registrar',
        do: 'Revisa el medio de pago y la referencia.',
        press: 'Registrar cobro y emitir comprobante',
        say: 'Registro el cobro con el importe exigible. El sistema aplica el abono a la lista vencida y prepara el comprobante de María.',
        show: [],
      },
      {
        id: 'comprobante',
        do: 'Se muestra el comprobante del cobro.',
        say: 'El comprobante muestra cómo se aplicó el pago, primero a la mora, luego al compensatorio y al final al capital. Después del cobro, el disponible de María sube a S/ 218.02.',
        show: [
          'Comprobante PAG-0002 · Cancelado (Art. 1221 C.C.)',
          'Imputación: mora → compensatorio → capital (Art. 1257 C.C.)',
          'Disponible tras el cobro S/ 218.02',
        ],
      },
      {
        id: 'portal',
        window: 'cliente',
        do: 'Cambia a la pestaña "María" y recarga (F5).',
        say: 'Al recargar su portal, María ve cero por pagar hoy. Los S/ 128.61 con vencimiento el 28 de diciembre siguen programados para esa fecha.',
        show: ['Debes pagar hoy S/ 0.00 · Por vencer S/ 128.61'],
      },
    ],
    show: ['PAG-0002', 'Disponible S/ 218.02', 'Portal: S/ 0.00 hoy'],
    ifAsked: [
      {
        q: '¿Puede pagar solo una parte?',
        a: 'No. Por el Art. 1221 del Código Civil el acreedor no está obligado a aceptar pagos parciales: '
          + 'se cobra el total exigible.',
      },
      {
        q: '¿Qué dice el Art. 1257?',
        a: 'Que el pago se aplica primero a los intereses y después al capital. Aplicamos mora, compensatorio y capital.',
      },
      {
        q: '¿Por qué el disponible sube a 218.02?',
        a: 'Porque se pagó el capital de la lista (138.03) más intereses; la línea se libera por lo pagado.',
      },
    ],
    covers: ['Prueba 8'],
    mutates: true,
    minutes: 1.5,
  },
  {
    id: 'jorge-tasas-pactadas',
    section: 'Tienda · Cobrar',
    title: 'Lo facturado conserva sus tasas',
    window: 'tienda',
    route: '/store/collections',
    say: 'Jorge tiene una lista vencida desde el 28 de septiembre. Vamos a comparar ese saldo antes y después de cambiar sus tasas para futuras compras.',
    actions: [
      {
        id: 'cerrar-comprobante',
        do: 'Vuelve a la pestaña "Tienda" y cierra el comprobante de María.',
        press: 'Siguiente cobranza',
        say: 'Volvemos a la pestaña de la tienda y cerramos el comprobante de María. Así queda lista la pantalla para revisar otra cuenta por cobrar.',
        show: [],
      },
      {
        id: 'total',
        do: 'Se busca por DNI y se selecciona a Jorge Benítez en "Cobrar".',
        fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
        say: 'En el mismo módulo de Cobrar seleccionamos a Jorge. Sus S/ 313.74 serán la referencia para comprobar qué pasa con una deuda ya facturada.',
        show: ['Capital 300.00 + comp. 2.27 + atraso 9.56 + mora 1.91 = S/ 313.74'],
      },
      {
        id: 'editar',
        do: 'Se abre "Editar condiciones" de Jorge.',
        say: 'Abrimos el formulario de condiciones de Jorge. Aquí se pactan los términos que la tienda aplicará a sus próximas operaciones.',
        show: [],
      },
      {
        id: 'compensatoria',
        do: 'Se fija la tasa compensatoria en 30 %.',
        fields: [{ label: 'Tasa compensatoria', value: '30' }],
        say: 'Cambiamos la compensatoria a 30 %. Esta tasa define cuánto costará usar el crédito en las compras que se registren con las nuevas condiciones.',
        show: ['Tasa compensatoria ingresada: 30 %'],
      },
      {
        id: 'moratoria',
        do: 'Se fija la tasa moratoria en 10 %.',
        fields: [{ label: 'Tasa moratoria', value: '10' }],
        say: 'Cambiamos la moratoria a 10 %. Esta tasa se usará para calcular el cargo por atraso en las obligaciones que se pacten con el nuevo acuerdo.',
        show: ['Tasa moratoria ingresada: 10 %'],
      },
      {
        id: 'guardar',
        do: 'Verifica la aceptación de las condiciones, que ya viene marcada.',
        press: 'Guardar cambios',
        say: 'Reviso que figure la aceptación del cliente y guardo el cambio. Esa conformidad respalda las tasas que la tienda aplicará en adelante.',
        show: [],
      },
      {
        id: 'confirmacion',
        do: 'Espera la confirmación del cambio de condiciones.',
        say: 'El formulario confirma que las condiciones se actualizaron. Ahora podemos volver al cobro y comparar qué tasas conserva la lista vencida.',
        show: ['"Condiciones crediticias actualizadas correctamente."'],
      },
      {
        id: 'volver',
        do: 'Se vuelve a "Cobrar".',
        say: 'Regresamos a Cobrar para revisar lo que ya se había facturado. La pantalla de cobro nos permitirá comprobar qué condiciones quedaron en la lista.',
        show: [],
      },
      {
        id: 'jorge',
        do: 'Se busca por DNI y se vuelve a seleccionar a Jorge Benítez.',
        fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
        say: 'El total sigue en S/ 313.74. La lista conserva la tasa compensatoria y la moratoria pactadas cuando se generó, mientras las nuevas tasas se aplican a las compras futuras.',
        show: ['Sigue S/ 313.74 con "TEA 18.50%" · "Mora: TEA 3.50%"'],
      },
    ],
    show: ['313.74 antes y después del cambio'],
    ifAsked: [
      {
        q: '¿Por qué no se recalcula con la tasa nueva?',
        a: 'Porque la lista se generó con las condiciones vigentes en ese momento. Cambiar las reglas a una '
          + 'deuda ya pactada sería aplicar una tasa que el cliente no aceptó.',
      },
      {
        q: '¿Qué es la casilla de aceptación?',
        a: 'La conformidad del cliente con las nuevas condiciones, válida por medios electrónicos según la Ley 27291.',
      },
    ],
    covers: ['Prueba 6c', 'Verificación a'],
    mutates: true,
    minutes: 2,
  },
  {
    id: 'pago-anticipado',
    section: 'Tienda · Cobrar',
    title: 'Pagar antes cuesta menos',
    window: 'tienda',
    route: '/store/pos',
    say: 'Si un cliente paga antes de su fecha, paga interés por el tiempo que realmente usó el crédito. Vamos a comparar una compra recién hecha con una que ya lleva varios días.',
    actions: [
      {
        id: 'abrir-venta',
        do: 'Se abre "Vender".',
        say: 'Abrimos Vender para crear el caso de Carlos. Así podremos comparar el importe de una compra recién registrada con lo que cuesta liquidarla el mismo día.',
        show: [],
      },
      {
        id: 'cliente',
        do: 'Se elige a Carlos Ramos.',
        fields: [{ label: 'Cliente', value: 'Carlos Ramos' }],
        say: 'Seleccionamos a Carlos para que la compra use su línea de crédito. La fecha en la que se registre quedará como referencia para calcular el interés.',
        show: [],
      },
      {
        id: 'producto',
        do: 'Se busca CAN-001 y se agrega al carrito.',
        fields: [{ label: 'Buscar producto', value: 'CAN-001' }],
        say: 'Agregamos la canasta CAN-001 por S/ 180.00 a crédito. Ese importe será el capital que Carlos puede liquidar de manera anticipada.',
        show: ['CAN-001: S/ 180.00 a crédito'],
      },
      {
        id: 'modalidad',
        do: 'Se selecciona "Pago unico".',
        fields: [{ label: 'Modalidad de pago', value: 'Pago unico' }],
        say: 'Dejamos la compra en pago único, con vencimiento según el ciclo de Carlos. Aunque la fecha de pago sea posterior, el cliente puede liquidar antes.',
        show: [],
      },
      {
        id: 'registrar',
        do: 'Revisa la compra de pago único.',
        press: 'Registrar compra a credito',
        say: 'Registro la compra por S/ 180.00. Desde ese momento el sistema tiene la fecha de origen para calcular cuánto corresponde pagar hoy.',
        show: [],
      },
      {
        id: 'compra-carlos',
        do: 'Se muestra la confirmación de la compra.',
        say: 'La confirmación muestra el total de S/ 180.00. Vamos a usar ese importe como referencia al pasar a Cobrar.',
        show: ['Compra registrada · S/ 180.00'],
      },
      {
        id: 'abrir-cobrar',
        do: 'Se abre "Cobrar".',
        say: 'Abrimos Cobrar después de registrar la compra. Aquí se muestran por separado el saldo exigible y las compras que se pueden liquidar antes de vencer.',
        show: [],
      },
      {
        id: 'cobrar-carlos',
        do: 'Se busca por DNI y se selecciona a Carlos Ramos.',
        fields: [{ label: 'Cliente a cobrar', value: 'Carlos Ramos' }],
        say: 'Hoy el total exigible de Carlos es S/ 0.00. Como la compra se hizo hoy, su liquidación anticipada es de S/ 180.00, sin días de interés transcurridos.',
        show: ['Pago anticipado (Liquidación a hoy) · Total a liquidar hoy S/ 180.00'],
      },
      {
        id: 'liquidar',
        do: 'Ubica el pago anticipado de la compra de Carlos.',
        press: 'Liquidar anticipadamente',
        say: 'Abro el panel de liquidación de esta compra. Antes de confirmar, la bodega puede revisar el importe y elegir cómo recibe el pago.',
        show: [],
      },
      {
        id: 'efectivo',
        do: 'Se elige "Efectivo" como medio de pago de la liquidación.',
        fields: [{ label: 'Medio de pago', value: 'Efectivo' }],
        say: 'Elegimos Efectivo porque así se recibe el pago de Carlos en este caso. El medio queda asociado a la liquidación que vamos a registrar.',
        show: [],
      },
      {
        id: 'confirmar',
        do: 'Verifica el importe de la liquidación.',
        press: 'Confirmar liquidación',
        say: 'Confirmo la liquidación por S/ 180.00. Así queda registrado el pago anticipado de esta compra.',
        show: [],
      },
      {
        id: 'liquidado',
        do: 'Se muestra el comprobante de liquidación.',
        say: 'El comprobante confirma que Carlos liquidó S/ 180.00. En este caso el pago coincidió con el capital porque compró y pagó el mismo día.',
        show: ['Carlos liquida S/ 180.00'],
      },
      {
        id: 'cerrar-comprobante',
        do: 'Cierra el comprobante de liquidación de Carlos.',
        press: 'Siguiente cobranza',
        say: 'Cerramos el comprobante de Carlos para pasar a otra cuenta. Vamos a comparar su liquidación del mismo día con una compra que sí ha generado interés.',
        show: [],
      },
      {
        id: 'elena',
        do: 'Se busca por DNI y se selecciona a Elena Vargas.',
        fields: [{ label: 'Cliente a cobrar', value: 'Elena Vargas' }],
        say: 'Elena hizo la compra REC-9105 el 24 de noviembre y su fecha de pago es el 28 de diciembre. '
          + 'Al liquidar hoy paga 9 días de interés, por un total de S/ 241.44. El ahorro es de S/ 4.06 frente a pagar en la fecha prevista.',
        show: ['REC-9105: 9 días → S/ 241.44 · ahorro S/ 4.06 frente al 28/12'],
      },
    ],
    show: ['Carlos: liquidación S/ 180.00', 'Elena (REC-9105): S/ 241.44 · ahorro S/ 4.06'],
    ifAsked: [
      {
        q: '¿Cómo se calcula el pago anticipado?',
        a: 'Capital más el interés compensatorio de los días transcurridos desde la compra hasta hoy. '
          + 'Se descuentan los intereses de los días que ya no se usarán.',
      },
    ],
    covers: ['Prueba 7'],
    mutates: true,
    minutes: 2,
  },
  {
    id: 'afiliacion-tienda',
    section: 'Público · Afiliación',
    title: 'Una bodega pide su afiliación',
    window: 'tienda',
    route: '/afiliar-tienda',
    say: 'Una bodega nueva empieza con una solicitud de afiliación. El administrador de la plataforma revisa quién operará la tienda antes de habilitar su acceso para vender a crédito.',
    actions: [
      {
        id: 'salir',
        do: 'Cierra la sesión de la tienda desde el menú.',
        press: 'Salir',
        say: 'Cierro la sesión de la tienda para pasar al acceso público. La solicitud empieza ahí porque la nueva bodega todavía no tiene una cuenta para registrar ventas.',
        show: [],
      },
      {
        id: 'abrir',
        do: 'Se abre "Afiliar mi tienda".',
        say: 'Abrimos el formulario de afiliación. Los datos que se ingresen servirán para revisar a nombre de quién operará la tienda.',
        show: [],
      },
      {
        id: 'empresa',
        do: 'Se cargan el RUC, el rubro, la razón social y el nombre comercial.',
        say: 'Empezamos con los datos de la empresa. El RUC y la razón social identifican a la bodega, y el nombre comercial indica cómo se presenta ante sus clientes.',
        show: [],
        fields: [
          { label: 'RUC', value: '20609123456' },
          { label: 'Rubro o giro', value: 'Bodega' },
          { label: 'Razón social', value: 'Bodega La Esquina S.A.C.' },
          { label: 'Nombre comercial', value: 'Bodega La Esquina' },
        ],
      },
      {
        id: 'direccion',
        do: 'Se carga la dirección del local.',
        say: 'Ingresamos la dirección del local. Ese dato vincula la solicitud con el establecimiento desde el que se gestionarán las compras y los cobros.',
        show: [],
        fields: [
          { label: 'Dirección del local', value: 'Av. Universitaria 1234, Los Olivos' },
        ],
      },
      {
        id: 'titular',
        do: 'Se cargan el nombre y el DNI de la titular.',
        say: 'Ahora identificamos a Rosa Quispe Huamán como titular. Su nombre y su DNI permiten vincular la solicitud con la persona responsable de la bodega.',
        show: [],
        fields: [
          { label: 'Nombre completo del titular', value: 'Rosa Quispe Huamán' },
          { label: 'DNI del titular', value: '41234567' },
        ],
      },
      {
        id: 'contacto',
        do: 'Se cargan el celular de contacto y el correo del administrador.',
        say: 'Completamos el celular de contacto y el correo del administrador. Esos datos sirven para la verificación y para comunicar el estado de la solicitud.',
        show: [],
        fields: [
          { label: 'Celular de contacto', value: '987654321' },
          { label: 'Correo del administrador', value: 'rosa@laesquina.pe' },
        ],
      },
      {
        id: 'enviar',
        requiresGuest: true,
        do: 'Revisa los datos de la solicitud.',
        press: 'Enviar solicitud de afiliación',
        say: 'Envío la solicitud con los datos revisados. La tienda queda pendiente de verificar el contacto y de la decisión del administrador.',
        show: [],
      },
      {
        id: 'codigo',
        do: 'Se completa el código de 6 dígitos que muestra la demo.',
        say: 'En producción, el código se enviaría por correo o SMS. En esta demostración académica, el formulario lo muestra en pantalla y lo carga en el campo de verificación.',
        show: [],
      },
      {
        id: 'verificar',
        requiresGuest: true,
        do: 'Ubica el botón «Verificar código» debajo del campo «Código de verificación (6 dígitos)» que acabamos de llenar.',
        press: 'Verificar código',
        say: 'Verifico el código que acabamos de cargar. Al confirmar el código de la demo, la solicitud pasa a revisión.',
        show: [],
      },
      {
        id: 'seguimiento',
        do: 'Se muestra el código de seguimiento y el estado de la solicitud.',
        say: 'Con el código de seguimiento, la bodega puede consultar su solicitud. El estado "En revisión" indica que todavía falta la aprobación para operar.',
        show: ['Código de seguimiento AFI-…', 'Solicitud en revisión administrativa'],
      },
    ],
    show: ['Solicitud AFI-… en revisión'],
    optional: true,
    mutates: true,
    minutes: 2,
  },
  {
    id: 'admin-sistema',
    section: 'Admin · Plataforma',
    title: 'Topes, tiendas y auditoría',
    window: 'admin',
    route: '/login',
    login: ADMIN,
    say: 'Cerramos con el perfil que administra la plataforma. Desde ahí se revisan las afiliaciones, se consultan los topes del BCRP y se verifica el registro de las operaciones.',
    actions: [
      {
        id: 'abrir',
        do: 'Si sigues en la sesión de la tienda, pulsa "Salir". Se abre el login en la ventana compartida.',
        say: 'Regresamos al acceso para entrar como administrador de la plataforma. Ese perfil gestiona controles que se aplican a las tiendas que ofrecen crédito.',
        show: [],
      },
      {
        id: 'login',
        do: 'Se cargan las credenciales del administrador.',
        say: 'Se cargan los datos de acceso del administrador. Desde esta sesión podemos revisar las solicitudes y las reglas que usa la plataforma al validar las tasas.',
        show: [],
        fields: [
          { label: 'Perfil', value: 'Admin.' },
          { label: 'Usuario o correo', value: ADMIN.user },
          { label: 'Contraseña', value: ADMIN.password },
        ],
        press: 'Iniciar sesión',
      },
      {
        id: 'tiendas',
        do: 'Se baja a "Solicitudes de afiliación" en "Tiendas".',
        say: 'En Tiendas bajamos a las solicitudes de afiliación. Aquí se comprueba qué comercios esperan autorización para empezar a operar.',
        show: [],
      },
      {
        id: 'aprobar',
        do: 'Si hiciste la afiliación, aprueba la solicitud de Bodega La Esquina.',
        press: 'Aprobar',
        say: 'Si presentamos la solicitud de Bodega La Esquina, aquí podemos aprobarla. Con ese paso la tienda queda habilitada para empezar a operar en la plataforma.',
        show: [],
      },
      {
        id: 'topes',
        do: 'Se abre "Topes BCRP".',
        say: 'Aquí aparecen los topes que vimos en el formulario de clientes. El administrador publica los de cada semestre y el sistema aplica los que están vigentes en la fecha de evaluación.',
        show: ['Topes PEN: compensatoria 114.68 % · moratoria 17.20 %'],
      },
      {
        id: 'usuarios',
        do: 'Se abre "Usuarios".',
        say: 'Abrimos Usuarios para pasar desde la administración a la auditoría. En la bitácora podremos revisar quién intervino en las operaciones de crédito.',
        show: [],
      },
      {
        id: 'auditoria',
        do: 'Se abre "Auditoría".',
        say: 'Entramos a la pantalla de auditoría. La consulta permite seguir los registros de ventas, pagos y cambios de condiciones.',
        show: [],
      },
      {
        id: 'consultar',
        do: 'Deja los filtros listos para la consulta.',
        press: 'Consultar bitácora',
        say: 'Consulto la bitácora para ver los movimientos de la demo. Así podemos comprobar qué operaciones quedaron registradas desde cada perfil.',
        show: [],
      },
      {
        id: 'bitacora',
        do: 'Recorre la bitácora hacia abajo para ubicar las operaciones de crédito.',
        say: 'La bitácora empieza con los movimientos recientes, como los de afiliación si hicimos ese paso. Más abajo aparecen las compras, el cobro de María y el cambio de las condiciones de Jorge.',
        show: ['Más abajo en la bitácora aparecen las compras, el cobro de María y «ACTUALIZAR_CREDITO» de Jorge (CLI-003).'],
      },
    ],
    show: ['Topes 114.68 % · 17.20 %', 'Bitácora con lo hecho hoy'],
    covers: ['Prueba 1'],
    minutes: 2,
  },
  {
    id: 'cierre',
    section: 'Cierre',
    title: 'Cierre y preguntas',
    window: 'admin',
    say: 'Partimos del precio a crédito y seguimos la compra hasta el vencimiento y la cobranza. '
      + 'En el recorrido vimos cómo los topes del BCRP limitan las tasas y cómo cambian los intereses según la fecha de pago. '
      + 'También comprobamos cómo se aplica un abono a los intereses y al capital.',
    actions: [
      {
        id: 'preguntas',
        do: 'Cierra la exposición y abre las preguntas.',
        say: 'Con esto podemos seguir una compra desde el carrito hasta el comprobante. Muchas gracias. Quedo atento a sus preguntas sobre el cálculo o sobre cualquiera de los casos que vimos.',
        show: [],
      },
      {
        id: 'codigo',
        do: 'Si piden código, abre el repositorio credi-backend en GitHub.',
        say: 'En el repositorio del servidor podemos revisar cómo se calculan las cuotas y los intereses al corte. También podemos seguir la imputación para ver cómo cada parte del abono reduce la deuda.',
        show: [],
      },
    ],
    show: [],
    ifAsked: [
      {
        q: '¿Dónde está el código del cálculo?',
        a: 'En el repositorio credi-backend de github.com/G4-Finanzas-e-Ingenieria-Economica-7651. '
          + 'Las clases son FinancialEngine, CutoffOverdueCalculator y PaymentAllocationService.',
      },
      {
        q: '¿Cómo garantizan la precisión?',
        a: 'BigDecimal, año comercial 360/30 y redondeo HALF_UP en todo el motor; la TCEA es la TIR de los flujos fechados.',
      },
      {
        q: '¿Cómo lo probaron?',
        a: 'Pruebas unitarias en backend y frontend, y pruebas E2E con Selenium sobre la aplicación completa.',
      },
    ],
    covers: ['Prueba 10'],
    minutes: 1,
  },
];
