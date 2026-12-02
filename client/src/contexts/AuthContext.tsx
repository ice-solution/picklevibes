import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import axios from 'axios';
import apiConfig from '../config/api';

export interface ManagedStore {
  id: string;
  name: string;
  slug: string;
  membershipRole?: string;
}

interface PlatformMembershipInfo {
  tier: string;
  expiry?: string | null;
  isVipActive?: boolean;
  source?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  membershipLevel: string;
  membershipExpiry?: string | null;
  platformMembership?: PlatformMembershipInfo;
  isPlatformAdmin?: boolean;
  managedStores?: ManagedStore[];
  googleLinked?: boolean;
  needsPhone?: boolean;
  preferences?: {
    notifications: {
      email: boolean;
      sms: boolean;
    };
    skillLevel: string;
  };
  lastLogin?: string;
  createdAt?: string;
}

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<User>;
  loginWithGoogle: (credential: string) => Promise<User>;
  register: (userData: RegisterData) => Promise<User>;
  logout: () => void;
  loading: boolean;
  updateProfile: (userData: Partial<User>) => Promise<void>;
}

interface RegisterData {
  name: string;
  email: string;
  password: string;
  phone: string;
  directMarketingOptIn?: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

axios.defaults.baseURL = apiConfig.API_BASE_URL;

function applyAuthSession(token: string, nextUser: User, setUser: (u: User) => void) {
  localStorage.setItem('token', token);
  axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  setUser(nextUser);
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      fetchUser();
    } else {
      setLoading(false);
    }
  }, []);

  const fetchUser = useCallback(async () => {
    try {
      const response = await axios.get('/auth/me');
      setUser(response.data.user);
    } catch (error) {
      console.error('獲取用戶信息失敗:', error);
      localStorage.removeItem('token');
      delete axios.defaults.headers.common['Authorization'];
    } finally {
      setLoading(false);
    }
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const response = await axios.post('/auth/login', { email, password });
      const { token, user: loggedInUser } = response.data;
      applyAuthSession(token, loggedInUser, setUser);
      return loggedInUser as User;
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      throw new Error(err.response?.data?.message || '登錄失敗');
    }
  };

  const loginWithGoogle = async (credential: string) => {
    try {
      const response = await axios.post('/auth/google', { credential });
      const { token, user: loggedInUser } = response.data;
      applyAuthSession(token, loggedInUser, setUser);
      return loggedInUser as User;
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      throw new Error(err.response?.data?.message || 'Google 登入失敗');
    }
  };

  const register = async (userData: RegisterData) => {
    try {
      const response = await axios.post('/auth/register', userData);
      const { token, user: registeredUser } = response.data;
      applyAuthSession(token, registeredUser, setUser);
      return registeredUser as User;
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      throw new Error(err.response?.data?.message || '註冊失敗');
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    delete axios.defaults.headers.common['Authorization'];
    setUser(null);
  };

  const updateProfile = async (userData: Partial<User>) => {
    try {
      const response = await axios.put('/auth/profile', userData);
      setUser((prev) => ({
        ...prev,
        ...response.data.user,
        platformMembership:
          response.data.user.platformMembership ?? prev?.platformMembership,
        membershipExpiry:
          response.data.user.membershipExpiry ?? prev?.membershipExpiry,
        membershipLevel:
          response.data.user.membershipLevel ?? prev?.membershipLevel,
        googleLinked: response.data.user.googleLinked ?? prev?.googleLinked,
        needsPhone: response.data.user.needsPhone ?? false,
      }));
    } catch (error: unknown) {
      const err = error as { response?: { data?: { message?: string } } };
      throw new Error(err.response?.data?.message || '更新資料失敗');
    }
  };

  const value = {
    user,
    login,
    loginWithGoogle,
    register,
    logout,
    loading,
    updateProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
