import 'react-native-url-polyfill/auto';

import { createClient, type SupportedStorage } from '@supabase/supabase-js';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

function browserStorage() {
  return Platform.OS === 'web' && typeof window !== 'undefined' && typeof globalThis.localStorage !== 'undefined'
    ? globalThis.localStorage
    : null;
}

// Expo Router also evaluates this module while statically rendering routes in Node.
// That environment can report a native Platform.OS, but has no SecureStore native module.
function isServerRender() {
  return typeof window === 'undefined';
}

const secureStorage: SupportedStorage = {
  getItem: async (key) => {
    if (isServerRender()) return null;
    const storage = browserStorage();
    return Platform.OS === 'web' ? storage?.getItem(key) ?? null : SecureStore.getItemAsync(key);
  },
  setItem: async (key, value) => {
    if (isServerRender()) return;
    const storage = browserStorage();
    if (Platform.OS === 'web') storage?.setItem(key, value);
    else await SecureStore.setItemAsync(key, value);
  },
  removeItem: async (key) => {
    if (isServerRender()) return;
    const storage = browserStorage();
    if (Platform.OS === 'web') storage?.removeItem(key);
    else await SecureStore.deleteItemAsync(key);
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: { storage: secureStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    })
  : null;

export function requireSupabase() {
  if (!supabase) throw new Error('Configura EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY para habilitar la nube.');
  return supabase;
}

export async function requireCloudSession() {
  const client = requireSupabase();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (data.session) return data.session;

  const { data: anonymous, error: signInError } = await client.auth.signInAnonymously();
  if (signInError) {
    throw new Error('Activa el acceso anónimo en Supabase Authentication para respaldar en Tigris.');
  }
  if (!anonymous.session) throw new Error('No se pudo iniciar una sesión segura para la nube.');
  return anonymous.session;
}
