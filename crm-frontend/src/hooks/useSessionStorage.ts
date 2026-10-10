import { useState, useEffect } from 'react';

/**
 * A custom hook to read and write values to sessionStorage.
 * @param key The key under which the value is stored in sessionStorage
 * @param defaultValue The initial value to use if none is found in storage
 */
export function useSessionStorage<T>(key: string, defaultValue: T): [T, (val: T | ((prev: T) => T)) => void] {
    // Read value from sessionStorage on initial render
    const [storedValue, setStoredValue] = useState<T>(() => {
        try {
            const item = window.sessionStorage.getItem(key);
            return item ? JSON.parse(item) : defaultValue;
        } catch (error) {
            console.warn(`Error reading sessionStorage key "${key}":`, error);
            return defaultValue;
        }
    });

    // Update sessionStorage whenever the state changes
    useEffect(() => {
        try {
            if (storedValue === undefined) {
                window.sessionStorage.removeItem(key);
            } else {
                window.sessionStorage.setItem(key, JSON.stringify(storedValue));
            }
        } catch (error) {
            console.warn(`Error setting sessionStorage key "${key}":`, error);
        }
    }, [key, storedValue]);

    return [storedValue, setStoredValue];
}
