// auth.js – Real Google OAuth & Email Authentication System
// Powered by Google Identity Services (GIS) - Dark Portal Theme & Name Editing

(function () {
  'use strict';

  // Real Google OAuth Client ID
  const DEFAULT_GOOGLE_CLIENT_ID = '530419745324-oani5bpuo6n026ds4qloego44e2gkfjl.apps.googleusercontent.com';

  const STORAGE_KEY = 'learning_portal_user';
  const USERS_DB_KEY = 'learning_portal_registered_users';
  const CLIENT_ID_KEY = 'google_oauth_client_id';
  const DEVICE_SESSION_KEY = 'learning_portal_device_session';

  function getOrCreateDeviceSessionId(forceNew) {
    if (!forceNew) {
      const cur = localStorage.getItem(DEVICE_SESSION_KEY);
      if (cur) return cur;
    }
    const id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    try { localStorage.setItem(DEVICE_SESSION_KEY, id); } catch (e) { }
    return id;
  }

  async function registerDeviceSession(email, sessionId) {
    if (!email || !sessionId) return;
    try {
      await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, sessionId, action: 'register' })
      });
    } catch (e) { }
  }

  let _forcedLogoutShown = false;
  function handleForcedLogoutElsewhere() {
    if (_forcedLogoutShown) return;
    _forcedLogoutShown = true;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(DEVICE_SESSION_KEY);
      localStorage.removeItem('dmat_unlocked_items_v2');
      localStorage.removeItem('dmat_orders_cache_v1');
    } catch (e) { }
    updateHeaderUI();

    const modal = document.createElement('div');
    modal.className = 'auth-modal-backdrop active';
    modal.style.zIndex = '100000';
    modal.innerHTML = `
      <div class="auth-modal-card" style="max-width:420px; text-align:center;">
        <div class="auth-gate-icon" style="margin:0 auto 14px;">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        </div>
        <div style="display:inline-block; padding:4px 12px; border-radius:999px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); font-size:11px; font-weight:800; color:#fff; letter-spacing:0.06em; margin-bottom:12px;">
          SESSION ENDED
        </div>
        <h2 class="auth-modal-title" style="margin-bottom:8px;">Signed In Elsewhere</h2>
        <p class="auth-modal-subtitle" style="margin-bottom:20px;">
          Your account was signed in on another device, so this device has been logged out.
        </p>
        <button type="button" id="btn-forced-relogin" class="auth-btn-google" style="width:100%; justify-content:center; background:#ffffff; color:#09090b; font-weight:800;">
          <span>Continue</span>
        </button>
      </div>
    `;
    document.body.appendChild(modal);
    const btn = document.getElementById('btn-forced-relogin');
    if (btn) btn.addEventListener('click', () => window.location.reload());
  }

  async function checkDeviceSession() {
    const user = getUser();
    if (!user || !user.email) return true;
    const sessionId = localStorage.getItem(DEVICE_SESSION_KEY);
    if (!sessionId) {
      // Legacy session without device id: register one now
      const newId = getOrCreateDeviceSessionId(true);
      await registerDeviceSession(user.email, newId);
      return true;
    }
    try {
      const res = await fetch(`/api/session?email=${encodeURIComponent(user.email)}&sessionId=${encodeURIComponent(sessionId)}`);
      if (!res.ok) return true;
      const data = await res.json();
      if (data && data.valid === false) {
        handleForcedLogoutElsewhere();
        return false;
      }
    } catch (e) { }
    return true;
  }

  /* ───── LOAD GOOGLE IDENTITY SERVICES ───── */
  function loadGoogleScript() {
    if (window.google && window.google.accounts) return;
    if (document.querySelector('script[src*="accounts.google.com/gsi/client"]')) return;
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }

  loadGoogleScript();

  function getGoogleClientId() {
    return DEFAULT_GOOGLE_CLIENT_ID || localStorage.getItem(CLIENT_ID_KEY) || window.GOOGLE_CLIENT_ID || '';
  }

  /* ───── STATE MANAGEMENT ───── */
  function getUser() {
    try {
      const u = localStorage.getItem(STORAGE_KEY);
      return u ? JSON.parse(u) : null;
    } catch (e) {
      return null;
    }
  }

  function isLoggedIn() {
    return !!getUser();
  }

  function getRegisteredUsers() {
    try {
      const db = localStorage.getItem(USERS_DB_KEY);
      return db ? JSON.parse(db) : [];
    } catch (e) {
      return [];
    }
  }

  function saveUserSession(user) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    if (user && user.name) {
      localStorage.setItem('dmat_last_candidate', user.name);
    }
    updateHeaderUI();
    prefillCandidateInputs();
    document.dispatchEvent(new CustomEvent('portal:auth-change', { detail: { user } }));
  }

  function updateUserName(newName) {
    const trimmed = (newName || '').trim();
    if (!trimmed) return false;

    const user = getUser();
    if (user) {
      user.name = trimmed;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    }
    localStorage.setItem('dmat_last_candidate', trimmed);

    // Also update in registered users db if email login
    if (user && user.email) {
      const users = getRegisteredUsers();
      const u = users.find(x => x.email.toLowerCase() === user.email.toLowerCase());
      if (u) {
        u.name = trimmed;
        localStorage.setItem(USERS_DB_KEY, JSON.stringify(users));
      }
    }

    updateHeaderUI();
    prefillCandidateInputs();
    document.dispatchEvent(new CustomEvent('portal:auth-change', { detail: { user: getUser() } }));
    return true;
  }

  function logout() {
    localStorage.removeItem(STORAGE_KEY);
    updateHeaderUI();
    prefillCandidateInputs();
    document.dispatchEvent(new CustomEvent('portal:auth-change', { detail: { user: null } }));
    const path = window.location.pathname.toLowerCase();
    // After sign-out, redirect auth-gated pages back to themselves (triggers gate screen)
    const isGated =
      path.includes('learn') || path.includes('practice') || path.includes('assessment') ||
      path.includes('math') || path.includes('figures') || path.includes('latin') || path.includes('official_exam');
    if (isGated) {
      window.location.reload();
    }
  }

  /* ───── PREFILL CANDIDATE NAME IN EXAM SIMULATION MODALS ───── */
  function prefillCandidateInputs() {
    const user = getUser();
    const candidateName = (user && user.name) ? user.name : (localStorage.getItem('dmat_last_candidate') || '');

    // 1. Inputs inside modal-candidate-name in math, figures, latin
    document.querySelectorAll('#input-candidate-name').forEach(inp => {
      if (candidateName && (!inp.value || inp.value === 'Candidate')) {
        inp.value = candidateName;
      }
    });

    // 2. Exam topbar candidate badges
    document.querySelectorAll('#exam-candidate-name').forEach(el => {
      if (candidateName) el.textContent = candidateName;
    });
  }

  /* ───── MODAL CONTROLLER ───── */
  let activeCallback = null;
  let currentFormMode = 'login'; // 'login' or 'signup'

  function createModalHtml() {
    if (document.getElementById('portal-auth-modal')) return;

    const modalBackdrop = document.createElement('div');
    modalBackdrop.id = 'portal-auth-modal';
    modalBackdrop.className = 'auth-modal-backdrop';

    modalBackdrop.innerHTML = `
      <div class="auth-modal-card" id="auth-modal-card" role="dialog" aria-modal="true">
        <!-- Close Button -->
        <button type="button" class="auth-modal-close" id="auth-close-btn" aria-label="Close dialog">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>

        <!-- Header / Badge -->
        <div class="auth-modal-header">
          <div class="auth-portal-badge" id="auth-header-badge">
            <img src="logo.png?v=20261224" alt="Logo" style="width:14px;height:14px;object-fit:contain;border-radius:3px;vertical-align:middle;margin-right:4px;"/>
            <span>Learning Portal</span>
          </div>
          <h2 class="auth-modal-title" id="auth-modal-title">Sign In</h2>
          <p class="auth-modal-subtitle" id="auth-modal-subtitle">Log in to attend dMAT tests and access German learning, practice &amp; assessments.</p>
        </div>

        <!-- VIEW 1: Main Action Buttons (Google + Email) -->
        <div class="auth-view" id="auth-view-main">
          <div class="auth-error-banner" id="auth-main-error"></div>

          <div class="auth-actions-group">
            <!-- Continue with Real Google Account Button -->
            <button type="button" class="auth-btn-google" id="btn-auth-google">
              <svg class="auth-google-icon" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
              <span>Continue with Google</span>
            </button>

            <div class="auth-divider"><span>OR</span></div>

            <!-- Continue with Email Button -->
            <button type="button" class="auth-btn-email" id="btn-auth-email">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
              <span>Continue with Email</span>
            </button>
          </div>

          <div style="text-align:center; margin-top:16px; font-size:13.5px; color:#94a3b8;">
            Already have an account? <button type="button" id="link-auth-login" style="background:none;border:none;color:#ffffff;font-size:13.5px;font-weight:700;cursor:pointer;padding:0 4px;text-decoration:underline;">Log in</button>
          </div>
        </div>

        <!-- VIEW 2: Real Google OAuth Setup (Shown only if Client ID is not yet configured) -->
        <div class="auth-view" id="auth-view-google-setup" style="display:none;">
          <div class="auth-google-setup-box">
            <div class="google-setup-icon">
              <svg class="auth-google-icon" style="width:28px;height:28px;" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
              </svg>
            </div>
            <h3 style="font-size:16px; font-weight:800; color:#ffffff; margin:0 0 6px;">Connect Google OAuth</h3>
            <p style="font-size:12px; color:#94a3b8; line-height:1.5; margin:0 0 14px;">
              Enter your Google Cloud Web Client ID to connect real Google accounts (from <a href="https://console.cloud.google.com/apis/credentials" target="_blank" style="color:#60a5fa; font-weight:700;">Google Cloud Console</a>):
            </p>
            <div class="auth-form-field">
              <input type="text" id="input-google-client-id" class="auth-input" placeholder="e.g. 123456789-xxx.apps.googleusercontent.com" style="font-size:12px;"/>
            </div>
            <button type="button" class="auth-submit-btn" id="btn-save-client-id" style="margin-top:10px;">
              Save &amp; Continue with Google
            </button>
          </div>
          <div style="text-align:center; margin-top:14px;">
            <button type="button" class="auth-back-btn" id="btn-back-from-google-setup">← Back</button>
          </div>
        </div>

        <!-- VIEW 3: Email & Password Form (Our Theme CSS) -->
        <div class="auth-view" id="auth-view-form" style="display:none;">
          <div class="auth-error-banner" id="auth-form-error"></div>

          <form id="auth-email-form" class="auth-email-form" autocomplete="off">
            <div class="auth-form-field" id="field-name-group" style="display:none;">
              <label for="auth-input-name">Full Name</label>
              <input type="text" id="auth-input-name" class="auth-input" placeholder="e.g. Kishore Kumar" autocomplete="name"/>
            </div>

            <div class="auth-form-field">
              <label for="auth-input-email">Email Address</label>
              <input type="email" id="auth-input-email" class="auth-input" placeholder="name@example.com" required autocomplete="email"/>
            </div>

            <div class="auth-form-field">
              <label for="auth-input-password">Password</label>
              <div class="auth-pwd-wrapper">
                <input type="password" id="auth-input-password" class="auth-input" placeholder="Enter your password" required autocomplete="current-password"/>
                <button type="button" class="auth-pwd-toggle" id="auth-form-pwd-toggle" tabindex="-1" aria-label="Toggle password">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
              </div>
              <div class="pwd-strength-wrap" id="pwd-strength-wrap" style="display:none;">
                <div class="pwd-strength-row">
                  <div class="pwd-strength-bars" id="pwd-strength-bars">
                    <div class="pwd-strength-bar"></div>
                    <div class="pwd-strength-bar"></div>
                    <div class="pwd-strength-bar"></div>
                    <div class="pwd-strength-bar"></div>
                  </div>
                  <span class="pwd-strength-text" id="pwd-strength-text">Weak</span>
                </div>
                <div class="pwd-req-pills">
                  <span class="pwd-req-pill" id="req-len">8+ chars</span>
                  <span class="pwd-req-pill" id="req-upper">1 Uppercase</span>
                  <span class="pwd-req-pill" id="req-num">1 Number</span>
                  <span class="pwd-req-pill" id="req-spec">1 Special (!@#)</span>
                </div>
              </div>
            </div>

            <div class="auth-form-field" id="field-confirm-password-group" style="display:none;">
              <label for="auth-input-confirm-password">Confirm Password</label>
              <div class="auth-pwd-wrapper">
                <input type="password" id="auth-input-confirm-password" class="auth-input" placeholder="Re-enter your password" autocomplete="new-password"/>
                <button type="button" class="auth-pwd-toggle" id="auth-form-confirm-pwd-toggle" tabindex="-1" aria-label="Toggle confirm password">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
              </div>
            </div>

            <div style="text-align:right; margin:-4px 0 8px;" id="field-forgot-row">
              <button type="button" id="btn-open-forgot" style="background:none;border:none;color:#a1a1aa;font-size:12.5px;font-weight:700;cursor:pointer;padding:0;text-decoration:underline;">Forgot password?</button>
            </div>

            <button type="submit" class="auth-submit-btn" id="btn-auth-form-submit">Continue</button>
          </form>

          <div style="text-align:center; margin-top:14px; font-size:13.5px; color:#94a3b8;">
            <span id="auth-toggle-mode-text" style="font-size:13.5px; color:#94a3b8;">Don't have an account? </span>
            <button type="button" class="auth-link-login" id="link-toggle-signup-login" style="background:none;border:none;color:#ffffff;font-size:13.5px;font-weight:700;cursor:pointer;padding:0 4px;text-decoration:underline;">Sign up</button>
          </div>

          <div style="text-align:center; margin-top:10px;">
            <button type="button" class="auth-back-btn" id="btn-back-from-form">← Back to options</button>
          </div>
        </div>

        <!-- VIEW 4: 6-Digit Email OTP Verification (Signup only) -->
        <div class="auth-view" id="auth-view-otp" style="display:none;">
          <div class="auth-error-banner" id="auth-otp-error"></div>
          <p style="font-size:13px; color:#d4d4d8; line-height:1.5; margin:0 0 14px; text-align:center;">
            We sent a 6-digit verification code to <strong id="auth-otp-email-label" style="color:#ffffff;"></strong>.
          </p>
          <div class="auth-form-field">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
              <label style="margin:0;">6-Digit Verification Code</label>
              <span id="auth-otp-timer" style="font-size:12px; font-weight:800; color:#ffffff; font-variant-numeric:tabular-nums;">03:00</span>
            </div>
            <div id="auth-otp-boxes" style="display:grid; grid-template-columns:repeat(6, 1fr); gap:8px;">
              <input type="text" class="auth-input auth-otp-box" data-otp-idx="0" maxlength="6" inputmode="numeric" autocomplete="one-time-code" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
              <input type="text" class="auth-input auth-otp-box" data-otp-idx="1" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
              <input type="text" class="auth-input auth-otp-box" data-otp-idx="2" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
              <input type="text" class="auth-input auth-otp-box" data-otp-idx="3" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
              <input type="text" class="auth-input auth-otp-box" data-otp-idx="4" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
              <input type="text" class="auth-input auth-otp-box" data-otp-idx="5" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
            </div>
          </div>
          <button type="button" class="auth-submit-btn" id="btn-verify-otp" style="margin-top:14px;">Verify &amp; Create Account</button>
          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:14px;">
            <button type="button" class="auth-back-btn" id="btn-back-from-otp">← Edit details</button>
            <button type="button" class="auth-back-btn" id="btn-resend-otp" style="color:#ffffff; font-weight:700;">Resend OTP</button>
          </div>
        </div>

        <!-- VIEW 5: Forgot Password (Send OTP & Set New Password) -->
        <div class="auth-view" id="auth-view-forgot" style="display:none;">
          <div class="auth-error-banner" id="auth-forgot-error"></div>

          <div id="forgot-step-email">
            <p style="font-size:13px; color:#d4d4d8; line-height:1.5; margin:0 0 14px;">
              Enter your registered email address to receive a 6-digit verification code.
            </p>
            <div class="auth-form-field">
              <label for="forgot-input-email">Email Address</label>
              <input type="email" id="forgot-input-email" class="auth-input" placeholder="name@example.com" autocomplete="email"/>
            </div>
            <button type="button" class="auth-submit-btn" id="btn-forgot-send-otp" style="margin-top:12px;">Send Verification OTP</button>
          </div>

          <div id="forgot-step-otp" style="display:none;">
            <p style="font-size:13px; color:#d4d4d8; line-height:1.5; margin:0 0 14px; text-align:center;">
              Enter the 6-digit code sent to <strong id="forgot-email-label" style="color:#ffffff;"></strong>.
            </p>
            <div class="auth-form-field">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <label style="margin:0;">6-Digit Verification Code</label>
                <span id="forgot-otp-timer" style="font-size:12px; font-weight:800; color:#ffffff; font-variant-numeric:tabular-nums;">Expires in 03:00</span>
              </div>
              <div id="forgot-otp-boxes" style="display:grid; grid-template-columns:repeat(6, 1fr); gap:8px;">
                <input type="text" class="auth-input forgot-otp-box" maxlength="6" inputmode="numeric" autocomplete="one-time-code" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
                <input type="text" class="auth-input forgot-otp-box" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
                <input type="text" class="auth-input forgot-otp-box" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
                <input type="text" class="auth-input forgot-otp-box" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
                <input type="text" class="auth-input forgot-otp-box" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
                <input type="text" class="auth-input forgot-otp-box" maxlength="1" inputmode="numeric" style="text-align:center; font-size:20px; font-weight:800; padding:12px 0;"/>
              </div>
            </div>
            <button type="button" class="auth-submit-btn" id="btn-forgot-verify-otp" style="margin-top:14px;">Verify Code →</button>
            <div style="text-align:right; margin-top:10px;">
              <button type="button" class="auth-back-btn" id="btn-forgot-resend" style="color:#ffffff; font-weight:700;">Resend OTP</button>
            </div>
          </div>

          <div id="forgot-step-reset" style="display:none;">
            <p style="font-size:13px; color:#d4d4d8; line-height:1.5; margin:0 0 14px;">
              Code verified! Create a new password for <strong id="forgot-verified-email-label" style="color:#ffffff;"></strong>.
            </p>
            <div class="auth-form-field">
              <label for="forgot-new-password">New Password</label>
              <div class="auth-pwd-wrapper">
                <input type="password" id="forgot-new-password" class="auth-input" placeholder="Min 8 chars, 1 Upper, 1 No, 1 Special" autocomplete="new-password"/>
                <button type="button" class="auth-pwd-toggle" id="forgot-new-pwd-toggle" tabindex="-1" aria-label="Toggle new password">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
              </div>
              <div class="pwd-strength-wrap" id="forgot-pwd-strength-wrap">
                <div class="pwd-strength-row">
                  <div class="pwd-strength-bars" id="forgot-pwd-strength-bars">
                    <div class="pwd-strength-bar"></div>
                    <div class="pwd-strength-bar"></div>
                    <div class="pwd-strength-bar"></div>
                    <div class="pwd-strength-bar"></div>
                  </div>
                  <span class="pwd-strength-text" id="forgot-pwd-strength-text">Weak</span>
                </div>
                <div class="pwd-req-pills">
                  <span class="pwd-req-pill" id="forgot-req-len">8+ chars</span>
                  <span class="pwd-req-pill" id="forgot-req-upper">1 Uppercase</span>
                  <span class="pwd-req-pill" id="forgot-req-num">1 Number</span>
                  <span class="pwd-req-pill" id="forgot-req-spec">1 Special (!@#)</span>
                </div>
              </div>
            </div>
            <div class="auth-form-field">
              <label for="forgot-confirm-password">Confirm New Password</label>
              <div class="auth-pwd-wrapper">
                <input type="password" id="forgot-confirm-password" class="auth-input" placeholder="Re-enter new password" autocomplete="new-password"/>
                <button type="button" class="auth-pwd-toggle" id="forgot-confirm-pwd-toggle" tabindex="-1" aria-label="Toggle confirm new password">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                </button>
              </div>
            </div>
            <button type="button" class="auth-submit-btn" id="btn-forgot-reset" style="margin-top:12px;">Reset Password &amp; Sign In</button>
          </div>

          <div style="text-align:center; margin-top:14px;">
            <button type="button" class="auth-back-btn" id="btn-back-from-forgot">← Back to Sign In</button>
          </div>
        </div>
</div>
    `;

    document.body.appendChild(modalBackdrop);
    createEditNameModalHtml();
    bindModalEvents();
  }

  /* ───── EDIT NAME MODAL ───── */
  function createEditNameModalHtml() {
    if (document.getElementById('portal-edit-name-modal')) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'portal-edit-name-modal';
    backdrop.className = 'edit-name-backdrop';

    backdrop.innerHTML = `
      <div class="edit-name-card" role="dialog" aria-modal="true">
        <button type="button" class="auth-modal-close" id="btn-close-edit-name" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
          <div style="width:36px; height:36px; border-radius:50%; background:rgba(67,83,255,0.15); display:flex; align-items:center; justify-content:center; color:#818cf8;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </div>
          <h3 style="margin:0; font-size:18px; font-weight:800; color:#fff;">Edit Display Name</h3>
        </div>
        <p style="font-size:13px; color:#94a3b8; margin:0 0 16px; line-height:1.5;">
          This name will appear on all your exam results, submissions log, and profile header.
        </p>
        <div class="auth-form-field">
          <label for="input-edit-profile-name">Candidate / Display Name</label>
          <input type="text" id="input-edit-profile-name" class="auth-input" placeholder="Your Full Name"/>
        </div>
        <div style="display:flex; gap:10px; margin-top:16px;">
          <button type="button" class="auth-submit-btn" id="btn-save-edit-name" style="margin:0; flex:1;">Save Name</button>
          <button type="button" class="auth-back-btn" id="btn-cancel-edit-name" style="margin:0; padding:0 14px;">Cancel</button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const closeBtn = document.getElementById('btn-close-edit-name');
    const cancelBtn = document.getElementById('btn-cancel-edit-name');
    const saveBtn = document.getElementById('btn-save-edit-name');
    const input = document.getElementById('input-edit-profile-name');

    const closeEdit = () => backdrop.classList.remove('active');

    if (closeBtn) closeBtn.addEventListener('click', closeEdit);
    if (cancelBtn) cancelBtn.addEventListener('click', closeEdit);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeEdit(); });

    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const val = (input ? input.value : '').trim();
        if (val) {
          updateUserName(val);
          closeEdit();
        }
      });
    }

    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const val = input.value.trim();
          if (val) {
            updateUserName(val);
            closeEdit();
          }
        }
      });
    }
  }

  function openEditNameModal() {
    createEditNameModalHtml();
    const backdrop = document.getElementById('portal-edit-name-modal');
    const input = document.getElementById('input-edit-profile-name');
    const user = getUser();

    if (input) {
      input.value = (user && user.name) ? user.name : (localStorage.getItem('dmat_last_candidate') || '');
    }

    if (backdrop) {
      backdrop.classList.add('active');
      setTimeout(() => { if (input) { input.focus(); input.select(); } }, 100);
    }
  }

  /* ───── EVENT BINDINGS ───── */
  function bindModalEvents() {
    const backdrop = document.getElementById('portal-auth-modal');
    const closeBtn = document.getElementById('auth-close-btn');
    const btnGoogle = document.getElementById('btn-auth-google');
    const btnEmail = document.getElementById('btn-auth-email');
    const linkLogin = document.getElementById('link-auth-login');
    const btnBackSetup = document.getElementById('btn-back-from-google-setup');
    const btnBackForm = document.getElementById('btn-back-from-form');
    const emailForm = document.getElementById('auth-email-form');
    const linkToggle = document.getElementById('link-toggle-signup-login');
    const pwdToggle = document.getElementById('auth-form-pwd-toggle');
    const btnSaveClientId = document.getElementById('btn-save-client-id');

    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
      });
    }

    if (closeBtn) closeBtn.addEventListener('click', closeModal);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop && backdrop.classList.contains('active')) {
        closeModal();
      }
    });

    // 1. Google Click
    if (btnGoogle) {
      btnGoogle.addEventListener('click', () => {
        triggerRealGoogleSignIn();
      });
    }

    // Client ID Save
    if (btnSaveClientId) {
      btnSaveClientId.addEventListener('click', () => {
        const input = document.getElementById('input-google-client-id');
        const val = (input ? input.value : '').trim();
        if (!val) {
          alert('Please enter a valid Google Client ID.');
          return;
        }
        localStorage.setItem(CLIENT_ID_KEY, val);
        showView('main');
        triggerRealGoogleSignIn();
      });
    }

    // 2. Email Click -> Show form in 'signup' mode (with 6-digit OTP verification)
    if (btnEmail) {
      btnEmail.addEventListener('click', () => {
        setFormMode('signup');
        showView('form');
      });
    }

    // 3. "Log in" Link -> Show form in 'login' mode
    if (linkLogin) {
      linkLogin.addEventListener('click', () => {
        setFormMode('login');
        showView('form');
      });
    }

    if (btnBackSetup) btnBackSetup.addEventListener('click', () => showView('main'));
    if (btnBackForm) btnBackForm.addEventListener('click', () => showView('main'));

    if (linkToggle) {
      linkToggle.addEventListener('click', () => {
        setFormMode(currentFormMode === 'login' ? 'signup' : 'login');
      });
    }

    if (pwdToggle) {
      pwdToggle.addEventListener('click', () => {
        const p = document.getElementById('auth-input-password');
        if (!p) return;
        if (p.type === 'password') {
          p.type = 'text';
          pwdToggle.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
        } else {
          p.type = 'password';
          pwdToggle.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
        }
      });
    }

    const confirmPwdToggle = document.getElementById('auth-form-confirm-pwd-toggle');
    if (confirmPwdToggle) {
      confirmPwdToggle.addEventListener('click', () => {
        const cp = document.getElementById('auth-input-confirm-password');
        if (!cp) return;
        if (cp.type === 'password') {
          cp.type = 'text';
          confirmPwdToggle.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
        } else {
          cp.type = 'password';
          confirmPwdToggle.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
        }
      });
    }

    let pendingSignupData = null;
    let otpCountdownInterval = null;

    const otpBoxes = Array.from(document.querySelectorAll('#auth-otp-boxes .auth-otp-box'));
    const otpTimerEl = document.getElementById('auth-otp-timer');

    const getOtpValue = () => otpBoxes.map(b => (b.value || '').replace(/\D/g, '')).join('').slice(0, 6);
    const clearOtpBoxes = () => {
      otpBoxes.forEach(b => { b.value = ''; });
      if (otpBoxes[0]) setTimeout(() => otpBoxes[0].focus(), 60);
    };

    const startOtpCountdown = (seconds = 180) => {
      if (otpCountdownInterval) clearInterval(otpCountdownInterval);
      let rem = seconds;
      const render = () => {
        if (!otpTimerEl) return;
        const m = String(Math.floor(rem / 60)).padStart(2, '0');
        const s = String(rem % 60).padStart(2, '0');
        if (rem > 0) {
          otpTimerEl.textContent = `Expires in ${m}:${s}`;
          otpTimerEl.style.color = rem <= 30 ? '#f87171' : '#ffffff';
        } else {
          otpTimerEl.textContent = 'Expired · Resend OTP';
          otpTimerEl.style.color = '#f87171';
        }
      };
      render();
      otpCountdownInterval = setInterval(() => {
        rem--;
        render();
        if (rem <= 0) {
          clearInterval(otpCountdownInterval);
          otpCountdownInterval = null;
        }
      }, 1000);
    };

    otpBoxes.forEach((box, idx) => {
      box.addEventListener('input', (e) => {
        const digits = (box.value || '').replace(/\D/g, '');
        if (digits.length > 1) {
          // Handle SMS/Mail autofill or multi-digit paste
          digits.slice(0, 6).split('').forEach((d, offset) => {
            if (otpBoxes[idx + offset]) otpBoxes[idx + offset].value = d;
          });
          const nextIdx = Math.min(5, idx + digits.length);
          if (otpBoxes[nextIdx]) otpBoxes[nextIdx].focus();
          return;
        }
        box.value = digits;
        if (digits && idx < otpBoxes.length - 1) {
          otpBoxes[idx + 1].focus();
        }
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !box.value && idx > 0) {
          otpBoxes[idx - 1].value = '';
          otpBoxes[idx - 1].focus();
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          otpBoxes[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < otpBoxes.length - 1) {
          otpBoxes[idx + 1].focus();
        } else if (e.key === 'Enter') {
          const btnV = document.getElementById('btn-verify-otp');
          if (btnV) btnV.click();
        }
      });
      box.addEventListener('paste', (e) => {
        const text = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '');
        if (!text) return;
        e.preventDefault();
        text.slice(0, 6).split('').forEach((d, i) => {
          if (otpBoxes[i]) otpBoxes[i].value = d;
        });
        const focusIdx = Math.min(5, text.length);
        if (otpBoxes[focusIdx]) otpBoxes[focusIdx].focus();
      });
    });

    const showOtpError = (msg) => {
      const eb = document.getElementById('auth-otp-error');
      if (eb) {
        eb.textContent = msg;
        eb.style.display = msg ? 'block' : 'none';
      }
    };

    const btnVerifyOtp = document.getElementById('btn-verify-otp');
    const btnResendOtp = document.getElementById('btn-resend-otp');
    const btnBackOtp = document.getElementById('btn-back-from-otp');

    if (btnBackOtp) {
      btnBackOtp.addEventListener('click', () => {
        if (otpCountdownInterval) { clearInterval(otpCountdownInterval); otpCountdownInterval = null; }
        showOtpError('');
        showView('form');
      });
    }

    if (btnVerifyOtp) {
      btnVerifyOtp.addEventListener('click', async () => {
        const otp = getOtpValue();
        if (!/^\d{6}$/.test(otp)) {
          showOtpError('Please enter all 6 digits of the verification code.');
          return;
        }
        if (!pendingSignupData || !pendingSignupData.email) {
          showOtpError('Session expired. Please go back and try again.');
          return;
        }
        showOtpError('');
        btnVerifyOtp.disabled = true;
        btnVerifyOtp.textContent = 'Verifying...';
        try {
          const res = await fetch('/api/email-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'verify_otp', email: pendingSignupData.email, otp })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) {
            showOtpError(data.error || 'Verification failed.');
            return;
          }
          if (otpCountdownInterval) { clearInterval(otpCountdownInterval); otpCountdownInterval = null; }
          await handleSuccessfulLogin(data.user);
        } catch (err) {
          showOtpError('Network error. Please try again.');
        } finally {
          btnVerifyOtp.disabled = false;
          btnVerifyOtp.textContent = 'Verify & Create Account';
        }
      });
    }

    if (btnResendOtp) {
      btnResendOtp.addEventListener('click', async () => {
        if (!pendingSignupData) return;
        showOtpError('');
        btnResendOtp.disabled = true;
        btnResendOtp.textContent = 'Sending...';
        try {
          const res = await fetch('/api/email-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'send_otp', ...pendingSignupData })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            showOtpError(data.error || 'Failed to resend OTP.');
          } else {
            clearOtpBoxes();
            startOtpCountdown(data.expiresInSeconds || 180);
          }
        } catch (err) {
          showOtpError('Network error while resending OTP.');
        } finally {
          btnResendOtp.disabled = false;
          btnResendOtp.textContent = 'Resend OTP';
        }
      });
    }

    // Forgot Password flow (Send OTP -> Reset Password)
    let forgotEmail = '';
    let forgotTimerInterval = null;
    const forgotBoxes = Array.from(document.querySelectorAll('#forgot-otp-boxes .forgot-otp-box'));
    const forgotTimerEl = document.getElementById('forgot-otp-timer');

    const showForgotError = (msg) => {
      const el = document.getElementById('auth-forgot-error');
      if (el) {
        el.textContent = msg;
        el.style.display = msg ? 'block' : 'none';
      }
    };

    const startForgotCountdown = (seconds = 180) => {
      if (forgotTimerInterval) clearInterval(forgotTimerInterval);
      let rem = seconds;
      const render = () => {
        if (!forgotTimerEl) return;
        const m = String(Math.floor(rem / 60)).padStart(2, '0');
        const s = String(rem % 60).padStart(2, '0');
        if (rem > 0) {
          forgotTimerEl.textContent = `Expires in ${m}:${s}`;
          forgotTimerEl.style.color = rem <= 30 ? '#f87171' : '#ffffff';
        } else {
          forgotTimerEl.textContent = 'Expired · Resend OTP';
          forgotTimerEl.style.color = '#f87171';
        }
      };
      render();
      forgotTimerInterval = setInterval(() => {
        rem--;
        render();
        if (rem <= 0) { clearInterval(forgotTimerInterval); forgotTimerInterval = null; }
      }, 1000);
    };

    forgotBoxes.forEach((box, idx) => {
      box.addEventListener('input', () => {
        const digits = (box.value || '').replace(/\D/g, '');
        if (digits.length > 1) {
          digits.slice(0, 6).split('').forEach((d, offset) => {
            if (forgotBoxes[idx + offset]) forgotBoxes[idx + offset].value = d;
          });
          const nextIdx = Math.min(5, idx + digits.length);
          if (forgotBoxes[nextIdx]) forgotBoxes[nextIdx].focus();
          return;
        }
        box.value = digits;
        if (digits && idx < forgotBoxes.length - 1) forgotBoxes[idx + 1].focus();
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !box.value && idx > 0) {
          forgotBoxes[idx - 1].value = '';
          forgotBoxes[idx - 1].focus();
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          forgotBoxes[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < forgotBoxes.length - 1) {
          forgotBoxes[idx + 1].focus();
        }
      });
      box.addEventListener('paste', (e) => {
        const text = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '');
        if (!text) return;
        e.preventDefault();
        text.slice(0, 6).split('').forEach((d, i) => {
          if (forgotBoxes[i]) forgotBoxes[i].value = d;
        });
        const focusIdx = Math.min(5, text.length);
        if (forgotBoxes[focusIdx]) forgotBoxes[focusIdx].focus();
      });
    });

    const btnOpenForgot = document.getElementById('btn-open-forgot');
    const btnBackForgot = document.getElementById('btn-back-from-forgot');
    const btnForgotSend = document.getElementById('btn-forgot-send-otp');
    const btnForgotVerify = document.getElementById('btn-forgot-verify-otp');
    const btnForgotResend = document.getElementById('btn-forgot-resend');
    const btnForgotReset = document.getElementById('btn-forgot-reset');

    if (btnOpenForgot) {
      btnOpenForgot.addEventListener('click', () => {
        showForgotError('');
        const step1 = document.getElementById('forgot-step-email');
        const stepOtp = document.getElementById('forgot-step-otp');
        const step2 = document.getElementById('forgot-step-reset');
        if (step1) step1.style.display = 'block';
        if (stepOtp) stepOtp.style.display = 'none';
        if (step2) step2.style.display = 'none';
        const loginEmailEl = document.getElementById('auth-input-email');
        const fEmailEl = document.getElementById('forgot-input-email');
        if (fEmailEl && loginEmailEl && loginEmailEl.value) fEmailEl.value = loginEmailEl.value.trim();
        showView('forgot');
      });
    }

    if (btnBackForgot) {
      btnBackForgot.addEventListener('click', () => {
        if (forgotTimerInterval) { clearInterval(forgotTimerInterval); forgotTimerInterval = null; }
        showForgotError('');
        setFormMode('login');
        showView('form');
      });
    }

    const sendForgotOtp = async (btn) => {
      const fEmailEl = document.getElementById('forgot-input-email');
      const emailVal = (fEmailEl ? fEmailEl.value : forgotEmail).trim().toLowerCase();
      if (!emailVal) { showForgotError('Please enter your registered email address.'); return; }
      showForgotError('');
      if (btn) { btn.disabled = true; btn.textContent = 'Sending OTP...'; }
      try {
        const res = await fetch('/api/email-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'forgot_send_otp', email: emailVal })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          showForgotError(data.error || 'Failed to send verification code.');
          return;
        }
        forgotEmail = emailVal;
        const lbl = document.getElementById('forgot-email-label');
        if (lbl) lbl.textContent = emailVal;
        const step1 = document.getElementById('forgot-step-email');
        const stepOtp = document.getElementById('forgot-step-otp');
        const step2 = document.getElementById('forgot-step-reset');
        if (step1) step1.style.display = 'none';
        if (stepOtp) stepOtp.style.display = 'block';
        if (step2) step2.style.display = 'none';
        forgotBoxes.forEach(b => { b.value = ''; });
        if (forgotBoxes[0]) setTimeout(() => forgotBoxes[0].focus(), 60);
        startForgotCountdown(data.expiresInSeconds || 180);
      } catch (err) {
        showForgotError('Network error. Please try again.');
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = btn.id === 'btn-forgot-resend' ? 'Resend OTP' : 'Send Verification OTP'; }
      }
    };

    if (btnForgotSend) btnForgotSend.addEventListener('click', () => sendForgotOtp(btnForgotSend));
    if (btnForgotResend) btnForgotResend.addEventListener('click', () => sendForgotOtp(btnForgotResend));

    if (btnForgotVerify) {
      btnForgotVerify.addEventListener('click', async () => {
        const otp = forgotBoxes.map(b => (b.value || '').replace(/\D/g, '')).join('').slice(0, 6);
        if (!/^\d{6}$/.test(otp)) { showForgotError('Please enter the 6-digit verification code.'); return; }
        showForgotError('');
        btnForgotVerify.disabled = true;
        btnForgotVerify.textContent = 'Verifying...';
        try {
          const res = await fetch('/api/email-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'forgot_verify_otp', email: forgotEmail, otp })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.verified) {
            showForgotError(data.error || 'Invalid verification code.');
            return;
          }
          if (forgotTimerInterval) { clearInterval(forgotTimerInterval); forgotTimerInterval = null; }
          const vLbl = document.getElementById('forgot-verified-email-label');
          if (vLbl) vLbl.textContent = forgotEmail;
          const stepOtp = document.getElementById('forgot-step-otp');
          const step2 = document.getElementById('forgot-step-reset');
          if (stepOtp) stepOtp.style.display = 'none';
          if (step2) step2.style.display = 'block';
          const npEl = document.getElementById('forgot-new-password');
          if (npEl) setTimeout(() => npEl.focus(), 60);
        } catch (err) {
          showForgotError('Network error. Please try again.');
        } finally {
          btnForgotVerify.disabled = false;
          btnForgotVerify.textContent = 'Verify Code →';
        }
      });
    }

    if (btnForgotReset) {
      btnForgotReset.addEventListener('click', async () => {
        const otp = forgotBoxes.map(b => (b.value || '').replace(/\D/g, '')).join('').slice(0, 6);
        const np = (document.getElementById('forgot-new-password') ? document.getElementById('forgot-new-password').value : '');
        const cp = (document.getElementById('forgot-confirm-password') ? document.getElementById('forgot-confirm-password').value : '');
        if (!/^\d{6}$/.test(otp)) { showForgotError('Please enter the 6-digit verification code.'); return; }
        if (np !== cp) { showForgotError('Passwords do not match. Please try again.'); return; }
        if (np.length < 8 || !/[A-Z]/.test(np) || !/[0-9]/.test(np) || !/[^A-Za-z0-9]/.test(np)) {
          showForgotError('Password needs min 8 chars, 1 uppercase letter, 1 number & 1 special character.');
          return;
        }
        showForgotError('');
        btnForgotReset.disabled = true;
        btnForgotReset.textContent = 'Resetting...';
        try {
          const res = await fetch('/api/email-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'forgot_reset', email: forgotEmail, otp, newPassword: np })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) {
            showForgotError(data.error || 'Failed to reset password.');
            return;
          }
          if (forgotTimerInterval) { clearInterval(forgotTimerInterval); forgotTimerInterval = null; }
          await handleSuccessfulLogin(data.user);
        } catch (err) {
          showForgotError('Network error. Please try again.');
        } finally {
          btnForgotReset.disabled = false;
          btnForgotReset.textContent = 'Reset Password & Sign In';
        }
      });
    }

    const bindPasswordStrengthMeter = (inputEl, barsSelector, labelId, pillIds) => {
      if (!inputEl) return;
      const update = (val) => {
        const s = String(val || '');
        const hasLen = s.length >= 8;
        const hasUpper = /[A-Z]/.test(s);
        const hasNum = /[0-9]/.test(s);
        const hasSpec = /[^A-Za-z0-9]/.test(s);
        const score = [hasLen, hasUpper, hasNum, hasSpec].filter(Boolean).length;

        const setPill = (id, ok) => {
          const el = document.getElementById(id);
          if (el) el.classList.toggle('met', ok);
        };
        setPill(pillIds.len, hasLen);
        setPill(pillIds.upper, hasUpper);
        setPill(pillIds.num, hasNum);
        setPill(pillIds.spec, hasSpec);

        const bars = document.querySelectorAll(barsSelector);
        const label = document.getElementById(labelId);
        const levelClass = score <= 1 ? 'lvl-1' : score === 2 ? 'lvl-2' : score === 3 ? 'lvl-3' : 'lvl-4';
        bars.forEach((b, i) => {
          b.classList.remove('lvl-1', 'lvl-2', 'lvl-3', 'lvl-4');
          if (s.length > 0 && i < Math.max(1, score)) b.classList.add(levelClass);
        });
        if (label) {
          if (!s.length) {
            label.textContent = 'Weak';
            label.style.color = '#71717a';
          } else if (score <= 1) {
            label.textContent = 'Weak';
            label.style.color = '#ef4444';
          } else if (score === 2) {
            label.textContent = 'Fair';
            label.style.color = '#f59e0b';
          } else if (score === 3) {
            label.textContent = 'Medium';
            label.style.color = '#eab308';
          } else {
            label.textContent = 'Strong';
            label.style.color = '#10b981';
          }
        }
      };
      inputEl.addEventListener('input', () => update(inputEl.value));
    };

      const bindPwdToggle = (toggleId, inputId) => {
        const btn = document.getElementById(toggleId);
        const inp = document.getElementById(inputId);
        if (!btn || !inp) return;
        btn.addEventListener('click', () => {
          if (inp.type === 'password') {
            inp.type = 'text';
            btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
          } else {
            inp.type = 'password';
            btn.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
          }
        });
      };
      bindPwdToggle('forgot-new-pwd-toggle', 'forgot-new-password');
      bindPwdToggle('forgot-confirm-pwd-toggle', 'forgot-confirm-password');

    bindPasswordStrengthMeter(
      document.getElementById('auth-input-password'),
      '#pwd-strength-bars .pwd-strength-bar',
      'pwd-strength-text',
      { len: 'req-len', upper: 'req-upper', num: 'req-num', spec: 'req-spec' }
    );
    bindPasswordStrengthMeter(
      document.getElementById('forgot-new-password'),
      '#forgot-pwd-strength-bars .pwd-strength-bar',
      'forgot-pwd-strength-text',
      { len: 'forgot-req-len', upper: 'forgot-req-upper', num: 'forgot-req-num', spec: 'forgot-req-spec' }
    );

    if (emailForm) emailForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormError();
      const email = (document.getElementById('auth-input-email').value || '').trim();
      const pass = (document.getElementById('auth-input-password').value || '');
      const name = (document.getElementById('auth-input-name') ? document.getElementById('auth-input-name').value : '').trim();

      if (!email || !pass) {
        showFormError('Please enter both email and password.');
        return;
      }

      if (currentFormMode === 'signup') {
        if (!name) {
          showFormError('Please enter your full name.');
          return;
        }
        const confirmPass = (document.getElementById('auth-input-confirm-password') ? document.getElementById('auth-input-confirm-password').value : '');
        if (pass !== confirmPass) {
          showFormError('Passwords do not match. Please try again.');
          return;
        }
        if (pass.length < 8 || !/[A-Z]/.test(pass) || !/[0-9]/.test(pass) || !/[^A-Za-z0-9]/.test(pass)) {
          showFormError('Password needs min 8 chars, 1 uppercase letter, 1 number & 1 special character.');
          return;
        }

        const submitBtn = document.getElementById('btn-auth-form-submit');
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Sending OTP...'; }
        try {
          const res = await fetch('/api/email-auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'send_otp', name, email, password: pass })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success) {
            showFormError(data.error || 'Failed to send verification OTP.');
            return;
          }
          pendingSignupData = { name, email, password: pass };
          const lbl = document.getElementById('auth-otp-email-label');
          if (lbl) lbl.textContent = email.toLowerCase();
          showOtpError('');
          showView('otp');
          clearOtpBoxes();
          startOtpCountdown(data.expiresInSeconds || 180);
        } catch (err) {
          showFormError('Network error. Please try again.');
        } finally {
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Create Account & Continue'; }
        }
        return;
      }

      // Login mode (NO OTP required): 1) Check exact 5 VIP free accounts (case-sensitive), 2) Check verified Upstash KV email users
      const vip = Object.prototype.hasOwnProperty.call(VIP_FREE_ACCOUNTS, email) ? VIP_FREE_ACCOUNTS[email] : null;
      if (vip) {
        if (pass !== vip.password) {
          showFormError('Incorrect password. Please check every character including capital letters.');
          return;
        }
        await handleSuccessfulLogin({ name: vip.name, email, provider: 'email' });
        return;
      }

      if (email.toLowerCase().endsWith('@learningsportal.com')) {
        showFormError('Invalid email ID or password. Please check every character including capital letters.');
        return;
      }

      const submitBtn = document.getElementById('btn-auth-form-submit');
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Signing In...'; }
      try {
        const res = await fetch('/api/email-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'login', email, password: pass })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          showFormError(data.error || 'Invalid email ID or password.');
          return;
        }
        await handleSuccessfulLogin(data.user);
      } catch (err) {
        showFormError('Network error. Please try again.');
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = 'Sign In & Continue'; }
      }
    });
  }

  /* ───── REAL GOOGLE IDENTITY SERVICES TRIGGER ───── */
  function triggerRealGoogleSignIn() {
    const clientId = getGoogleClientId();
    if (!clientId) {
      showView('google-setup');
      return;
    }

    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      setTimeout(triggerRealGoogleSignIn, 300);
      return;
    }

    try {
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'email profile openid',
        callback: async (tokenResponse) => {
          if (tokenResponse && tokenResponse.access_token) {
            try {
              const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
                headers: { Authorization: `Bearer ${tokenResponse.access_token}` }
              });
              const profile = await res.json();
              if (profile && profile.email) {
                handleSuccessfulLogin({
                  name: profile.name || profile.given_name || profile.email.split('@')[0],
                  email: profile.email,
                  picture: profile.picture || '',
                  provider: 'google'
                });
              } else {
                showMainError('Could not retrieve Google profile. Please try again.');
              }
            } catch (err) {
              console.error('Google profile error:', err);
              showMainError('Failed to fetch Google profile. Check network connection.');
            }
          } else if (tokenResponse && tokenResponse.error) {
            showMainError('Google Sign-In failed: ' + tokenResponse.error);
          }
        }
      });

      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (e) {
      console.error('Failed to trigger Google Sign-In:', e);
      showMainError('Google Sign-In error: ' + e.message);
    }
  }

  function showMainError(msg) {
    const el = document.getElementById('auth-main-error');
    if (el) {
      el.textContent = msg;
      el.classList.add('show');
    }
  }

  function showFormError(msg) {
    const errEl = document.getElementById('auth-form-error');
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.add('show');
    }
  }

  function clearFormError() {
    const errEl = document.getElementById('auth-form-error');
    if (errEl) {
      errEl.textContent = '';
      errEl.classList.remove('show');
    }
    const mainErr = document.getElementById('auth-main-error');
    if (mainErr) {
      mainErr.textContent = '';
      mainErr.classList.remove('show');
    }
  }

  function setFormMode(mode) {
    currentFormMode = mode;
    clearFormError();
    const nameField = document.getElementById('field-name-group');
    const submitBtn = document.getElementById('btn-auth-form-submit');
    const toggleText = document.getElementById('auth-toggle-mode-text');
    const toggleLink = document.getElementById('link-toggle-signup-login');
    const title = document.getElementById('auth-modal-title');

    const confirmField = document.getElementById('field-confirm-password-group');
    const strengthWrap = document.getElementById('pwd-strength-wrap');
    const forgotRow = document.getElementById('field-forgot-row');
    if (mode === 'signup') {
      title.textContent = 'Create Account';
      if (nameField) nameField.style.display = 'flex';
      if (confirmField) confirmField.style.display = 'flex';
      if (strengthWrap) strengthWrap.style.display = 'block';
      if (forgotRow) forgotRow.style.display = 'none';
      if (submitBtn) submitBtn.textContent = 'Create Account & Continue';
      if (toggleText) toggleText.textContent = 'Already have an account? ';
      if (toggleLink) toggleLink.textContent = 'Log in';
    } else {
      title.textContent = 'Sign In';
      if (nameField) nameField.style.display = 'none';
      if (confirmField) confirmField.style.display = 'none';
      if (strengthWrap) strengthWrap.style.display = 'none';
      if (forgotRow) forgotRow.style.display = 'block';
      if (submitBtn) submitBtn.textContent = 'Sign In & Continue';
      if (toggleText) toggleText.textContent = "Don't have an account? ";
      if (toggleLink) toggleLink.textContent = 'Sign up';
    }
  }

  function showView(viewName) {
    const vMain = document.getElementById('auth-view-main');
    const vGoogleSetup = document.getElementById('auth-view-google-setup');
    const vForm = document.getElementById('auth-view-form');
    const vOtp = document.getElementById('auth-view-otp');
    const vForgot = document.getElementById('auth-view-forgot');
    const title = document.getElementById('auth-modal-title');

    if (vMain) vMain.style.display = viewName === 'main' ? 'block' : 'none';
    if (vGoogleSetup) vGoogleSetup.style.display = viewName === 'google-setup' ? 'block' : 'none';
    if (vForm) vForm.style.display = viewName === 'form' ? 'block' : 'none';
    if (vOtp) vOtp.style.display = viewName === 'otp' ? 'block' : 'none';
    if (vForgot) vForgot.style.display = viewName === 'forgot' ? 'block' : 'none';

    if (viewName === 'main') {
      if (title) title.textContent = 'Sign In';
    } else if (viewName === 'google-setup') {
      if (title) title.textContent = 'Google Sign-In';
    } else if (viewName === 'otp') {
      if (title) title.textContent = 'Verify Email';
    } else if (viewName === 'forgot') {
      if (title) title.textContent = 'Reset Password';
    }
  }

  async function handleSuccessfulLogin(user) {
    saveUserSession(user);
    const sessId = getOrCreateDeviceSessionId(true);
    const tasks = [
      registerDeviceSession(user && user.email, sessId),
      syncOrdersFromServer()
    ];
    if (user && user.provider === 'google' && user.email && user.picture) {
      tasks.push(
        fetch('/api/email-auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'save_avatar', email: user.email, picture: user.picture })
        }).catch(() => { })
      );
    }
    try {
      await Promise.race([
        Promise.all(tasks),
        new Promise(resolve => setTimeout(resolve, 2500))
      ]);
    } catch (e) { }
    closeModal();

    if (typeof activeCallback === 'function') {
      const cb = activeCallback;
      activeCallback = null;
      cb(user);
    }
  }

  function openModal(options) {
    createModalHtml();
    clearFormError();
    showView('main');

    const opts = options || {};
    if (opts.onLoginSuccess) {
      activeCallback = opts.onLoginSuccess;
    }

    const subtitle = document.getElementById('auth-modal-subtitle');
    if (subtitle && opts.message) {
      subtitle.textContent = opts.message;
    }

    const backdrop = document.getElementById('portal-auth-modal');
    if (backdrop) {
      backdrop.classList.add('active');
    }
  }

  function closeModal() {
    const backdrop = document.getElementById('portal-auth-modal');
    if (backdrop) {
      backdrop.classList.remove('active');
    }
  }

  function requireAuth(actionCallback, message) {
    if (isLoggedIn()) {
      if (typeof actionCallback === 'function') actionCallback(getUser());
      return true;
    }

    openModal({
      message: message || 'Please log in to continue.',
      onLoginSuccess: actionCallback
    });
    return false;
  }

  /* ───── HEADER UI CONTROLLER ───── */
  function updateHeaderUI() {
    const headers = document.querySelectorAll('.site-header .header-inner, .site-header .header-actions');
    if (!headers.length) return;

    const user = getUser();
    let container = document.getElementById('header-auth-pill');
    if (!container) {
      container = document.createElement('div');
      container.id = 'header-auth-pill';
      container.className = 'header-auth-container';

      const actions = document.querySelector('.site-header .header-actions') || document.querySelector('.site-header .header-inner');
      if (actions) {
        actions.appendChild(container);
      }
    }

    if (!user) {
      container.innerHTML = `
        <button type="button" class="btn-header-signin" id="btn-header-login">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
          <span>Sign In</span>
        </button>
      `;

      const btn = document.getElementById('btn-header-login');
      if (btn) btn.addEventListener('click', () => openModal());
    } else {
      const initial = (user.name || 'U').charAt(0).toUpperCase();
      const hasPic = !!user.picture;

      const avatarHtml = hasPic
        ? `<img src="${escapeHtml(user.picture)}" alt="${escapeHtml(user.name)}" class="user-pill-avatar" style="object-fit:cover;"/>`
        : `<div class="user-pill-avatar ${user.provider === 'google' ? 'google-avatar' : ''}">${initial}</div>`;

      const getOwnSubCount = (activeUser) => {
        try {
          if (!activeUser) return 0;
          const deleted = JSON.parse(localStorage.getItem('dmat_deleted_ids') || '[]');
          const raw = localStorage.getItem('dmat_submissions') || localStorage.getItem('dmat_submissions_v1');
          let list = [];
          if (raw) {
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) list = arr;
          }
          if (list.length === 0 && typeof window.CloudSync !== 'undefined' && typeof window.CloudSync.getLocalList === 'function') {
            list = window.CloudSync.getLocalList() || [];
          }
          if (typeof window.PortalSubmissionScope !== 'undefined' && typeof window.PortalSubmissionScope.countUserSubmissions === 'function') {
            return window.PortalSubmissionScope.countUserSubmissions(list, activeUser, { deletedIds: deleted, excludeSamples: true });
          }
          const normText = v => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
          const normEmail = v => String(v || '').trim().toLowerCase();
          const userEmail = normEmail(activeUser.email);
          const userName = normText(activeUser.name);
          const userId = String(activeUser.id || '').trim();
          return list.filter(s => {
            if (!s || !s.id || String(s.id).startsWith('sub-live-') || deleted.includes(s.id)) return false;
            const dk = String(s.difficultyKey || '').toLowerCase();
            const df = String(s.difficulty || '').toLowerCase();
            if (dk.startsWith('sample') || df.includes('free sample')) return false;
            const subOwnerId = String(s.ownerId || s.userId || '').trim();
            if (subOwnerId && userId) return subOwnerId === userId;
            const subEmail = normEmail(s.candidateEmail || s.userEmail || s.email || '');
            if (subEmail) return !!userEmail && subEmail === userEmail;
            const subName = normText(s.candidateName);
            return !!subName && !!userName && subName === userName;
          }).length;
        } catch (e) {
          return 0;
        }
      };

      const subCount = getOwnSubCount(user);

      container.innerHTML = `
        <div class="user-profile-pill" id="user-profile-trigger">
          ${avatarHtml}
          <span style="max-width:110px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(user.name)}</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>

          <!-- Dropdown -->
          <div class="user-dropdown-menu" id="user-dropdown-menu">
            <div style="padding:6px 12px; font-size:11px; color:#94a3b8; border-bottom:1px solid rgba(255,255,255,0.08); margin-bottom:4px;">
              Signed in with ${user.provider === 'google' ? 'Google' : 'Email'}:<br/><strong style="color:#fff;">${escapeHtml(user.email || user.name)}</strong>
            </div>
            <!-- Dashboard -->
            <a href="/dashboard" class="user-dropdown-item" id="btn-header-dashboard" style="text-decoration:none;">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
              <span>Dashboard</span>
            </a>
            <!-- My Submissions -->
            <button type="button" class="user-dropdown-item" id="btn-header-submissions">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              <span>My Submissions</span>
              <span class="user-dropdown-badge sub-count-display">${subCount}</span>
            </button>
            <!-- Order History -->
            <button type="button" class="user-dropdown-item" id="btn-header-orders">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
              <span>Order History</span>
            </button>
            <!-- Settings -->
            <button type="button" class="user-dropdown-item" id="btn-header-settings">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
              <span>Settings</span>
            </button>
            <button type="button" class="user-dropdown-item logout-item" id="btn-header-logout">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      `;

      const trigger = document.getElementById('user-profile-trigger');
      const menu = document.getElementById('user-dropdown-menu');
      const submissionsBtn = document.getElementById('btn-header-submissions');
      const ordersBtn = document.getElementById('btn-header-orders');
      const settingsBtn = document.getElementById('btn-header-settings');
      const logoutBtn = document.getElementById('btn-header-logout');

      if (trigger && menu) {
        trigger.addEventListener('click', (e) => {
          e.stopPropagation();
          try {
            const count = getOwnSubCount(getUser());
            document.querySelectorAll('.sub-count-display').forEach(b => {
              b.textContent = count;
            });
          } catch (err) { }
          menu.classList.toggle('show');
        });

        document.addEventListener('click', () => {
          menu.classList.remove('show');
        });
      }

      if (submissionsBtn) {
        submissionsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          menu.classList.remove('show');
          if (typeof window.openPortalSubmissions === 'function') {
            window.openPortalSubmissions();
          } else {
            window.location.href = '/dmat#submissions';
          }
        });
      }

      if (ordersBtn) {
        ordersBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          menu.classList.remove('show');
          openOrderHistoryModal();
        });
      }

      if (settingsBtn) {
        settingsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          menu.classList.remove('show');
          openSettingsModal();
        });
      }

      if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          logout();
        });
      }
    }
  }

  function openSettingsModal() {
    const user = getUser();
    if (!user) {
      openModal();
      return;
    }
    let backdrop = document.getElementById('portal-settings-modal');
    if (backdrop) backdrop.remove();
    backdrop = document.createElement('div');
    backdrop.id = 'portal-settings-modal';
    backdrop.className = 'auth-modal-backdrop';
    backdrop.innerHTML = `
      <div class="auth-modal-card" style="max-width:440px;">
        <button type="button" class="auth-modal-close" id="btn-close-settings-modal" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <h2 class="auth-modal-title" style="margin-bottom:6px;">Account Settings</h2>
        <p class="auth-modal-subtitle" style="margin-bottom:18px;">Manage your Learning Portal profile and data.</p>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div style="padding:12px 14px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);text-align:left;">
            <div style="font-size:11px;font-weight:700;color:#71717a;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">Signed-in email</div>
            <div style="font-size:14px;font-weight:600;color:#fff;word-break:break-all;">${escapeHtml(user.email || '—')}</div>
          </div>
          <div style="padding:12px 14px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div style="text-align:left;min-width:0;">
              <div style="font-size:11px;font-weight:700;color:#71717a;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">Display name</div>
              <div style="font-size:14px;font-weight:600;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(user.name || 'Student')}</div>
            </div>
            <button type="button" id="btn-settings-edit-name" style="padding:7px 14px;border-radius:8px;background:#fff;color:#09090b;border:none;font-size:12.5px;font-weight:700;cursor:pointer;flex-shrink:0;">Edit</button>
          </div>
          <div style="padding:12px 14px;border-radius:10px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.12);text-align:left;">
            <div style="font-size:11px;font-weight:700;color:#71717a;text-transform:uppercase;letter-spacing:0.06em;margin-bottom:4px;">Data &amp; account deletion</div>
            <div style="font-size:12.5px;color:#a1a1aa;line-height:1.5;">To delete your account or stored data, email <a href="mailto:learningsportal2@gmail.com?subject=Delete%20My%20Account" style="color:#fff;text-decoration:underline;">learningsportal2@gmail.com</a>. Read our <a href="/privacy" style="color:#fff;text-decoration:underline;">Privacy Policy</a>.</div>
          </div>
          <a href="/dashboard" style="display:flex;align-items:center;justify-content:center;padding:10px 14px;border-radius:10px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.16);color:#fff;font-size:13px;font-weight:700;text-decoration:none;">Open Dashboard →</a>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('active'));
    const closeSettings = () => {
      backdrop.classList.remove('active');
      setTimeout(() => { if (backdrop.parentNode) backdrop.remove(); }, 200);
    };
    const closeBtn = document.getElementById('btn-close-settings-modal');
    if (closeBtn) closeBtn.addEventListener('click', closeSettings);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closeSettings(); });
    const editBtn = document.getElementById('btn-settings-edit-name');
    if (editBtn) {
      editBtn.addEventListener('click', () => {
        closeSettings();
        openEditNameModal();
      });
    }
  }

  const DMAT_UNLOCKED_KEY = 'dmat_unlocked_items_v2';
  const DMAT_ORDERS_KEY = 'dmat_orders_cache_v1';
  const DMAT_SAMPLE_USED_KEY = 'dmat_sample_used_v1';

  function getUsedSamplesSet() {
    const user = getUser();
    const set = new Set();
    if (!user) return set;
    try {
      const raw = localStorage.getItem(DMAT_SAMPLE_USED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (!user.email || !parsed.email || parsed.email.toLowerCase() === user.email.toLowerCase())) {
          (parsed.samples || []).forEach(s => set.add(s));
        }
      }
    } catch (e) { }
    return set;
  }

  function hasUsedSample(mod) {
    const m = (mod || getModuleFromPath() || '').toLowerCase();
    if (!m) return false;
    return getUsedSamplesSet().has(`${m}:sample`);
  }

  async function markSampleUsed(mod) {
    const m = (mod || getModuleFromPath() || '').toLowerCase();
    const user = getUser();
    if (!m || !user || !user.email) return;
    const sampleKey = `${m}:sample`;
    const set = getUsedSamplesSet();
    set.add(sampleKey);
    try {
      localStorage.setItem(DMAT_SAMPLE_USED_KEY, JSON.stringify({
        email: user.email,
        samples: Array.from(set)
      }));
    } catch (e) { }
    refreshDmatLockBadges();
    try {
      await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'use_sample', email: user.email, sampleKey })
      });
    } catch (e) { }
  }

  const DMAT_PRODUCTS = {
    'figures:easy': { title: 'Figure Sequences – Easy', amount: 29 },
    'figures:medium': { title: 'Figure Sequences – Medium', amount: 49 },
    'figures:hard': { title: 'Figure Sequences – Hard', amount: 69 },
    'figures:simulation': { title: 'Figure Sequences – Simulation', amount: 99 },
    'math:easy': { title: 'Mathematical Equations – Easy', amount: 29 },
    'math:medium': { title: 'Mathematical Equations – Medium', amount: 49 },
    'math:hard': { title: 'Mathematical Equations – Hard', amount: 69 },
    'math:simulation': { title: 'Mathematical Equations – Simulation', amount: 99 },
    'latin:easy': { title: 'Latin Squares – Easy', amount: 29 },
    'latin:medium': { title: 'Latin Squares – Medium', amount: 49 },
    'latin:hard': { title: 'Latin Squares – Hard', amount: 69 },
    'latin:simulation': { title: 'Latin Squares – Simulation', amount: 99 },
    'official:exam': { title: 'Full dMAT Exam (60 Q)', amount: 149 }
  };

  function getCachedOrders() {
    try {
      const raw = localStorage.getItem(DMAT_ORDERS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) { return []; }
  }

  function getUnlockedItemsSet() {
    const user = getUser();
    const set = new Set();
    if (!user) return set;
    try {
      const raw = localStorage.getItem(DMAT_UNLOCKED_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && (!user.email || !parsed.email || parsed.email.toLowerCase() === user.email.toLowerCase())) {
          (parsed.items || []).forEach(k => set.add(k));
        }
      }
    } catch (e) { }
    getCachedOrders().forEach(o => {
      if (o && o.status === 'paid' && (!user.email || !o.email || o.email.toLowerCase() === user.email.toLowerCase())) {
        const k = o.itemKey || o.product;
        if (k) set.add(k);
      }
    });
    return set;
  }

  const VIP_FREE_ACCOUNTS = {
    'kkishore@learningsportal.com': { name: 'Kishore K', password: 'Kishore@2005' },
    'akaviyan@learningsportal.com': { name: 'Kaviyan A', password: 'Kaviyan@2005' },
    'sdharun@learningsportal.com': { name: 'Dharun S', password: 'Dharun@2006' },
    'skumaresh@learningsportal.com': { name: 'Kumaresh S', password: 'Kumaresh@2006' },
    'ssankara@learningsportal.com': { name: 'SankaraNarayanan S', password: 'Sankara@2005' }
  };

  function isVipFreeUser(email) {
    return !!(email && Object.prototype.hasOwnProperty.call(VIP_FREE_ACCOUNTS, String(email).trim()));
  }

  function hasItemAccess(itemKey) {
    if (!isLoggedIn() || !itemKey) return false;
    const user = getUser();
    if (user && isVipFreeUser(user.email)) return true;
    return getUnlockedItemsSet().has(itemKey);
  }

  async function syncOrdersFromServer() {
    const user = getUser();
    if (!user || !user.email) return { paid: false, paidItems: [], orders: getCachedOrders() };
    try {
      const res = await fetch(`/api/orders?email=${encodeURIComponent(user.email)}`);
      if (!res.ok) return { paid: false, paidItems: Array.from(getUnlockedItemsSet()), orders: getCachedOrders() };
      const data = await res.json();
      if (data && Array.isArray(data.orders)) {
        try { localStorage.setItem(DMAT_ORDERS_KEY, JSON.stringify(data.orders)); } catch (e) { }
        const items = Array.from(new Set(
          data.orders.filter(o => o && o.status === 'paid').map(o => o.itemKey || o.product).filter(Boolean)
        ));
        try {
          localStorage.setItem(DMAT_UNLOCKED_KEY, JSON.stringify({ email: user.email, items }));
        } catch (e) { }
        refreshDmatLockBadges();
      }
      if (data && Array.isArray(data.usedSamples)) {
        try {
          localStorage.setItem(DMAT_SAMPLE_USED_KEY, JSON.stringify({ email: user.email, samples: data.usedSamples }));
        } catch (e) { }
        refreshDmatLockBadges();
      }
      return { paid: !!(data && data.paid), paidItems: (data && data.paidItems) || [], usedSamples: (data && data.usedSamples) || [], orders: (data && data.orders) || [] };
    } catch (e) {
      return { paid: false, paidItems: Array.from(getUnlockedItemsSet()), orders: getCachedOrders() };
    }
  }

  function saveDmatPayment(paymentRef, orderObj) {
    const user = getUser() || {};
    const itemKey = (orderObj && (orderObj.itemKey || orderObj.product)) || '';
    if (itemKey) {
      const set = getUnlockedItemsSet();
      set.add(itemKey);
      try {
        localStorage.setItem(DMAT_UNLOCKED_KEY, JSON.stringify({
          email: user.email || '',
          items: Array.from(set)
        }));
      } catch (e) { }
    }
    if (orderObj) {
      const cur = getCachedOrders().filter(o => !(o.paymentRef === orderObj.paymentRef && (o.itemKey || o.product) === itemKey));
      try { localStorage.setItem(DMAT_ORDERS_KEY, JSON.stringify([orderObj, ...cur])); } catch (e) { }
    }
    refreshDmatLockBadges();
  }

  async function openOrderHistoryModal() {
    let backdrop = document.getElementById('portal-orders-modal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'portal-orders-modal';
      backdrop.className = 'auth-modal-backdrop';
      backdrop.innerHTML = `
        <div class="auth-modal-card" style="max-width:460px;">
          <button type="button" class="auth-modal-close" id="btn-close-orders-modal" aria-label="Close">✕</button>
          <div class="auth-modal-header" style="margin-bottom:14px;">
            <div class="auth-modal-badge">Order History</div>
            <h2 class="auth-modal-title">Your Purchases</h2>
            <p class="auth-modal-subtitle" id="orders-modal-sub">Synced across all your devices</p>
          </div>
          <div id="orders-modal-body" style="max-height:320px; overflow-y:auto;"></div>
        </div>
      `;
      document.body.appendChild(backdrop);
      const closeBtn = document.getElementById('btn-close-orders-modal');
      if (closeBtn) closeBtn.addEventListener('click', () => backdrop.classList.remove('active'));
      backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.classList.remove('active'); });
    }
    const body = document.getElementById('orders-modal-body');
    if (body) body.innerHTML = `<div style="text-align:center;color:#a1a1aa;padding:18px;font-size:13px;">Loading order history...</div>`;
    backdrop.classList.add('active');

    const { orders } = await syncOrdersFromServer();
    const user = getUser() || {};
    const list = (orders || []).filter(o => !user.email || !o.email || o.email.toLowerCase() === user.email.toLowerCase());
    if (!body) return;
    if (!list.length) {
      body.innerHTML = `<div style="text-align:center;color:#71717a;padding:22px;font-size:13px;">No orders found for ${escapeHtml(user.email || 'this account')}.</div>`;
      return;
    }
    body.innerHTML = list.map(o => `
      <div style="background:#141416;border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:12px 14px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
        <div>
          <div style="font-size:14px;font-weight:800;color:#fff;">${escapeHtml(o.title || 'dMAT Modules')}</div>
          <div style="font-size:11px;color:#a1a1aa;margin-top:3px;">Ref: ${escapeHtml(o.paymentRef || '—')}</div>
          <div style="font-size:11px;color:#71717a;margin-top:2px;">${o.createdAt ? new Date(o.createdAt).toLocaleString() : ''}</div>
        </div>
        <div style="text-align:right;shrink:0;">
          <div style="font-size:15px;font-weight:900;color:#fff;">₹${o.amount || (DMAT_PRODUCTS[o.itemKey] && DMAT_PRODUCTS[o.itemKey].amount) || 29}</div>
          <span style="display:inline-block;margin-top:3px;padding:2px 8px;border-radius:999px;background:rgba(16,185,129,0.15);color:#10b981;font-size:10px;font-weight:800;text-transform:uppercase;">Paid</span>
        </div>
      </div>
    `).join('');
  }

  function loadRazorpayScript() {
    if (window.Razorpay) return Promise.resolve(true);
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(true));
        existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay Checkout SDK.')));
        return;
      }
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.async = true;
      s.onload = () => resolve(true);
      s.onerror = () => reject(new Error('Failed to load Razorpay Checkout SDK.'));
      document.head.appendChild(s);
    });
  }

  function getModuleFromPath() {
    const p = window.location.pathname.toLowerCase();
    if (p.includes('figures')) return 'figures';
    if (p.includes('math')) return 'math';
    if (p.includes('latin')) return 'latin';
    if (p.includes('official_exam')) return 'official';
    return '';
  }

  function getItemKeyForElement(el) {
    if (!el) return '';
    const mod = getModuleFromPath();
    if (!mod) return '';
    if (el.id === 'btn-start-official' || mod === 'official') return 'official:exam';
    if (el.id === 'btn-start-easy' || el.id === 'diff-card-easy') return `${mod}:easy`;
    if (el.id === 'btn-start-med' || el.id === 'diff-card-medium') return `${mod}:medium`;
    if (el.id === 'btn-start-hard' || el.id === 'diff-card-hard') return `${mod}:hard`;
    if (el.id === 'btn-start-sim' || el.id === 'diff-card-sim') return `${mod}:simulation`;
    const setAttr = (el.getAttribute('data-start-set') || el.getAttribute('data-start-fig-set') || '').toLowerCase();
    if (setAttr.startsWith('easy')) return `${mod}:easy`;
    if (setAttr.startsWith('med')) return `${mod}:medium`;
    if (setAttr.startsWith('hard')) return `${mod}:hard`;
    if (setAttr.startsWith('sim')) return `${mod}:simulation`;
    return '';
  }

  function refreshDmatLockBadges() {
    const mod = getModuleFromPath();
    if (!mod) return;
    const selectors = '#btn-start-easy, #btn-start-med, #btn-start-hard, #btn-start-sim, #btn-start-official, button[data-start-set], button[data-start-fig-set]';
    document.querySelectorAll(selectors).forEach(btn => {
      const key = getItemKeyForElement(btn);
      const product = DMAT_PRODUCTS[key];
      if (!product) return;
      let tag = btn.querySelector('.dmat-lock-tag');
      if (hasItemAccess(key)) {
        if (tag) tag.remove();
        return;
      }
      if (!tag) {
        tag = document.createElement('span');
        tag.className = 'dmat-lock-tag';
        tag.style.cssText = 'display:inline-flex;align-items:center;gap:4px;margin-left:8px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.03em;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.22);color:inherit;vertical-align:middle;';
        btn.appendChild(tag);
      }
      tag.innerHTML = `<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span>₹${product.amount}</span>`;
    });
  }

  function openDmatPaymentModal(itemKey, onSuccess) {
    const product = DMAT_PRODUCTS[itemKey] || { title: 'dMAT Module', amount: 29 };
    const user = getUser() || {};

    let backdrop = document.getElementById('portal-dmat-pay-modal');
    if (backdrop) backdrop.remove();

    backdrop = document.createElement('div');
    backdrop.id = 'portal-dmat-pay-modal';
    backdrop.className = 'auth-modal-backdrop';
    backdrop.innerHTML = `
      <div class="auth-modal-card" style="max-width:440px; text-align:center;">
        <button type="button" class="auth-modal-close" id="btn-close-dmat-pay" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>

        <div class="auth-gate-icon" style="margin:0 auto 14px;">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </div>

        <div style="display:inline-block; padding:4px 12px; border-radius:999px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); font-size:11px; font-weight:800; color:#ffffff; letter-spacing:0.06em; margin-bottom:12px;">
          LIFETIME ACCESS · ₹${product.amount}
        </div>

        <h2 class="auth-modal-title" style="margin-bottom:8px;">Unlock ${escapeHtml(product.title)}</h2>
        <p class="auth-modal-subtitle" style="margin-bottom:20px;">
          Pay ₹${product.amount} once via Razorpay for <strong>lifetime access</strong> to <strong>${escapeHtml(product.title)}</strong>${user.email ? ` for <strong>${escapeHtml(user.email)}</strong>` : ''}.
        </p>

        <div id="dmat-pay-error" style="display:none; align-items:center; gap:10px; background:rgba(239,68,68,0.08); border:1px solid rgba(239,68,68,0.28); border-radius:10px; padding:10px 14px; color:#fca5a5; font-size:12.5px; font-weight:600; text-align:left; margin-bottom:14px; line-height:1.4;">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f87171" stroke-width="2.2" style="flex-shrink:0;"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
          <span id="dmat-pay-error-text"></span>
        </div>

        <button type="button" id="btn-pay-razorpay-checkout" class="auth-btn-google" style="width:100%; justify-content:center; background:#ffffff; color:#09090b; font-weight:800;">
          <span>Pay ₹${product.amount} with Razorpay →</span>
        </button>

        <p style="font-size:11px; color:#71717a; margin:14px 0 0;">
          Synced to your account across all devices
        </p>
      </div>
    `;
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('active'));

    const closePayModal = () => {
      backdrop.classList.remove('active');
      setTimeout(() => { if (backdrop.parentNode) backdrop.remove(); }, 200);
    };

    const closeBtn = document.getElementById('btn-close-dmat-pay');
    if (closeBtn) closeBtn.addEventListener('click', closePayModal);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closePayModal(); });

    const btnPay = document.getElementById('btn-pay-razorpay-checkout');
    const errBox = document.getElementById('dmat-pay-error');
    const errText = document.getElementById('dmat-pay-error-text');
    const showPayError = (msg) => {
      if (errBox && errText) {
        errText.textContent = msg;
        errBox.style.display = 'flex';
      }
    };

    if (btnPay) {
      btnPay.addEventListener('click', async () => {
        if (errBox) errBox.style.display = 'none';
        btnPay.disabled = true;
        btnPay.innerHTML = '<span>Opening Razorpay...</span>';

        try {
          if (window.location.protocol === 'file:') {
            throw new Error('Please run "node server.js" and open http://localhost:3000 (not file://) to test Razorpay.');
          }
          await loadRazorpayScript();

          const orderRes = await fetch('/api/create-order', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              itemKey,
              amount: product.amount * 100,
              currency: 'INR',
              receipt: `dmat_${Date.now()}`,
              notes: {
                email: user.email || '',
                name: user.name || '',
                itemKey,
                title: product.title,
                amount: String(product.amount)
              }
            })
          });
          const orderData = await orderRes.json().catch(() => ({}));
          if (!orderRes.ok || !orderData.order_id) {
            throw new Error(orderData.error || 'Could not initialize payment order.');
          }

          const options = {
            key: orderData.key_id,
            amount: orderData.amount,
            currency: orderData.currency || 'INR',
            name: 'Learning Portal',
            description: `${product.title} (Lifetime Access)`,
            order_id: orderData.order_id,
            prefill: {
              name: user.name || '',
              email: user.email || ''
            },
            theme: { color: '#09090b' },
            modal: {
              ondismiss: () => {
                btnPay.disabled = false;
                btnPay.innerHTML = `<span>Pay ₹${product.amount} with Razorpay →</span>`;
                showPayError(`Payment cancelled. Click Pay ₹${product.amount} with Razorpay to try again.`);
              }
            },
            handler: async (response) => {
              btnPay.disabled = true;
              btnPay.innerHTML = '<span>Verifying Payment...</span>';
              try {
                const verifyRes = await fetch('/api/verify-payment', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature,
                    email: user.email || '',
                    name: user.name || '',
                    itemKey,
                    title: product.title,
                    amount: product.amount
                  })
                });
                const verifyData = await verifyRes.json().catch(() => ({}));
                if (!verifyRes.ok || !verifyData.verified) {
                  throw new Error(verifyData.error || 'Payment signature verification failed.');
                }

                let savedOrder = null;
                try {
                  const r = await fetch('/api/orders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      email: user.email || '',
                      name: user.name || '',
                      paymentRef: response.razorpay_payment_id,
                      orderId: response.razorpay_order_id || '',
                      purchaseId: verifyData.purchase_id || '',
                      paymentMethod: verifyData.paymentMethod || '',
                      emailSent: !!verifyData.emailSent,
                      emailSentAt: (verifyData.emailStatus && verifyData.emailStatus.sentAt) || '',
                      itemKey,
                      title: product.title,
                      amount: product.amount
                    })
                  });
                  if (r.ok) {
                    const d = await r.json();
                    if (d && d.order) savedOrder = d.order;
                  }
                } catch (e) { }

                saveDmatPayment(response.razorpay_payment_id, savedOrder || {
                  id: response.razorpay_order_id || `ord_${Date.now()}`,
                  email: user.email || '',
                  name: user.name || '',
                  itemKey,
                  product: itemKey,
                  title: product.title,
                  amount: product.amount,
                  currency: 'INR',
                  paymentRef: response.razorpay_payment_id,
                  status: 'paid',
                  createdAt: new Date().toISOString()
                });

                closePayModal();
                if (typeof onSuccess === 'function') onSuccess();
              } catch (err) {
                btnPay.disabled = false;
                btnPay.innerHTML = `<span>Pay ₹${product.amount} with Razorpay →</span>`;
                showPayError(err.message || 'Verification failed. Contact support.');
              }
            }
          };

          const rzp = new window.Razorpay(options);
          rzp.on('payment.failed', (resp) => {
            btnPay.disabled = false;
            btnPay.innerHTML = `<span>Pay ₹${product.amount} with Razorpay →</span>`;
            const reason = (resp && resp.error && (resp.error.description || resp.error.reason)) || 'Payment failed.';
            showPayError(reason);
          });
          rzp.open();
        } catch (err) {
          btnPay.disabled = false;
          btnPay.innerHTML = `<span>Pay ₹${product.amount} with Razorpay →</span>`;
          showPayError(err.message || 'Unable to start Razorpay Checkout.');
        }
      });
    }
  }

  /* ───── AUTO-PROTECT GATED PAGES & TEST BUTTONS ───── */
  function autoProtectFeatures() {
    const path = window.location.pathname.toLowerCase();

    // 1. Gated Pages: German Learn, Practice, Assessment + dMAT Test Pages
    const isGermanGated = path.includes('learn') || path.includes('practice') || path.includes('assessment');
    const isDmatGated = path.includes('math') || path.includes('figures') || path.includes('latin') || path.includes('official_exam');
    if ((isGermanGated || isDmatGated) && !isLoggedIn()) {
      renderPageGateScreen();
      return;
    }

    // 2. Intercept A1 Action Cards (Learn, Practice, Assessment)
    ['btn-learn', 'btn-practice', 'btn-assessment'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', (e) => {
          if (!isLoggedIn()) {
            e.preventDefault();
            const label = el.querySelector('.card-title') ? el.querySelector('.card-title').textContent : 'this section';
            requireAuth(() => {
              window.location.href = el.href;
            }, `Please sign in to access German ${label}.`);
          }
        });
      }
    });

    // 3. Intercept dMAT Sample (1-time per email) & Paid Level / Official Exam Starts
    const dmatStartSelectors = '#hero-btn-sample, #diff-card-easy, #diff-card-medium, #diff-card-hard, #diff-card-sim, #btn-start-easy, #btn-start-med, #btn-start-hard, #btn-start-sim, #btn-start-official, [data-start-set], [data-start-fig-set]';
    document.addEventListener('click', (e) => {
      const targetEl = e.target && e.target.closest ? e.target.closest(dmatStartSelectors) : null;
      if (!targetEl) return;
      if (!isLoggedIn()) {
        e.preventDefault();
        e.stopImmediatePropagation();
        requireAuth(() => {
          targetEl.click();
        }, 'Please sign in to attend this dMAT test.');
        return;
      }
      if (targetEl.id === 'hero-btn-sample') {
        const mod = getModuleFromPath();
        if (mod && hasUsedSample(mod)) {
          e.preventDefault();
          e.stopImmediatePropagation();
          openSampleCompletedPromoModal(mod);
        }
        return;
      }
      const itemKey = getItemKeyForElement(targetEl);
      if (itemKey && !hasItemAccess(itemKey)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        syncOrdersFromServer().then(() => {
          if (hasItemAccess(itemKey)) {
            targetEl.click();
          } else {
            openDmatPaymentModal(itemKey, () => {
              targetEl.click();
            });
          }
        }).catch(() => {
          openDmatPaymentModal(itemKey, () => {
            targetEl.click();
          });
        });
      }
    }, true);

    if (isDmatGated && isLoggedIn()) {
      refreshDmatLockBadges();
      syncOrdersFromServer().catch(() => { });
    }

    prefillCandidateInputs();
  }

  function renderPageGateScreen() {
    const main = document.querySelector('main') || document.querySelector('.learn-layout') || document.body;
    const isDmat = !!getModuleFromPath();
    const gateDesc = isDmat
      ? 'Please sign in to access dMAT sample tests, practice modules, and official exams.'
      : 'You need to be logged in to learn, practice, and take assessments in the German course.';
    const gateMsg = isDmat
      ? 'Sign in to access dMAT modules & sample tests.'
      : 'Sign in to access German course materials.';
    const backHref = isDmat ? '/dmat' : '/';
    const backLabel = isDmat ? '← Back to dMAT Hub' : '← Back to Home';

    const gateHtml = `
      <div class="auth-gate-wrapper" style="max-width:440px; margin:48px auto;">
        <div class="auth-gate-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </div>
        <h2 class="auth-gate-title">Sign In Required</h2>
        <p class="auth-gate-desc">${gateDesc}</p>
        <div style="max-width:300px; margin:0 auto; display:flex; flex-direction:column; gap:10px;">
          <button type="button" class="auth-btn-google" id="btn-gate-signin" style="width:100%;">
            <svg class="auth-google-icon" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
            </svg>
            <span>Continue with Google</span>
          </button>
          <div class="auth-divider" style="margin:2px 0;"><span>OR</span></div>
          <button type="button" class="auth-btn-email" id="btn-gate-email" style="width:100%;">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            <span>Continue with Email</span>
          </button>
        </div>
        <div style="margin-top:14px; font-size:12px; color:#94a3b8;">
          Already have an account? <button type="button" id="btn-gate-login" style="background:none;border:none;color:#ffffff;font-weight:700;cursor:pointer;padding:0;text-decoration:underline;">Log in</button>
        </div>
        <div style="margin-top:16px;">
          <a href="${backHref}" style="color:#94a3b8; font-size:13px; text-decoration:none;">${backLabel}</a>
        </div>
      </div>
    `;

    const orig = document.querySelector('.tw-layout') || document.querySelector('.learn-layout');
    if (orig) {
      orig.style.display = 'none';
      const container = document.createElement('div');
      container.className = 'container';
      container.innerHTML = gateHtml;
      document.body.appendChild(container);
    } else {
      main.innerHTML = gateHtml;
    }

    const gateBtn = document.getElementById('btn-gate-signin');
    if (gateBtn) {
      gateBtn.addEventListener('click', () => {
        activeCallback = () => window.location.reload();
        openModal({
          message: gateMsg,
          onLoginSuccess: () => window.location.reload()
        });
        triggerRealGoogleSignIn();
      });
    }

    const gateEmailBtn = document.getElementById('btn-gate-email');
    if (gateEmailBtn) {
      gateEmailBtn.addEventListener('click', () => {
        openModal({
          message: gateMsg,
          onLoginSuccess: () => window.location.reload()
        });
        setFormMode('signup');
        showView('form');
      });
    }

    const gateLoginBtn = document.getElementById('btn-gate-login');
    if (gateLoginBtn) {
      gateLoginBtn.addEventListener('click', () => {
        openModal({
          message: gateMsg,
          onLoginSuccess: () => window.location.reload()
        });
        setFormMode('login');
        showView('form');
      });
    }

    setTimeout(() => {
      openModal({
        message: gateMsg,
        onLoginSuccess: () => {
          window.location.reload();
        }
      });
    }, 300);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ───── AUTO-LOAD AI TUTOR WIDGET ───── */
  function loadAiTutorAssets() {
    if (window.location.pathname.toLowerCase().includes('admin')) return;
    if (!document.querySelector('link[href^="ai_tutor.css"]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'ai_tutor.css?v=20261224-clara3';
      document.head.appendChild(link);
    }
    if (!document.querySelector('script[src^="portal_ux.js"]')) {
      const uxScript = document.createElement('script');
      uxScript.src = 'portal_ux.js?v=20261224';
      uxScript.async = false;
      document.body.appendChild(uxScript);
    }
    if (!document.querySelector('script[src^="portal_progress.js"]')) {
      const progressScript = document.createElement('script');
      progressScript.src = 'portal_progress.js?v=20261224';
      progressScript.async = false;
      document.body.appendChild(progressScript);
    }
    if (!document.querySelector('script[src^="submission_scope.js"]')) {
      const scopeScript = document.createElement('script');
      scopeScript.src = 'submission_scope.js';
      scopeScript.async = false;
      document.body.appendChild(scopeScript);
    }
    if (!document.querySelector('script[src^="submission_review.js"]')) {
      const reviewScript = document.createElement('script');
      reviewScript.src = 'submission_review.js';
      reviewScript.async = false;
      document.body.appendChild(reviewScript);
    }
    if (!document.querySelector('script[src^="clara_logic.js"]')) {
      const logicScript = document.createElement('script');
      logicScript.src = 'clara_logic.js';
      logicScript.async = false;
      document.body.appendChild(logicScript);
    }
    if (!document.querySelector('script[src^="ai_tutor.js"]')) {
      const script = document.createElement('script');
      script.src = 'ai_tutor.js?v=20261224-clara2';
      script.async = false;
      document.body.appendChild(script);
    }
  }

  /* ───── BOOTSTRAP ───── */
  function init() {
    createModalHtml();
    updateHeaderUI();
    autoProtectFeatures();
    loadAiTutorAssets();
    if (isLoggedIn()) {
      syncOrdersFromServer().catch(() => { });
      checkDeviceSession().catch(() => { });
      setInterval(() => {
        if (isLoggedIn() && document.visibilityState === 'visible') {
          checkDeviceSession().catch(() => { });
        }
      }, 15000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && isLoggedIn()) {
          checkDeviceSession().catch(() => { });
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  function openSampleCompletedPromoModal(mod) {
    const m = (mod || getModuleFromPath() || 'figures').toLowerCase();
    const modNames = { figures: 'Figure Sequences', math: 'Mathematical Equations', latin: 'Latin Squares' };
    const modLabel = modNames[m] || 'dMAT Module';

    let backdrop = document.getElementById('portal-sample-promo-modal');
    if (backdrop) backdrop.remove();

    const levels = ['easy', 'medium', 'hard', 'simulation'];
    const levelRows = levels.map(lvl => {
      const key = `${m}:${lvl}`;
      const unlocked = hasItemAccess(key);
      const label = lvl.charAt(0).toUpperCase() + lvl.slice(1);
      const amt = (DMAT_PRODUCTS[key] && DMAT_PRODUCTS[key].amount) || 29;
      return `
        <button type="button" class="sample-promo-level-btn" data-promo-key="${key}" ${unlocked ? 'disabled' : ''} style="width:100%;display:flex;align-items:center;justify-content:space-between;padding:11px 14px;border-radius:10px;background:${unlocked ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.06)'};border:1px solid ${unlocked ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.14)'};color:#fff;font-size:13.5px;font-weight:700;cursor:${unlocked ? 'default' : 'pointer'};">
          <span>${label} (20 Q · Lifetime)</span>
          <span style="font-size:12px;font-weight:800;padding:3px 10px;border-radius:999px;background:${unlocked ? 'rgba(255,255,255,0.16)' : '#ffffff'};color:${unlocked ? '#e4e4e7' : '#09090b'};">
            ${unlocked ? 'Unlocked' : `Unlock ₹${amt} →`}
          </span>
        </button>
      `;
    }).join('');

    backdrop = document.createElement('div');
    backdrop.id = 'portal-sample-promo-modal';
    backdrop.className = 'auth-modal-backdrop';
    backdrop.innerHTML = `
      <div class="auth-modal-card" style="max-width:450px; text-align:center;">
        <button type="button" class="auth-modal-close" id="btn-close-sample-promo" aria-label="Close">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
        <div style="display:inline-block; padding:4px 12px; border-radius:999px; background:rgba(255,255,255,0.08); border:1px solid rgba(255,255,255,0.18); font-size:11px; font-weight:800; color:#fff; letter-spacing:0.06em; margin-bottom:12px;">
          1-TIME FREE SAMPLE USED
        </div>
        <h2 class="auth-modal-title" style="margin-bottom:8px;">Unlock Full ${escapeHtml(modLabel)}</h2>
        <p class="auth-modal-subtitle" style="margin-bottom:18px;">
          Your 1-time free sample for this email is completed. Unlock any 20Q track below for <strong>lifetime access</strong>:
        </p>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
          ${levelRows}
        </div>
        <a href="/official_exam" style="display:inline-block;margin-top:4px;font-size:12.5px;color:#a1a1aa;text-decoration:underline;">Or try Full dMAT Exam (60 Q · ₹149 Lifetime) →</a>
      </div>
    `;
    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add('active'));

    const closePromo = () => {
      backdrop.classList.remove('active');
      setTimeout(() => { if (backdrop.parentNode) backdrop.remove(); }, 200);
    };
    const closeBtn = document.getElementById('btn-close-sample-promo');
    if (closeBtn) closeBtn.addEventListener('click', closePromo);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) closePromo(); });

    backdrop.querySelectorAll('.sample-promo-level-btn[data-promo-key]').forEach(btn => {
      if (btn.disabled) return;
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-promo-key');
        closePromo();
        openDmatPaymentModal(key, () => {
          window.location.reload();
        });
      });
    });
  }

  window.AuthManager = {
    getUser,
    isLoggedIn,
    updateUserName,
    openEditNameModal,
    logout,
    openModal,
    closeModal,
    requireAuth,
    hasUsedSample,
    markSampleUsed,
    openSampleCompletedPromoModal,
    setGoogleClientId: (id) => localStorage.setItem(CLIENT_ID_KEY, id)
  };

})();
