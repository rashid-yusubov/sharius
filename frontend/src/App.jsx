import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18n from './i18n.js';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  changePassword,
  deleteAvatar,
  getCurrentUser,
  login,
  register,
  updateProfile,
  uploadAvatar,
} from './api/auth.js';
import {
  createSession,
  createSessionForContact,
  deleteSession,
  deleteSessionFile,
  getSession,
  getSessionFileDownloadUrl,
  updateSessionText,
  uploadSessionFile,
} from './api/sessions.js';
import AuthModal from './components/AuthModal.jsx';
import FilePreviewModal from './components/FilePreviewModal.jsx';
import Header from './components/Header.jsx';
import ToastHost from './components/ToastHost.jsx';
import UserSettingsModal from './components/UserSettingsModal.jsx';
import HomePage from './pages/HomePage.jsx';
import './styles/app.css';

const createAccessCode = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
};

const AUTH_STORAGE_KEY = 'sharius-auth';
const SESSION_STORAGE_KEY = 'sharius-session';

const getErrorMessage = (error) => {
  const defaults = {
    CODE_ALREADY_EXISTS: 'This session code is already in use.',
    FILE_NOT_FOUND: 'The selected file is no longer available.',
    FILE_TOO_LARGE: 'This file is too large for the current session limits.',
    FILE_TYPE_NOT_ALLOWED: 'This file type is not allowed.',
    FORBIDDEN: 'You do not have access to modify this session.',
    INVALID_CREDENTIALS: 'Incorrect login or password.',
    INVALID_CURRENT_PASSWORD: 'The current password you entered is incorrect.',
    SAME_PASSWORD: 'The new password must be different from current password.',
    LOGIN_ALREADY_EXISTS: 'This login is already taken.',
    CONTACT_NOT_FOUND: 'Contact not found.',
    CONTACT_REQUEST_ALREADY_EXISTS: 'This contact request already exists.',
    CANNOT_ADD_SELF: 'You cannot add yourself as a friend.',
    REQUEST_ALREADY_RESOLVED: 'This friend request has already been resolved.',
    REQUEST_NOT_FOUND: 'Friend request not found.',
    SESSION_EXPIRED: 'This session has expired. Create a new one to continue.',
    SESSION_NOT_FOUND: 'Session not found. Check the code and try again.',
    TOKEN_INVALID: 'Your session is no longer valid. Please log in again.',
    UNAUTHORIZED: 'Please log in to continue.',
    USER_NOT_FOUND: 'User not found.',
    AVATAR_TOO_LARGE: 'Avatar image must not exceed 5 MB.',
    INVALID_IMAGE_TYPE: 'Only image files (JPEG, PNG, WEBP, GIF) are allowed for avatars.',
  };

  const key = error?.code || error?.message;
  if (key && defaults[key]) {
    return i18n.t(`errors.${key}`, { defaultValue: defaults[key] });
  }
  return i18n.t('errors.REQUEST_FAILED', { defaultValue: 'Request failed. Please try again.' });
};

