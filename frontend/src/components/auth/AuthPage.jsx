import React, { useState, useRef, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { sendOTP, verifyOTP, clearError, resetOTP } from '../../store/slices/authSlice';

const COUNTRIES = [
  { code: '+1', flag: '🇺🇸', name: 'US' },
  { code: '+44', flag: '🇬🇧', name: 'UK' },
  { code: '+91', flag: '🇮🇳', name: 'IN' },
  { code: '+49', flag: '🇩🇪', name: 'DE' },
  { code: '+33', flag: '🇫🇷', name: 'FR' },
  { code: '+81', flag: '🇯🇵', name: 'JP' },
  { code: '+86', flag: '🇨🇳', name: 'CN' },
  { code: '+55', flag: '🇧🇷', name: 'BR' },
  { code: '+61', flag: '🇦🇺', name: 'AU' },
  { code: '+971', flag: '🇦🇪', name: 'UAE' },
];

export default function AuthPage() {
  const dispatch = useDispatch();
  const { isLoading, otpSent, error, otpError } = useSelector(s => s.auth);
  const [countryCode, setCountryCode] = useState('+1');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [resendTimer, setResendTimer] = useState(0);
  const otpRefs = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    if (otpSent && resendTimer === 0) {
      setResendTimer(60);
    }
  }, [otpSent]);

  useEffect(() => {
    if (resendTimer > 0) {
      timerRef.current = setTimeout(() => setResendTimer(t => t - 1), 1000);
    }
    return () => clearTimeout(timerRef.current);
  }, [resendTimer]);

  const fullPhone = `${countryCode}${phone.replace(/\D/g, '')}`;

  const handleSendOTP = (e) => {
    e.preventDefault();
    if (!phone.trim()) return;
    dispatch(sendOTP(fullPhone));
  };

  const handleOtpChange = (index, value) => {
    if (!/^\d*$/.test(value)) return;
    const next = [...otp];
    next[index] = value.slice(-1);
    setOtp(next);
    if (value && index < 5) otpRefs.current[index + 1]?.focus();
    if (next.every(d => d)) {
      dispatch(verifyOTP({
        phone: fullPhone,
        otp: next.join(''),
        deviceName: navigator.userAgent.slice(0, 50),
        platform: 'web',
      }));
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      const next = pasted.split('');
      setOtp(next);
      otpRefs.current[5]?.focus();
      dispatch(verifyOTP({ phone: fullPhone, otp: pasted, platform: 'web' }));
    }
  };

  const handleResend = () => {
    if (resendTimer > 0) return;
    setOtp(['', '', '', '', '', '']);
    dispatch(sendOTP(fullPhone));
  };

  const handleBack = () => {
    dispatch(resetOTP());
    setOtp(['', '', '', '', '', '']);
  };

  return (
    <div className="auth-page">
      {/* Ambient background */}
      <div className="auth-ambient">
        <div className="ambient-orb orb-1" />
        <div className="ambient-orb orb-2" />
        <div className="ambient-grid" />
      </div>

      <div className="auth-card fade-in">
        {/* Logo */}
        <div className="auth-brand">
          <div className="auth-logo-mark" />
          <h1 className="auth-logo-text">nexus</h1>
        </div>

        {!otpSent ? (
          <form onSubmit={handleSendOTP} className="auth-form">
            <div className="auth-headline">
              <h2>Your space to connect</h2>
              <p>Enter your phone number to get started</p>
            </div>

            <div className="phone-input-group">
              <select
                className="country-select"
                value={countryCode}
                onChange={e => setCountryCode(e.target.value)}
              >
                {COUNTRIES.map(c => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code}
                  </option>
                ))}
              </select>
              <input
                className="input phone-input"
                type="tel"
                placeholder="Phone number"
                value={phone}
                onChange={e => setPhone(e.target.value.replace(/[^\d\s\-\(\)]/g, ''))}
                autoFocus
                required
              />
            </div>

            {otpError && <p className="auth-error">{otpError}</p>}

            <button className="btn btn-primary auth-submit" type="submit" disabled={isLoading || !phone}>
              {isLoading ? <span className="btn-spinner" /> : null}
              {isLoading ? 'Sending code…' : 'Continue'}
            </button>

            <p className="auth-disclaimer">
              By continuing, you agree to Nexus's{' '}
              <a href="#terms">Terms of Service</a> and{' '}
              <a href="#privacy">Privacy Policy</a>
            </p>
          </form>
        ) : (
          <div className="auth-form fade-in">
            <button className="back-btn" onClick={handleBack} type="button">
              ← Back
            </button>

            <div className="auth-headline">
              <h2>Verify your number</h2>
              <p>
                We sent a 6-digit code to{' '}
                <strong style={{ color: 'var(--accent-bright)' }}>{fullPhone}</strong>
              </p>
            </div>

            <div className="otp-grid" onPaste={handleOtpPaste}>
              {otp.map((digit, i) => (
                <input
                  key={i}
                  ref={el => (otpRefs.current[i] = el)}
                  className={`otp-box ${digit ? 'filled' : ''}`}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={e => handleOtpChange(i, e.target.value)}
                  onKeyDown={e => handleOtpKeyDown(i, e)}
                  autoFocus={i === 0}
                  disabled={isLoading}
                />
              ))}
            </div>

            {error && <p className="auth-error">{error}</p>}

            {isLoading && (
              <div className="otp-verifying">
                <div className="verifying-dots">
                  <span/><span/><span/>
                </div>
                <span>Verifying…</span>
              </div>
            )}

            <div className="resend-row">
              {resendTimer > 0 ? (
                <span className="resend-timer">Resend in {resendTimer}s</span>
              ) : (
                <button className="resend-btn" onClick={handleResend} type="button">
                  Resend code
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      <style>{`
        .auth-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          overflow: hidden;
          background: var(--bg-base);
        }
        .auth-ambient {
          position: absolute;
          inset: 0;
          pointer-events: none;
        }
        .ambient-orb {
          position: absolute;
          border-radius: 50%;
          filter: blur(80px);
          opacity: 0.35;
        }
        .orb-1 {
          width: 500px; height: 500px;
          background: radial-gradient(circle, var(--accent) 0%, transparent 70%);
          top: -200px; left: -150px;
          animation: float 8s ease-in-out infinite;
        }
        .orb-2 {
          width: 400px; height: 400px;
          background: radial-gradient(circle, var(--mint) 0%, transparent 70%);
          bottom: -150px; right: -100px;
          animation: float 10s ease-in-out infinite reverse;
          opacity: 0.2;
        }
        .ambient-grid {
          position: absolute;
          inset: 0;
          background-image:
            linear-gradient(var(--border) 1px, transparent 1px),
            linear-gradient(90deg, var(--border) 1px, transparent 1px);
          background-size: 40px 40px;
          opacity: 0.4;
          mask-image: radial-gradient(ellipse 60% 60% at 50% 50%, black, transparent);
        }
        .auth-card {
          position: relative;
          z-index: 1;
          width: min(440px, calc(100vw - 32px));
          background: var(--surface-1);
          border: 1px solid var(--border-bright);
          border-radius: 24px;
          padding: 40px;
          box-shadow: 0 0 80px rgba(124,92,252,0.12), var(--shadow-md);
        }
        .auth-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 32px;
        }
        .auth-logo-mark {
          width: 36px; height: 36px;
          background: var(--accent);
          border-radius: 10px;
          box-shadow: 0 0 20px var(--accent-glow);
          flex-shrink: 0;
        }
        .auth-logo-text {
          font-family: var(--font-display);
          font-size: 26px;
          font-weight: 700;
          letter-spacing: -0.5px;
          color: var(--text-primary);
        }
        .auth-headline h2 {
          font-family: var(--font-display);
          font-size: 22px;
          font-weight: 700;
          margin-bottom: 6px;
          color: var(--text-primary);
        }
        .auth-headline p {
          color: var(--text-secondary);
          font-size: 14px;
          margin-bottom: 24px;
        }
        .auth-form { display: flex; flex-direction: column; gap: 0; }
        .phone-input-group {
          display: flex;
          gap: 8px;
          margin-bottom: 16px;
        }
        .country-select {
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          color: var(--text-primary);
          font-size: 14px;
          padding: 10px 8px;
          cursor: pointer;
          outline: none;
          transition: border-color var(--duration-fast);
          flex-shrink: 0;
          width: 100px;
        }
        .country-select:focus { border-color: var(--accent); }
        .phone-input { flex: 1; margin-bottom: 0; }
        .auth-error {
          color: var(--danger);
          font-size: 13px;
          margin-bottom: 12px;
          padding: 8px 12px;
          background: rgba(255,94,125,0.1);
          border-radius: var(--radius-sm);
          border: 1px solid rgba(255,94,125,0.2);
        }
        .auth-submit { width: 100%; height: 46px; font-size: 15px; margin-bottom: 16px; }
        .btn-spinner {
          width: 16px; height: 16px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.7s linear infinite;
        }
        .auth-disclaimer {
          text-align: center;
          font-size: 12px;
          color: var(--text-muted);
          line-height: 1.6;
        }
        .auth-disclaimer a { color: var(--accent-bright); text-decoration: none; }
        .back-btn {
          background: none;
          border: none;
          color: var(--text-secondary);
          font-size: 14px;
          cursor: pointer;
          padding: 0;
          margin-bottom: 20px;
          transition: color var(--duration-fast);
        }
        .back-btn:hover { color: var(--text-primary); }
        .otp-grid {
          display: flex;
          gap: 10px;
          margin-bottom: 16px;
          justify-content: center;
        }
        .otp-box {
          width: 48px; height: 56px;
          text-align: center;
          font-size: 22px;
          font-weight: 700;
          font-family: var(--font-display);
          background: var(--surface-2);
          border: 1px solid var(--border);
          border-radius: var(--radius-md);
          color: var(--text-primary);
          outline: none;
          transition: all var(--duration-fast);
          caret-color: var(--accent);
        }
        .otp-box:focus {
          border-color: var(--accent);
          box-shadow: 0 0 0 3px var(--accent-dim);
        }
        .otp-box.filled {
          border-color: var(--accent);
          background: var(--accent-dim);
          color: var(--accent-bright);
        }
        .otp-verifying {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          color: var(--text-secondary);
          font-size: 13px;
          margin-bottom: 12px;
        }
        .verifying-dots {
          display: flex;
          gap: 4px;
        }
        .verifying-dots span {
          width: 6px; height: 6px;
          background: var(--accent);
          border-radius: 50%;
          animation: bounce 1.2s ease-in-out infinite;
        }
        .verifying-dots span:nth-child(2) { animation-delay: 0.2s; }
        .verifying-dots span:nth-child(3) { animation-delay: 0.4s; }
        @keyframes bounce {
          0%, 80%, 100% { transform: scale(0.6); opacity: 0.5; }
          40% { transform: scale(1); opacity: 1; }
        }
        .resend-row { text-align: center; }
        .resend-timer { color: var(--text-muted); font-size: 13px; }
        .resend-btn {
          background: none;
          border: none;
          color: var(--accent-bright);
          font-size: 13px;
          cursor: pointer;
          text-decoration: underline;
        }
      `}</style>
    </div>
  );
}
