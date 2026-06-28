import React from "react";

export default function Input({
  label,
  id,
  type = "text",
  value,
  onChange,
  name,
  placeholder = " ",
  required = false,
  error = "",
  className = "",
  ...props
}) {
  return (
    <div className={`relative mb-5 ${className}`}>
      <input
        type={type}
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        placeholder={placeholder}
        className={`block w-full px-4 pt-6 pb-2 text-base text-neutral-dark bg-white border rounded-xl appearance-none focus:outline-none focus:ring-0 peer transition-all duration-200 ${
          error
            ? "border-accent focus:border-accent"
            : "border-gray-300 focus:border-primary"
        }`}
        {...props}
      />
      <label
        htmlFor={id}
        className={`absolute text-sm duration-200 transform -translate-y-3 scale-75 top-4 z-10 origin-[0] left-4 peer-placeholder-shown:scale-100 peer-placeholder-shown:translate-y-0 peer-focus:scale-75 peer-focus:-translate-y-3 pointer-events-none select-none ${
          error ? "text-accent" : "text-gray-500 peer-focus:text-primary"
        }`}
      >
        {label}
        {required && <span className="text-accent ml-1">*</span>}
      </label>
      {error && (
        <p className="mt-1 text-xs text-accent font-medium">
          {error}
        </p>
      )}
    </div>
  );
}
