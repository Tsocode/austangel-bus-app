import type { ImageSourcePropType } from 'react-native';

export const TRAVEL_VEHICLE_MODELS = [
  { id: 'no_preference', label: 'No preference', image: null },
  {
    id: 'toyota_land_cruiser_prado_2015',
    label: '2015 Toyota Land Cruiser Prado',
    image: require('../assets/images/travel-vehicles/prado-2015-illustration.jpg') as ImageSourcePropType,
  },
  {
    id: 'toyota_land_cruiser_2019',
    label: '2019 Toyota Land Cruiser',
    image: require('../assets/images/travel-vehicles/land-cruiser-2019-illustration.jpg') as ImageSourcePropType,
  },
] as const;

export type TravelVehicleModel = (typeof TRAVEL_VEHICLE_MODELS)[number]['id'];

export function getTravelVehicleModelLabel(model?: string | null): string {
  return TRAVEL_VEHICLE_MODELS.find((item) => item.id === model)?.label ?? 'No preference specified';
}
