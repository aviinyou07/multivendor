"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Store } from "lucide-react";
import Input from "@/components/Input";
import Button from "@/components/Button";
import Toast from "@/components/Toast";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ message: "", type: "success" });
  const [errors, setErrors] = useState({});

  const { login } = useAuth();
  const router = useRouter();

  const validate = () => {
    const newErrors = {};
    if (!email) newErrors.email = "Email address is required.";
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = "Provide a valid email address.";
    if (!password) newErrors.password = "Password is required.";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    const res = await login(email, password);
    setLoading(false);

    if (res.success) {
      setToast({ message: "Login successful! Redirecting...", type: "success" });
      setTimeout(() => {
        router.push("/");
      }, 1500);
    } else {
      setToast({ message: res.error, type: "error" });
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Toast Alert */}
      {toast.message && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ message: "", type: "success" })}
        />
      )}

      {/* Left side: Login form */}
      <div className="w-full md:w-1/2 flex flex-col justify-between p-8 sm:p-12 md:p-16 bg-white">
        <header className="flex items-center gap-2">
          <a href="http://localhost:3000/" className="flex items-center gap-2 cursor-pointer">
            <div className="bg-success text-white p-2 rounded-xl">
              <Store className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-2xl tracking-tight text-success">
              zepto<span className="text-neutral-dark">merchant</span>
            </span>
          </a>
        </header>

        <div className="my-auto max-w-md w-full mx-auto">
          <div className="mb-8">
            <h2 className="text-3xl font-black text-neutral-dark tracking-tight font-sans">Merchant Sign In</h2>
            <p className="text-gray-500 mt-2 text-sm">
              Manage product catalogs, view settlements, and monitor fulfillment logistics.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <Input
              label="Merchant Email"
              id="email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errors.email) setErrors({ ...errors, email: "" });
              }}
              error={errors.email}
              required
            />

            <Input
              label="Password"
              id="password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (errors.password) setErrors({ ...errors, password: "" });
              }}
              error={errors.password}
              required
            />

            <div className="flex items-center justify-between mb-6 text-sm">
              <span className="text-[11px] text-gray-400">
                vendor@marketplace.com / password123
              </span>
              <Link
                href="/forgot-password"
                className="font-semibold text-success hover:underline"
              >
                Forgot Password?
              </Link>
            </div>

            <Button type="submit" variant="success" loading={loading}>
              Sign In to Storefront
            </Button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-8">
            Want to sell on ZeptoMart?{" "}
            <Link href="/register" className="font-semibold text-success hover:underline">
              Register store partner
            </Link>
          </p>
        </div>

        <footer className="text-xs text-gray-400 text-center md:text-left mt-8">
          &copy; {new Date().getFullYear()} ZeptoMart Merchant Services. All rights reserved.
        </footer>
      </div>

      {/* Right side: Image split screen */}
      <div className="hidden md:block w-1/2 relative bg-neutral-dark">
        <div className="absolute inset-0 bg-gradient-to-t from-success/80 via-success/20 to-transparent z-10" />
        <img
          src="/quick_commerce_brand_visual.png"
          alt="Fresh grocer delivery illustration"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute bottom-12 left-12 right-12 z-20 text-white animate-fadeIn">
          <span className="bg-success text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
            Seller Hub
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight mt-4 max-w-md">
            Connect with millions of buyers on our hyper-local platform.
          </h2>
          <p className="text-gray-200 text-sm mt-3 max-w-sm">
            Access robust delivery networks, lightning-fast payouts, and advanced inventory tracking dashboards.
          </p>
        </div>
      </div>
    </div>
  );
}
