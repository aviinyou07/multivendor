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
      const token = localStorage.getItem("user_accessToken");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  useEffect(() => {
    // Check if user is logged in on load
    const storedUser = localStorage.getItem("user_profile");
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        localStorage.removeItem("user_profile");
      }
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    try {
      const response = await axios.post(`${API_URL}/auth/login`, {
        email,
        password,
        role: "customer",
      });
      const { data } = response.data;
      
      localStorage.setItem("user_accessToken", data.accessToken);
      localStorage.setItem("user_refreshToken", data.refreshToken);
      localStorage.setItem("user_profile", JSON.stringify(data.user));
      setUser(data.user);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.message || "Invalid email or password.";
      return { success: false, error: msg };
    }
  };

  const registerCustomer = async (name, email, phone, password) => {
    try {
      const response = await axios.post(`${API_URL}/auth/register`, {
        name,
        email,
        phone,
        password,
      });
      return { success: true, message: response.data.message };
    } catch (err) {
      const msg = err.response?.data?.message || "Registration failed.";
      return { success: false, error: msg };
    }
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem("user_refreshToken");
      if (refreshToken) {
        await axios.post(`${API_URL}/auth/logout`, { refreshToken });
      }
    } catch (err) {
      console.error("Logout error on backend:", err);
    } finally {
      localStorage.removeItem("user_accessToken");
      localStorage.removeItem("user_refreshToken");
      localStorage.removeItem("user_profile");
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
    <AuthContext.Provider value={{ user, loading, login, registerCustomer, logout, forgotPassword, resetPassword, api }}>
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
