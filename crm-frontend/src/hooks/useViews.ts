import { useState, useCallback, useEffect } from 'react';
import { View, CreateViewRequest, UpdateViewRequest } from '../services/api';
import apiService from '../services/api';

export function useViews() {
  const [views, setViews] = useState<View[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchViews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiService.getViews();
      setViews(data);
    } catch (err) {
      setError(apiService.getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const createView = useCallback(async (viewData: CreateViewRequest) => {
    setLoading(true);
    setError(null);
    try {
      const newView = await apiService.createView(viewData);
      setViews((prev) => [newView, ...prev]);
    } catch (err) {
      setError(apiService.getErrorMessage(err));
      throw err; // re-throw for form handling
    } finally {
      setLoading(false);
    }
  }, []);

  const updateView = useCallback(async (id: string, viewData: UpdateViewRequest) => {
    setLoading(true);
    setError(null);
    try {
      const updatedView = await apiService.updateView(id, viewData);
      setViews((prev) => prev.map((v) => (v.id === id ? updatedView : v)));
    } catch (err) {
      setError(apiService.getErrorMessage(err));
      throw err; // re-throw for form handling
    } finally {
      setLoading(false);
    }
  }, []);

  const deleteView = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      await apiService.deleteView(id);
      setViews((prev) => prev.filter((v) => v.id !== id));
    } catch (err) {
      setError(apiService.getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchViews();
  }, [fetchViews]);

  return {
    views,
    loading,
    error,
    fetchViews,
    createView,
    updateView,
    deleteView,
  };
}
