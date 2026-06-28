"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ShoppingBag } from "lucide-react";
import Input from "@/components/Input";
import Button from "@/components/Button";
import Toast from "@/components/Toast";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ message: "", type: "success" });
  const [errors, setErrors] = useState({});

  const { registerCustomer } = useAuth();
  const router = useRouter();

  const validate = () => {
    const newErrors = {};
    if (!name || name.trim().length < 2) newErrors.name = "Name must be at least 2 characters.";
    if (!email) newErrors.email = "Email is required.";
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = "Provide a valid email address.";
    if (!phone) newErrors.phone = "Phone number is required.";
    else if (!/^[0-9]{10,15}$/.test(phone)) newErrors.phone = "Phone must be between 10 and 15 digits.";
    if (!password || password.length < 6) newErrors.password = "Password must be at least 6 characters.";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    const res = await registerCustomer(name, email, phone, password);
    setLoading(false);

    if (res.success) {
      setToast({ message: "Registration successful! Redirecting to login...", type: "success" });
      setTimeout(() => {
        router.push("/login");
      }, 2000);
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

      {/* Left side: Register form */}
      <div className="w-full md:w-1/2 flex flex-col justify-between p-8 sm:p-12 md:p-16 bg-white">
        <header className="flex items-center gap-2">
          <a href="http://localhost:3000/" className="flex items-center gap-2 cursor-pointer">
            <div className="bg-primary text-white p-2 rounded-xl">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-2xl tracking-tight text-primary">
              zepto<span className="text-accent">mart</span>
            </span>
          </a>
        </header>

        <div className="my-auto max-w-md w-full mx-auto">
          <div className="mb-6">
            <h2 className="text-3xl font-black text-neutral-dark tracking-tight">Create Customer Account</h2>
            <p className="text-gray-500 mt-2 text-sm">
              Sign up today and get your first order delivered free of charge.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <Input
              label="Full Name"
              id="name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errors.name) setErrors({ ...errors, name: "" });
              }}
              error={errors.name}
              required
            />

            <Input
              label="Email Address"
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
              label="Phone Number"
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors({ ...errors, phone: "" });
              }}
              error={errors.phone}
              placeholder="e.g. 918888888888"
              required
            />

            <Input
              label="Password (min. 6 characters)"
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

            <Button type="submit" loading={loading} className="mt-4">
              Sign Up
            </Button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-primary hover:underline">
              Log in instead
            </Link>
          </p>
        </div>

        <footer className="text-xs text-gray-400 text-center md:text-left mt-8">
          &copy; {new Date().getFullYear()} ZeptoMart Inc. All rights reserved.
        </footer>
      </div>

      {/* Right side: Image split screen */}
      <div className="hidden md:block w-1/2 relative bg-neutral-dark">
        <div className="absolute inset-0 bg-gradient-to-t from-primary-dark/80 via-primary/30 to-transparent z-10" />
        <img
          src="/quick_commerce_brand_visual.png"
          alt="Fresh grocer delivery illustration"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute bottom-12 left-12 right-12 z-20 text-white animate-fadeIn">
          <span className="bg-success text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
            Smart Savings
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight mt-4 max-w-md">
            Fresh organic groceries at wholesale pricing.
          </h2>
          <p className="text-gray-200 text-sm mt-3 max-w-sm">
            Save up to 20% on monthly food planning bills compared to physical supermarkets.
          </p>
        </div>
      </div>
    </div>
  );
}
