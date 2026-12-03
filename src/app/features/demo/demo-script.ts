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

/**
 * Builds the presenter script anchored to the live Peru operational date (`America/Lima` today
 * or server `operationalDate`), matching ExpoBaselineRebaser offsets.
 * Contains preparation, 12 main defense steps totaling 10.0 minutes, and 4 extra Q&A steps.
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
          do: `Confirma "Servidor listo" y fecha ${d.todayFull} (si duerme, pulsa "Despertar servidor").`,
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
      targetTimeRange: '00:00 - 00:35',
      guideImage: '/assets/demo/steps/paso-01.png',
      guideCaption: 'Recuadro rojo: perfil Tienda, usuario, clave y botón Iniciar sesión.',
      say:
        `Buenos días profesor, hoy ${d.todayNatural} vamos a recorrer el ciclo completo del crédito comercial en Credi con Bodega Don José. `
        + 'La plataforma separa tres accesos: Tienda para el bodeguero, Cliente para quien compra fiado y Admin para la supervisión regulatoria. '
        + 'Empezamos ingresando como Bodega Don José.',
      terms: ['Ley 27291'],
      actions: [
        {
          id: 'abrir',
          do: 'En /login, señala los tres perfiles: Tienda, Cliente y Admin.',
          show: ['Perfiles: Tienda · Cliente · Admin.'],
        },
        {
          id: 'credenciales',
          do: 'Elige "Tienda", ingresa las credenciales sin marcar "Recordar sesión" y pulsa "Iniciar sesión".',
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
      minutes: 0.6,
    },
    {
      id: 'paso-02',
      section: 'Tienda · Cartera',
      title: 'Cartera y Exigible hoy',
      window: 'tienda',
      route: '/store/clients',
      targetTimeRange: '00:35 - 01:20',
      guideImage: '/assets/demo/steps/paso-02.png',
      guideCaption: 'Recuadro rojo: Exigible hoy de María (S/ 143.19, atraso 5 d) y Bloqueado de Jorge (S/ 313.74).',
      say:
        'Aquí estamos en la cartera de clientes y lo primero que ve el bodeguero es a quién debe cobrar hoy. '
        + `Esta primera tarjeta es de María Mendoza: su lista venció el ${d.mariaDueNatural}, así que lleva 5 días de atraso y tiene S/ 143.19 exigibles hoy. `
        + 'Al lado vemos a Jorge Benítez, que supera los 30 días de atraso y aparece bloqueado automáticamente con S/ 313.74; más abajo Elena Vargas y Luis Paredes están al día con S/ 0.00 exigible.',
      terms: ['Exigible hoy', 'Vencido / con atraso', 'Bloqueo'],
      actions: [
        {
          id: 'abrir',
          do: 'En /store/clients, señala las tarjetas de María Mendoza, Jorge Benítez, Elena Vargas y Luis Paredes.',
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
      minutes: 0.75,
    },
    {
      id: 'paso-03',
      section: 'Tienda · Condiciones',
      title: 'Tasa nominal de Elena y tope BCRP',
      window: 'tienda',
      route: '/store/clients/33333333-3333-4333-8333-000000000004/edit',
      targetTimeRange: '01:20 - 02:05',
      guideImage: '/assets/demo/steps/paso-03.png',
      guideCaption: 'Recuadro rojo: TNA 24 % cap. diaria -> TEA 27.1147500 %, TEM 2.0194542 % y sello tope BCRP.',
      say:
        'Este es el caso de Elena Vargas. A diferencia de María, Elena pactó una TNA del 24 % anual con capitalización diaria, bajo aceptación electrónica de la Ley 27291. '
        + 'En base comercial de 360 días, esa tasa nominal equivale a una TEA del 27.1147500 % y una TEM de 2.0194542 %, que se lee como dos punto cero uno nueve cuatro cinco cuatro dos por ciento mensual. '
        + `El indicador confirma que está muy por debajo del tope BCRP vigente de 114.68 % para el semestre ${BCRP_WINDOW_LABEL}.`,
      terms: ['TNA', 'TEA', 'TEM', 'Tope BCRP'],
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
      ],
      show: ['TNA 24 % diaria -> TEA 27.1147500 %', 'TEM 2.0194542 %', 'Tope BCRP 114.68 % OK'],
      ifAsked: [
        {
          q: '¿Cómo se convierte la TNA de Elena a TEA y TEM?',
          a: 'Con año comercial de 360 días: TEA = (1 + 0.24 / 360)^360 - 1 = 27.1147500 %, y TEM = (1 + TEA)^(30 / 360) - 1 = 2.0194542 %.',
        },
      ],
      covers: ['Prueba 3'],
      minutes: 0.75,
    },
    {
      id: 'paso-04',
      section: 'Tienda · Catálogo',
      title: 'Catálogo, doble precio y estado Agotado',
      window: 'tienda',
      route: '/store/catalog',
      targetTimeRange: '02:05 - 02:45',
      guideImage: '/assets/demo/steps/paso-04.png',
      guideCaption: 'Recuadro rojo: foto del producto, precio contado vs. crédito, pestañas de estado y códigos ELE / CAN-001.',
      say:
        'En el catálogo cada producto separa su precio al contado del precio a crédito, porque el precio a crédito es el capital base al vender fiado. '
        + 'Arriba tenemos las pestañas de estado: Activos, Agotados, Dados de baja y Todos. En Agotados, por ejemplo, está el producto BEB-003 sin stock, que queda bloqueado para venderse a crédito en el punto de venta. '
        + 'Ahora filtramos CAN-001, la Canasta Familiar Premium de S/ 170.00 al contado y S/ 180.00 a crédito, para vendérsela a Elena.',
      terms: ['Producto agotado', 'Pago único'],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Catálogo", señala las pestañas Activos / Agotados (BEB-003) / Dados de baja y los dobles precios.',
          show: ['Pestañas Activos · Agotados (BEB-003) · Dados de baja', 'ELE-003: Contado S/ 510 · Crédito S/ 540'],
        },
        {
          id: 'can-001',
          do: 'Busca "CAN-001" para mostrar la Canasta Familiar Premium (S/ 180.00 a crédito).',
          fields: [{ label: 'Buscar', value: 'CAN-001' }],
          show: ['CAN-001: Contado S/ 170.00 · Crédito S/ 180.00'],
        },
      ],
      show: ['BEB-003 Agotado bloqueado', 'CAN-001: S/ 180.00 a crédito'],
      covers: ['Prueba 2'],
      minutes: 0.65,
    },
    {
      id: 'paso-05',
      section: 'Tienda · Vender',
      title: 'Venta en 3 cuotas con gracia total',
      window: 'tienda',
      route: '/store/pos',
      targetTimeRange: '02:45 - 04:00',
      guideImage: '/assets/demo/steps/paso-05.png',
      guideCaption: 'Recuadro rojo: periodo de gracia, capital P\', 3 cuotas constantes, TCEA del cronograma y Registrar compra.',
      say:
        'Pasamos a Vender para registrar la compra de Elena Vargas por S/ 180.00 en 3 cuotas con periodo de gracia total hasta la primera fecha de pago de su ciclo. '
        + 'Durante esos días de gracia no se cobra cuota, pero el capital se capitaliza con la tasa diaria exacta TED de 0.0666667 % para formar el nuevo capital P prima. '
        + 'Sobre ese P prima aplicamos el método francés con la TEM de 2.0194542 %, logrando 3 cuotas iguales que cierran el saldo insoluto en S/ 0.00, y mostramos la TCEA real del cronograma fechado antes de emitir el ticket REC-9106.',
      terms: ['Periodo de gracia', "P'", 'Método francés', 'TCEA'],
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
          do: 'Abre "Auditoría financiera (Método francés)" y señala P\', las 3 cuotas iguales y la TCEA.',
          show: [
            "P' capitalizado con TED diaria",
            '3 cuotas iguales (Método francés) · Saldo final 0.00',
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
      show: ['Capital S/ 180.00 -> P\'', '3 cuotas iguales · Saldo 0.00', 'Ticket REC-9106'],
      ifAsked: [
        {
          q: '¿Por qué la TCEA es distinta a la TEA pactada?',
          a: 'Porque la TCEA es la TIR anualizada (base 360) de todos los flujos de caja en sus fechas exactas, incluyendo el periodo de gracia inicial; aquí no hay comisiones ni seguros.',
        },
      ],
      covers: ['Prueba 5', 'Verificación b'],
      mutates: true,
      minutes: 1.25,
    },
    {
      id: 'paso-06',
      section: 'Tienda · Listas al corte',
      title: 'Listas al corte en vivo',
      window: 'tienda',
      route: '/store/cutoffs',
      targetTimeRange: '04:00 - 04:50',
      guideImage: '/assets/demo/steps/paso-06.png',
      guideCaption: `Recuadro rojo: corte ${d.luisCutoffShort} de Luis (S/ 128.14) y corte ${d.mariaCutoffShort} de María (S/ 142.78 -> S/ 143.19).`,
      say:
        'Ahora vamos a Listas al corte, donde el sistema agrupa lo comprado en cada ciclo cerrado. '
        + `Primero vemos a Luis Paredes, cuyo ciclo cerró el ${d.luisCutoffNatural} a las 23:59 para pagar el ${d.luisDueNatural}: al generar su lista en vivo suma S/ ${LUIS.capital} de capital más S/ ${LUIS.interes} de compensatorio, dando S/ ${LUIS.total}. `
        + `Luego revisamos el corte del ${d.mariaCutoffNatural} de María Mendoza: se emitió en S/ 142.78 para el ${d.mariaDueNatural}, y por sus 5 días de atraso hoy se actualiza a S/ 143.19.`,
      terms: ['Corte', 'Lista al corte', 'Compensatorio por atraso'],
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
      minutes: 0.85,
    },
    {
      id: 'paso-07',
      section: 'Tienda · Cuentas',
      title: 'Estado de cuenta de María',
      window: 'tienda',
      route: '/store/accounts',
      targetTimeRange: '04:50 - 05:40',
      guideImage: '/assets/demo/steps/paso-07.png',
      guideCaption: `Recuadro rojo: Exigible hoy S/ 143.19, Por vencer ${d.mariaNextDueShort} S/ 128.61, desglose y botones PDF / WhatsApp.`,
      say:
        'En Cuentas, el bodeguero consulta el estado completo de María Mendoza antes de cobrarle. '
        + `Arriba destaca el total exigible hoy de S/ 143.19, separado de los S/ 128.61 que recién vencen el ${d.mariaNextDueNatural}. `
        + 'El desglose detalla S/ 0.07 de mora, S/ 5.09 de interés compensatorio (4.75 del corte más 0.34 de atraso) y S/ 138.03 de capital, con los botones listos para exportar PDF o enviar por WhatsApp.',
      terms: ['Exigible hoy', 'Por vencer', 'Deuda total'],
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
      ],
      show: ['Exigible hoy: S/ 143.19', `Por vencer ${d.mariaNextDueShort}: S/ 128.61`, 'PDF y WhatsApp'],
      covers: ['Prueba 8', 'Verificación e'],
      minutes: 0.85,
    },
    {
      id: 'paso-08',
      section: 'Cliente · Portal',
      title: 'Portal de María (espejo cliente)',
      window: 'cliente',
      route: '/login',
      login: MARIA,
      targetTimeRange: '05:40 - 06:20',
      guideImage: '/assets/demo/steps/paso-08.png',
      guideCaption: `Recuadro rojo: /client/account mostrando exactamente S/ 143.19 hoy y S/ 128.61 al ${d.mariaNextDueShort}.`,
      say:
        'Cambiamos ahora a la pestaña de María Mendoza para ver exactamente qué ve el cliente desde su celular o navegador. '
        + `Sin cerrar la sesión de la bodega, entramos con su usuario y confirmamos el mismo saldo al céntimo: S/ 143.19 por pagar hoy, S/ 128.61 para el ${d.mariaNextDueNatural} y S/ 74.83 de línea disponible sobre S/ 500.00.`,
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
      ],
      show: [`Portal María = Tienda: S/ 143.19 hoy · S/ 128.61 el ${d.mariaNextDueShort}`],
      covers: ['Prueba 9', 'Verificación e'],
      minutes: 0.65,
    },
    {
      id: 'paso-09',
      section: 'Tienda · Cobrar',
      title: 'Cobrar a María por Yape (Art. 1257)',
      window: 'tienda',
      route: '/store/collections',
      targetTimeRange: '06:20 - 07:30',
      guideImage: '/assets/demo/steps/paso-09.png',
      guideCaption: 'Recuadro rojo: Yape/Plin, OP-778219 y orden de imputación Mora 0.07 -> Comp. 5.09 -> Capital 138.03.',
      voucherImage: '/assets/demo/vouchers/yape-maria-143-19.png',
      voucherLabel: 'Voucher Yape · S/ 143.19 · OP-778219',
      say:
        'Regresamos a la bodega para cobrarle a María Mendoza por Yape. Por el artículo 1221 del Código Civil se cobra el total exigible íntegro de S/ 143.19. '
        + 'Y por el artículo 1257 del Código Civil el sistema imputa el pago en orden estricto: primero los S/ 0.07 de mora, luego los S/ 5.09 de interés compensatorio y finalmente los S/ 138.03 de capital. '
        + `Registramos la operación OP-778219, su disponible sube a S/ 218.02 y al recargar la pestaña de María su deuda exigible hoy cae a S/ 0.00.`,
      terms: ['Art. 1221 C.C.', 'Art. 1257 C.C.', 'Interés moratorio (mora)'],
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
      minutes: 1.15,
    },
    {
      id: 'paso-10',
      section: 'Tienda · Cobrar',
      title: 'Pago anticipado de Elena (Plin)',
      window: 'tienda',
      route: '/store/collections',
      targetTimeRange: '07:30 - 08:30',
      guideImage: '/assets/demo/steps/paso-10.png',
      guideCaption: 'Recuadro rojo: tarjeta Liquidación anticipada REC-9105 a 9 días (S/ 241.44, ahorro S/ 4.06) y Plin OP-884310.',
      voucherImage: '/assets/demo/vouchers/plin-elena-241-44.png',
      voucherLabel: 'Voucher Plin · S/ 241.44 · OP-884310',
      say:
        'Ahora veamos qué ocurre cuando un cliente paga por adelantado: aquí seleccionamos a Elena Vargas para liquidar su compra REC-9105 (la licuadora de S/ 240.00). '
        + `Elena compró el ${d.elenaPurchaseNatural}, así que han pasado solo 9 días; si esperara al ${d.elenaNormalDueNatural} pagaría S/ 245.50, pero liquidando hoy paga únicamente S/ 241.44 con la tasa diaria TED. `
        + 'Con su voucher Plin OP-884310 confirmamos la liquidación y el sistema registra un ahorro real de S/ 4.06.',
      terms: ['Pago anticipado (liquidación)', 'TED'],
      actions: [
        {
          id: 'elena',
          do: 'Vuelve a "Tienda" ("Siguiente cobranza") y selecciona a Elena Vargas (DNI 46829105).',
          fields: [{ label: 'Cliente a cobrar', value: 'Elena Vargas' }],
          show: [`REC-9105 (9 días): S/ 241.44 · Ahorro S/ 4.06 frente al ${d.elenaNormalDueShort}`],
        },
        {
          id: 'liquidar',
          do: 'Pulsa "Liquidar anticipadamente", abre el voucher Plin, elige "Yape / Plin", ingresa OP-884310 y confirma.',
          fields: [
            { label: 'Medio de pago', value: 'Yape / Plin' },
            { label: 'N.º de operación', value: 'OP-884310' },
          ],
          press: 'Confirmar liquidación',
          show: ['Liquidación confirmada · S/ 241.44 · OP-884310'],
        },
      ],
      show: ['REC-9105 (9 días): S/ 241.44', 'Ahorro: S/ 4.06', 'Plin OP-884310'],
      covers: ['Prueba 7'],
      mutates: true,
      minutes: 1.0,
    },
    {
      id: 'paso-11',
      section: 'Tienda · Simulador',
      title: 'Simulador financiero exacto',
      window: 'tienda',
      route: '/store/simulator',
      targetTimeRange: '08:30 - 09:15',
      guideImage: '/assets/demo/steps/paso-11.png',
      guideCaption: 'Recuadro rojo: TNA 36 % cap. diaria -> TEA 43.3071610 %, método francés con cuotas iguales.',
      say:
        'Antes de concretar una venta, el bodeguero puede proyectar cualquier escenario en el Simulador sin afectar la cartera real. '
        + 'Probamos una simulación libre de S/ 500.00 en 3 cuotas sin gracia con TNA del 36 % anual y capitalización diaria. '
        + 'La conversión exacta en año comercial de 360 días nos da una TEA del 43.3071610 % (cuarenta y tres punto tres cero siete uno seis uno cero por ciento) y tres cuotas iguales que cierran el saldo en cero, con paridad total entre navegador y servidor.',
      terms: ['TNA', 'TEA', 'Año comercial 360/30 y redondeo'],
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
      minutes: 0.75,
    },
    {
      id: 'paso-12',
      section: 'Admin · Plataforma y cierre',
      title: 'Topes BCRP, Auditoría y Cierre',
      window: 'admin',
      route: '/admin/rate-caps',
      login: ADMIN,
      targetTimeRange: '09:15 - 10:00',
      guideImage: '/assets/demo/steps/paso-12.png',
      guideCaption: 'Recuadro rojo: Topes BCRP 114.68 % / 17.20 %, Tiendas y bitácora inmutable en Auditoría.',
      say:
        'Cerramos entrando como Admin de Credi para mostrar el control regulatorio y la trazabilidad completa. '
        + `En Topes BCRP están cargados los límites vigentes del ${BCRP_WINDOW_LABEL}: 114.68 % para tasa compensatoria y 17.20 % para moratoria (el 15 % truncado a dos decimales), impidiendo cualquier pacto usurario. `
        + 'Finalmente, en Tiendas vemos los comercios afiliados y en Auditoría queda la bitácora inmutable de cada venta, corte, cobro y liquidación ejecutada hoy. Muchas gracias.',
      terms: ['Tope BCRP', 'Interés moratorio (mora)'],
      actions: [
        {
          id: 'salir',
          do: 'Pulsa "Salir" en Tienda para volver a /login.',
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
          id: 'topes',
          do: `Abre "Topes BCRP" (/admin/rate-caps) y señala 114.68 % / 17.20 % (${BCRP_WINDOW_LABEL}).`,
          show: [`Topes BCRP (${BCRP_WINDOW_LABEL}): 114.68 % comp. · 17.20 % mora`],
        },
        {
          id: 'auditoria',
          do: 'Muestra "Tiendas", abre "Auditoría" (/admin/audit), pulsa "Consultar bitácora" y cierra la exposición.',
          press: 'Consultar bitácora',
          show: ['Tiendas afiliadas + Bitácora inmutable de operaciones de hoy'],
        },
      ],
      show: ['Topes BCRP: 114.68 % / 17.20 %', 'Bitácora inmutable verificada', 'Cierre de defensa'],
      ifAsked: [
        {
          q: '¿Dónde reside el motor matemático y qué precisión usa?',
          a: 'En credi-backend (FinancialEngine, CutoffOverdueCalculator y PaymentAllocationService) usando BigDecimal en base comercial 360/30 con redondeo HALF_UP a céntimos.',
        },
      ],
      covers: ['Prueba 1', 'Prueba 10'],
      minutes: 0.75,
    },

    // ---------- Extra / Preguntas (fuera del reloj de 10 minutos) ----------

    {
      id: 'extra-validaciones-bcrp',
      section: 'Extra · Validaciones',
      title: 'Validaciones de identidad y topes BCRP',
      window: 'tienda',
      route: '/store/clients/new',
      extraOnly: true,
      optional: true,
      say:
        'Si el profesor pide ver validaciones negativas, abrimos Nuevo cliente sin guardar nada. '
        + 'Probamos un DNI incompleto de 4 dígitos y luego intentamos pactar 500 % compensatorio y 36 % moratorio: el formulario bloquea de inmediato cualquier dato inválido o tasa que exceda los topes BCRP (114.68 % y 17.20 %).',
      terms: ['Tope BCRP', 'Ley 27291'],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Nuevo cliente" (/store/clients/new).',
          show: [],
        },
        {
          id: 'dni',
          do: 'Ingresa un DNI incompleto (1234) para mostrar el control de 8 dígitos numéricos.',
          fields: [{ label: 'DNI / CE', value: '1234' }],
          show: ['DNI debe tener exactamente 8 dígitos numéricos'],
        },
        {
          id: 'tope-compensatorio',
          do: 'Ingresa tasa compensatoria Efectiva Anual 500 %.',
          fields: [{ label: 'Tasa compensatoria', value: 'Efectiva · Anual · 500' }],
          show: ['Supera el tope BCRP vigente (114.68 %)'],
        },
        {
          id: 'tope-moratorio',
          do: 'Ingresa tasa moratoria Efectiva Anual 36 % y sal sin guardar.',
          fields: [{ label: 'Tasa moratoria', value: 'Efectiva · Anual · 36' }],
          show: ['Mora (36.00 %) supera tope BCRP (17.20 %)'],
        },
      ],
      show: ['DNI 8 dígitos · Topes BCRP 114.68 % / 17.20 % bloquean excesos'],
      covers: ['Prueba 1', 'Prueba 3'],
      minutes: 1.5,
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
      id: 'extra-bloqueo-linea',
      section: 'Extra · Control de riesgo',
      title: 'Bloqueo POS por línea, intereses y mora > 30 d',
      window: 'tienda',
      route: '/store/pos',
      extraOnly: true,
      optional: true,
      say:
        'Para demostrar los controles de riesgo en el punto de venta probamos dos clientes reales. '
        + 'Primero elegimos a Carlos Ramos, que tiene S/ 800.00 disponibles: al intentar venderle 2 frigobares ELE-003 (S/ 1,080.00), el sistema detecta exceso de línea e inhabilita el registro. '
        + 'Luego seleccionamos a Jorge Benítez y el POS bloquea la venta desde el inicio por tener más de 30 días de atraso.',
      terms: ['Línea de crédito y disponible', 'Bloqueo'],
      actions: [
        {
          id: 'abrir',
          do: 'Abre "Vender" (/store/pos).',
          show: [],
        },
        {
          id: 'carlos',
          do: 'Selecciona a Carlos Ramos (disponible S/ 800.00).',
          fields: [{ label: 'Cliente', value: 'Carlos Ramos' }],
          show: ['Carlos: disponible S/ 800.00'],
        },
        {
          id: 'exceso',
          do: 'Agrega ELE-003 (S/ 540.00) y sube la cantidad a 2 (S/ 1,080.00).',
          fields: [
            { label: 'Buscar producto', value: 'ELE-003' },
            { label: 'Cantidad (fila del carrito)', value: '2' },
          ],
          show: ['2 x 540 = S/ 1,080.00 > S/ 800.00 · Botón bloqueado'],
        },
        {
          id: 'jorge',
          do: 'Vacía el carrito y selecciona a Jorge Benítez para mostrar el bloqueo por > 30 días de atraso.',
          fields: [{ label: 'Cliente', value: 'Jorge Benítez' }],
          show: ['Jorge: Cliente BLOQUEADO (> 30 días de atraso)'],
        },
      ],
      show: ['Línea insuficiente (Carlos) y Bloqueo automático (Jorge)'],
      covers: ['Prueba 4', 'Prueba 6c'],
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
      show: ['Cola offline 72 h + Sincronización automática'],
      covers: ['Modo offline'],
      minutes: 1.5,
    },
  ];
}

/** Default presenter script anchored to today's Lima operational date. */
export const DEMO_SCRIPT: readonly DemoStep[] = buildDemoScript();
