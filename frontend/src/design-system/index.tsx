import React from "react";

// Design System Constants (matching Stripe/Razorpay color scheme)
export const colors = {
  background: "#F8FAFC", // bg-slate-50
  card: "#FFFFFF",       // bg-white
  primary: "#2563EB",    // blue-600
  success: "#10B981",    // emerald-500
  warning: "#F59E0B",    // amber-500
  danger: "#EF4444",     // red-500
  text: "#111827",       // slate-900
  secondary: "#6B7280",  // slate-500
  border: "#E5E7EB"      // slate-200
};

// --- Reusable Card Component ---
interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
}

export const Card: React.FC<CardProps> = ({ children, className = "", hoverable = false, ...props }) => {
  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm transition-all duration-200 ${
        hoverable ? "hover:shadow-md hover:border-slate-300 cursor-pointer" : ""
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

// --- Reusable Button Component ---
interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "success" | "danger" | "warning" | "outline";
  loading?: boolean;
  size?: "sm" | "md" | "lg";
}

export const Button: React.FC<ButtonProps> = ({
  children,
  className = "",
  variant = "primary",
  loading = false,
  size = "md",
  disabled,
  ...props
}) => {
  const baseStyle = "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 active:scale-98 disabled:opacity-50 disabled:pointer-events-none";
  
  const variants = {
    primary: "bg-blue-600 hover:bg-blue-700 text-white focus:ring-blue-500 shadow-sm",
    secondary: "bg-slate-100 hover:bg-slate-200 text-slate-700 focus:ring-slate-400",
    success: "bg-emerald-500 hover:bg-emerald-600 text-white focus:ring-emerald-500 shadow-sm",
    danger: "bg-red-500 hover:bg-red-600 text-white focus:ring-red-500 shadow-sm",
    warning: "bg-amber-500 hover:bg-amber-600 text-white focus:ring-amber-500 shadow-sm",
    outline: "border border-slate-300 hover:bg-slate-50 text-slate-700 focus:ring-slate-400"
  };

  const sizes = {
    sm: "px-3 py-1.5 text-sm",
    md: "px-4 py-2.5 text-base",
    lg: "px-6 py-3.5 text-lg"
  };

  return (
    <button
      disabled={disabled || loading}
      className={`${baseStyle} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading && (
        <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-current" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  );
};

// --- Reusable Input Component ---
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className = "", label, error, ...props }, ref) => {
    return (
      <div className="w-full flex flex-col gap-1.5">
        {label && <label className="text-sm font-semibold text-slate-700">{label}</label>}
        <input
          ref={ref}
          className={`w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 transition-all duration-200 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 focus:outline-none ${
            error ? "border-red-500 focus:border-red-500 focus:ring-red-100" : ""
          } ${className}`}
          {...props}
        />
        {error && <span className="text-xs font-medium text-red-500">{error}</span>}
      </div>
    );
  }
);
Input.displayName = "Input";

// --- Reusable Badge Component ---
interface BadgeProps {
  label: string;
  variant?: "low" | "medium" | "high" | "default";
}

export const Badge: React.FC<BadgeProps> = ({ label, variant = "default" }) => {
  const styles = {
    low: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    medium: "bg-amber-50 text-amber-700 border border-amber-200",
    high: "bg-red-50 text-red-700 border border-red-200",
    default: "bg-slate-100 text-slate-700 border border-slate-200"
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide ${styles[variant]}`}>
      {label}
    </span>
  );
};

// --- Reusable PIN Pad Component ---
interface PinPadProps {
  pin: string;
  onChange: (val: string) => void;
  maxLen?: number;
}

export const PinPad: React.FC<PinPadProps> = ({ pin, onChange, maxLen = 4 }) => {
  const handlePress = (num: string) => {
    if (pin.length < maxLen) {
      onChange(pin + num);
    }
  };

  const handleBackspace = () => {
    if (pin.length > 0) {
      onChange(pin.slice(0, -1));
    }
  };

  const handleClear = () => {
    onChange("");
  };

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Clear", "0", "⌫"];

  return (
    <div className="flex flex-col items-center gap-6 w-full max-w-xs mx-auto">
      {/* Visual dots indicators */}
      <div className="flex gap-4 justify-center py-4">
        {Array.from({ length: maxLen }).map((_, i) => (
          <div
            key={i}
            className={`w-3.5 h-3.5 rounded-full border-2 border-blue-600 transition-all duration-150 ${
              i < pin.length ? "bg-blue-600 scale-110 shadow-sm" : "bg-transparent"
            }`}
          />
        ))}
      </div>
      
      {/* Keypad Grid */}
      <div className="grid grid-cols-3 gap-3 w-full">
        {keys.map((k, index) => {
          const isAction = k === "Clear" || k === "⌫";
          return (
            <button
              key={index}
              type="button"
              onClick={() => {
                if (k === "⌫") handleBackspace();
                else if (k === "Clear") handleClear();
                else handlePress(k);
              }}
              className={`h-14 rounded-xl flex items-center justify-center font-semibold text-lg transition-all active:scale-95 ${
                isAction 
                  ? "bg-slate-100 hover:bg-slate-200 text-slate-600 text-sm" 
                  : "bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 shadow-xs"
              }`}
            >
              {k}
            </button>
          );
        })}
      </div>
    </div>
  );
};
