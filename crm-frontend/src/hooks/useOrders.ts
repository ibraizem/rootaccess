import { useState, useEffect, useCallback } from 'react';
import { apiService, Order } from '../services/api';

export const useOrders = () => {
    const [orders, setOrders] = useState<Order[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchOrders = useCallback(async () => {
        try {
            setLoading(true);
            const data = await apiService.getOrders();
            setOrders(data);
            setError(null);
        } catch (err: any) {
            setError(apiService.getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, []);

    const createOrder = async (data: any) => {
        try {
            const newOrder = await apiService.createOrder(data);
            setOrders(prev => [newOrder, ...prev]);
            return newOrder;
        } catch (err: any) {
            throw new Error(apiService.getErrorMessage(err));
        }
    };

    const deleteOrder = async (id: string) => {
        try {
            await apiService.deleteOrder(id);
            setOrders(prev => prev.filter(o => o.id !== id));
        } catch (err: any) {
            throw new Error(apiService.getErrorMessage(err));
        }
    };

    const updateOrder = async (id: string, data: Partial<Order>) => {
        try {
            const updatedOrder = await apiService.updateOrder(id, data);
            setOrders(prev => prev.map(o => o.id === id ? updatedOrder : o));
            return updatedOrder;
        } catch (err: any) {
            throw new Error(apiService.getErrorMessage(err));
        }
    };

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    return { orders, loading, error, fetchOrders, createOrder, deleteOrder, updateOrder };
};
