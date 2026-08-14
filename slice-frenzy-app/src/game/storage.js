import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEY } from './config';

// AsyncStorage is async and can fail (full disk, corrupted store). A lost high
// score is never worth surfacing an error into gameplay.

export async function loadBest() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const value = Number.parseInt(raw ?? '0', 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export async function saveBest(score) {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, String(score));
  } catch {
    /* score just won't persist */
  }
}
