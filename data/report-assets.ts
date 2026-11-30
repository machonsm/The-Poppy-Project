import { sitePath } from "@/lib/site-path";
import type { PoppyLanguage } from "@/lib/language-routes";

type ReportAsset = {
  pdf: string | null;
  poster: string;
  filename: string;
  width: number;
  height: number;
};

// Connect the separate PL/EN PDFs here once the approved files are available.
// A missing PDF keeps both the button and cover from starting a fake download.
export const reportAssets: Record<PoppyLanguage, ReportAsset> = {
  pl: {
    pdf: null,
    poster: sitePath("/femtech-w-polsce-2026-cover.png"),
    filename: "FemTech-w-Polsce-2026-PL.pdf",
    width: 1588,
    height: 2246,
  },
  en: {
    pdf: null,
    poster: sitePath("/femtech-w-polsce-2026-cover.png"),
    filename: "FemTech-in-Poland-2026-EN.pdf",
    width: 1588,
    height: 2246,
  },
};
