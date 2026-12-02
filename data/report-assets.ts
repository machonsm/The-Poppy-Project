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
export const reportOpensInDrive = process.env.NEXT_PUBLIC_SITE_ENV === "production";

// The build imports the approved Drive PDFs; credentials stay in GitHub Actions.
// A missing PDF keeps both the button and cover from starting a fake download.
export const reportAssets: Record<PoppyLanguage, ReportAsset> = {
  pl: {
    pdf: reportOpensInDrive ? "https://drive.google.com/file/d/1Ft17Q2RF_B5BYKTEvg3SGQ_2GFZ95ciY/view" :
      downloads.pl ? reportCounterBaseUrl ? `${reportCounterBaseUrl}/download/pl` : sitePath(downloads.pl.path) : null,
    poster: sitePath("/femtech-w-polsce-2026-cover.png"),
    filename: "FemTech-w-Polsce-2026-PL.pdf",
    width: 595,
    height: 844,
  },
  en: {
    pdf: reportOpensInDrive ? "https://drive.google.com/file/d/1z6ZY1R5xEc1lLE9s5R0xvxylY_EIaI7y/view" :
      downloads.en ? reportCounterBaseUrl ? `${reportCounterBaseUrl}/download/en` : sitePath(downloads.en.path) : null,
    poster: sitePath("/femtech-in-poland-2026-cover.png"),
    filename: "FemTech-in-Poland-2026-EN.pdf",
    width: 594,
    height: 841,
  },
};
