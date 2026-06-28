"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Store } from "lucide-react";
import Input from "@/components/Input";
import Button from "@/components/Button";
import Toast from "@/components/Toast";

export default function RegisterPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [panNumber, setPanNumber] = useState("");
  const [description, setDescription] = useState("");

  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ message: "", type: "success" });
  const [errors, setErrors] = useState({});

  const { registerVendor } = useAuth();
  const router = useRouter();

  const validate = () => {
    const newErrors = {};
    if (!name || name.trim().length < 2) newErrors.name = "Name must be at least 2 characters.";
    if (!email) newErrors.email = "Email is required.";
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = "Provide a valid email address.";
    
    if (!phone) newErrors.phone = "Phone number is required.";
    else if (!/^[0-9]{10,15}$/.test(phone)) newErrors.phone = "Phone must be between 10 and 15 digits.";
    
    if (!password || password.length < 6) newErrors.password = "Password must be at least 6 characters.";
    
    if (!businessName || businessName.trim().length < 2) newErrors.businessName = "Business name must be at least 2 characters.";
    
    if (!gstNumber) newErrors.gstNumber = "GST number is required.";
    else if (!/^[A-Za-z0-9]{15}$/.test(gstNumber)) newErrors.gstNumber = "GST number must be exactly 15 alphanumeric characters.";
    
    if (!panNumber) newErrors.panNumber = "PAN number is required.";
    else if (!/^[A-Za-z0-9]{10}$/.test(panNumber)) newErrors.panNumber = "PAN number must be exactly 10 alphanumeric characters.";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    const res = await registerVendor({
      name,
      email,
      phone,
      password,
      business_name: businessName,
      gst_number: gstNumber,
      pan_number: panNumber,
      description,
    });
    setLoading(false);

    if (res.success) {
      setToast({ message: "Registration submitted successfully! Redirecting to login...", type: "success" });
      setTimeout(() => {
        router.push("/login");
      }, 2500);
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
      <div className="w-full md:w-1/2 flex flex-col justify-between p-8 sm:p-12 md:p-16 bg-white overflow-y-auto max-h-screen">
        <header className="flex items-center gap-2 mb-6">
          <a href="http://localhost:3000/" className="flex items-center gap-2 cursor-pointer">
            <div className="bg-success text-white p-2 rounded-xl">
              <Store className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-2xl tracking-tight text-success">
              zepto<span className="text-neutral-dark">merchant</span>
            </span>
          </a>
        </header>

        <div className="my-auto max-w-md w-full mx-auto py-4">
          <div className="mb-6">
            <h2 className="text-3xl font-black text-neutral-dark tracking-tight">Become a Store Partner</h2>
            <p className="text-gray-500 mt-2 text-sm">
              Register your retail store to fulfill quick-commerce orders in your micro-region.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-3">1. Partner Contact</h3>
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
              label="Contact Email"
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
              label="Contact Phone"
              id="phone"
              type="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                if (errors.phone) setErrors({ ...errors, phone: "" });
              }}
              error={errors.phone}
              placeholder="e.g. 917777777777"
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

            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-6 mb-3">2. Business Profile</h3>
            <Input
              label="Business/Store Name"
              id="businessName"
              type="text"
              value={businessName}
              onChange={(e) => {
                setBusinessName(e.target.value);
                if (errors.businessName) setErrors({ ...errors, businessName: "" });
              }}
              error={errors.businessName}
              required
            />

            <div className="grid grid-cols-2 gap-4">
              <Input
                label="GSTIN (15 chars)"
                id="gstNumber"
                type="text"
                maxLength={15}
                value={gstNumber}
                onChange={(e) => {
                  setGstNumber(e.target.value.toUpperCase());
                  if (errors.gstNumber) setErrors({ ...errors, gstNumber: "" });
                }}
                error={errors.gstNumber}
                required
              />

              <Input
                label="PAN Card (10 chars)"
                id="panNumber"
                type="text"
                maxLength={10}
                value={panNumber}
                onChange={(e) => {
                  setPanNumber(e.target.value.toUpperCase());
                  if (errors.panNumber) setErrors({ ...errors, panNumber: "" });
                }}
                error={errors.panNumber}
                required
              />
            </div>

            <div className="relative mb-5">
              <textarea
                id="description"
                name="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief store description (optional)"
                rows={3}
                className="block w-full px-4 py-3 text-base text-neutral-dark bg-white border border-gray-300 rounded-xl appearance-none focus:outline-none focus:border-success focus:ring-0 transition-all duration-200"
              />
            </div>

            <Button type="submit" variant="success" loading={loading} className="mt-4">
              Submit Merchant Profile
            </Button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-6">
            Already registered?{" "}
            <Link href="/login" className="font-semibold text-success hover:underline">
              Sign in to storefront
            </Link>
          </p>
        </div>

        <footer className="text-xs text-gray-400 text-center md:text-left mt-8 pt-4 border-t border-gray-100">
          &copy; {new Date().getFullYear()} ZeptoMart Merchant Services.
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
            Operational Growth
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight mt-4 max-w-md">
            Boost your daily storefront orders.
          </h2>
          <p className="text-gray-200 text-sm mt-3 max-w-sm">
            ZeptoMart merchant partners see on average a 35% increase in operational volumes by utilizing our hyper-local delivery services.
          </p>
        </div>
      </div>
    </div>
  );
}
