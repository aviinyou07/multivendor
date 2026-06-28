"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import Input from "@/components/Input";
import Button from "@/components/Button";
import Toast from "@/components/Toast";

function ResetPasswordFormContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { resetPassword } = useAuth();

  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState({ message: "", type: "success" });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    const emailParam = searchParams.get("email");
    if (emailParam) {
      setEmail(emailParam);
    }
  }, [searchParams]);

  const validate = () => {
    const newErrors = {};
    if (!email) newErrors.email = "Email is required.";
    else if (!/\S+@\S+\.\S+/.test(email)) newErrors.email = "Provide a valid email address.";
    
    if (!otp) newErrors.otp = "OTP is required.";
    else if (!/^\d{6}$/.test(otp)) newErrors.otp = "OTP must be exactly 6 digits.";
    
    if (!newPassword || newPassword.length < 6) newErrors.newPassword = "New password must be at least 6 characters.";
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setLoading(true);
    const res = await resetPassword(email, otp, newPassword);
    setLoading(false);

    if (res.success) {
      setToast({ message: "Password reset successful! Redirecting to login...", type: "success" });
      setTimeout(() => {
        router.push("/login");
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
            <div className="bg-accent text-white p-2 rounded-xl">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-2xl tracking-tight text-accent">
              zepto<span className="text-neutral-dark">operator</span>
            </span>
          </a>
          <Link href="/login" className="flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
            <ArrowLeft className="w-4 h-4" />
            Back to Sign In
          </Link>
        </header>

        <div className="my-auto max-w-md w-full mx-auto">
          <div className="mb-8">
            <h2 className="text-3xl font-black text-neutral-dark tracking-tight">Rotate Admin Password</h2>
            <p className="text-gray-500 mt-2 text-sm">
              Input the security code to establish your updated operator credentials.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate>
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
              label="Verification OTP"
              id="otp"
              type="text"
              maxLength={6}
              value={otp}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "");
                setOtp(val);
                if (errors.otp) setErrors({ ...errors, otp: "" });
              }}
              error={errors.otp}
              placeholder="6-digit code"
              required
            />

            <Input
              label="New Password (min. 6 characters)"
              id="newPassword"
              type="password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                if (errors.newPassword) setErrors({ ...errors, newPassword: "" });
              }}
              error={errors.newPassword}
              required
            />

            <div className="mb-4 text-xs text-gray-400">
              * Note: You can find the generated OTP in the backend console logs or in `backend/last_otp.txt` during testing.
            </div>

            <Button type="submit" variant="accent" loading={loading}>
              Reset Password
            </Button>
          </form>
        </div>

        <footer className="text-xs text-gray-400 text-center md:text-left mt-8">
          &copy; {new Date().getFullYear()} ZeptoMart Systems Security Group. All rights reserved.
        </footer>
      </div>

      {/* Right Visual */}
      <div className="hidden md:block w-1/2 relative bg-neutral-dark">
        <div className="absolute inset-0 bg-gradient-to-t from-accent/80 via-accent/20 to-transparent z-10" />
        <img
          src="/quick_commerce_brand_visual.png"
          alt="Fresh grocer delivery illustration"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute bottom-12 left-12 right-12 z-20 text-white animate-fadeIn">
          <span className="bg-accent text-white text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider">
            Operator Console
          </span>
          <h2 className="text-4xl font-extrabold tracking-tight mt-4 max-w-md">
            Securing operational logs across node nodes.
          </h2>
          <p className="text-gray-200 text-sm mt-3 max-w-sm">
            All credentials updates trigger instant token session revocation on active devices.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-neutral-light flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary"></div>
      </div>
    }>
      <ResetPasswordFormContent />
    </Suspense>
  );
}
