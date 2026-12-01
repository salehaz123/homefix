import { getItem, removeItem, setItem } from './storage';

// Where we keep the login token so the user stays signed in.
const KEY = 'homefix_token';

export const saveToken = (token: string) => setItem(KEY, token);
export const loadToken = () => getItem(KEY);
export const clearToken = () => removeItem(KEY);
