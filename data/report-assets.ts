import { sitePath } from "@/lib/site-path";
import type { PoppyLanguage } from "@/lib/language-routes";
import reportDownloads from "@/data/report-downloads.json";
import { reportCounterBaseUrl } from "@/lib/report-counter-config";

type ReportAsset = {
  pdf: string | null;
  poster: string;
  filename: string;
  width: number;
  height: number;
};

const downloads = reportDownloads as Record<PoppyLanguage, { path: string; sha256: string; bytes: number } | null>;

// The build imports the approved Drive PDFs; credentials stay in GitHub Actions.
// A missing PDF keeps both the button and cover from starting a fake download.
export const reportAssets: Record<PoppyLanguage, ReportAsset> = {
  pl: {
    pdf: downloads.pl ? reportCounterBaseUrl ? `${reportCounterBaseUrl}/download/pl` : sitePath(downloads.pl.path) : null,
    poster: sitePath("/femtech-w-polsce-2026-cover.png"),
    filename: "FemTech-w-Polsce-2026-PL.pdf",
    width: 1588,
    height: 2246,
  },
  en: {
    pdf: downloads.en ? reportCounterBaseUrl ? `${reportCounterBaseUrl}/download/en` : sitePath(downloads.en.path) : null,
    poster: sitePath("/femtech-w-polsce-2026-cover.png"),
    filename: "FemTech-in-Poland-2026-EN.pdf",
    width: 1588,
    height: 2246,
  },
};
