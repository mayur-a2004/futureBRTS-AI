// 👉 Global Auth Context for Future BRTS
// 👉 Isme user status, onboarding status aur primary intent management hai

import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import axios from 'axios';
import { authApi } from '../api/auth.api';

export type BuilderMode = 'Student' | 'Project' | 'Career' | 'Business' | 'Exam';

export interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: number;
    session_id: string;
}



interface AuthContextType {
    user: any;
    token: string | null;
    isAuthenticated: boolean;
    onboardingCompleted: boolean;
    initialIntent: string;
    enabledFeatures: string[];
    login: (user: any, token: string) => void;
    logout: () => void;
    setIntent: (text: string) => void;
    setUser: (user: any) => void;
    completeOnboardingState: () => void;
    setTokenBalance: (balance: number) => void;
    loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_STORAGE_KEYS = [
    'fbrts_token',
    'token',
    'fbrts_user',
    'user',
    'fbrts_auth_token',
    'fbrts_teacher_token',
    'fbrts_teacher_user',
    'minerva_token',
    'fbrts_intent',
    'fbrts_initial_prompt',
    'fbrts_active_session',
    'fbrts_onboarding_backup',
    'active_room_code',
];

export const clearAuthStorage = () => {
    try {
        AUTH_STORAGE_KEYS.forEach((key) => localStorage.removeItem(key));
        const dynamicKeys: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            if (
                key.startsWith('fbrts_fast_') ||
                key.startsWith('fbrts_teacher_') ||
                key === 'fbrts_token' ||
                key === 'fbrts_user' ||
                key === 'fbrts_active_session' ||
                key === 'fbrts_intent'
            ) {
                dynamicKeys.push(key);
            }
        }
        dynamicKeys.forEach((key) => localStorage.removeItem(key));
    } catch { /* ignore storage errors */ }
    try {
        sessionStorage.removeItem('fbrts_guest_session_id');
    } catch { /* ignore storage errors */ }
    try {
        delete axios.defaults.headers.common['Authorization'];
    } catch { /* ignore */ }
};

// ⚡ Synchronous check at module load — zero delay for new & returning users
const _storedToken = localStorage.getItem('fbrts_token');
const _hasStoredToken = !!_storedToken;
if (_storedToken) {
    try {
        axios.defaults.headers.common['Authorization'] = `Bearer ${_storedToken}`;
    } catch { /* ignore */ }
}
const _getStoredUser = () => {
    try {
        const u = localStorage.getItem('fbrts_user');
        return u ? JSON.parse(u) : null;
    } catch { return null; }
};
const _storedUser = _getStoredUser();

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<any>(_storedUser);
    const [token, setToken] = useState<string | null>(localStorage.getItem('fbrts_token'));
    const [isAuthenticated, setIsAuthenticated] = useState(_hasStoredToken);
    const [onboardingCompleted, setOnboardingCompleted] = useState(_storedUser?.onboardingCompleted ?? true);
    const [initialIntent, setInitialIntent] = useState(localStorage.getItem('fbrts_intent') || '');
    // ⚡ Instant 0ms load: if user is stored or no token → loading = false immediately!
    const [loading, setLoading] = useState(_hasStoredToken && !_storedUser);
    const [enabledFeatures, setEnabledFeatures] = useState<string[]>([]);

    useEffect(() => {
        const initAuth = async () => {
            const tokenVal = localStorage.getItem('fbrts_token');
            if (tokenVal) {
                try {
                    const res = await authApi.getMe(tokenVal);
                    // Ignore response if user logged out or switched accounts while request was in flight
                    if (localStorage.getItem('fbrts_token') !== tokenVal) {
                        setLoading(false);
                        return;
                    }
                    if (res.success && res.user) {
                        const userData = res.user;
                        setUser(userData);
                        const feats = userData?.enabledFeatures || userData?.customPermissions?.enabledFeatures || [];
                        setEnabledFeatures(Array.isArray(feats) ? feats : Object.keys(feats).filter((k) => Boolean(feats[k])));
                        setIsAuthenticated(true);
                        setOnboardingCompleted(Boolean(userData.onboardingCompleted));
                        setToken(tokenVal);
                        localStorage.setItem('fbrts_user', JSON.stringify(userData));
                        try {
                            axios.defaults.headers.common['Authorization'] = `Bearer ${tokenVal}`;
                        } catch { /* ignore */ }
                    } else {
                        clearAuthStorage();
                        setToken(null);
                        setUser(null);
                        setEnabledFeatures([]);
                        setIsAuthenticated(false);
                        setOnboardingCompleted(false);
                        setInitialIntent('');
                    }
                } catch (err) {
                    console.error("Auth init background sync", err);
                }
            }
            setLoading(false);
        };
        initAuth();
    }, []);

    const login = useCallback((userData: any, tokenVal: string) => {
        // Overwrite any stale auth/session/teacher/cache state cleanly before storing new session
        clearAuthStorage();
        const feats = userData?.enabledFeatures || userData?.customPermissions?.enabledFeatures || [];
        setUser(userData);
        setEnabledFeatures(Array.isArray(feats) ? feats : Object.keys(feats).filter((k) => Boolean(feats[k])));
        setIsAuthenticated(true);
        setOnboardingCompleted(Boolean(userData?.onboardingCompleted));
        setInitialIntent('');
        localStorage.setItem('fbrts_token', tokenVal);
        localStorage.setItem('fbrts_user', JSON.stringify(userData));
        try {
            axios.defaults.headers.common['Authorization'] = `Bearer ${tokenVal}`;
        } catch { /* ignore */ }
        setToken(tokenVal);
    }, []);

    const logout = useCallback(() => {
        clearAuthStorage();
        setUser(null);
        setEnabledFeatures([]);
        setIsAuthenticated(false);
        setOnboardingCompleted(false);
        setInitialIntent('');
        setToken(null);
    }, []);

    const setIntent = (text: string) => {
        setInitialIntent(text);
        localStorage.setItem('fbrts_intent', text);
    };

    const completeOnboardingState = () => {
        setOnboardingCompleted(true);
    };

    const setTokenBalance = (balance: number) => {
        setUser((prev: any) => prev ? { ...prev, tokenBalance: balance } : prev);
    };



    return (
        <AuthContext.Provider value={{
            user,
            token,
            isAuthenticated,
            onboardingCompleted,
            initialIntent,
            enabledFeatures,
            login,
            logout,
            setIntent,
            setUser,
            completeOnboardingState,
            setTokenBalance,
            loading
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within AuthProvider');
    return context;
};
