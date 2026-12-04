import { useState, useEffect, useCallback } from 'react';

export default function useNetworkStatus() {
    const [isOffline, setIsOffline] = useState(() =>
        typeof navigator !== 'undefined' ? !navigator.onLine : false
    );

    const retry = useCallback(() => {
        if (typeof navigator !== 'undefined') {
            setIsOffline(!navigator.onLine);
            return navigator.onLine;
        }
        return true;
    }, []);

    useEffect(() => {
        const handleOnline = () => setIsOffline(false);
        const handleOffline = () => setIsOffline(true);

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    return { isOffline, retry };
}
