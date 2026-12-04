export type AnalyticsSummary = {
  visits: number;
  views: number;
  days: { date: string; visits: number; views: number }[];
  pages: { name: string; count: number }[];
  countries: { name: string; count: number }[];
  cities: { name: string; count: number }[];
  sources: { name: string; count: number }[];
};
