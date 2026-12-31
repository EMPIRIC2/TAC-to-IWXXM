/** Airports of South America, Africa, Mexico, and Central America. */
import type { Airport } from '@/models/airport';

export const latinAmericaAndAfricaAirports: Airport[] = [
  // South America
  {
    icao: 'SBGR',
    iata: 'GRU',
    name: 'São Paulo/Guarulhos International Airport',
    city: 'São Paulo',
    country: 'Brazil',
  },
  {
    icao: 'SBGL',
    iata: 'GIG',
    name: 'Rio de Janeiro/Galeão International Airport',
    city: 'Rio de Janeiro',
    country: 'Brazil',
  },
  {
    icao: 'SCEL',
    iata: 'SCL',
    name: 'Arturo Merino Benítez International Airport',
    city: 'Santiago',
    country: 'Chile',
  },
  {
    icao: 'SAEZ',
    iata: 'EZE',
    name: 'Ministro Pistarini International Airport',
    city: 'Buenos Aires',
    country: 'Argentina',
  },
  {
    icao: 'SKBO',
    iata: 'BOG',
    name: 'El Dorado International Airport',
    city: 'Bogotá',
    country: 'Colombia',
  },
  {
    icao: 'SPIM',
    iata: 'LIM',
    name: 'Jorge Chávez International Airport',
    city: 'Lima',
    country: 'Peru',
  },

  // Africa
  {
    icao: 'FACT',
    iata: 'CPT',
    name: 'Cape Town International Airport',
    city: 'Cape Town',
    country: 'South Africa',
  },
  {
    icao: 'FAOR',
    iata: 'JNB',
    name: 'O. R. Tambo International Airport',
    city: 'Johannesburg',
    country: 'South Africa',
  },
  {
    icao: 'HECA',
    iata: 'CAI',
    name: 'Cairo International Airport',
    city: 'Cairo',
    country: 'Egypt',
  },
  {
    icao: 'GMMN',
    iata: 'CAS',
    name: 'Mohammed V International Airport',
    city: 'Casablanca',
    country: 'Morocco',
  },
  {
    icao: 'HAAB',
    iata: 'ADD',
    name: 'Addis Ababa Bole International Airport',
    city: 'Addis Ababa',
    country: 'Ethiopia',
  },

  // Mexico & Central America
  {
    icao: 'MMMX',
    iata: 'MEX',
    name: 'Mexico City International Airport',
    city: 'Mexico City',
    country: 'Mexico',
  },
  {
    icao: 'MMUN',
    iata: 'CUN',
    name: 'Cancún International Airport',
    city: 'Cancún',
    country: 'Mexico',
  },
  {
    icao: 'MMGL',
    iata: 'GDL',
    name: 'Guadalajara International Airport',
    city: 'Guadalajara',
    country: 'Mexico',
  },
  {
    icao: 'MMMY',
    iata: 'MTY',
    name: 'Monterrey International Airport',
    city: 'Monterrey',
    country: 'Mexico',
  },
  {
    icao: 'MROC',
    iata: 'SJO',
    name: 'Juan Santamaría International Airport',
    city: 'San José',
    country: 'Costa Rica',
  },
  {
    icao: 'MPTO',
    iata: 'PTY',
    name: 'Tocumen International Airport',
    city: 'Panama City',
    country: 'Panama',
  },
];
