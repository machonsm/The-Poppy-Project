import directory from './femtech-directory.json';

// Public snapshot refreshed from Google Sheets by scripts/sync-femtech.mjs.
export type FemtechLabel = { pl: string; en: string };
export type FemtechGroupId = 'poland';
export type FemtechSectorId = string;
export type FemtechCityId = string;
export type FemtechCompany = {
  id: string; name: string; group: string;
  cityId: FemtechCityId | null; location: FemtechLabel | null;
  assumedLocation: boolean; sectorId: string; categoryId: string;
  website: string | null;
};
export const femtechCompanies: FemtechCompany[] = directory.companies;
export const femtechSectors = directory.sectors;
export const femtechCategories = directory.categories;
