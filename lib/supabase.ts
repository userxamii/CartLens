import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';
 

const SUPABASE_URL = 'https://chtqwlxwdigdcdceflhz.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNodHF3bHh3ZGlnZGNkY2VmbGh6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg4NjIzNTUsImV4cCI6MjA5NDQzODM1NX0.P63M5Ig7uS-zJI7poeBqd6GKTdnZz7xbj3z7PzKYaDU';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
 