import { create } from 'zustand';
import api from '../lib/api';

const getStoredUser = () => {
  try {
    const storedUser = localStorage.getItem('eventhub_user');
    return storedUser ? JSON.parse(storedUser) : null;
  } catch {
    localStorage.removeItem('eventhub_user');
    return null;
  }
};

const useAuthStore = create((set) => ({
  user: getStoredUser(),
  token: localStorage.getItem('eventhub_token') || null,
  loading: false,

  register: async (userData) => {
    set({ loading: true });

    try {
      const response = await api.post('/auth/register', userData);

      set({ loading: false });

      return { success: true, data: response.data };
    } catch (error) {
      set({ loading: false });

      return {
        success: false,
        message: error.response?.data?.message || 'Registration failed',
      };
    }
  },

  login: async (credentials) => {
    set({ loading: true });

    try {
      const response = await api.post('/auth/login', credentials);

      const { token, user } = response.data;

      localStorage.setItem('eventhub_token', token);
      localStorage.setItem('eventhub_user', JSON.stringify(user));

      set({
        token,
        user,
        loading: false,
      });

      return { success: true };
    } catch (error) {
      set({ loading: false });

      return {
        success: false,
        message: error.response?.data?.message || 'Login failed',
      };
    }
  },

  logout: () => {
    localStorage.removeItem('eventhub_token');
    localStorage.removeItem('eventhub_user');

    set({
      user: null,
      token: null,
    });
  },
}));

export default useAuthStore;