/**
 * Curated airport ICAO catalog for METAR lookup (data only).
 */
import type { Airport } from '@/models/airport';
import { asiaAndOceaniaAirports } from './airports/asiaAndOceania';
import { europeAirports } from './airports/europe';
import { latinAmericaAndAfricaAirports } from './airports/latinAmericaAndAfrica';
import { unitedStatesAndCanadaAirports } from './airports/unitedStatesAndCanada';

export const airportsData: Airport[] = [
  ...unitedStatesAndCanadaAirports,
  ...europeAirports,
  ...asiaAndOceaniaAirports,
  ...latinAmericaAndAfricaAirports,
];
