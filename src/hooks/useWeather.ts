import { useCallback, useEffect } from 'react';
import * as Location from 'expo-location';
import { useAppDispatch } from './useAppDispatch';
import { useAppSelector } from './useAppSelector';
import { fetchCurrentWeather, fetchCachedWeather } from '../store/slices/integrationsSlice';

async function getLocation(): Promise<{ lat: number; lon: number }> {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('location-permission-denied');

  // Prefer a cached fix — instant, and avoids waiting on a cold GPS sensor.
  const last = await Location.getLastKnownPositionAsync();
  if (last) return { lat: last.coords.latitude, lon: last.coords.longitude };

  // No cached fix — request a fresh one, but never hang forever waiting on it.
  const pos = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('location-timeout')), 10_000),
    ),
  ]);
  return { lat: pos.coords.latitude, lon: pos.coords.longitude };
}

function conditionIcon(type: string, isDaytime: boolean): string {
  switch (type) {
    case 'CLEAR':  return isDaytime ? 'sunny-outline'       : 'moon-outline';
    case 'CLOUDY': return 'cloud-outline';
    case 'RAIN':   return 'rainy-outline';
    case 'SNOW':   return 'snow-outline';
    case 'STORM':  return 'thunderstorm-outline';
    case 'FOG':    return 'water-outline';
    default:       return 'partly-sunny-outline';
  }
}

export function useWeather() {
  const dispatch = useAppDispatch();
  const { current, cached, isLoading } = useAppSelector(s => s.integrations.weather);

  const refresh = useCallback(async () => {
    // Load cached data immediately so the UI has something to show
    dispatch(fetchCachedWeather());

    // Always try to get real device location for an accurate reading
    try {
      const { lat, lon } = await getLocation();
      dispatch(fetchCurrentWeather({ lat, lon }));
    } catch {
      // Location denied or unavailable — cached value stays visible
    }
  }, [dispatch]);

  useEffect(() => { refresh(); }, []);

  // Prefer the freshly-fetched location-based reading over the cached one
  const data = current ?? cached;
  if (!data) return { weatherSignal: null, isLoading, refresh };

  const w = data.weather;
  const toFahrenheit = (celsius: number) => (celsius * 9) / 5 + 32;
  const tempStr = `${Math.round(toFahrenheit(w.temperature_celsius))}°F`;

  return {
    weatherSignal: {
      temp:      tempStr,
      condition: w.condition,
      icon:      conditionIcon(w.condition_type, data.day.is_daytime),
      humidity:  w.humidity_percent,
      feelsLike: Math.round(toFahrenheit(w.feels_like_celsius)),
      uvIndex:   w.uv_index,
    },
    isLoading,
    refresh,
  };
}
