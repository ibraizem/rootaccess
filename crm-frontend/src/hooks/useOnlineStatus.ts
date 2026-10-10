import { useState, useEffect } from 'react';

/**
 * Hook to track online/offline status
 * Uses navigator.onLine and event listeners for real-time updates
 */
export const useOnlineStatus = () => {
    const [isOnline, setIsOnline] = useState(() => {
        // Check if window is defined (SSR safety)
        if (typeof window !== 'undefined') {
            return navigator.onLine;
        }
        return true;
    });

    useEffect(() => {
        const handleOnline = () => setIsOnline(true);
        const handleOffline = () => setIsOnline(false);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    return isOnline;
};
