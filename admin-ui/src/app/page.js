"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ShieldAlert, LogOut, Users, FileText, CheckSquare } from "lucide-react";
import Button from "@/components/Button";
import Card from "@/components/Card";

export default function AdminDashboard() {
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
            <div className="bg-accent text-white p-2 rounded-xl">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <span className="font-extrabold text-xl tracking-tight text-accent">
              zepto<span className="text-neutral-dark">operator</span>
            </span>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-gray-500 font-medium hidden sm:inline">
              Super Admin: <strong className="text-neutral-dark">{user.name}</strong>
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
          <h1 className="text-3xl font-black text-neutral-dark">Platform Operator Control Room</h1>
          <p className="text-gray-500 mt-1">Audit active sessions, moderate incoming merchant registrations, and review system logs.</p>
        </div>

        {/* Dashboard Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <Card className="flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Registered Vendors</p>
                <h3 className="text-2xl font-bold text-neutral-dark mt-2">12 Partners</h3>
              </div>
              <div className="p-3 bg-purple-50 text-purple-600 rounded-xl">
                <Users className="w-6 h-6" />
              </div>
            </div>
            <div className="mt-6 text-xs text-purple-600 font-semibold cursor-pointer hover:underline">
              Moderate Merchants &rarr;
            </div>
          </Card>

          <Card className="flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Pending Registrations</p>
                <h3 className="text-2xl font-bold text-accent mt-2">3 Requests</h3>
              </div>
              <div className="p-3 bg-red-50 text-accent rounded-xl">
                <CheckSquare className="w-6 h-6" />
              </div>
            </div>
            <div className="mt-6 text-xs text-accent font-semibold cursor-pointer hover:underline">
              Process Approvals &rarr;
            </div>
          </Card>

          <Card className="flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Auditing & Security</p>
                <h3 className="text-2xl font-bold text-neutral-dark mt-2">No Warnings</h3>
              </div>
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                <FileText className="w-6 h-6" />
              </div>
            </div>
            <div className="mt-6 text-xs text-blue-600 font-semibold cursor-pointer hover:underline">
              Inspect System Logs &rarr;
            </div>
          </Card>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-gray-400 max-w-7xl mx-auto w-full border-t border-gray-100">
        &copy; {new Date().getFullYear()} ZeptoMart Admin Operations.
      </footer>
    </div>
  );
}
