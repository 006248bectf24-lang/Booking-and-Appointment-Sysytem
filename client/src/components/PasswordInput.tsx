import { Check, Eye, EyeOff, X } from 'lucide-react';
import { useState } from 'react';

interface PasswordInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
}

export function PasswordInput({
  label,
  value,
  onChange,
  placeholder = '••••••••',
  required = true,
  autoComplete,
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label className="block text-xs font-bold text-slate-700 mb-1">{label}</label>
      <div className="relative">
        <input
          type={visible ? 'text' : 'password'}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="w-full rounded-xl border border-stone-200 pl-3.5 pr-11 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-teal-800 transition cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

export function getPasswordChecks(password: string) {
  return [
    { label: 'At least 8 characters', passed: password.length >= 8 },
    { label: 'Uppercase letter (A-Z)', passed: /[A-Z]/.test(password) },
    { label: 'Lowercase letter (a-z)', passed: /[a-z]/.test(password) },
    { label: 'Number (0-9)', passed: /[0-9]/.test(password) },
    { label: 'Special character (@$!%*?&#...)', passed: /[^A-Za-z0-9]/.test(password) },
  ];
}

export function isStrongPassword(password: string): boolean {
  return getPasswordChecks(password).every((c) => c.passed);
}

export function PasswordStrengthChecklist({ password }: { password: string }) {
  const checks = getPasswordChecks(password);
  return (
    <div className="p-3 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5">
      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
        Password Requirements
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
        {checks.map((c) => (
          <div
            key={c.label}
            className={`flex items-center gap-1.5 text-xs font-medium ${
              c.passed ? 'text-emerald-700' : 'text-slate-500'
            }`}
          >
            {c.passed ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            <span>{c.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
