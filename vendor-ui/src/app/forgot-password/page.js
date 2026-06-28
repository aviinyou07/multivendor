"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Store, ArrowLeft } from "lucide-react";
import Input from "@/components/Input";
import Button from "@/components/Button";
import Toast from "@/components/Toast";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ message: "", type: "success" });
  const [error, setError] = useState("");

  const { forgotPassword } = useAuth();
  const router = useRouter();

  const validate = () => {
    if (!email) {
      setError("Email address is required.");
      return false;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError("Provide a valid email address.");
      return false;
    }
    setError("");
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    const res = await forgotPassword(email);
    setLoading(false);

    if (res.success) {
      setToast({ message: "OTP sent successfully! Redirecting...", type: "success" });
      setTimeout(() => {
        router.push(`/reset-password?email=${encodeURIComponent(email)}`);
      }, 2000);
    } else {
      setToast({ message: res.error, type: "error" });
    }
  };

  return (
    <div className="min-h-screen flex">
      {toast.message && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast({ message: "", type: "success" })}
        />
      )}

      {/* Left Form */}
      <div className="w-full md:w-1/2 flex flex-col justify-between p-8 sm:p-12 md:p-16 bg-white">
        <header className="flex items-center justify-between">
          <a href="http://localhost:3000/" className="flex items-center gap-2 cursor-pointer">
            <div className="bg-success text-white p-2 rounded-xl">
              <Store className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-2xl tracking-tight text-success">
              zepto<span className="text-neutral-dark">merchant</span>
            </span>
          </a>
          <Link href="/login" className="flex items-center gap-1.5 text-sm font-semibold text-success hover:underline">
            <ArrowLeft className="w-4 h-4" />
            Back to Sign In
          </Link>
        </header>

        <div className="my-auto max-w-md w-full mx-auto">
          <div className="mb-8">
            <h2 className="text-3xl font-black text-neutral-dark tracking-tight">Recover Credentials</h2>
            <p className="text-gray-500 mt-2 text-sm">
              Enter your registered store partner email. We'll send a 6-digit verification code to update your password.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <Input
              label="Merchant Email Address"
              id="email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              error={error}
              required
            />

            <Button type="submit" variant="success" loading={loading} className="mt-2">
              Send Verification OTP
            </Button>
          </form>
        </div>

        <footer className="text-xs text-gray-400 text-center md:text-left mt-8">
          &copy; {new Date().getFullYear()} ZeptoMart Merchant Services.
        </footer>
      </div>

      {/* Right Visual */}
      <div className="hidden md:block w-1/2 relative bg-neutral-dark">
        <div className="absolute inset-0 bg-gradient-to-t from-success/80 via-success/20 to-transparent z-10" />
        <img
          src="/quick_commerce_brand_visual.png"
          alt="Fresh grocer delivery illustration"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute bottom-12 left-12 right-12 z-20 text-white animate-fadeIn">
          <span className="bg-success text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
            Secure Sessions
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight mt-4 max-w-md">
            Dedicated merchant channels, end-to-end security.
          </h2>
          <p className="text-gray-200 text-sm mt-3 max-w-sm">
            We actively monitor endpoint routing signals to prevent spoofing and secure platform listings.
          </p>
        </div>
      </div>
    </div>
  );
}
