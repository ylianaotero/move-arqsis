/**
 * Casos etiquetados para benchmark R10 (F4.1).
 * `expectedEnglishName: null` → debe escalar a operador (F19).
 * `acceptableEnglishNames` → cualquier coincidencia cuenta como acierto (descripciones compuestas/ambiguas).
 */
export type BenchmarkCaseTag =
    | 'core'
    | 'clear_es'
    | 'clear_en'
    | 'typo'
    | 'composite'
    | 'ambiguous'
    | 'negative';

export type ClassificationBenchmarkCase = {
    id: string;
    description: string;
    expectedEnglishName: string | null;
    acceptableEnglishNames?: string[];
    tag: BenchmarkCaseTag;
};

export const CLASSIFICATION_BENCHMARK_CASES: ClassificationBenchmarkCase[] = [
    // --- core (regresión unitaria) ---
    { id: 'core-monitor', description: 'un monitor', expectedEnglishName: 'Computer Monitors', tag: 'core' },
    { id: 'core-makeup', description: 'maquillaje', expectedEnglishName: 'Makeup', tag: 'core' },
    { id: 'core-perfume', description: 'un perfume', expectedEnglishName: 'Perfumes & Fragrances', tag: 'core' },
    { id: 'core-server', description: 'un servidor', expectedEnglishName: 'Computer Servers', tag: 'core' },
    { id: 'core-gibberish', description: 'xyzzy qwerty plumbus', expectedEnglishName: null, tag: 'core' },

    // --- español claro ---
    {
        id: 'es-fridge',
        description: 'heladera no frost de dos puertas',
        expectedEnglishName: 'Home Appliances',
        tag: 'clear_es',
    },
    {
        id: 'es-sofa',
        description: 'sillón de tres plazas de tela gris',
        expectedEnglishName: 'Furniture',
        tag: 'clear_es',
    },
    {
        id: 'es-tires',
        description: 'cuatro neumáticos 265/70 para camioneta',
        expectedEnglishName: 'Automotive Tires & Wheels',
        tag: 'clear_es',
    },
    {
        id: 'es-camera',
        description: 'cámara réflex con lente zoom y trípode',
        expectedEnglishName: 'Camera & Photo',
        tag: 'clear_es',
    },
    {
        id: 'es-laptop',
        description: 'notebook ultradelgada para la universidad',
        expectedEnglishName: 'Computers & Tablets',
        tag: 'clear_es',
    },
    {
        id: 'es-medical-pro',
        description: 'jeringas desechables y guantes de nitrilo',
        expectedEnglishName: 'Professional Medical Supplies',
        tag: 'clear_es',
    },
    {
        id: 'es-suitcase',
        description: 'maleta de viaje rígida con ruedas 360',
        expectedEnglishName: 'Suitcases',
        tag: 'clear_es',
    },
    {
        id: 'es-car-paint',
        description: 'pintura automotriz en aerosol color rojo',
        expectedEnglishName: 'Automotive Paint & Paint Supplies',
        tag: 'clear_es',
    },
    {
        id: 'es-drill',
        description: 'taladro percutor industrial de alta potencia',
        expectedEnglishName: 'Industrial Power & Hand Tools',
        tag: 'clear_es',
    },
    {
        id: 'es-tv',
        description: 'televisor smart 55 pulgadas 4k',
        expectedEnglishName: 'Televisions & Video Products',
        tag: 'clear_es',
    },
    {
        id: 'es-wheelchair',
        description: 'silla de ruedas plegable para adulto',
        expectedEnglishName: 'Home Use Medical Supplies & Equipment',
        tag: 'clear_es',
    },
    {
        id: 'es-lego',
        description: 'caja de bloques lego para armar',
        expectedEnglishName: 'Building Toys',
        tag: 'clear_es',
    },
    {
        id: 'es-wall-paint',
        description: 'cubeta de pintura látex para interior',
        expectedEnglishName: 'Paint, Wall Treatments & Supplies',
        tag: 'clear_es',
    },
    {
        id: 'es-cement',
        description: 'bolsas de cemento portland para obra',
        expectedEnglishName: 'Building Supplies',
        tag: 'clear_es',
    },

    // --- inglés ---
    {
        id: 'en-desktop',
        description: 'desktop computer tower with power supply',
        expectedEnglishName: 'Computers & Tablets',
        tag: 'clear_en',
    },
    {
        id: 'en-perfume',
        description: 'luxury perfume gift set',
        expectedEnglishName: 'Perfumes & Fragrances',
        tag: 'clear_en',
    },
    {
        id: 'en-headphones',
        description: 'wireless noise cancelling headphones',
        expectedEnglishName: 'Headphones & Earbuds',
        tag: 'clear_en',
    },

    // --- typos / cortos ---
    {
        id: 'typo-monitor',
        description: 'monitr led 24 pulgadas',
        expectedEnglishName: 'Computer Monitors',
        tag: 'typo',
    },
    {
        id: 'typo-server',
        description: 'servdor dell para rack',
        expectedEnglishName: 'Computer Servers',
        tag: 'typo',
    },
    {
        id: 'short-tv',
        description: 'una tv',
        expectedEnglishName: 'Televisions & Video Products',
        tag: 'typo',
    },

    // --- F4.1 compuestos (letra obligatorio) ---
    {
        id: 'f41-sofa-monitor',
        description: 'Quiero trasladar un sillón de tres plazas y un monitor',
        expectedEnglishName: 'Furniture',
        acceptableEnglishNames: ['Furniture', 'Computer Monitors'],
        tag: 'composite',
    },
    {
        id: 'f41-meds',
        description: 'envío de medicamentos urgentes desde el hospital',
        expectedEnglishName: 'Professional Medical Supplies',
        acceptableEnglishNames: [
            'Professional Medical Supplies',
            'Home Use Medical Supplies & Equipment',
        ],
        tag: 'composite',
    },
    {
        id: 'f41-glass',
        description: 'traslado de vidrio templado para obra',
        expectedEnglishName: 'Building Supplies',
        acceptableEnglishNames: [
            'Building Supplies',
            'Kitchen & Bath Fixtures',
            'Paint, Wall Treatments & Supplies',
        ],
        tag: 'ambiguous',
    },

    // --- negativos adicionales ---
    {
        id: 'neg-random',
        description: 'asdfgh 999 zztop sin sentido',
        expectedEnglishName: null,
        tag: 'negative',
    },
    {
        id: 'neg-abstract',
        description: 'necesito mover la felicidad y tres nubes',
        expectedEnglishName: null,
        tag: 'negative',
    },
    {
        id: 'neg-empty-ish',
        description: 'cosas varias',
        expectedEnglishName: null,
        tag: 'negative',
    },

    // --- ambiguos (calzado sin género/edad) ---
    {
        id: 'amb-shoes',
        description: 'zapatillas nike talla 42',
        expectedEnglishName: "Men's Shoes",
        acceptableEnglishNames: ["Men's Shoes", "Women's Shoes", "Boys' Shoes", "Girls' Shoes"],
        tag: 'ambiguous',
    },
    {
        id: 'amb-phone',
        description: 'un celular usado con cargador',
        expectedEnglishName: 'Cell Phones & Accessories',
        tag: 'ambiguous',
    },
];