const loadStoredAuth = () => {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const loadStoredSession = () => {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

function App() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [code, setCode] = useState(() => loadStoredSession()?.code || '');
  const [message, setMessage] = useState('');
  const [lastSyncedMessage, setLastSyncedMessage] = useState('');
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [sessionExpiresAt, setSessionExpiresAt] = useState(() => loadStoredSession()?.expiresAt || '');
  const [theme, setTheme] = useState(() => localStorage.getItem('sharius-theme') || 'system');
  const [toasts, setToasts] = useState([]);
  const [auth, setAuth] = useState(() => loadStoredAuth());
  const [sessionAccess, setSessionAccess] = useState(() => loadStoredSession());
  const [isSyncing, setIsSyncing] = useState(false);
  const [isDeleteSessionConfirming, setIsDeleteSessionConfirming] = useState(false);
  const [authModalState, setAuthModalState] = useState({ isOpen: false, mode: 'login' });
  const [userModalState, setUserModalState] = useState({ isOpen: false, tab: 'settings' });
  const [previewState, setPreviewState] = useState({ isOpen: false, fileIndex: 0 });
  const [timerTick, setTimerTick] = useState(0);
  const fileInputRef = useRef(null);
  const isThemeInitializedRef = useRef(false);
  const themeTransitionRef = useRef(null);
  const messageRef = useRef(message);
  messageRef.current = message;

  useEffect(() => {
    const lang = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0];
    document.documentElement.lang = lang;
  }, [i18n.language, i18n.resolvedLanguage]);
  const lastSyncedMessageRef = useRef(lastSyncedMessage);
  lastSyncedMessageRef.current = lastSyncedMessage;
  const attachedFilesRef = useRef(attachedFiles);
  attachedFilesRef.current = attachedFiles;
  const isSyncingRef = useRef(isSyncing);
  isSyncingRef.current = isSyncing;
  const sessionAccessRef = useRef(sessionAccess);
  sessionAccessRef.current = sessionAccess;

  const handleOpenAuth = useCallback((mode = 'login') => {
    setAuthModalState({ isOpen: true, mode });
  }, []);

  const handleCloseAuth = useCallback(() => {
    setAuthModalState((current) => ({ ...current, isOpen: false }));
  }, []);

  const handleOpenSettings = useCallback(() => {
    if (!auth?.token) {
      handleOpenAuth('login');
      return;
    }
    setUserModalState({ isOpen: true, tab: 'settings' });
  }, [auth?.token, handleOpenAuth]);

  const handleOpenFriends = useCallback(() => {
    if (!auth?.token) {
      handleOpenAuth('login');
      return;
    }
    setUserModalState({ isOpen: true, tab: 'friends' });
  }, [auth?.token, handleOpenAuth]);

  const handleCloseUserModal = useCallback(() => {
    setUserModalState((current) => ({ ...current, isOpen: false }));
  }, []);

  const handlePreviewFile = useCallback((file, index) => {
    setPreviewState({
      isOpen: true,
      fileIndex: typeof index === 'number' && index >= 0 ? index : 0,
    });
  }, []);

  const handleClosePreview = useCallback(() => {
    setPreviewState((current) => ({ ...current, isOpen: false }));
  }, []);

  const handleSelectPreviewIndex = useCallback((index) => {
    setPreviewState((current) => ({ ...current, fileIndex: index }));
  }, []);

  const notify = useCallback((message, tone = 'default') => {
    const id = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`;
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 2600);
  }, []);

  const dismissToast = useCallback((toastId) => {
    setToasts((current) => current.filter((toast) => toast.id !== toastId));
  }, []);

  useEffect(() => {
    if (location.pathname === '/login') {
      handleOpenAuth('login');
      navigate('/', { replace: true });
    } else if (location.pathname === '/sign-in') {
      handleOpenAuth('register');
      navigate('/', { replace: true });
    } else if (location.pathname === '/friends') {
      if (auth?.token) {
        setUserModalState({ isOpen: true, tab: 'friends' });
      } else {
        handleOpenAuth('login');
      }
      navigate('/', { replace: true });
    } else if (location.pathname === '/profile') {
      if (auth?.token) {
        setUserModalState({ isOpen: true, tab: 'settings' });
      } else {
        handleOpenAuth('login');
      }
      navigate('/', { replace: true });
    }
  }, [location.pathname, navigate, handleOpenAuth, auth?.token]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const queryCode = params.get('code')?.trim().toUpperCase();
    const pathMatch = location.pathname.match(/^\/s\/([A-Za-z0-9_-]+)$/);
    const pathCode = pathMatch ? pathMatch[1].trim().toUpperCase() : null;
    const targetCode = queryCode || pathCode;

    if (targetCode && targetCode.length >= 4) {
      setCode(targetCode);
      setIsSyncing(true);
      getSession(targetCode, { token: auth?.token || null })
        .then((session) => {
          syncSessionState(session);
          notify(t('app.connected_to_session', { code: session.code, defaultValue: `Connected to session ${session.code}` }));
        })
        .catch((error) => {
          clearSessionAccess();
          setMessage('');
          setLastSyncedMessage('');
          setAttachedFiles([]);
          setSessionExpiresAt('');
          if (error?.code === 'SESSION_EXPIRED') {
            notify(getErrorMessage(error), 'warning');
          } else {
            notify(t('app.session_code_applied', { code: targetCode, defaultValue: `Session code ${targetCode} applied` }));
          }
        })
        .finally(() => {
          setIsSyncing(false);
        });

      navigate('/', { replace: true });
    }
  }, [location.pathname, location.search, navigate, notify, t]);

  useEffect(() => {
    const applyTheme = () => {
      let resolvedTheme = theme;
      if (theme === 'system') {
        resolvedTheme =
          window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';
      }

      const root = document.documentElement;
      const previousTheme = root.dataset.theme;
      const prefersReducedMotion =
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const shouldAnimate =
        isThemeInitializedRef.current &&
        previousTheme !== resolvedTheme &&
        typeof document.startViewTransition === 'function' &&
        !prefersReducedMotion;

      const updateDomTheme = () => {
        root.dataset.theme = resolvedTheme;
        root.dataset.themeMode = theme;
      };

      if (shouldAnimate) {
        root.dataset.themeTransition = 'true';
        try {
          const transition = document.startViewTransition(updateDomTheme);
          themeTransitionRef.current = transition;
          transition.finished.finally(() => {
            if (themeTransitionRef.current === transition) {
              delete root.dataset.themeTransition;
              themeTransitionRef.current = null;
            }
          });
        } catch {
          delete root.dataset.themeTransition;
          updateDomTheme();
        }
      } else {
        updateDomTheme();
      }

      isThemeInitializedRef.current = true;
    };

    applyTheme();
    localStorage.setItem('sharius-theme', theme);

    if (theme === 'system' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const handleChange = () => applyTheme();
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
      } else if (mediaQuery.addListener) {
        mediaQuery.addListener(handleChange);
        return () => mediaQuery.removeListener(handleChange);
      }
    }

  }, [theme]);

  useEffect(() => {
    document.documentElement.dataset.page = location.pathname === '/' ? 'home' : 'auth';
  }, [location.pathname]);

  useEffect(() => {
    if (!auth?.token) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
      return;
    }

    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  }, [auth]);

  useEffect(() => {
    if (!sessionAccess?.code) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }

    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionAccess));
  }, [sessionAccess]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setTimerTick((current) => current + 1);
    }, 1000);

    return () => window.clearInterval(timerId);
  }, []);

  useEffect(() => {
    if (!auth?.token) return;

    let isCancelled = false;

    getCurrentUser(auth.token)
      .then((user) => {
        if (!isCancelled) {
          setAuth((current) => (current?.token === auth.token ? { ...current, user } : current));
        }
      })
      .catch(() => {
        if (!isCancelled) {
          setAuth(null);
          notify(t('auth.session_expired', { defaultValue: 'Saved session expired. Please log in again.' }), 'warning');
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [auth?.token, notify, t]);

  useEffect(() => {
    const preventFileOpen = (event) => {
      const hasFiles = Array.from(event.dataTransfer?.types || []).includes('Files');

      if (hasFiles) {
        event.preventDefault();
      }
    };

    window.addEventListener('dragover', preventFileOpen);
    window.addEventListener('drop', preventFileOpen);

    return () => {
      window.removeEventListener('dragover', preventFileOpen);
      window.removeEventListener('drop', preventFileOpen);
    };
  }, []);

  const handleThemeToggle = () => {
    setTheme((current) => {
      const isSystemDark =
        typeof window !== 'undefined' && window.matchMedia
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
          : false;

      if (current === 'system') {
        return isSystemDark ? 'light' : 'dark';
      }

      if (isSystemDark) {
        return current === 'light' ? 'dark' : 'system';
      }

      return current === 'dark' ? 'light' : 'system';
    });
  };

  const clearSessionAccess = () => {
    setSessionAccess(null);
  };

  const syncSessionState = (session) => {
    setCode(session.code);
    const content = session.text?.content || '';
    setMessage(content);
    setLastSyncedMessage(content);
    setAttachedFiles(session.files || []);
    setSessionExpiresAt(session.expires_at || '');
    setIsDeleteSessionConfirming(false);
    setSessionAccess((current) => {
      const creatorToken =
        current?.code === session.code
          ? current?.creatorToken || session.creator_token || null
          : session.creator_token || null;
      const canEdit = session.creator_user_id == null || Boolean(creatorToken);
      return {
        code: session.code,
        creatorToken,
        canEdit,
        expiresAt: session.expires_at || null,
      };
    });
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hasDeepLink = Boolean(
      params.get('code')?.trim() || /^\/s\/[A-Za-z0-9_-]+$/.test(window.location.pathname)
    );
    if (hasDeepLink) return;

    const stored = loadStoredSession();
    if (!stored?.code) return;
    if (stored.expiresAt && new Date(stored.expiresAt).getTime() <= Date.now()) {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      return;
    }

    getSession(stored.code, {
      token: auth?.token || null,
      creatorToken: stored.creatorToken || null,
    })
      .then((session) => {
        syncSessionState(session);
      })
      .catch(() => {
        clearSessionAccess();
      });
  }, []);

  useEffect(() => {
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode || normalizedCode.length < 4) return;

    let isCancelled = false;
    let isPolling = false;

    const pollSession = async () => {
      if (isPolling || isSyncingRef.current || document.hidden) return;

      isPolling = true;
      try {
        const session = await getSession(normalizedCode, getSessionCredentials());
        if (isCancelled) return;

        const remoteContent = session.text?.content || '';
        const remoteFiles = session.files || [];
        const currentMsg = messageRef.current;
        const currentSynced = lastSyncedMessageRef.current;
        const currentFiles = attachedFilesRef.current;

        const remoteTextChanged = remoteContent !== currentSynced;
        const syncedLocalFiles = currentFiles.filter((f) => Boolean(f.id));
        const pendingLocalFiles = currentFiles.filter((f) => !f.id);
        const prevFileIds = syncedLocalFiles.map((f) => f.id).join(',');
        const remoteFileIds = remoteFiles.map((f) => f.id).join(',');
        const remoteFilesChanged = prevFileIds !== remoteFileIds;

        if (remoteTextChanged || remoteFilesChanged) {
          const hasLocalDraft = currentMsg.trim() !== currentSynced.trim();

          if (!hasLocalDraft) {
            setMessage(remoteContent);
            setLastSyncedMessage(remoteContent);
          } else if (remoteTextChanged) {
            setLastSyncedMessage(remoteContent);
            notify(t('app.remote_changes_available', { defaultValue: 'Сессия обновлена на другом устройстве.' }), 'warning');
          }

          if (remoteFilesChanged) {
            setAttachedFiles([...remoteFiles, ...pendingLocalFiles]);
          }

          if (session.expires_at) {
            setSessionExpiresAt(session.expires_at);
          }

          setSessionAccess((current) => {
            const creatorToken =
              current?.code === session.code
                ? current?.creatorToken || session.creator_token || null
                : session.creator_token || null;
            return {
              code: session.code,
              creatorToken,
              canEdit: session.creator_user_id == null || Boolean(creatorToken),
              expiresAt: session.expires_at || null,
            };
          });
        }
      } catch (error) {
        if (isCancelled) return;
        if ((error?.code === 'SESSION_NOT_FOUND' || error?.code === 'SESSION_EXPIRED') && sessionAccessRef.current?.code === normalizedCode) {
          setSessionExpiresAt(new Date(0).toISOString());
        }
      } finally {
        isPolling = false;
      }
    };

    const intervalId = window.setInterval(pollSession, 2000);

    const handleFocusOrVisible = () => {
      if (!document.hidden) {
        pollSession();
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      isCancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [code, notify, t]);

  const getSessionCredentials = (overrides = {}) => ({
    token: auth?.token || null,
    creatorToken: overrides.creatorToken ?? sessionAccess?.creatorToken ?? null,
  });

  const ensureEditableSession = async ({ nextCode, initialContent = '' } = {}) => {
    const normalizedCode = (nextCode ?? code).trim().toUpperCase();
    const isStoredExpired =
      sessionAccess?.expiresAt && new Date(sessionAccess.expiresAt).getTime() <= Date.now();
    const hasMatchingStoredSession =
      !isStoredExpired && sessionAccess?.code && sessionAccess.code === normalizedCode;
    const isEditableStored = Boolean(sessionAccess?.creatorToken || sessionAccess?.canEdit);
    const currentCode = normalizedCode || sessionAccess?.code || '';

    if (hasMatchingStoredSession && isEditableStored) {
      return { code: sessionAccess.code, creatorToken: sessionAccess.creatorToken || null };
    }

    if (!normalizedCode && !isStoredExpired && sessionAccess?.code && isEditableStored) {
      if (sessionAccess.code !== code) {
        setCode(sessionAccess.code);
      }
      return { code: sessionAccess.code, creatorToken: sessionAccess.creatorToken || null };
    }

    const session = await createSession({
      custom_code: currentCode || undefined,
      content: initialContent,
      token: auth?.token || undefined,
    });

    syncSessionState(session);
    notify(t('app.session_created', { code: session.code, defaultValue: `Session ${session.code} created` }));

    return {
      code: session.code,
      creatorToken: session.creator_token || null,
    };
  };

  const persistAuth = (authPayload) => {
    setAuth({ token: authPayload.token, user: authPayload.user });
  };

  const handleLogout = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setAuth(null);
    setUserModalState({ isOpen: false, tab: 'settings' });
    notify(t('app.logged_out', { defaultValue: 'Logged out' }));
  };

  const handleAuthOrThrowMapped = (error) => {
    if (error?.code === 'TOKEN_INVALID' || error?.code === 'UNAUTHORIZED') {
      setAuth(null);
    }
    const mapped = new Error(getErrorMessage(error));
    mapped.code = error?.code;
    throw mapped;
  };

  const handleProfileUpdate = async ({ display_name }) => {
    if (!auth?.token) {
      notify(t('auth.login_required', { defaultValue: 'Please log in to continue.' }), 'warning');
      handleOpenAuth('login');
      return;
    }

    try {
      const user = await updateProfile({ display_name, token: auth.token });
      setAuth((current) => (current ? { ...current, user } : current));
    } catch (error) {
      handleAuthOrThrowMapped(error);
    }
  };

  const handleChangePassword = async ({ current_password, new_password }) => {
    if (!auth?.token) {
      notify(t('auth.login_required', { defaultValue: 'Please log in to continue.' }), 'warning');
      handleOpenAuth('login');
      return;
    }

    try {
      const authPayload = await changePassword({
        current_password,
        new_password,
        token: auth.token,
      });
      persistAuth(authPayload);
    } catch (error) {
      handleAuthOrThrowMapped(error);
    }
  };

  const handleAvatarUpload = async (file) => {
    if (!auth?.token) {
      notify(t('auth.login_required', { defaultValue: 'Please log in to continue.' }), 'warning');
      handleOpenAuth('login');
      return null;
    }

    try {
      const updatedUser = await uploadAvatar({ file, token: auth.token });
      setAuth((current) => (current ? { ...current, user: updatedUser } : current));
      return updatedUser;
    } catch (error) {
      handleAuthOrThrowMapped(error);
    }
  };

  const handleAvatarDelete = async () => {
    if (!auth?.token) return null;

    try {
      const updatedUser = await deleteAvatar({ token: auth.token });
      setAuth((current) => (current ? { ...current, user: updatedUser } : current));
      return updatedUser;
    } catch (error) {
      handleAuthOrThrowMapped(error);
    }
  };

  const handleLogin = async (credentials) => {
    try {
      const authPayload = await login(credentials);
      persistAuth(authPayload);
      notify(t('app.logged_in_as', { name: authPayload.user.display_name, defaultValue: `Logged in as ${authPayload.user.display_name}` }));
    } catch (error) {
      throw new Error(getErrorMessage(error));
    }
  };

  const handleRegister = async (credentials) => {
    try {
      const authPayload = await register(credentials);
      persistAuth(authPayload);
      notify(t('app.account_created_for', { name: authPayload.user.display_name, defaultValue: `Account created for ${authPayload.user.display_name}` }));
    } catch (error) {
      throw new Error(getErrorMessage(error));
    }
  };

  const handleApiError = useCallback((error) => {
    if (error?.code === 'TOKEN_INVALID' || error?.code === 'UNAUTHORIZED') {
      setAuth(null);
    }
    notify(getErrorMessage(error), 'warning');
  }, [notify]);

  const handleShareContact = async (contact) => {
    if (!auth?.token) {
      notify(t('auth.login_required', { defaultValue: 'Please log in to continue.' }), 'warning');
      handleOpenAuth('login');
      return;
    }

    setIsSyncing(true);

    try {
      const session = await createSessionForContact(contact.id, {
        content: message,
        token: auth.token,
      });
      syncSessionState(session);
      notify(t('app.session_created_for', { code: session.code, name: contact.display_name, defaultValue: `Session ${session.code} created for ${contact.display_name}` }));
      navigate('/');
    } catch (error) {
      notify(getErrorMessage(error), 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleGenerateCode = () => {
    setCode(createAccessCode());
    setLastSyncedMessage('');
    setAttachedFiles([]);
    clearSessionAccess();
    setSessionExpiresAt('');
    setIsDeleteSessionConfirming(false);
    notify(t('app.code_generated', { defaultValue: 'Quick access code generated' }));
  };

  const handleQrOpen = () => {
    if (!code.trim()) {
      setCode(createAccessCode());
      setLastSyncedMessage('');
      notify(t('app.code_generated_for_qr', { defaultValue: 'Code generated for QR' }));
    }
    setIsQrOpen(true);
    notify(t('app.qr_opened', { defaultValue: 'QR code opened' }));
  };

  const handleQrClose = () => {
    setIsQrOpen(false);
    notify(t('app.qr_closed', { defaultValue: 'QR code closed' }));
  };

  const handleClear = () => {
    if (code.trim() && sessionAccess?.creatorToken && !isDeleteSessionConfirming) {
      setIsDeleteSessionConfirming(true);
      notify(t('app.press_delete', { defaultValue: 'Press delete again to remove this session from the server.' }), 'warning');
      return;
    }

    if (code.trim() && sessionAccess?.creatorToken && isDeleteSessionConfirming) {
      handleDeleteCurrentSession();
      return;
    }

    setCode('');
    setMessage('');
    setLastSyncedMessage('');
    setAttachedFiles([]);
    setSessionExpiresAt('');
    clearSessionAccess();
    setIsDeleteSessionConfirming(false);
    notify(t('app.cleared', { defaultValue: 'Text and files cleared' }));
  };

  const handleDeleteCurrentSession = async () => {
    const normalizedCode = code.trim().toUpperCase();

    if (!normalizedCode) {
      setMessage('');
      setLastSyncedMessage('');
      setAttachedFiles([]);
      setSessionExpiresAt('');
      clearSessionAccess();
      setIsDeleteSessionConfirming(false);
      notify(t('app.cleared', { defaultValue: 'Text and files cleared' }));
      return;
    }

    setIsSyncing(true);

    try {
      await deleteSession(normalizedCode, getSessionCredentials());
      setCode('');
      setMessage('');
      setLastSyncedMessage('');
      setAttachedFiles([]);
      setSessionExpiresAt('');
      clearSessionAccess();
      setIsDeleteSessionConfirming(false);
      notify(t('app.session_deleted', { code: normalizedCode, defaultValue: `Session ${normalizedCode} deleted` }));
    } catch (error) {
      if (error?.code === 'SESSION_NOT_FOUND' || error?.code === 'SESSION_EXPIRED') {
        setCode('');
        setMessage('');
        setLastSyncedMessage('');
        setAttachedFiles([]);
        setSessionExpiresAt('');
        clearSessionAccess();
        setIsDeleteSessionConfirming(false);
      }
      notify(getErrorMessage(error), 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handlePaste = async () => {
    if (navigator.clipboard?.read) {
      try {
        const items = await navigator.clipboard.read();
        const files = [];
        for (const item of items) {
          for (const type of item.types) {
            if (type.startsWith('image/')) {
              const blob = await item.getType(type);
              const ext = type.split('/')[1] || 'png';
              files.push(new File([blob], `screenshot-${Date.now()}.${ext}`, { type }));
            }
          }
        }
        if (files.length > 0) {
          await handleFilesUpload(files);
          return;
        }
      } catch {
        // Fall back to readText
      }
    }

    if (!navigator.clipboard?.readText) {
      notify(t('app.clipboard_unavailable', { defaultValue: 'Clipboard is not available' }), 'warning');
      return;
    }
    try {
      const clipboardText = await navigator.clipboard.readText();
      if (clipboardText) {
        setMessage((current) => (current ? `${current}\n${clipboardText}` : clipboardText));
        notify(t('app.text_pasted', { defaultValue: 'Text pasted from clipboard' }));
      } else {
        notify(t('app.clipboard_empty', { defaultValue: 'Clipboard is empty' }), 'warning');
      }
    } catch {
      notify(t('app.clipboard_read_failed', { defaultValue: 'Could not read from clipboard' }), 'warning');
    }
  };

  const handleCopy = async () => {
    if (!navigator.clipboard?.writeText) {
      notify(t('app.clipboard_unavailable', { defaultValue: 'Clipboard is not available' }), 'warning');
      return;
    }
    await navigator.clipboard.writeText(message);
    notify(message ? t('app.text_copied', { defaultValue: 'Text copied to clipboard' }) : t('app.nothing_to_copy', { defaultValue: 'Nothing to copy' }), message ? 'default' : 'warning');
  };

  const handleFileClick = () => {
    fileInputRef.current?.click();
  };

  const handleFilesUpload = (files) => {
    if (!files.length) return;

    setAttachedFiles((current) => {
      const existingKeys = new Set(
        current
          .filter((item) => !item.id)
          .map((item) => `${item.name}-${item.size}-${item.lastModified}`)
      );
      const uniqueNew = files.filter(
        (file) => !existingKeys.has(`${file.name}-${file.size}-${file.lastModified}`)
      );
      return uniqueNew.length ? [...current, ...uniqueNew] : current;
    });

    notify(t('app.files_added', { count: files.length, defaultValue: `Добавлено файлов: ${files.length}` }));
  };

  const handleFileChange = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    await handleFilesUpload(files);
  };

  const handleRemoveFile = async (fileIndex) => {
    const file = attachedFiles[fileIndex];
    if (!file?.id || !code.trim()) {
      setAttachedFiles((current) => current.filter((_, index) => index !== fileIndex));
      notify(t('app.file_removed', { defaultValue: 'File removed' }));
      return;
    }

    setIsSyncing(true);

    try {
      await deleteSessionFile(code.trim(), file.id, getSessionCredentials());
      setAttachedFiles((current) => current.filter((_, index) => index !== fileIndex));
      notify(t('app.file_removed', { defaultValue: 'File removed' }));
    } catch (error) {
      if (error?.code === 'SESSION_NOT_FOUND' || error?.code === 'SESSION_EXPIRED') {
        clearSessionAccess();
      }
      notify(getErrorMessage(error), 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDownloadFile = (file) => {
    if (!file?.id || !code.trim()) {
      notify(t('app.file_not_ready', { defaultValue: 'File is not ready for download yet' }), 'warning');
      return;
    }

    const downloadUrl = getSessionFileDownloadUrl(code.trim(), file.id);
    window.open(downloadUrl, '_blank', 'noopener,noreferrer');
  };

  const handleUpdate = async () => {
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) {
      notify(t('app.enter_code_first', { defaultValue: 'Enter a session code first' }), 'warning');
      return;
    }

    setIsSyncing(true);

    try {
      const session = await getSession(normalizedCode, getSessionCredentials());
      syncSessionState(session);
      notify(t('app.session_synced', { code: session.code, defaultValue: `Session ${session.code} synced` }));
    } catch (error) {
      if (error?.code === 'TOKEN_INVALID' || error?.code === 'UNAUTHORIZED') {
        setAuth(null);
      }
      if (error?.code === 'SESSION_NOT_FOUND' || error?.code === 'SESSION_EXPIRED') {
        clearSessionAccess();
      }
      notify(getErrorMessage(error), 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSend = async () => {
    setIsSyncing(true);
    let latestSession = null;
    const pendingFiles = attachedFiles.filter((file) => !file.id && file instanceof Blob);
    const uploadedFiles = new Set();

    try {
      const editableSession = await ensureEditableSession({ initialContent: message });
      const credentials = getSessionCredentials(editableSession);
      latestSession = await updateSessionText(editableSession.code, {
        content: message,
        ...credentials,
      });

      for (const file of pendingFiles) {
        latestSession = await uploadSessionFile(editableSession.code, file, credentials);
        uploadedFiles.add(file);
      }

      syncSessionState(latestSession);
      notify(
        pendingFiles.length
          ? t('app.session_synced', { code: latestSession.code, defaultValue: `Session ${latestSession.code} synced` })
          : t('app.text_synced', { code: latestSession.code, defaultValue: `Text synced to ${latestSession.code}` })
      );
    } catch (error) {
      if (latestSession) {
        syncSessionState(latestSession);
        const remaining = pendingFiles.filter((file) => !uploadedFiles.has(file));
        if (remaining.length) {
          setAttachedFiles((current) => [...current, ...remaining]);
        }
      }
      if (error?.code === 'TOKEN_INVALID' || error?.code === 'UNAUTHORIZED') {
        setAuth(null);
      }
      if (error?.code === 'SESSION_NOT_FOUND' || error?.code === 'SESSION_EXPIRED') {
        clearSessionAccess();
      }
      notify(getErrorMessage(error), 'warning');
    } finally {
      setIsSyncing(false);
    }
  };

  const isSessionExpired = sessionExpiresAt ? new Date(sessionExpiresAt).getTime() <= Date.now() : false;

  const syncStatus = (() => {
    if (isSessionExpired) return 'expired';
    if (isSyncing) return 'syncing';
    const hasUnsyncedText = message.trim() !== lastSyncedMessage.trim();
    const hasPendingFiles = attachedFiles.some((file) => !file.id);
    if (hasPendingFiles) {
      return 'draft';
    }
    if (hasUnsyncedText) {
      if (message.trim()) return 'draft';
      if (lastSyncedMessage.trim()) return 'draft';
    }
    if (lastSyncedMessage.trim() || attachedFiles.length > 0) {
      return 'synced';
    }
    return 'empty';
  })();

  const sessionStatusText = isSyncing
    ? t('app.sync_in_progress')
    : isDeleteSessionConfirming
      ? t('app.press_delete')
    : sessionAccess?.creatorToken
      ? ''
      : code.trim()
        ? t('app.session_set')
        : t('app.start_typing');

  const homePageElement = (
    <HomePage
      attachedFiles={attachedFiles}
      code={code}
      expiresAt={sessionExpiresAt}
      fileInputRef={fileInputRef}
      isSyncing={isSyncing}
      message={message}
      onDownloadFile={handleDownloadFile}
      onClear={handleClear}
      onCodeChange={setCode}
      onCopy={handleCopy}
      onFileChange={handleFileChange}
      onFileClick={handleFileClick}
      onFilesDrop={handleFilesUpload}
      onGenerateCode={handleGenerateCode}
      onMessageChange={setMessage}
      onPaste={handlePaste}
      onPreviewFile={handlePreviewFile}
      onQrClose={handleQrClose}
      onQrOpen={handleQrOpen}
      onRemoveFile={handleRemoveFile}
      onSend={handleSend}
      onUpdate={handleUpdate}
      isQrOpen={isQrOpen}
      sessionStatusText={sessionStatusText}
      syncStatus={syncStatus}
      timerTick={timerTick}
    />
  );

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        {t('a11y.skip_to_content', { defaultValue: 'Skip to main content' })}
      </a>
      <div className="app-layout">
        <Header
          authUser={auth?.user || null}
          onLogout={handleLogout}
          onOpenAuth={handleOpenAuth}
          onOpenFriends={handleOpenFriends}
          onOpenSettings={handleOpenSettings}
          onThemeToggle={handleThemeToggle}
          theme={theme}
        />
        <main className="app-main" id="main-content" tabIndex={-1}>
          <Routes>
            <Route element={homePageElement} path="/" />
            <Route element={homePageElement} path="/s/:sessionCode" />
            <Route element={<Navigate replace to="/" />} path="/login" />
            <Route element={<Navigate replace to="/" />} path="/sign-in" />
            <Route element={<Navigate replace to="/" />} path="/friends" />
            <Route element={<Navigate replace to="/" />} path="/profile" />
          </Routes>
        </main>
      </div>
      <AuthModal
        initialMode={authModalState.mode}
        isOpen={authModalState.isOpen}
        onClose={handleCloseAuth}
        onLogin={handleLogin}
        onRegister={handleRegister}
      />
      <UserSettingsModal
        authUser={auth?.user || null}
        initialTab={userModalState.tab}
        isOpen={userModalState.isOpen}
        onAvatarDelete={handleAvatarDelete}
        onAvatarUpload={handleAvatarUpload}
        onChangePassword={handleChangePassword}
        onClose={handleCloseUserModal}
        onError={handleApiError}
        onLogout={handleLogout}
        onNotify={notify}
        onProfileUpdate={handleProfileUpdate}
        onShareContact={handleShareContact}
        onThemeChange={setTheme}
        theme={theme}
        token={auth?.token || ''}
      />
      <FilePreviewModal
        currentIndex={previewState.fileIndex}
        files={attachedFiles}
        isOpen={previewState.isOpen}
        onClose={handleClosePreview}
        onDownload={handleDownloadFile}
        onSelectIndex={handleSelectPreviewIndex}
        sessionCode={code.trim()}
      />
      <ToastHost onDismiss={dismissToast} toasts={toasts} />
    </div>
  );
}

export default App;
