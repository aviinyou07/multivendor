"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import axios from "axios";

const AuthContext = createContext(null);

const API_URL = "http://localhost:5000/api";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Configure Axios Instance
  const api = axios.create({
    baseURL: API_URL,
    headers: {
      "Content-Type": "application/json",
    },
  });

  // Attach JWT token automatically to requests
  api.interceptors.request.use(
    (config) => {
      const token = localStorage.getItem("admin_accessToken");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  useEffect(() => {
    // Check if admin is logged in on load
    const storedUser = localStorage.getItem("admin_profile");
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        localStorage.removeItem("admin_profile");
      }
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    try {
      const response = await axios.post(`${API_URL}/auth/login`, {
        email,
        password,
        role: "admin",
      });
      const { data } = response.data;
      
      localStorage.setItem("admin_accessToken", data.accessToken);
      localStorage.setItem("admin_refreshToken", data.refreshToken);
      localStorage.setItem("admin_profile", JSON.stringify(data.user));
      setUser(data.user);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.message || "Invalid email or password.";
      return { success: false, error: msg };
    }
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem("admin_refreshToken");
      if (refreshToken) {
        await axios.post(`${API_URL}/auth/logout`, { refreshToken });
      }
    } catch (err) {
      console.error("Logout error on backend:", err);
    } finally {
      localStorage.removeItem("admin_accessToken");
      localStorage.removeItem("admin_refreshToken");
      localStorage.removeItem("admin_profile");
      setUser(null);
    }
  };

  const forgotPassword = async (email) => {
    try {
      const response = await axios.post(`${API_URL}/auth/forgot-password`, { email });
      return { success: true, message: response.data.message || "OTP sent successfully." };
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to send OTP.";
      return { success: false, error: msg };
    }
  };

  const resetPassword = async (email, otp, newPassword) => {
    try {
      const response = await axios.post(`${API_URL}/auth/reset-password`, {
        email,
        otp,
        new_password: newPassword,
      });
      return { success: true, message: response.data.message || "Password reset successfully." };
    } catch (err) {
      const msg = err.response?.data?.message || "Failed to reset password.";
      return { success: false, error: msg };
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, forgotPassword, resetPassword, api }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
