"use client";

import React from "react";
import Link from "next/link";
import { ShoppingBag, Store, ShieldAlert } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-neutral-light via-white to-purple-50 flex flex-col justify-between">
      {/* Header */}
      <header className="px-6 py-5 max-w-7xl mx-auto w-full flex items-center justify-between border-b border-gray-100">
        <div className="flex items-center gap-2">
          <div className="bg-primary text-white p-2 rounded-xl">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <span className="font-extrabold text-2xl tracking-tight text-primary">
            zepto<span className="text-accent">mart</span>
          </span>
        </div>
        <div className="hidden sm:block text-xs text-gray-500 font-medium">
          Platform Node v1.0.0
        </div>
      </header>

      {/* Main Grid */}
      <main className="max-w-6xl mx-auto w-full px-6 py-12 sm:py-20 flex-grow flex flex-col justify-center">
        <div className="text-center mb-12 sm:mb-16">
          <span className="bg-purple-100 text-primary text-xs font-semibold px-3.5 py-1.5 rounded-full uppercase tracking-wider">
            Quick Commerce Platform
          </span>
          <h1 className="text-4xl sm:text-5xl font-black text-neutral-dark mt-4 tracking-tight">
            Select Your Workspace Portal
          </h1>
          <p className="text-gray-500 mt-3 text-lg max-w-lg mx-auto">
            Choose a specialized portal tailored to your marketplace operations.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full">
          {/* Customer Card */}
          <Link href="/login" className="group">
            <div className="bg-white border border-gray-100 rounded-3xl p-8 shadow-sm hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1.5 flex flex-col justify-between h-full min-h-[280px]">
              <div>
                <div className="bg-primary/10 text-primary p-4 rounded-2xl w-fit group-hover:scale-110 transition-transform duration-300">
                  <ShoppingBag className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-neutral-dark mt-6 group-hover:text-primary transition-colors">
                  Customer Portal
                </h3>
                <p className="text-gray-500 mt-2 text-sm">
                  Browse thousands of fresh items, manage orders, and check out instantly.
                </p>
              </div>
              <div className="mt-8 text-sm font-semibold text-primary flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
                Go to Shop &rarr;
              </div>
            </div>
          </Link>

          {/* Vendor Card */}
          <a href="http://localhost:3001/login" className="group">
            <div className="bg-white border border-gray-100 rounded-3xl p-8 shadow-sm hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1.5 flex flex-col justify-between h-full min-h-[280px]">
              <div>
                <div className="bg-success/10 text-success p-4 rounded-2xl w-fit group-hover:scale-110 transition-transform duration-300">
                  <Store className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-neutral-dark mt-6 group-hover:text-success transition-colors">
                  Merchant Center
                </h3>
                <p className="text-gray-500 mt-2 text-sm">
                  List products, manage inventory, coordinate shipping, and review payouts.
                </p>
              </div>
              <div className="mt-8 text-sm font-semibold text-success flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
                Grow Business &rarr;
              </div>
            </div>
          </a>

          {/* Admin Card */}
          <a href="http://localhost:3002/login" className="group">
            <div className="bg-white border border-gray-100 rounded-3xl p-8 shadow-sm hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1.5 flex flex-col justify-between h-full min-h-[280px]">
              <div>
                <div className="bg-accent/10 text-accent p-4 rounded-2xl w-fit group-hover:scale-110 transition-transform duration-300">
                  <ShieldAlert className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-neutral-dark mt-6 group-hover:text-accent transition-colors">
                  Platform Console
                </h3>
                <p className="text-gray-500 mt-2 text-sm">
                  Moderate vendor listings, override disputes, view analytics, and audit logs.
                </p>
              </div>
              <div className="mt-8 text-sm font-semibold text-accent flex items-center gap-1.5 group-hover:translate-x-1 transition-transform">
                Enter Console &rarr;
              </div>
            </div>
          </a>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-6 text-center text-xs text-gray-400 max-w-7xl mx-auto w-full border-t border-gray-100">
        &copy; {new Date().getFullYear()} ZeptoMart Multi-Vendor Inc. All rights reserved.
      </footer>
    </div>
  );
}
