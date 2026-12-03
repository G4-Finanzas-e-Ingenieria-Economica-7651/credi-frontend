import { BCRP_WINDOW_LABEL, buildDemoDateContext } from './demo-dates';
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

function demoSlot(start: string, end: string): Pick<DemoStep, 'targetTimeRange' | 'minutes'> {
  const seconds = (time: string): number => {
    const [minutes, remainder] = time.split(':').map(Number);
    return minutes * 60 + remainder;
  };
  return { targetTimeRange: start + ' - ' + end, minutes: (seconds(end) - seconds(start)) / 60 };
}

/**
 * Builds the presenter script anchored to the live Peru operational date (`America/Lima` today
 * or server `operationalDate`), matching ExpoBaselineRebaser offsets.
 * Contains preparation, 16 main defense steps totaling 20 minutes, and 3 extra Q&A steps.
 */
export function buildDemoScript(operationalDate?: string | null): readonly DemoStep[] {
  const d = buildDemoDateContext(operationalDate);

  return [
    {
      id: 'preparacion',
      section: 'Antes de empezar',
      title: 'Dejar todo listo (no se comparte)',
      window: 'preparacion',
      say:
        `Antes de compartir pantalla, verifico que el servidor esté despierto y marcando hoy ${d.todayFull} en hora de Lima. `
        + 'Reinicio los datos de la demo para partir con los saldos exactos y abro dos pestañas limpias en la ventana compartida: Tienda y María.',
      terms: ['Corte', 'Exigible hoy'],
      actions: [
        {
          id: 'clave',
          do: 'Pulsa "Clave demo" y pega la clave si aún no está guardada.',
          show: [],
        },
        {
          id: 'servidor',
          do: `Confirma "Servidor listo" · Reloj real y fecha ${d.todayFull} (si duerme, pulsa "Despertar servidor").`,
          show: [`Servidor listo · ${d.todayFull}`],
        },
        {
          id: 'reiniciar',
          do: 'Pulsa "Reiniciar demo" para cargar el estado limpio de Bodega Don José.',
          show: [],
        },
        {
          id: 'ventanas',
          do: 'En Ventana 1 (compartida), abre pestaña "Tienda" y pestaña "María" en /login, sin marcar "Recordar sesión".',
          show: [],
        },
        {
          id: 'compartir',
          do: 'Comparte solo Ventana 1 con "Tienda" activa (zoom 110 %) y deja esta consola en tu segunda pantalla.',
          show: [],
        },
      ],
      show: [`Servidor listo · ${d.todayFull} · 2 pestañas en Ventana 1`],
      minutes: 2,
    },
    {
      id: 'paso-01',
      section: 'Inicio · Acceso',
      title: 'Entrar como Bodega Don José',
      window: 'tienda',
      route: '/login',
      login: TIENDA,
      ...demoSlot('00:00', '01:00'),
      guideImage: '/assets/demo/steps/paso-01.png',
      guideCaption: 'Recuadro rojo: perfil Tienda, usuario, clave y botón Iniciar sesión.',
      say: `Buenos días, profesor. Soy [tu nombre]. Hoy, ${d.todayNatural}, le voy a mostrar cómo Bodega Don José vende a crédito y cobra en Credi. Tienda registra y cobra, Cliente revisa su cuenta y Admin. supervisa. Antes de ingresar le muestro dónde se afilia una tienda y dónde se pide el RUC de once dígitos.`,
      terms: ['Ley 27291'],
      actions: [
        {
          id: 'abrir',
          do: 'En /login, señala los tres perfiles: Tienda, Cliente y Admin.',
          show: ['Perfiles: Tienda · Cliente · Admin.'],
        },
        {
          show: [
            "RUC · 11 dígitos"
          ],
          id: "afiliacion",
          do: "Abre Afiliar mi tienda y señala el campo RUC de 11 dígitos.",
          requiresGuest: true
        },
        {
          id: 'credenciales',
          do: 'Regresa a /login, elige "Tienda", ingresa las credenciales sin marcar "Recordar sesión" y pulsa "Iniciar sesión".',
          fields: [
            { label: 'Perfil', value: 'Tienda' },
            { label: 'Usuario o correo', value: TIENDA.user },
            { label: 'Contraseña', value: TIENDA.password },
          ],
          press: 'Iniciar sesión',
          show: [],
        },
      ],
      show: [`Bodega Don José · Fecha operativa ${d.todayFull}`],
      ifAsked: [
        {
          q: '¿Con qué fecha trabaja el sistema?',
          a: `Con el reloj operativo real de Lima (${d.todayFull}), sincronizado entre servidor y navegador para alinear cortes, vencimientos e intereses.`,
        },
      ],
      covers: ['Acceso por roles'],
    },
    {
      id: 'paso-02',
      section: 'Tienda · Cartera',
      title: 'Cartera y Exigible hoy',
      window: 'tienda',
      route: '/store/clients',
      ...demoSlot('01:00', '02:15'),
      guideImage: '/assets/demo/steps/paso-02.png',
      guideCaption: 'Recuadro rojo: Exigible hoy de María (S/ 143.19, atraso 5 d) y Bloqueado de Jorge (S/ 313.74).',
      say: `Esta es la cartera de los siete clientes. María Mendoza venció el ${d.mariaDueNatural}: lleva cinco días de atraso y hoy debe ciento cuarenta y tres soles con diecinueve céntimos. Jorge Benítez aparece bloqueado por superar treinta días. Elena Vargas, Luis Paredes, Carlos Ramos y Miguel Castillo están al día. Patricia Salazar compra en dólares. Al activar Con atraso quedan a la vista los clientes con pagos vencidos.`,
      terms: ['Exigible hoy', 'Vencido / con atraso', 'Bloqueo'],
      actions: [
        {
          id: 'abrir',
          do: 'En /store/clients, señala las tarjetas de María, Jorge, Elena, Luis, Carlos, Patricia (USD) y Miguel.',
          show: [
            'María Mendoza (CLI-001): Exigible hoy S/ 143.19 · 5 d atraso',
            'Jorge Benítez (CLI-003): S/ 313.74 · Bloqueado',
            'Elena y Luis: S/ 0.00 · Al día',
          ],
        },
        {
          id: 'con-atraso',
          do: 'Toca el filtro "Con atraso" para aislar morosos y regresa a "Todos".',
          show: ['Filtro Con atraso -> María S/ 143.19'],
        },
      ],
      show: [
        'María Mendoza: S/ 143.19 exigible (5 d atraso)',
        'Jorge Benítez: S/ 313.74 bloqueado',
        'Elena y Luis: S/ 0.00 al día',
      ],
      ifAsked: [
        {
          q: '¿Por qué María debe S/ 143.19 hoy si su deuda total es S/ 425.17?',
          a: `Porque hoy solo es exigible la lista que venció el ${d.mariaDueFull} (S/ 143.19). Sus cuotas futuras de S/ 281.98 todavía no vencen y no generan mora.`,
        },
      ],
      covers: ['Prueba 8', 'Verificación f'],
    },
    {
      section: "Tienda · Cartera",
      title: "Dar de alta a Celia Torres",
      window: "tienda",
      route: "/store/clients/new",
      guideCaption: "Prueba las ayudas junto a los campos y deja visibles los mensajes de tope antes de corregir las tasas.",
      say: "Voy a dar de alta a Celia Torres, una clienta nueva de la bodega. Los botones de ayuda explican qué dato va en cada campo. Si pongo quinientos por ciento de compensatorio o treinta y seis por ciento de mora, el formulario me marca el exceso al salir del campo. Corrijo las tasas y guardo con la aceptación electrónica de la Ley 27291.",
      terms: [
        "Tope BCRP",
        "Ley 27291"
      ],
      mutates: true,
      actions: [
        {
          id: "abrir",
          do: "Pulsa Nuevo cliente y abre uno de los botones de ayuda junto a DNI o Tasa compensatoria.",
          show: []
        },
        {
          id: "datos",
          do: "Ingresa los datos de Celia y deja PEN, línea de S/ 500.00 y hasta tres cuotas.",
          fields: [
            {
              label: "DNI / CE",
              value: "70000008"
            },
            {
              label: "Nombres",
              value: "Celia"
            },
            {
              label: "Apellidos",
              value: "Torres"
            },
            {
              label: "Teléfono",
              value: "900000008"
            },
            {
              label: "Usuario",
              value: "celia.demo08"
            }
          ],
          show: []
        },
        {
          id: "tope-compensatorio",
          do: "Deja la tasa efectiva anual y escribe 500. Sal del campo para ver el rechazo.",
          fields: [
            {
              label: "Tasa compensatoria",
              value: "Efectiva · Anual · 500"
            }
          ],
          show: []
        },
        {
          id: "tope-moratorio",
          do: "Escribe 36 en la tasa de mora efectiva anual y sal del campo.",
          fields: [
            {
              label: "Tasa moratoria",
              value: "Efectiva · Anual · 36"
            }
          ],
          show: []
        },
        {
          id: "guardar",
          do: "Corrige ambas tasas, verifica la aceptación de la Ley 27291 y guarda. Vuelve al listado para mostrar el código sin compartir la clave temporal.",
          fields: [
            {
              label: "Tasa compensatoria",
              value: "Efectiva · Anual · 18.50"
            },
            {
              label: "Tasa moratoria",
              value: "Efectiva · Anual · 3.50"
            }
          ],
          press: "Guardar y activar crédito",
          show: [
            "Celia Torres · CLI-008"
          ]
        }
      ],
      show: [
        "Ayuda junto a los campos",
        "Rechazo de 500% y 36%",
        "Celia Torres · CLI-008"
      ],
      id: "paso-03",
      guideImage: "/assets/demo/steps/paso-03.png",
      ...demoSlot('02:15', '03:45'),
    },
    {
      id: 'paso-04',
      section: 'Tienda · Condiciones',
      title: "Tasas de Elena y topes de Patricia",
      window: 'tienda',
      route: '/store/clients/33333333-3333-4333-8333-000000000004/edit',
      ...demoSlot('03:45', '04:45'),
      guideImage: '/assets/demo/steps/paso-04.png',
      guideCaption: 'Recuadro rojo: TNA 24 % cap. diaria -> TEA 27.1147500 %, TEM 2.0194542 % y sello tope BCRP.',
      say: "Elena Vargas tiene una tasa nominal anual de veinticuatro por ciento con capitalización diaria. Al pasarla a efectiva anual, leo veintisiete punto uno uno cuatro siete cinco cero cero por ciento. La mensual es dos punto cero uno nueve cuatro cinco cuatro dos por ciento. Ahora abro la ficha de Patricia Salazar. Para el periodo del caso, en dólares el tope compensatorio es ciento tres punto uno cuatro y el moratorio es quince punto cuatro siete por ciento.",
      terms: ['TNA', 'TEA', 'TEM', 'Tope BCRP'],
      profCheck: [
        "Deja abierta la sección Tasas de Elena. Dicta TNA 24%, capitalización diaria y base 360.",
        "Lee TEA 27.1147500% y TEM 2.0194542%.",
        "En la ficha de Patricia, muestra los topes USD de la vigencia del caso.",
      ],
      actions: [
        {
          id: 'abrir',
          do: 'Pulsa "Editar" en la tarjeta de Elena Vargas (CLI-004).',
          show: [],
        },
        {
          id: 'tasas',
          do: 'Baja a "Tasas pactadas" y señala TNA 24 % cap. diaria, TEA 27.1147500 %, TEM 2.0194542 % y el sello BCRP.',
          show: [
            'TNA 24 % cap. diaria -> TEA 27.1147500 %',
            'TEM equivalente (360/30): 2.0194542 %',
            'Dentro del tope BCRP vigente (114.68 %)',
          ],
        },
        {
          show: [
            "USD · compensatorio 103.14% · mora 15.47%"
          ],
          id: "patricia",
          do: "Abre la ficha de Patricia Salazar, confirma USD y señala ambos topes BCRP."
        },
      ],
      show: ['TNA 24 % diaria -> TEA 27.1147500 %', 'TEM 2.0194542 %', 'Tope BCRP 114.68 % OK'],
      ifAsked: [
        {
          q: '¿Cómo se convierte la TNA de Elena a TEA y TEM?',
          a: 'Con año comercial de 360 días: TEA = (1 + 0.24 / 360)^360 - 1 = 27.1147500 %, y TEM = (1 + TEA)^(30 / 360) - 1 = 2.0194542 %.',
        },
      ],
      covers: ['Prueba 3'],
    },
    {
      id: 'paso-05',
      section: 'Tienda · Catálogo',
      title: 'Catálogo, doble precio y estado Agotado',
      window: 'tienda',
      route: '/store/catalog',
      ...demoSlot('04:45', '06:00'),
      guideImage: '/assets/demo/steps/paso-05.png',
      guideCaption: "Señala los filtros de estado y los dos precios de la cocina ELE-002.",
      say: "En Activos paso de página y comparo el precio al contado con el de crédito. En Agotados está el néctar BEB-003. Las otras pestañas sirven para revisar los productos dados de baja o todo el catálogo. Voy a buscar la cocina de cuatro hornillas. Cuesta cuatrocientos veinte soles a crédito y puedo actualizar su proveedor sin tocar los precios.",
      terms: ['Producto agotado', 'Pago único'],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Catálogo", señala las pestañas Activos / Agotados (BEB-003) / Dados de baja y los dobles precios.',
          show: ['Pestañas Activos · Agotados (BEB-003) · Dados de baja', 'ELE-003: Contado S/ 510 · Crédito S/ 540'],
        },
        {
          show: [],
          id: "estados",
          do: "Recorre Activos, Agotados (BEB-003), Dados de baja y Todos. Muestra el control de página y una foto."
        },
        {
          id: 'ele-002',
          do: 'Busca "ELE-002" para mostrar la cocina de cuatro hornillas (S/ 420.00 a crédito).',
          fields: [{ label: 'Buscar', value: 'ELE-002' }],
          show: ['ELE-002: Contado S/ 395.00 · Crédito S/ 420.00'],
        },
        {
          show: [
            "ELE-002 · S/ 420.00 a crédito"
          ],
          id: "proveedor",
          do: "Abre Editar en ELE-002, completa Marca como Sin marca y actualiza el proveedor. Mantén ambos precios.",
          fields: [
            {
              label: "Marca",
              value: "Sin marca"
            },
            {
              label: "Proveedor",
              value: "Distribuidora Norte"
            }
          ],
          press: "Guardar producto"
        },
      ],
      show: ["Activos · Agotados · Dados de baja · Todos","BEB-003 agotado","ELE-002 · contado y crédito"],
      covers: ['Prueba 2'],
      mutates: true,
    },
    {
      section: "Tienda · Vender",
      title: "Tres controles antes de vender",
      window: "tienda",
      route: "/store/pos",
      guideCaption: "Señala el exceso de línea de Carlos con dos unidades del frigobar.",
      say: "Primero busco el néctar. La bodega lo tiene en el catálogo, pero está agotado y el botón de agregar está deshabilitado. Carlos Ramos está al día, aunque dos frigobares suman mil ochenta soles y su línea es de ochocientos. Con el botón menos corrijo la cantidad sin vaciar el carrito. Con Jorge Benítez el motivo es otro: tiene más de treinta días de atraso y el sistema bloquea nuevas ventas.",
      terms: [
        "Línea de crédito y disponible",
        "Bloqueo"
      ],
      actions: [
        {
          id: "abrir",
          do: "Abre Vender y selecciona a Carlos Ramos.",
          show: []
        },
        {
          id: "agotado",
          do: "Busca BEB-003 y comprueba que Agotado impide agregarlo.",
          fields: [
            {
              label: "Buscar producto",
              value: "BEB-003"
            }
          ],
          show: []
        },
        {
          id: "exceso",
          do: "Agrega ELE-003 a Carlos y sube la cantidad a dos.",
          fields: [
            {
              label: "Cliente",
              value: "Carlos Ramos"
            },
            {
              label: "Buscar producto",
              value: "ELE-003"
            },
            {
              label: "Cantidad (fila del carrito)",
              value: "2"
            }
          ],
          show: [
            "S/ 1,080.00 > S/ 800.00"
          ]
        },
        {
          id: "ajuste",
          do: "Usa menos para volver a una unidad, más para reproducir el rechazo y menos para dejar una unidad.",
          show: []
        },
        {
          id: "jorge",
          do: "Selecciona a Jorge Benítez y muestra el aviso de bloqueo. Vacía el carrito antes de pasar a Elena.",
          fields: [
            {
              label: "Cliente",
              value: "Jorge Benítez"
            }
          ],
          show: [
            "Bloqueado por atraso mayor a 30 días"
          ]
        }
      ],
      show: [
        "BEB-003 · Agotado",
        "Carlos · línea insuficiente",
        "Jorge · bloqueado"
      ],
      id: "paso-06",
      guideImage: "/assets/demo/steps/paso-06.png",
      ...demoSlot('06:00', '07:15'),
    },
    {
      id: 'paso-07',
      section: 'Tienda · Vender',
      title: 'Venta en 3 cuotas con gracia total',
      window: 'tienda',
      route: '/store/pos',
      ...demoSlot('07:15', '09:00'),
      guideImage: '/assets/demo/steps/paso-07.png',
      guideCaption: 'Recuadro rojo: periodo de gracia, capital P\', 3 cuotas constantes, TCEA del cronograma y Registrar compra.',
      say: "Elena Vargas se lleva una canasta de ciento ochenta soles en tres cuotas. Durante la gracia total todavía no paga ninguna cuota. Ese plazo sí genera interés compensatorio, que se suma al capital. Dejo abierto el cronograma para que podamos repetir el cálculo. Leo los días de gracia, el capital luego de la gracia, la tasa mensual, las cuotas y la TCEA de estas fechas. Al final señalo el saldo de cero.",
      terms: ['Periodo de gracia', "P'", 'Método francés', 'TCEA'],
      profCheck: [
        "Deja abierta Auditoría financiera y el cronograma completo antes de registrar.",
        "Dicta S/ 180.00, TNA 24% con capitalización diaria, TEM 2.0194542% y tres cuotas.",
        "Lee los días de gracia, P prima, las cuotas, el saldo final y la TCEA del día.",
        "Referencia 02 y 03/12/2026: 25 días, P prima S/ 183.02, 3 × S/ 63.49, saldo S/ 0.00 y TCEA 26.7691901%.",
      ],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Vender" (/store/pos).',
          show: [],
        },
        {
          id: 'cliente',
          do: 'Selecciona a Elena Vargas en "Cliente".',
          fields: [{ label: 'Cliente', value: 'Elena Vargas' }],
          show: [],
        },
        {
          id: 'producto',
          do: 'Agrega "CAN-001", elige "En cuotas", "3" cuotas y deja el periodo de gracia en "Sí".',
          fields: [
            { label: 'Buscar producto', value: 'CAN-001' },
            { label: 'Modalidad de pago', value: 'En cuotas' },
            { label: 'Numero de cuotas', value: '3' },
            { label: 'Aplicar periodo de gracia hasta pago del ciclo', value: 'Sí' },
          ],
          show: ['Capital S/ 180.00 · 3 cuotas · Gracia hasta el pago del ciclo'],
        },
        {
          id: 'auditoria',
          do: 'Abre "Auditoría financiera (Método francés)" y señala P\', las 3 cuotas del cronograma y la TCEA.',
          show: [
            "P' capitalizado con TED diaria",
            '3 cuotas del cronograma (Método francés) · Saldo final 0.00',
            'TCEA calculada sobre fechas reales (base 360)',
          ],
        },
        {
          id: 'registrar',
          do: 'Pulsa "Registrar compra a credito" y muestra el ticket REC-9106.',
          press: 'Registrar compra a credito',
          show: ['Compra registrada · Ticket REC-9106'],
        },
      ],
      show: ['Capital S/ 180.00 -> P\'', '3 cuotas del cronograma · Saldo 0.00', 'Ticket REC-9106'],
      ifAsked: [
        {
          q: '¿Por qué la TCEA es distinta a la TEA pactada?',
          a: 'Porque la TCEA es la TIR anualizada (base 360) de todos los flujos de caja en sus fechas exactas, incluyendo el periodo de gracia inicial; aquí no hay comisiones ni seguros.',
        },
      ],
      covers: ['Prueba 5', 'Verificación b'],
      mutates: true,
    },
    {
      section: "Tienda · Vender",
      title: "Pago único de Carlos",
      window: "tienda",
      route: "/store/pos",
      guideCaption: "Muestra el pago único, la fecha del ciclo y el capital de la licuadora.",
      say: "Ahora Carlos Ramos lleva una licuadora de doscientos cuarenta soles a crédito. Elige pago único de fin de mes, así que dejamos que Credi muestre la fecha de pago de su ciclo y el interés previsto. Guardo el número de ticket porque volveremos sobre esa misma compra para liquidarla hoy.",
      mutates: true,
      actions: [
        {
          id: "abrir",
          do: "Abre Vender con el carrito vacío.",
          show: []
        },
        {
          id: "cliente",
          do: "Selecciona a Carlos Ramos.",
          fields: [
            {
              label: "Cliente",
              value: "Carlos Ramos"
            }
          ],
          show: []
        },
        {
          id: "producto",
          do: "Agrega ELE-001 y elige Pago único de fin de mes.",
          fields: [
            {
              label: "Buscar producto",
              value: "ELE-001"
            }
          ],
          show: []
        },
        {
          id: "registrar",
          do: "Registra la compra y señala el comprobante. Conserva REC-9107 para Cobrar.",
          press: "Registrar compra a crédito",
          show: [
            "REC-9107 · Capital S/ 240.00"
          ]
        }
      ],
      show: [
        "ELE-001 · S/ 240.00",
        "Pago único · REC-9107"
      ],
      id: "paso-08",
      guideImage: "/assets/demo/steps/paso-08.png",
      ...demoSlot('09:00', '10:15'),
    },
    {
      id: 'paso-09',
      section: 'Tienda · Listas al corte',
      title: 'Listas al corte en vivo',
      window: 'tienda',
      route: '/store/cutoffs',
      ...demoSlot('10:15', '11:30'),
      guideImage: '/assets/demo/steps/paso-09.png',
      guideCaption: `Recuadro rojo: corte ${d.luisCutoffShort} de Luis (S/ 128.14) y corte ${d.mariaCutoffShort} de María (S/ 142.78 -> S/ 143.19).`,
      say: `Luis Paredes compró en dos fechas distintas. Selecciono el corte del ${d.luisCutoffNatural}, con pago el ${d.luisDueNatural}, y lo genero. El capital es ciento veintisiete soles con diez céntimos. El interés suma un sol con cuatro céntimos. Luego abro el corte de María para ver cómo el total pasa de ciento cuarenta y dos con setenta y ocho a ciento cuarenta y tres con diecinueve por los cinco días de atraso.`,
      terms: ['Corte', 'Lista al corte', 'Compensatorio por atraso'],
      profCheck: [
        "Deja abierto el detalle de Luis. Dicta capital S/ 127.10, interés S/ 1.04 y total S/ 128.14.",
        "En María señala el total emitido S/ 142.78 y el exigible S/ 143.19.",
      ],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Listas al corte" (/store/cutoffs).',
          show: [],
        },
        {
          id: 'ciclo-luis',
          do: `Elige el corte "${d.luisCutoffFull}", pulsa "Actualizar corte" y abre a Luis Paredes (CLI-005).`,
          fields: [{ label: 'Corte', value: d.luisCutoffFull }],
          press: `Actualizar corte del ${d.luisCutoffFull}`,
          show: [`Luis (CLI-005): S/ ${LUIS.capital} + S/ ${LUIS.interes} = S/ ${LUIS.total} al ${d.luisDueShort}`],
        },
        {
          id: 'ciclo-maria',
          do: `Cambia al corte "${d.mariaCutoffFull}" y abre la fila de María Mendoza (CLI-001).`,
          fields: [{ label: 'Corte', value: d.mariaCutoffFull }],
          show: [`María (${d.mariaCutoffShort}): emitida S/ 142.78 -> hoy S/ 143.19 (5 d atraso)`],
        },
      ],
      show: [`Luis (${d.luisCutoffShort}): S/ ${LUIS.total}`, `María (${d.mariaCutoffShort}): S/ 142.78 -> S/ 143.19 hoy`],
      covers: ['Prueba 8'],
      mutates: true,
    },
    {
      id: 'paso-10',
      section: 'Tienda · Cuentas',
      title: 'Estado de cuenta de María',
      window: 'tienda',
      route: '/store/accounts',
      ...demoSlot('11:30', '12:45'),
      guideImage: '/assets/demo/steps/paso-10.png',
      guideCaption: `Recuadro rojo: Exigible hoy S/ 143.19, Por vencer ${d.mariaNextDueShort} S/ 128.61, desglose y botones PDF / WhatsApp.`,
      say: `En la cuenta de María Mendoza, los ciento cuarenta y tres soles con diecinueve céntimos son lo que puede cobrar la bodega hoy. Los ciento veintiocho con sesenta y uno vencen el ${d.mariaNextDueNatural}. Bajo al desglose y señalo el PDF y WhatsApp. Abro la cuenta de Patricia Salazar. El capital del ticket REC-9072 es de noventa y ocho dólares. La deuda contractual al vencimiento es de noventa y nueve dólares con cuarenta y cinco centavos. La liquidación de hoy depende de los días transcurridos.`,
      terms: ['Exigible hoy', 'Por vencer', 'Deuda total'],
      profCheck: [
        "Deja abierto el desglose de María. Dicta capital S/ 138.03, compensatorio al corte S/ 4.75, compensatorio de atraso S/ 0.34 y mora S/ 0.07.",
        "Total exigible S/ 143.19. Por vencer S/ 128.61.",
        "Patricia (CLI-006, REC-9072): capital USD 98.00, deuda contractual al vencimiento USD 99.45. La liquidación de hoy depende de los días transcurridos.",
      ],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Cuentas" (/store/accounts).',
          show: [],
        },
        {
          id: 'maria',
          do: 'Selecciona a María Mendoza y señala Exigible hoy S/ 143.19, Por vencer, el desglose y los botones PDF / WhatsApp.',
          fields: [{ label: 'Cliente consultado', value: 'María Mendoza' }],
          show: [
            'TOTAL A PAGAR HOY: S/ 143.19',
            `Por vencer ${d.mariaNextDueFull}: S/ 128.61`,
            'Desglose: Mora 0.07 · Comp. 5.09 · Capital 138.03',
          ],
        },
        {
          show: [
            "Patricia Salazar (CLI-006) · REC-9072 · capital USD 98.00 · al vencimiento USD 99.45"
          ],
          id: "patricia",
          do: "Abre el detalle de cuenta de Patricia Salazar y señala el capital y la deuda contractual al vencimiento."
        },
      ],
      show: ['Exigible hoy: S/ 143.19', `Por vencer ${d.mariaNextDueShort}: S/ 128.61`, 'PDF y WhatsApp'],
      covers: ['Prueba 8', 'Verificación e'],
    },
    {
      id: 'paso-11',
      section: 'Cliente · Portal',
      title: 'Portal de María (espejo cliente)',
      window: 'cliente',
      route: '/login',
      login: MARIA,
      ...demoSlot('12:45', '14:00'),
      guideImage: '/assets/demo/steps/paso-11.png',
      guideCaption: `Recuadro rojo: /client/account mostrando exactamente S/ 143.19 hoy y S/ 128.61 al ${d.mariaNextDueShort}.`,
      say: "Esta es la pestaña de María Mendoza. Su sesión sigue abierta por separado de la tienda. En Mi cuenta se ve el saldo a pagar hoy. En Mis compras puede abrir los tickets y en Mis pagos puede revisar los comprobantes. Después del cobro volvemos a buscar el recibo nuevo.",
      terms: ['Línea de crédito y disponible', 'Por vencer'],
      actions: [
        {
          id: 'pestana',
          do: 'Cambia a la pestaña "María" en /login.',
          show: [],
        },
        {
          id: 'credenciales',
          do: 'Elige perfil "Cliente", ingresa las credenciales de María y pulsa "Iniciar sesión".',
          fields: [
            { label: 'Perfil', value: 'Cliente' },
            { label: 'Usuario o correo', value: MARIA.user },
            { label: 'Contraseña', value: MARIA.password },
          ],
          press: 'Iniciar sesión',
          show: [],
        },
        {
          id: 'resumen',
          do: `Señala "Debes pagar hoy S/ 143.19", "Por vencer S/ 128.61 · ${d.mariaNextDueFull}" y disponible S/ 74.83.`,
          show: [
            'Debes pagar hoy: S/ 143.19',
            `Por vencer ${d.mariaNextDueFull}: S/ 128.61`,
            'Disponible: S/ 74.83 / 500.00',
          ],
        },
        {
          show: [
            "/client/purchases"
          ],
          id: "compras",
          do: "Abre Mis compras y señala los tickets de María."
        },
        {
          show: [
            "/client/payments"
          ],
          id: "pagos",
          do: "Abre Mis pagos y muestra sus comprobantes."
        },
      ],
      show: [`Portal María = Tienda: S/ 143.19 hoy · S/ 128.61 el ${d.mariaNextDueShort}`],
      covers: ['Prueba 9', 'Verificación e'],
    },
    {
      id: 'paso-12',
      section: 'Tienda · Cobrar',
      title: 'Cobrar a María por Yape (Art. 1257)',
      window: 'tienda',
      route: '/store/collections',
      ...demoSlot('14:00', '15:30'),
      guideImage: '/assets/demo/steps/paso-12.png',
      guideCaption: 'Recuadro rojo: Yape/Plin, OP-778219 y orden de imputación Mora 0.07 -> Comp. 5.09 -> Capital 138.03.',
      voucherImage: '/assets/demo/vouchers/yape-maria-143-19.png',
      voucherLabel: 'Voucher Yape · S/ 143.19 · OP-778219',
      say: "María Mendoza paga por Yape los ciento cuarenta y tres soles con diecinueve céntimos vencidos. Muestro el voucher y registro la operación OP-778219. El compensatorio de atraso y la mora corren en paralelo. Al imputar el pago van primero siete céntimos de mora, luego cinco soles con nueve céntimos de compensatorio y ciento treinta y ocho soles con tres céntimos de capital. El exigible queda en cero. Al recargar el portal de María, su recibo aparece en Mis pagos.",
      terms: ['Art. 1221 C.C.', 'Art. 1257 C.C.', 'Interés moratorio (mora)'],
      profCheck: [
        "Deja a la vista el desglose antes de cobrar. Dicta S/ 143.19 íntegros (art. 1221).",
        "Art. 1257: mora S/ 0.07, compensatorio S/ 5.09 y capital S/ 138.03. Aquí no hay gastos ni comisiones.",
      ],
      actions: [
        {
          id: 'abrir',
          do: 'Vuelve a "Tienda" y abre "Cobrar" (/store/collections).',
          show: [],
        },
        {
          id: 'maria',
          do: 'Busca y selecciona a María Mendoza (DNI 72819043).',
          fields: [{ label: 'Cliente a cobrar', value: 'María Mendoza' }],
          show: ['Imputación: Mora S/ 0.07 -> Comp. S/ 5.09 -> Capital S/ 138.03'],
        },
        {
          id: 'yape',
          do: 'Muestra el voucher Yape preparado, elige "Yape / Plin", ingresa OP-778219 y registra el cobro.',
          fields: [
            { label: 'Medio de pago', value: 'Yape / Plin' },
            { label: 'N.º de operación', value: 'OP-778219' },
          ],
          press: 'Registrar cobro y emitir comprobante',
          show: ['Comprobante emitido · OP-778219 · Disponible S/ 218.02'],
        },
        {
          id: 'portal',
          window: 'cliente',
          do: 'Cambia a la pestaña "María" y recarga (F5) para confirmar S/ 0.00 exigible hoy.',
          show: [`Portal María actualizado: S/ 0.00 hoy · S/ 128.61 al ${d.mariaNextDueShort}`],
        },
        {
          show: [
            "S/ 143.19 · OP-778219"
          ],
          id: "recibo",
          window: "cliente",
          do: "En Mis pagos, abre el nuevo recibo de María y señala el importe y la operación."
        },
      ],
      show: [
        'Imputación: Mora 0.07 -> Comp. 5.09 -> Capital 138.03',
        'Yape OP-778219 · S/ 143.19',
        'Portal María: S/ 0.00 hoy',
      ],
      ifAsked: [
        {
          q: '¿Por qué no se permite cobrar un abono parcial de la lista vencida?',
          a: 'Por el principio de pago íntegro del Art. 1221 del Código Civil: el acreedor exige el total exigible del ciclo cerrado.',
        },
      ],
      covers: ['Prueba 6a', 'Prueba 8'],
      mutates: true,
    },
    {
      id: 'paso-13',
      section: 'Tienda · Cobrar',
      title: 'Pago anticipado de Elena (Plin)',
      window: 'tienda',
      route: '/store/collections',
      ...demoSlot('15:30', '17:00'),
      guideImage: '/assets/demo/steps/paso-13.png',
      guideCaption: "Muestra el total y el ahorro del día en REC-9105. Después comprueba cero días en REC-9107.",
      voucherImage: '/assets/demo/vouchers/plin-elena-241-44.png',
      voucherLabel: 'Voucher de referencia · Plin OP-884310',
      say: `Elena Vargas compró el ${d.elenaPurchaseNatural}. Ya pasaron nueve días. Leo cuánto interés se devengó y cuánto ahorra frente a esperar al vencimiento. Confirmo con el voucher Plin OP-884310. Luego busco el REC-9107 que registré para Carlos Ramos hace unos minutos. Como han pasado cero días, paga exactamente doscientos cuarenta soles, con cero interés.`,
      terms: ['Pago anticipado (liquidación)', 'TED'],
      profCheck: [
        "Elena: deja abierto REC-9105. Dicta S/ 240.00 de capital, nueve días y los importes visibles del día.",
        "Referencia 02 y 03/12/2026: S/ 241.44 hoy frente a S/ 245.50 al vencimiento. Ahorro S/ 4.06.",
        "Carlos: deja abierto REC-9107 y dicta cero días, S/ 0.00 de interés y S/ 240.00 a cobrar.",
      ],
      actions: [
        {
          id: 'elena',
          do: 'Vuelve a "Tienda" ("Siguiente cobranza") y selecciona a Elena Vargas (DNI 46829105).',
          fields: [{ label: 'Cliente a cobrar', value: 'Elena Vargas' }],
          show: ['REC-9105 (9 días): total y ahorro frente al vencimiento en pantalla'],
        },
        {
          id: 'liquidar',
          do: 'Pulsa "Liquidar anticipadamente", abre el voucher Plin, elige "Yape / Plin", ingresa OP-884310 y confirma.',
          fields: [
            { label: 'Medio de pago', value: 'Yape / Plin' },
            { label: 'N.º de operación', value: 'OP-884310' },
          ],
          press: 'Confirmar liquidación',
          show: ['Liquidación confirmada · OP-884310'],
        },
        {
          show: [
            "REC-9107 · 0 días · S/ 0.00 de interés · S/ 240.00"
          ],
          id: "carlos",
          do: "Busca a Carlos Ramos y elige REC-9107. Comprueba cero días y confirma por efectivo.",
          fields: [
            {
              label: "Cliente a cobrar",
              value: "Carlos Ramos"
            }
          ],
          press: "Confirmar liquidación"
        },
      ],
      show: ["Elena · REC-9105 · 9 días · Plin OP-884310","Carlos · REC-9107 · 0 días · S/ 240.00"],
      covers: ['Prueba 7'],
      mutates: true,
    },
    {
      id: 'paso-14',
      section: 'Tienda · Simulador',
      title: 'Simulador financiero exacto',
      window: 'tienda',
      route: '/store/simulator',
      ...demoSlot('17:00', '18:00'),
      guideImage: '/assets/demo/steps/paso-14.png',
      guideCaption: 'Recuadro rojo: TNA 36% diaria, TEA 43.3071610% y cronograma al céntimo. La última cuota puede ajustarse para dejar saldo cero.',
      say: "En el simulador parto de quinientos soles, tres cuotas y sin gracia. Ingreso una nominal anual de treinta y seis por ciento con capitalización diaria. La efectiva anual que aparece se lee cuarenta y tres punto tres cero siete uno seis uno cero por ciento. Dejo el cronograma para comprobar los céntimos de cada fila y el saldo final.",
      terms: ['TNA', 'TEA', 'Año comercial 360/30 y redondeo'],
      profCheck: [
        "Deja seleccionado cálculo libre: S/ 500.00, tres cuotas, sin gracia y TNA 36% con capitalización diaria.",
        "Dicta TEA 43.3071610%. Señala cuota, interés, amortización y saldo final del cronograma.",
      ],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Simulador" (/store/simulator) en modo libre.',
          show: [],
        },
        {
          id: 'calcular',
          do: 'Configura Nominal · Anual · 36, monto 500, 3 cuotas, sin gracia y pulsa "Calcular cronograma".',
          fields: [
            { label: 'Tipo tasa · Plazo tasa · Tasa (%)', value: 'Nominal · Anual · 36' },
            { label: 'Monto', value: '500' },
            { label: 'Cuotas', value: '3' },
            { label: 'Aplicar dias de gracia del ciclo', value: 'No' },
          ],
          press: 'Calcular cronograma',
          show: ['TNA 36 % cap. diaria -> TEA 43.3071610 %', 'Método francés exacto al céntimo (360/30)'],
        },
      ],
      show: ['TNA 36 % diaria -> TEA 43.3071610 %', 'Método francés exacto al céntimo'],
      covers: ['Verificación c'],
    },
    {
      id: 'paso-15',
      section: 'Admin · Plataforma y cierre',
      title: "Panel Admin. y topes BCRP",
      window: 'admin',
      route: '/admin/rate-caps',
      login: ADMIN,
      ...demoSlot('18:00', '19:15'),
      guideImage: '/assets/demo/steps/paso-15.png',
      guideCaption: "Señala los topes BCRP de PEN y USD y los accesos a Bodegas y Usuarios.",
      say: `En Admin. puedo consultar las bodegas afiliadas y los usuarios. Abro Topes BCRP para mostrar cuánto se puede cobrar por moneda y vigencia. El periodo de referencia de este caso es del ${BCRP_WINDOW_LABEL}.`,
      terms: ['Tope BCRP', 'Interés moratorio (mora)'],
      actions: [
        {
          id: 'pestana',
          requiresGuest: true,
          do: 'Abre una tercera pestaña limpia en Ventana 1 y ve a /login.',
          show: [],
        },
        {
          id: 'login',
          do: 'Elige "Admin.", ingresa las credenciales de administrador y pulsa "Iniciar sesión".',
          fields: [
            { label: 'Perfil', value: 'Admin.' },
            { label: 'Usuario o correo', value: ADMIN.user },
            { label: 'Contraseña', value: ADMIN.password },
          ],
          press: 'Iniciar sesión',
          show: [],
        },
        {
          show: [
            "/admin/stores"
          ],
          id: "bodegas",
          do: "En Bodegas señala Bodega Don José y su estado."
        },
        {
          show: [
            "/admin/users"
          ],
          id: "usuarios",
          do: "Abre Usuarios y señala los roles de tienda y cliente."
        },
        {
          id: 'topes',
          do: `Abre "Topes BCRP" (/admin/rate-caps) y señala 114.68 % / 17.20 % (${BCRP_WINDOW_LABEL}).`,
          show: [`Topes BCRP (${BCRP_WINDOW_LABEL}): 114.68 % comp. · 17.20 % mora`],
        },
      ],
      show: ["Bodegas · Usuarios · Topes BCRP","PEN y USD"],
      ifAsked: [
        {
          q: '¿Dónde reside el motor matemático y qué precisión usa?',
          a: 'En credi-backend (FinancialEngine, CutoffOverdueCalculator y PaymentAllocationService) usando BigDecimal en base comercial 360/30 con redondeo HALF_UP a céntimos.',
        },
      ],
      covers: ['Prueba 1', 'Prueba 10'],
    },
    {
      section: "Admin. · Cierre",
      title: "Bitácora y cierre",
      window: "admin",
      route: "/admin/audit",
      guideCaption: "Busca los eventos de hoy y señala quién hizo cada operación.",
      say: "Cierro con la bitácora. Aquí puedo rastrear quién dio de alta a Celia, quién registró las ventas y quién hizo los cobros. Los registros se consultan desde el panel. En el menú también están Mi perfil, Cambiar clave y Ayuda. Gracias, profesor. Con eso terminamos el recorrido.",
      actions: [
        {
          id: "auditoria",
          do: "Abre Auditoría y consulta la fecha de hoy. Señala las operaciones generadas durante la exposición.",
          show: []
        },
        {
          id: "perfil",
          do: "Señala Mi perfil, Cambiar clave y Ayuda en el menú.",
          show: []
        },
        {
          id: "clave",
          do: "Muestra /cambiar-clave sin enviar el formulario y vuelve a la bitácora para cerrar.",
          show: []
        }
      ],
      show: [
        "Bitácora de altas, ventas, cortes y pagos de hoy",
        "Mi perfil · Cambiar clave · Ayuda"
      ],
      id: "paso-16",
      guideImage: "/assets/demo/steps/paso-16.png",
      ...demoSlot('19:15', '20:00'),
    },
    {
      id: 'extra-jorge-tasas',
      section: 'Extra · Integridad histórica',
      title: 'Editar tasas de Jorge mantiene su corte S/ 313.74',
      window: 'tienda',
      route: '/store/collections',
      extraOnly: true,
      optional: true,
      mutates: true,
      say:
        'Ante la pregunta de si cambiarle la tasa a un cliente altera deudas pasadas, usamos el caso de Jorge Benítez. '
        + 'Su lista vencida actual suma S/ 313.74 calculados con TEA 18.50 % y mora 3.50 %. Subimos sus tasas futuras a 30 % y 10 %, guardamos y al volver a Cobrar comprobamos que la deuda ya emitida sigue exactamente en S/ 313.74.',
      terms: ['Bloqueo', 'Lista al corte', 'Interés moratorio (mora)'],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Cobrar" (/store/collections).',
          show: [],
        },
        {
          id: 'total',
          do: 'Selecciona a Jorge Benítez (DNI 10928374) y anota S/ 313.74.',
          fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
          show: ['Antes: S/ 313.74 (TEA 18.50 % · Mora 3.50 %)'],
        },
        {
          id: 'editar',
          do: 'Abre "Editar" de Jorge (/store/clients/33333333-3333-4333-8333-000000000003/edit).',
          show: [],
        },
        {
          id: 'tasas',
          do: 'Cambia compensatoria a 30 % y moratoria a 10 %, y pulsa "Guardar cambios".',
          fields: [
            { label: 'Tasa compensatoria', value: '30' },
            { label: 'Tasa moratoria', value: '10' },
          ],
          press: 'Guardar cambios',
          show: ['Condiciones actualizadas a 30 % / 10 %'],
        },
        {
          id: 'volver',
          do: 'Vuelve a "Cobrar" (/store/collections).',
          show: [],
        },
        {
          id: 'jorge',
          do: 'Selecciona de nuevo a Jorge Benítez para confirmar que sigue en S/ 313.74.',
          fields: [{ label: 'Cliente a cobrar', value: 'Jorge Benítez' }],
          show: ['Después: sigue S/ 313.74 con TEA 18.50 % · Mora 3.50 %'],
        },
      ],
      show: ['Corte emitido de Jorge inalterado: S/ 313.74 antes y después'],
      covers: ['Prueba 6c', 'Verificación a'],
      minutes: 1.5,
    },
    {
      id: 'extra-sin-conexion',
      section: 'Extra · Resiliencia',
      title: 'Modo sin conexión y cálculo local idéntico',
      window: 'tienda',
      route: '/store/pos',
      extraOnly: true,
      optional: true,
      mutates: true,
      say:
        'Si se corta internet en la bodega, el vendedor no pierde la venta gracias a la cola offline y al motor local 360/30. '
        + 'Cortamos la red en DevTools, elegimos a Elena Vargas con datos cacheados y guardamos una venta de leche LAC-003 en Pago único en la cola local. '
        + 'Al restablecer la conexión, la venta se envía sola y el servidor vuelve a validar la línea antes de confirmar el ticket.',
      terms: ['Modo sin conexión', 'Año comercial 360/30 y redondeo'],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Vender" (/store/pos) y activa Network -> Offline en DevTools (F12).',
          show: ['Banner: Modo sin conexión activo'],
        },
        {
          id: 'cliente',
          do: 'Selecciona a Elena Vargas desde los datos locales.',
          fields: [{ label: 'Cliente', value: 'Elena Vargas' }],
          show: [],
        },
        {
          id: 'encolar',
          do: 'Agrega LAC-003 en Pago único y pulsa "Guardar compra en cola offline".',
          fields: [
            { label: 'Buscar producto', value: 'LAC-003' },
            { label: 'Modalidad de pago', value: 'Pago unico' },
          ],
          press: 'Guardar compra en cola offline',
          show: ['Cola offline: 1 pendiente'],
        },
        {
          id: 'online',
          do: 'Restaura Network -> "No throttling" y verifica que se sincronice el ticket.',
          show: ['Venta sincronizada · Ticket confirmado'],
        },
      ],
      show: ['Cola local · Ventana de sincronización de hasta 72 h'],
      covers: ['Modo offline'],
      minutes: 1.5,
    },
    {
      id: "extra-caso-replica",
      section: "Extra · Verificación académica",
      title: "Réplica del otro grupo",
      window: "tienda",
      extraOnly: true,
      optional: true,
      say: "En la réplica, el capital de ciento treinta y seis soles llega a ciento treinta y siete con veintinueve al corte, con una TEA compensatoria del treinta por ciento. A cinco días de atraso, sobre ese corte impago, la mora es de veintisiete céntimos con TEA del quince por ciento y de veintinueve céntimos con TNA del quince por ciento capitalizada a diario. Los totales son ciento treinta y ocho soles con siete y con nueve céntimos, respectivamente. Los veintiocho céntimos salen al usar la TNA diaria sobre el capital de ciento treinta y seis soles.",
      terms: [
        "Interés compensatorio",
        "Interés moratorio (mora)"
      ],
      profCheck: [
        "Capital S/ 136.00 · TEA compensatoria 30% · corte impago S/ 137.29.",
        "13/11/2026 a 26/11/2026: 13 días. Del vencimiento al 01/12/2026: 5 días.",
        "Compensatorio al corte S/ 1.29 y compensatorio de atraso S/ 0.51.",
        "Sobre el corte: mora S/ 0.27 con TEA 15% (total S/ 138.07) o S/ 0.29 con TNA 15% capitalizada a diario (total S/ 138.09).",
        "Con TNA 15% capitalizada a diario sobre el capital de S/ 136.00, la mora sería S/ 0.28."
      ],
      actions: [
        {
          id: "verificar",
          do: "Muestra la tarjeta y la prueba verifiesSenmacheOtherGroupCase136SolesTea30Mora15 de SenmacheCasesVerificationTest.",
          show: [
            "S/ 137.29 al vencimiento · S/ 138.07 al pagar"
          ]
        }
      ],
      show: [
        "Imputación: mora S/ 0.27, compensatorio S/ 1.80, capital S/ 136.00"
      ],
      minutes: 1.5
    },
  ];
}

/** Default presenter script anchored to today's Lima operational date. */
export const DEMO_SCRIPT: readonly DemoStep[] = buildDemoScript();
