// Health-area palette matched to the supplied report chart. Stable sector IDs
// keep PL/EN labels and refreshed Google Sheets data on the same colour mapping.
export const femtechSectorColors: Readonly<Record<string, string>> = {
  "plodnosc-i-planowanie-rodziny": "#cca54d",
  "ciaza-porod-i-polog": "#6e7248",
  "zdrowie-menstruacyjne-i-intymne": "#81261f",
  "menopauza": "#52617e",
  "zdrowie-hormonalne-i-holistyczne-w-tym-pcos-i-choroby-przewlekle": "#455d4a",
  "endometrioza-i-choroby-pokrewne": "#79583b",
  "onkologia": "#59304b",
  "zdrowie-dna-miednicy": "#5f8280",
  "zdrowie-psychiczne-i-dobrostan": "#af6b48",
};

export const femtechSectorColor = (sectorId: string) => femtechSectorColors[sectorId] ?? "#8b1a1a";

// Pick readable ink for a circle's actual colour after mixing it with --bone.
// Opacity affects the fill only, never the number or city label.
export function femtechMarkerInk(color: string, intensity: number) {
  const fill = color.match(/[a-f\d]{2}/gi)!.map(value => parseInt(value, 16));
  const bone = [253, 251, 247];
  const ratio = intensity / 100;
  const luminance = (rgb: number[]) => rgb.map(value => {
    const channel = value / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const background = luminance(fill.map((channel, index) => channel * ratio + bone[index] * (1 - ratio)));
  const lightContrast = (luminance(bone) + 0.05) / (background + 0.05);
  const darkContrast = (background + 0.05) / 0.05;
  return lightContrast >= darkContrast ? "var(--bone)" : "#000000";
}
