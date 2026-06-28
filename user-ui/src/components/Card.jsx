import React from "react";

export default function Card({ children, className = "", ...props }) {
  return (
    <div className={`bg-white rounded-2xl border border-gray-100 shadow-md p-6 sm:p-8 ${className}`} {...props}>
      {children}
    </div>
  );
}
