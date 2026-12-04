export interface Unit {
  id: string;
  label: string;
  factor: number;
}

export interface Dimension {
  id: string;
  name: string;
  description: string;
  keywords: string[];
  units: Unit[];
  from: string;
  to: string;
}

const u = (id: string, label: string, factor: number): Unit => ({ id, label, factor });

export const dimensions: Dimension[] = [
  {
    id: 'length',
    name: 'Length Converter',
    description: 'Convert between metres, kilometres, feet, inches, miles and more.',
    keywords: ['cm to inches', 'feet to metres', 'km to miles', 'distance'],
    from: 'cm',
    to: 'in',
    units: [
      u('mm', 'Millimetres (mm)', 0.001),
      u('cm', 'Centimetres (cm)', 0.01),
      u('m', 'Metres (m)', 1),
      u('km', 'Kilometres (km)', 1000),
      u('in', 'Inches (in)', 0.0254),
      u('ft', 'Feet (ft)', 0.3048),
      u('yd', 'Yards (yd)', 0.9144),
      u('mi', 'Miles (mi)', 1609.344),
      u('nmi', 'Nautical miles', 1852),
    ],
  },
  {
    id: 'weight',
    name: 'Weight Converter',
    description: 'Convert between kilograms, grams, pounds, ounces and more.',
    keywords: ['kg to lbs', 'pounds to kg', 'grams to ounces', 'mass'],
    from: 'kg',
    to: 'lb',
    units: [
      u('mg', 'Milligrams (mg)', 1e-6),
      u('g', 'Grams (g)', 0.001),
      u('kg', 'Kilograms (kg)', 1),
      u('t', 'Tonnes (t)', 1000),
      u('oz', 'Ounces (oz)', 0.028349523125),
      u('lb', 'Pounds (lb)', 0.45359237),
      u('st', 'Stone (st)', 6.35029318),
    ],
  },
  {
    id: 'temperature',
    name: 'Temperature Converter',
    description: 'Convert between Celsius, Fahrenheit and Kelvin.',
    keywords: ['celsius to fahrenheit', 'fahrenheit to celsius', 'kelvin'],
    from: 'c',
    to: 'f',
    units: [u('c', 'Celsius (°C)', 1), u('f', 'Fahrenheit (°F)', 1), u('k', 'Kelvin (K)', 1)],
  },
  {
    id: 'speed',
    name: 'Speed Converter',
    description: 'Convert between km/h, mph, m/s and knots.',
    keywords: ['kmh to mph', 'mph to kmh', 'knots'],
    from: 'kmh',
    to: 'mph',
    units: [
      u('ms', 'Metres per second (m/s)', 1),
      u('kmh', 'Kilometres per hour (km/h)', 1 / 3.6),
      u('mph', 'Miles per hour (mph)', 0.44704),
      u('kn', 'Knots (kn)', 1852 / 3600),
      u('fts', 'Feet per second (ft/s)', 0.3048),
    ],
  },
  {
    id: 'area',
    name: 'Area Converter',
    description: 'Convert between square metres, square feet, acres, hectares and more.',
    keywords: ['sq ft to sq m', 'acres to hectares', 'square feet'],
    from: 'sqft',
    to: 'sqm',
    units: [
      u('sqcm', 'Square centimetres (cm²)', 1e-4),
      u('sqm', 'Square metres (m²)', 1),
      u('ha', 'Hectares (ha)', 1e4),
      u('sqkm', 'Square kilometres (km²)', 1e6),
      u('sqin', 'Square inches (in²)', 0.00064516),
      u('sqft', 'Square feet (ft²)', 0.09290304),
      u('sqyd', 'Square yards (yd²)', 0.83612736),
      u('acre', 'Acres', 4046.8564224),
      u('sqmi', 'Square miles (mi²)', 2589988.110336),
    ],
  },
  {
    id: 'volume',
    name: 'Volume Converter',
    description: 'Convert between litres, millilitres, gallons, cups and more.',
    keywords: ['litres to gallons', 'ml to cups', 'fluid ounces'],
    from: 'l',
    to: 'usgal',
    units: [
      u('ml', 'Millilitres (ml)', 0.001),
      u('l', 'Litres (l)', 1),
      u('m3', 'Cubic metres (m³)', 1000),
      u('tsp', 'Teaspoons (US)', 0.00492892159375),
      u('tbsp', 'Tablespoons (US)', 0.01478676478125),
      u('floz', 'Fluid ounces (US)', 0.0295735295625),
      u('cup', 'Cups (US)', 0.2365882365),
      u('usgal', 'Gallons (US)', 3.785411784),
      u('ukgal', 'Gallons (UK)', 4.54609),
      u('ft3', 'Cubic feet (ft³)', 28.316846592),
    ],
  },
  {
    id: 'data',
    name: 'Data Size Converter',
    description: 'Convert between bytes, KB, MB, GB, TB and their binary versions.',
    keywords: ['mb to gb', 'kb to mb', 'bytes', 'file size', 'gib'],
    from: 'mb',
    to: 'gb',
    units: [
      u('bit', 'Bits', 0.125),
      u('b', 'Bytes (B)', 1),
      u('kb', 'Kilobytes (KB)', 1e3),
      u('mb', 'Megabytes (MB)', 1e6),
      u('gb', 'Gigabytes (GB)', 1e9),
      u('tb', 'Terabytes (TB)', 1e12),
      u('kib', 'Kibibytes (KiB)', 1024),
      u('mib', 'Mebibytes (MiB)', 1024 ** 2),
      u('gib', 'Gibibytes (GiB)', 1024 ** 3),
      u('tib', 'Tebibytes (TiB)', 1024 ** 4),
    ],
  },
  {
    id: 'time',
    name: 'Time Converter',
    description: 'Convert between seconds, minutes, hours, days, weeks and years.',
    keywords: ['hours to minutes', 'days to hours', 'seconds'],
    from: 'h',
    to: 'min',
    units: [
      u('ms', 'Milliseconds', 0.001),
      u('s', 'Seconds', 1),
      u('min', 'Minutes', 60),
      u('h', 'Hours', 3600),
      u('d', 'Days', 86400),
      u('wk', 'Weeks', 604800),
      u('mo', 'Months (average)', 2629800),
      u('yr', 'Years (365.25 days)', 31557600),
    ],
  },
  {
    id: 'pressure',
    name: 'Pressure Converter',
    description: 'Convert between pascals, bar, psi, atmospheres and mmHg.',
    keywords: ['psi to bar', 'bar to psi', 'atm'],
    from: 'psi',
    to: 'bar',
    units: [
      u('pa', 'Pascals (Pa)', 1),
      u('kpa', 'Kilopascals (kPa)', 1000),
      u('bar', 'Bar', 1e5),
      u('psi', 'Pounds per square inch (psi)', 6894.757293168),
      u('atm', 'Atmospheres (atm)', 101325),
      u('mmhg', 'Millimetres of mercury (mmHg)', 133.322387415),
    ],
  },
  {
    id: 'energy',
    name: 'Energy Converter',
    description: 'Convert between joules, calories, kilowatt-hours and BTU.',
    keywords: ['kcal to kj', 'joules to calories', 'kwh'],
    from: 'kcal',
    to: 'kj',
    units: [
      u('j', 'Joules (J)', 1),
      u('kj', 'Kilojoules (kJ)', 1000),
      u('cal', 'Calories (cal)', 4.184),
      u('kcal', 'Kilocalories (kcal)', 4184),
      u('wh', 'Watt-hours (Wh)', 3600),
      u('kwh', 'Kilowatt-hours (kWh)', 3.6e6),
      u('btu', 'British thermal units (BTU)', 1055.05585262),
    ],
  },
  {
    id: 'power',
    name: 'Power Converter',
    description: 'Convert between watts, kilowatts and horsepower.',
    keywords: ['hp to kw', 'kw to hp', 'watts'],
    from: 'hp',
    to: 'kw',
    units: [
      u('w', 'Watts (W)', 1),
      u('kw', 'Kilowatts (kW)', 1000),
      u('mw', 'Megawatts (MW)', 1e6),
      u('hp', 'Horsepower (mechanical)', 745.6998715822702),
      u('ps', 'Horsepower (metric)', 735.49875),
    ],
  },
  {
    id: 'angle',
    name: 'Angle Converter',
    description: 'Convert between degrees, radians, gradians and turns.',
    keywords: ['degrees to radians', 'radians to degrees'],
    from: 'deg',
    to: 'rad',
    units: [
      u('deg', 'Degrees (°)', 1),
      u('rad', 'Radians (rad)', 180 / Math.PI),
      u('grad', 'Gradians (gon)', 0.9),
      u('turn', 'Turns', 360),
    ],
  },
  {
    id: 'frequency',
    name: 'Frequency Converter',
    description: 'Convert between hertz, kilohertz, megahertz and gigahertz.',
    keywords: ['hz to khz', 'mhz to ghz'],
    from: 'mhz',
    to: 'ghz',
    units: [u('hz', 'Hertz (Hz)', 1), u('khz', 'Kilohertz (kHz)', 1e3), u('mhz', 'Megahertz (MHz)', 1e6), u('ghz', 'Gigahertz (GHz)', 1e9)],
  },
];

const toCelsius: Record<string, (v: number) => number> = {
  c: (v) => v,
  f: (v) => ((v - 32) * 5) / 9,
  k: (v) => v - 273.15,
};
const fromCelsius: Record<string, (v: number) => number> = {
  c: (v) => v,
  f: (v) => (v * 9) / 5 + 32,
  k: (v) => v + 273.15,
};

export function convert(dim: Dimension, value: number, from: string, to: string): number {
  if (dim.id === 'temperature') return fromCelsius[to](toCelsius[from](value));
  const a = dim.units.find((x) => x.id === from)!;
  const b = dim.units.find((x) => x.id === to)!;
  return (value * a.factor) / b.factor;
}
