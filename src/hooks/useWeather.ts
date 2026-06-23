import { useCallback, useEffect } from 'react';
import { Platform, PermissionsAndroid } from 'react-native';
import { useAppDispatch } from './useAppDispatch';
import { useAppSelector } from './useAppSelector';
import { fetchCurrentWeather, fetchCachedWeather } from '../store/slices/integrationsSlice';

async function requestLocationPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.ACCESS_COARSE_LOCATION,
    );
    return result === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

function getLocation(): Promise<{ lat: number; lon: number }> {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      pos => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      reject,
      { timeout: 8000, maximumAge: 600_000, enableHighAccuracy: false },
    );
  });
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
      const granted = await requestLocationPermission();
      if (granted) {
        const { lat, lon } = await getLocation();
        dispatch(fetchCurrentWeather({ lat, lon }));
      }
    } catch {
      // Location denied or unavailable — cached value stays visible
    }
  }, [dispatch]);

  useEffect(() => { refresh(); }, []);

  // Prefer the freshly-fetched location-based reading over the cached one
  const data = current ?? cached;
  if (!data) return { weatherSignal: null, isLoading, refresh };

  const w = data.weather;
  const tempStr = `${Math.round(w.temperature_celsius)}°C`;

  return {
    weatherSignal: {
      temp:      tempStr,
      condition: w.condition,
      icon:      conditionIcon(w.condition_type, data.day.is_daytime),
      humidity:  w.humidity_percent,
      feelsLike: Math.round(w.feels_like_celsius),
      uvIndex:   w.uv_index,
    },
    isLoading,
    refresh,
  };
}
