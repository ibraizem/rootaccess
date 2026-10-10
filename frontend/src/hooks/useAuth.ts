
import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';

export interface User {
    id: string;
    email: string;
    organization_id: string;
    organization_name: string;
    role: string;
}

export function useAuth() {
    const [user, setUser] = useState<User | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    const fetchUser = useCallback(async () => {
        const token = localStorage.getItem('zl_token');
        if (!token) {
            setIsLoading(false);
            return;
        }

        try {
            const userData = await api.get<User>('/auth/me');
            setUser(userData);
        } catch (err) {
            console.error('Failed to fetch user:', err);
            localStorage.removeItem('zl_token');
            setUser(null);
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchUser();
    }, [fetchUser]);

    const login = async (token: string, userData: User) => {
        localStorage.setItem('zl_token', token);
        setUser(userData);
    };

    const logout = () => {
        localStorage.removeItem('zl_token');
        setUser(null);
        window.location.href = '/login';
    };

    return { user, isLoading, login, logout, isAuthenticated: !!user };
}
