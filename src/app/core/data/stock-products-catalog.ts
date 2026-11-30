/**
 * Metadata describing a locally cached real-photograph stock product image.
 */
export interface StockImageOption {
  /** Stable identifier slug for the stock photo. */
  id: string;
  /** Human-readable Spanish product label shown in the catalog picker. */
  label: string;
  /** Default store category aligned with Credi catalog categories. */
  category: string;
  /** Search keywords including brand, unit, and common Spanish synonyms. */
  keywords: string[];
  /** Relative web path served locally under public/assets/products. */
  imageUrl: string;
  /** Canonical public attribution URL (Open Food Facts or Wikimedia Commons). */
  sourceUrl: string;
}

/**
 * Curated offline catalog of 36 real grocery, bakery, cleaning, and service photographs
 * cached under /assets/products/ for instant offline-first product selection.
 */
export const STOCK_PRODUCT_IMAGES: StockImageOption[] = [
  {
    id: 'arroz-superior',
    label: 'Arroz superior 5 kg',
    category: 'Abarrotes',
    keywords: ['arroz', 'superior', 'costeno', 'grano', 'bolsa', '5kg', 'menestra', 'abarrotes'],
    imageUrl: '/assets/products/arroz-superior.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bag_of_rice_20221028_150305.jpg',
  },
  {
    id: 'aceite-vegetal',
    label: 'Aceite vegetal 1 L',
    category: 'Abarrotes',
    keywords: ['aceite', 'vegetal', 'primor', 'cocina', 'botella', 'fritura', 'litro'],
    imageUrl: '/assets/products/aceite-vegetal.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7750243067997',
  },
  {
    id: 'leche-evaporada',
    label: 'Leche evaporada 400 g',
    category: 'Lácteos',
    keywords: ['leche', 'evaporada', 'gloria', 'tarro', 'lata', 'lacteo', 'desayuno'],
    imageUrl: '/assets/products/leche-evaporada.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7751271034081',
  },
  {
    id: 'azucar-rubia',
    label: 'Azúcar rubia 1 kg',
    category: 'Abarrotes',
    keywords: ['azucar', 'rubia', 'cartavio', 'paramonga', 'dulce', 'bolsa', 'kilo'],
    imageUrl: '/assets/products/azucar-rubia.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7751160000425',
  },
  {
    id: 'gaseosa-3l',
    label: 'Gaseosa 3 L',
    category: 'Bebidas',
    keywords: ['gaseosa', 'inca kola', 'soda', 'refresco', 'cola', 'botella', 'bebida'],
    imageUrl: '/assets/products/gaseosa-3l.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bottle_of_Inca_Kola.jpg',
  },
  {
    id: 'fideos-tallarin',
    label: 'Fideos tallarín 500 g',
    category: 'Abarrotes',
    keywords: ['fideos', 'tallarin', 'pasta', 'spaghetti', 'don vittorio', 'paquete'],
    imageUrl: '/assets/products/fideos-tallarin.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7751539000025',
  },
  {
    id: 'atun-conserva',
    label: 'Atún filete en conserva 170 g',
    category: 'Abarrotes',
    keywords: ['atun', 'filete', 'conserva', 'pescado', 'lata', 'enlatado'],
    imageUrl: '/assets/products/atun-conserva.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7751158000437',
  },
  {
    id: 'avena-tradicional',
    label: 'Avena tradicional 500 g',
    category: 'Abarrotes',
    keywords: ['avena', 'hojuelas', 'quaker', 'cereal', 'desayuno', 'bolsa'],
    imageUrl: '/assets/products/avena-tradicional.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7758574002373',
  },
  {
    id: 'harina-sin-preparar',
    label: 'Harina sin preparar 1 kg',
    category: 'Abarrotes',
    keywords: ['harina', 'trigo', 'reposteria', 'blanca flor', 'molitalia', 'pan'],
    imageUrl: '/assets/products/harina-sin-preparar.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7750885016933',
  },
  {
    id: 'cafe-instantaneo',
    label: 'Café instantáneo 190 g',
    category: 'Abarrotes',
    keywords: ['cafe', 'instantaneo', 'nescafe', 'frasco', 'soluble', 'desayuno'],
    imageUrl: '/assets/products/cafe-instantaneo.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Instant_Coffee_In_a_Glass_Jar.jpg',
  },
  {
    id: 'galletas-soda',
    label: 'Galletas soda pack x6',
    category: 'Abarrotes',
    keywords: ['galletas', 'soda', 'san jorge', 'pack', 'snack', 'paquete'],
    imageUrl: '/assets/products/galletas-soda.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:HK_food_%E6%A2%B3%E6%89%93%E9%A4%85%E4%B9%BE_Soda_biscuits_crackers_June_2024_R12S_01.jpg',
  },
  {
    id: 'lentejas-bebe',
    label: 'Lentejas bebé x Kg',
    category: 'Abarrotes',
    keywords: ['lentejas', 'lenteja', 'menestra', 'legumbre', 'granel', 'kg', 'kilo'],
    imageUrl: '/assets/products/lentejas-bebe.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:3_types_of_lentil.jpg',
  },
  {
    id: 'frejol-canario',
    label: 'Frejol canario x Kg',
    category: 'Abarrotes',
    keywords: ['frejol', 'frijol', 'canario', 'menestra', 'grano', 'granel', 'kg'],
    imageUrl: '/assets/products/frejol-canario.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Mixture_of_beans_(small_red,_cannellini,_pinto,_roman,_red_kidney,_black),_peas_(blackeye,_yellow_split),_and_pardina_lentils_19.jpg',
  },
  {
    id: 'saco-arroz-50kg',
    label: 'Saco de arroz mayorista 50 kg',
    category: 'Abarrotes',
    keywords: ['saco', 'arroz', 'mayorista', '50kg', 'costal', 'cuotas'],
    imageUrl: '/assets/products/saco-arroz-50kg.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:AAA_Golden_Boy_Fragrant_Rice_Sack_(1).jpg',
  },
  {
    id: 'yogurt-frutado',
    label: 'Yogurt frutado 1 L',
    category: 'Lácteos',
    keywords: ['yogurt', 'frutado', 'fresa', 'gloria', 'litro', 'lacteo', 'botella'],
    imageUrl: '/assets/products/yogurt-frutado.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7751271037280',
  },
  {
    id: 'mantequilla-sal',
    label: 'Mantequilla con sal 200 g',
    category: 'Lácteos',
    keywords: ['mantequilla', 'sal', 'gloria', 'barra', 'lacteo', 'pan'],
    imageUrl: '/assets/products/mantequilla-sal.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7751271031080',
  },
  {
    id: 'queso-fresco',
    label: 'Queso fresco artesanal x Kg',
    category: 'Lácteos',
    keywords: ['queso', 'fresco', 'artesanal', 'lacteo', 'kg', 'molde'],
    imageUrl: '/assets/products/queso-fresco.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Queso_Fresco_Mexicano.jpg',
  },
  {
    id: 'huevos-pardos',
    label: 'Huevos pardos bandeja x30',
    category: 'Lácteos',
    keywords: ['huevos', 'pardos', 'huevo', 'bandeja', 'jaba', 'desayuno'],
    imageUrl: '/assets/products/huevos-pardos.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Brown-eggs.jpg',
  },
  {
    id: 'agua-mineral',
    label: 'Agua mineral 2.5 L',
    category: 'Bebidas',
    keywords: ['agua', 'mineral', 'san luis', 'botella', 'sin gas', 'bebida'],
    imageUrl: '/assets/products/agua-mineral.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7750182007269',
  },
  {
    id: 'nectar-durazno',
    label: 'Néctar de durazno 1 L',
    category: 'Bebidas',
    keywords: ['nectar', 'jugo', 'durazno', 'frugos', 'fruta', 'bebida', 'litro'],
    imageUrl: '/assets/products/nectar-durazno.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7750182001311',
  },
  {
    id: 'detergente-polvo',
    label: 'Detergente en polvo 800 g',
    category: 'Limpieza',
    keywords: ['detergente', 'polvo', 'ropa', 'lavado', 'bolsa', 'limpieza', 'ace', 'opal'],
    imageUrl: '/assets/products/detergente-polvo.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Detergent_powder_with_laundry_enzymes.jpg',
  },
  {
    id: 'lejia-tradicional',
    label: 'Lejía tradicional 1 L',
    category: 'Limpieza',
    keywords: ['lejia', 'cloro', 'desinfectante', 'clorox', 'limpieza', 'botella'],
    imageUrl: '/assets/products/lejia-tradicional.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:HK_STT_%E7%9F%B3%E5%A1%98%E5%92%80_Shek_Tong_Tsui_%E5%B1%B1%E9%81%93_4-16_Hill_Road_%E6%A5%AD%E6%98%8C%E5%A4%A7%E5%BB%88_Yip_Cheong_Building_shop_%E4%BD%B3%E5%AF%B6%E9%A3%9F%E5%93%81%E8%B6%85%E7%B4%9A%E5%B8%82%E5%A0%B4_Kai_Bo_Food_Supermarket_bleach_plastic_bottles_September_2022_Px3.jpg',
  },
  {
    id: 'papel-higienico',
    label: 'Papel higiénico x12 rollos',
    category: 'Limpieza',
    keywords: ['papel', 'higienico', 'rollos', 'suave', 'elite', 'paquete', 'limpieza'],
    imageUrl: '/assets/products/papel-higienico.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Stacked_rolls_of_toilet_paper,_Tunnicliff%27s_Tavern_(77209).jpg',
  },
  {
    id: 'lavavajillas-pasta',
    label: 'Lavavajillas pasta 900 g',
    category: 'Limpieza',
    keywords: ['lavavajillas', 'lava', 'vajilla', 'pasta', 'sapolio', 'platos', 'cocina'],
    imageUrl: '/assets/products/lavavajillas-pasta.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Joy_dishwashing.jpg',
  },
  {
    id: 'shampoo-familiar',
    label: 'Shampoo familiar 750 ml',
    category: 'Otros',
    keywords: ['shampoo', 'champu', 'cabello', 'aseo', 'cuidado', 'personal', 'botella'],
    imageUrl: '/assets/products/shampoo-familiar.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Dove_shampoo_bottle.jpg',
  },
  {
    id: 'paneton-caja',
    label: 'Panetón tradicional en caja 900 g',
    category: 'Panadería',
    keywords: ['paneton', 'donofrio', 'caja', 'navidad', 'panaderia', 'bizcocho'],
    imageUrl: '/assets/products/paneton-caja.jpg',
    sourceUrl: 'https://world.openfoodfacts.org/product/7613032657062',
  },
  {
    id: 'jabon-tocador',
    label: 'Jabón de tocador pack x3',
    category: 'Otros',
    keywords: ['jabon', 'tocador', 'bano', 'aseo', 'higiene', 'pack'],
    imageUrl: '/assets/products/jabon-tocador.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Decorative_Soaps.jpg',
  },
  {
    id: 'pasta-dental',
    label: 'Pasta dental familiar 150 ml',
    category: 'Otros',
    keywords: ['pasta', 'dental', 'crema', 'dientes', 'colgate', 'cepillo', 'higiene'],
    imageUrl: '/assets/products/pasta-dental.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Vitis_Dentaid_toothpaste_tube,_Hillegersberg,_Rotterdam_(2021)_01.jpg',
  },
  {
    id: 'recarga-movil',
    label: 'Recarga móvil todo operador',
    category: 'Otros',
    keywords: ['recarga', 'movil', 'celular', 'saldo', 'servicio', 'claro', 'movistar', 'entel'],
    imageUrl: '/assets/products/recarga-movil.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Black_smartphone_in_hand_(Unsplash).jpg',
  },
  {
    id: 'canasta-familiar',
    label: 'Canasta familiar de abarrotes',
    category: 'Abarrotes',
    keywords: ['canasta', 'familiar', 'combo', 'viveres', 'abarrotes', 'bodega'],
    imageUrl: '/assets/products/canasta-familiar.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Healthy_Grocery_Shopping_(Unsplash).jpg',
  },
  {
    id: 'pan-frances',
    label: 'Pan francés artesanal',
    category: 'Panadería',
    keywords: ['pan', 'frances', 'panaderia', 'horneado', 'desayuno', 'bolsa'],
    imageUrl: '/assets/products/pan-frances.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pan_franc%C3%A9s_Per%C3%BA.jpg',
  },
  {
    id: 'pan-yema',
    label: 'Pan yema tradicional',
    category: 'Panadería',
    keywords: ['pan', 'yema', 'brioche', 'suave', 'panaderia', 'desayuno'],
    imageUrl: '/assets/products/pan-yema.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Brioche.jpg',
  },
  {
    id: 'torta-tres-leches',
    label: 'Torta tres leches entera',
    category: 'Panadería',
    keywords: ['torta', 'tres leches', 'pastel', 'queque', 'postre', 'panaderia'],
    imageUrl: '/assets/products/torta-tres-leches.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:TresLechesCake.jpg',
  },
  {
    id: 'empanada-carne',
    label: 'Empanada de carne horneada',
    category: 'Panadería',
    keywords: ['empanada', 'carne', 'horneada', 'pastel', 'panaderia', 'bocadito'],
    imageUrl: '/assets/products/empanada-carne.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Salte%C3%B1a.jpg',
  },
  {
    id: 'cafe-pasado',
    label: 'Café pasado 1 L',
    category: 'Bebidas',
    keywords: ['cafe', 'pasado', 'jarra', 'bebida', 'caliente', 'panaderia'],
    imageUrl: '/assets/products/cafe-pasado.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Gradiations_on_Coffee_Carafe.jpg',
  },
  {
    id: 'bizcocho-chancay',
    label: 'Bizcocho chancay tradicional',
    category: 'Panadería',
    keywords: ['bizcocho', 'chancay', 'bollo', 'dulce', 'panaderia', 'merienda'],
    imageUrl: '/assets/products/bizcocho-chancay.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bizcochos_Noel_de_Lerma.jpg',
  },
];

