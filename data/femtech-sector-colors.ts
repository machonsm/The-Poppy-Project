// Exact HEX values from the supplied Poppy Project brand palette. Stable sector IDs
// keep PL/EN labels and refreshed Google Sheets data on the same colour mapping.
export const femtechSectorColors: Readonly<Record<string, string>> = {
  "plodnosc-i-planowanie-rodziny": "#d9a441", // Ochre
  "ciaza-porod-i-polog": "#6e7248", // Olive
  "zdrowie-menstruacyjne-i-intymne": "#8b1a1a", // Deep Poppy
  "menopauza": "#4a5f7a", // Slate Blue
  "zdrowie-hormonalne-i-holistyczne-w-tym-pcos-i-choroby-przewlekle": "#3f5a45", // Forest
  "endometrioza-i-choroby-pokrewne": "#7a5233", // Walnut
  "onkologia": "#5b2e48", // Plum
  "zdrowie-dna-miednicy": "#8fa7b5", // Dusty Blue
  "zdrowie-psychiczne-i-dobrostan": "#c4663f", // Terracotta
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
