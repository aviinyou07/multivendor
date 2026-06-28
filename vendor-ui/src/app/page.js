"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { Store, LogOut, Package, TrendingUp, DollarSign } from "lucide-react";
import Button from "@/components/Button";
import Card from "@/components/Card";

export default function VendorDashboard() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-neutral-light flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-light flex flex-col justify-between">
      {/* Navbar */}
      <header className="bg-white border-b border-gray-100 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-success text-white p-2 rounded-xl">
              <Store className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-xl tracking-tight text-success">
              zepto<span className="text-neutral-dark">merchant</span>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500 font-medium hidden sm:inline">
              Logged in as: <strong className="text-neutral-dark">{user.name}</strong>
            </span>
            <Button onClick={logout} variant="outline" className="!w-auto !py-2 !px-3.5 !text-sm">
              <LogOut className="w-4 h-4" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto w-full px-6 py-10 flex-grow">
        <div className="mb-8">
          <h1 className="text-3xl font-black text-neutral-dark">Welcome back, Merchant Partner!</h1>
          <p className="text-gray-500 mt-1">Manage your storefront, upload goods, and view sales details.</p>
        </div>

        {/* Dashboard Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Catalog Inventory</p>
                <h3 className="text-2xl font-bold text-neutral-dark mt-2">18 Active SKUs</h3>
              </div>
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <Package className="w-6 h-6" />
              </div>
            </div>
            <div className="mt-6 text-xs text-blue-600 font-semibold cursor-pointer hover:underline">
              Manage Products &rarr;
            </div>
          </Card>

          <Card className="flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Monthly Revenue</p>
                <h3 className="text-2xl font-bold text-neutral-dark mt-2">₹1,45,290</h3>
              </div>
              <div className="p-3 bg-success/10 text-success rounded-xl">
                <DollarSign className="w-6 h-6" />
              </div>
            </div>
            <div className="mt-6 text-xs text-success font-semibold cursor-pointer hover:underline">
              View Earnings Ledger &rarr;
            </div>
          </Card>

          <Card className="flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Store Status</p>
                <h3 className="text-2xl font-bold text-success mt-2 capitalize">Approved & Active</h3>
              </div>
              <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                <TrendingUp className="w-6 h-6" />
              </div>
            </div>
            <div className="mt-6 text-xs text-purple-600 font-semibold cursor-pointer hover:underline">
              Store Parameters &rarr;
            </div>
          </Card>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-gray-400 max-w-7xl mx-auto w-full border-t border-gray-100">
        &copy; {new Date().getFullYear()} ZeptoMart Merchant Services.
      </footer>
    </div>
  );
}
