/*
 * DEMONSTRATION DATA — the revenue chart has no real source until the finance module exists.
 * The dashboard labels it as illustrative. Everything else on the dashboard comes from the API.
 */
import type { MonthlyRevenue } from './dashboard.types';

export const DEMO_MONTHLY_REVENUE: readonly MonthlyRevenue[] = [
  { month: 'Jul', monthLong: 'julho', value: 7_200 },
  { month: 'Ago', monthLong: 'agosto', value: 8_100 },
  { month: 'Set', monthLong: 'setembro', value: 7_600 },
  { month: 'Out', monthLong: 'outubro', value: 9_300 },
  { month: 'Nov', monthLong: 'novembro', value: 10_580 },
  { month: 'Dez', monthLong: 'dezembro', value: 12_480 },
];