/**
 * Normalizes Spanish text by removing diacritics and folding case for offline matching.
 *
 * @param text Raw user query or catalog text.
 * @returns Accent-stripped lowercase text.
 */
function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Searches the offline stock product catalog by accent-insensitive label, keyword, or category match.
 *
 * @param query Product search query (e.g. "azucar rubia" or "pan"). Blank queries return curated defaults.
 * @param limit Maximum number of matching suggestions to return (default 8).
 * @returns Ranked list of locally cached stock product photos.
 */
export function searchOfflineStockImages(query: string, limit = 8): StockImageOption[] {
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0;
  if (safeLimit === 0) {
    return [];
  }

  const normalizedQuery = normalizeText(query ?? '');
  if (normalizedQuery.length === 0) {
    return STOCK_PRODUCT_IMAGES.slice(0, safeLimit);
  }

  const tokens = normalizedQuery.split(/\s+/).filter((token) => token.length > 0);
  if (tokens.length === 0) {
    return STOCK_PRODUCT_IMAGES.slice(0, safeLimit);
  }

  const scored = STOCK_PRODUCT_IMAGES
    .map((item) => {
      const label = normalizeText(item.label);
      const category = normalizeText(item.category);
      const keywords = item.keywords.map(normalizeText);

      let score = 0;
      if (label === normalizedQuery) {
        score += 100;
      } else if (label.startsWith(normalizedQuery)) {
        score += 60;
      } else if (label.includes(normalizedQuery)) {
        score += 40;
      }
      if (category === normalizedQuery) {
        score += 15;
      }

      for (const token of tokens) {
        if (keywords.some((kw) => kw === token)) {
          score += 25;
        } else if (keywords.some((kw) => kw.startsWith(token))) {
          score += 18;
        } else if (label.includes(token) || keywords.some((kw) => kw.includes(token))) {
          score += 12;
        } else if (category.includes(token)) {
          score += 5;
        }
      }

      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.item.label.localeCompare(b.item.label));

  return scored.slice(0, safeLimit).map((entry) => entry.item);
}
