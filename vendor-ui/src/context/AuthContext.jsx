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
      const token = localStorage.getItem("vendor_accessToken");
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      return config;
    },
    (error) => Promise.reject(error)
  );

  useEffect(() => {
    // Check if vendor is logged in on load
    const storedUser = localStorage.getItem("vendor_profile");
    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        localStorage.removeItem("vendor_profile");
      }
    }
    setLoading(false);
  }, []);

  const login = async (email, password) => {
    try {
      const response = await axios.post(`${API_URL}/auth/login`, {
        email,
        password,
        role: "vendor",
      });
      const { data } = response.data;
      
      localStorage.setItem("vendor_accessToken", data.accessToken);
      localStorage.setItem("vendor_refreshToken", data.refreshToken);
      localStorage.setItem("vendor_profile", JSON.stringify(data.user));
      setUser(data.user);
      return { success: true };
    } catch (err) {
      const msg = err.response?.data?.message || "Invalid email or password.";
      return { success: false, error: msg };
    }
  };

  const registerVendor = async (vendorData) => {
    try {
      const response = await axios.post(`${API_URL}/auth/vendors/register`, {
        name: vendorData.name,
        email: vendorData.email,
        phone: vendorData.phone,
        password: vendorData.password,
        business_name: vendorData.business_name,
        gst_number: vendorData.gst_number,
        pan_number: vendorData.pan_number,
        description: vendorData.description,
      });
      return { success: true, message: response.data.message };
    } catch (err) {
      const msg = err.response?.data?.message || "Partner registration failed.";
      return { success: false, error: msg };
    }
  };

  const logout = async () => {
    try {
      const refreshToken = localStorage.getItem("vendor_refreshToken");
      if (refreshToken) {
        await axios.post(`${API_URL}/auth/logout`, { refreshToken });
      }
    } catch (err) {
      console.error("Logout error on backend:", err);
    } finally {
      localStorage.removeItem("vendor_accessToken");
      localStorage.removeItem("vendor_refreshToken");
      localStorage.removeItem("vendor_profile");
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
    <AuthContext.Provider value={{ user, loading, login, registerVendor, logout, forgotPassword, resetPassword, api }}>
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
