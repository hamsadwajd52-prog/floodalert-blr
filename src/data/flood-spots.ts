/**
 * Known flood-prone spots in Bengaluru.
 *
 * Compiled by hand from news coverage of past urban-flooding events.
 * Coordinates are APPROXIMATE (good to roughly a few hundred metres) and the
 * list is not exhaustive. Before relying on this beyond a demo, cross-check
 * against the city corporation's official list of vulnerable spots.
 *
 * vulnerability:
 *   1 = occasional waterlogging
 *   2 = recurring waterlogging in heavy rain
 *   3 = chronic / severe flooding, history of major incidents
 */

import type { Vulnerability } from '@/lib/risk';

export type SpotType = 'junction' | 'underpass' | 'road' | 'layout';

export type FloodSpot = {
  id: string;
  name: string;
  area: string;
  latitude: number;
  longitude: number;
  type: SpotType;
  vulnerability: Vulnerability;
  note: string;
};

export const FLOOD_SPOTS: readonly FloodSpot[] = [
  {
    id: 'silk-board',
    name: 'Silk Board Junction',
    area: 'BTM / HSR',
    latitude: 12.9177,
    longitude: 77.6238,
    type: 'junction',
    vulnerability: 3,
    note: 'Hosur Road–ORR junction; water pools quickly and traffic backs up across south Bengaluru.',
  },
  {
    id: 'bellandur-orr',
    name: 'Bellandur ORR (Ecospace stretch)',
    area: 'Bellandur',
    latitude: 12.926,
    longitude: 77.6762,
    type: 'road',
    vulnerability: 3,
    note: 'Badly flooded in September 2022; tech-corridor commuters stranded.',
  },
  {
    id: 'rainbow-drive',
    name: 'Rainbow Drive Layout',
    area: 'Sarjapur Road',
    latitude: 12.9092,
    longitude: 77.683,
    type: 'layout',
    vulnerability: 3,
    note: 'Residents evacuated by boat during the September 2022 floods.',
  },
  {
    id: 'yemalur',
    name: 'Yemalur',
    area: 'Marathahalli',
    latitude: 12.956,
    longitude: 77.678,
    type: 'layout',
    vulnerability: 3,
    note: 'Low-lying area beside the lake outflow; severely flooded in September 2022.',
  },
  {
    id: 'kr-circle-underpass',
    name: 'KR Circle Underpass',
    area: 'Central Bengaluru',
    latitude: 12.9748,
    longitude: 77.5853,
    type: 'underpass',
    vulnerability: 3,
    note: 'Underpass fills fast in a downpour; a fatal incident occurred here in May 2023.',
  },
  {
    id: 'kendriya-vihar',
    name: 'Kendriya Vihar',
    area: 'Yelahanka',
    latitude: 13.088,
    longitude: 77.585,
    type: 'layout',
    vulnerability: 3,
    note: 'Apartment complex marooned during the October 2024 Yelahanka floods.',
  },
  {
    id: 'sai-layout',
    name: 'Sai Layout',
    area: 'Horamavu',
    latitude: 13.028,
    longitude: 77.662,
    type: 'layout',
    vulnerability: 3,
    note: 'Repeatedly inundated; severe flooding in May 2025.',
  },
  {
    id: 'manyata',
    name: 'Manyata Tech Park Road',
    area: 'Nagawara',
    latitude: 13.046,
    longitude: 77.621,
    type: 'road',
    vulnerability: 2,
    note: 'Access roads waterlogged in October 2024.',
  },
  {
    id: 'hebbal',
    name: 'Hebbal Flyover Junction',
    area: 'Hebbal',
    latitude: 13.0358,
    longitude: 77.597,
    type: 'junction',
    vulnerability: 2,
    note: 'Service roads under the flyover pond in heavy rain.',
  },
  {
    id: 'shanthinagar',
    name: 'Shanthinagar (Double Road)',
    area: 'Shanthinagar',
    latitude: 12.958,
    longitude: 77.598,
    type: 'road',
    vulnerability: 2,
    note: 'Recurring waterlogging near the bus depot.',
  },
  {
    id: 'koramangala-st-bed',
    name: 'Koramangala ST Bed',
    area: 'Koramangala',
    latitude: 12.933,
    longitude: 77.629,
    type: 'layout',
    vulnerability: 2,
    note: 'Low-lying pocket next to the storm-water drain.',
  },
  {
    id: 'hsr-agara',
    name: 'HSR Layout (Agara side)',
    area: 'HSR Layout',
    latitude: 12.922,
    longitude: 77.646,
    type: 'layout',
    vulnerability: 2,
    note: 'Streets near the lake waterlog after intense spells.',
  },
  {
    id: 'btm-madiwala',
    name: 'BTM Layout / Madiwala',
    area: 'BTM Layout',
    latitude: 12.918,
    longitude: 77.61,
    type: 'layout',
    vulnerability: 2,
    note: 'Recurring waterlogging on inner roads.',
  },
  {
    id: 'marathahalli-bridge',
    name: 'Marathahalli Bridge (ORR)',
    area: 'Marathahalli',
    latitude: 12.956,
    longitude: 77.701,
    type: 'junction',
    vulnerability: 2,
    note: 'ORR stretch slows to a crawl when the underpass area floods.',
  },
  {
    id: 'hoodi',
    name: 'Hoodi / Mahadevapura',
    area: 'Mahadevapura',
    latitude: 12.9915,
    longitude: 77.71,
    type: 'road',
    vulnerability: 2,
    note: 'Main roads waterlogged in heavy rain.',
  },
  {
    id: 'varthur',
    name: 'Varthur',
    area: 'Varthur',
    latitude: 12.94,
    longitude: 77.746,
    type: 'road',
    vulnerability: 2,
    note: 'Lake overflow affects nearby roads.',
  },
  {
    id: 'kr-puram',
    name: 'KR Puram / Tin Factory',
    area: 'KR Puram',
    latitude: 13.0,
    longitude: 77.672,
    type: 'junction',
    vulnerability: 2,
    note: 'Busy junction where water pools quickly.',
  },
  {
    id: 'bommanahalli',
    name: 'Bommanahalli (Hosur Road)',
    area: 'Bommanahalli',
    latitude: 12.901,
    longitude: 77.624,
    type: 'road',
    vulnerability: 2,
    note: 'Hosur Road service lanes waterlog in heavy rain.',
  },
  {
    id: 'nayandahalli',
    name: 'Nayandahalli Junction (Mysore Road)',
    area: 'Mysore Road',
    latitude: 12.945,
    longitude: 77.525,
    type: 'junction',
    vulnerability: 1,
    note: 'Occasional waterlogging near the Vrishabhavathi valley.',
  },
  {
    id: 'anand-rao-underpass',
    name: 'Anand Rao Circle Underpass',
    area: 'Gandhinagar',
    latitude: 12.98,
    longitude: 77.577,
    type: 'underpass',
    vulnerability: 1,
    note: 'Underpass can hold water after a downpour.',
  },
  {
    id: 'kengeri',
    name: 'Kengeri',
    area: 'Kengeri',
    latitude: 12.908,
    longitude: 77.485,
    type: 'layout',
    vulnerability: 1,
    note: 'Low-lying streets near the stream waterlog occasionally.',
  },
];

/** A view of the city that frames every spot. */
export const BENGALURU_REGION = {
  latitude: 12.98,
  longitude: 77.62,
  latitudeDelta: 0.28,
  longitudeDelta: 0.28,
};
