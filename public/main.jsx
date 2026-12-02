import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Theme } from '@astryxdesign/core/theme';
import { Avatar } from '@astryxdesign/core/Avatar';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { HStack } from '@astryxdesign/core/HStack';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Icon as AstryxIcon } from '@astryxdesign/core/Icon';
import { InputGroup } from '@astryxdesign/core/InputGroup';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { VStack } from '@astryxdesign/core/VStack';
import {
  getPasswordPolicyError,
  meetsPasswordPolicy,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
} from '../lib/password-policy.js';
import { themes, defaultThemeSlug } from '../src/astryx-themes.js';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import ChatSocket from './socket.js';

const iconShapes = {
  messages: (
    <>
      <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H6l-3 2v-6a7.5 7.5 0 1 1 17-3.5Z" />
      <path d="M8 11h8M8 14h5" />
    </>
  ),
  people: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20ZM16 5.5a3 3 0 0 1 0 5.8M18 14a5 5 0 0 1 2.5 4.5V20" />
    </>
  ),
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  video: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="m15 10 6-3v10l-6-3" />
    </>
  ),
  phone: <path d="M6.5 3.5 9 8l-2.2 2.2a15 15 0 0 0 7 7L16 15l4.5 2.5-.7 3.2a2 2 0 0 1-2.2 1.5C9.7 21.3 2.7 14.3 1.8 6.4A2 2 0 0 1 3.3 4.2l3.2-.7Z" />,
  endCall: <path d="M3 15.3c5.3-4.4 12.7-4.4 18 0l-2.5 3.2-3.2-1.2.3-2a14 14 0 0 0-7.2 0l.3 2-3.2 1.2L3 15.3Z" />,
  mic: (
    <>
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8" />
    </>
  ),
  camera: (
    <>
      <rect x="3" y="6" width="12" height="12" rx="2" />
      <path d="m15 10 6-3v10l-6-3M4 4l16 16" />
    </>
  ),
  cameraSwitch: (
    <>
      <path d="M8 5h4a5 5 0 0 1 5 5" />
      <path d="m14 8 3 3 3-3" />
      <path d="M16 19h-4a5 5 0 0 1-5-5" />
      <path d="m10 16-3-3-3 3" />
      <rect x="9" y="9" width="6" height="6" rx="1" />
      <path d="m15 10 4-2v8l-4-2" />
    </>
  ),
  send: <path d="m21 3-7.2 18-3.7-7.1L3 10.2 21 3Zm0 0-10.9 10.9" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
    </>
  ),
  edit: (
    <>
      <path d="m4 16.5-.8 4.3 4.3-.8L19.8 7.7a2.1 2.1 0 0 0-3-3L4 16.5Z" />
      <path d="m14.8 6.7 3 3" />
    </>
  ),
  download: (
    <>
      <path d="M12 3v12m-5-5 5 5 5-5" />
      <path d="M5 17v4h14v-4" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
    </>
  ),
  check: <path d="m5 12 4.5 4.5L19 7" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  arrowLeft: <path d="M19 12H5m6 6-6-6 6-6" />,
  refresh: (
    <>
      <path d="M20 7v5h-5" />
      <path d="M19 12a7 7 0 0 0-12-4.9L5 9" />
      <path d="M4 17v-5h5" />
      <path d="M5 12a7 7 0 0 0 12 4.9L19 15" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  logout: (
    <>
      <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" />
      <path d="M14 8l4 4-4 4m4-4H8" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
    </>
  ),
  moon: <path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z" />,
  shield: (
    <>
      <path d="M12 3 19 6v5c0 4.5-2.9 7.6-7 10-4.1-2.4-7-5.5-7-10V6l7-3Z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  link: (
    <>
      <path d="M10 13.5a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.7 1.7" />
      <path d="M14 10.5a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.7-1.7" />
    </>
  ),
  lock: (
    <>
      <rect x="4" y="10" width="16" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  connection: (
    <>
      <path d="M14.2 5.5h2.1a7.1 7.1 0 0 1 0 14.2h-1.8" />
      <path d="M17.8 26.5h-2.1a7.1 7.1 0 0 1 0-14.2h1.8" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="m3 3 18 18" />
      <path d="M10.6 10.6a2 2 0 0 0 2.8 2.8" />
      <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a13.3 13.3 0 0 1-3.1 3.9M6.6 6.6C3.7 8.5 2 12 2 12s3.6 7 10 7a10.7 10.7 0 0 0 3-.4" />
    </>
  ),
  emoji: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 14.5c.8 1.1 2 1.7 3.5 1.7s2.7-.6 3.5-1.7M9 10h.01M15 10h.01" />
    </>
  ),
};

const iconComponents = Object.fromEntries(
  Object.entries(iconShapes).map(([name, paths]) => [
    name,
    function IconGlyph(props) {
      return (
        <svg
          viewBox={name === 'connection' ? '0 0 32 32' : '0 0 24 24'}
          fill="none"
          stroke="currentColor"
          strokeWidth={name === 'connection' ? '2.6' : '1.75'}
          strokeLinecap="round"
          strokeLinejoin="round"
          {...props}
        >
          {paths}
        </svg>
      );
    },
  ])
);

function Icon({ name, className = '', size = 'md' }) {
  const icon = iconComponents[name];
  if (!icon) throw new Error(`Unknown icon: ${name}`);
  return <AstryxIcon icon={icon} size={size} className={`dm-icon ${className}`} />;
}

function ConnectionMark({ className = '' }) {
  return <Icon name="connection" className={`dm-connection-mark ${className}`} />;
}

function AuthPasswordField({
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  htmlName,
  enterKeyHint,
  description,
  status,
  isVisible,
  onToggleVisibility,
  isDisabled,
  minLength,
  maxLength,
}) {
  const toggleLabel = isVisible ? 'Hide password' : 'Show password';
  return (
    <InputGroup
      className="dm-auth-password-group"
      label={label}
      description={description}
      status={status}
      isDisabled={isDisabled}
      isRequired
    >
      <TextInput
        label={label}
        isLabelHidden
        type={isVisible ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        minLength={minLength}
        maxLength={maxLength}
        autoComplete={autoComplete}
        isDisabled={isDisabled}
        isRequired
        status={status}
        htmlName={htmlName}
        enterKeyHint={enterKeyHint}
      />
      <IconButton
        label={toggleLabel}
        tooltip={toggleLabel}
        icon={<Icon name={isVisible ? 'eyeOff' : 'eye'} />}
        variant="ghost"
        type="button"
        aria-pressed={isVisible}
        onClick={onToggleVisibility}
      />
    </InputGroup>
  );
}

async function requestApi(route, options = {}) {
  const headers = { Accept: 'application/json' };
  const hasBody = Object.prototype.hasOwnProperty.call(options, 'body');
  if (hasBody) headers['Content-Type'] = 'application/json';
  const response = await fetch(route, {
    method: options.method || 'GET',
    headers,
    credentials: 'same-origin',
    body: hasBody ? JSON.stringify(options.body) : undefined,
  });
  const payload = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    throw new Error((payload && payload.error) || `Request failed (${response.status}).`);
  }
  return payload;
}

function formatTime(timestamp) {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(timestamp));
}

function formatCallDuration(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
  const seconds = (totalSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function formatUptime(seconds) {
  const totalMinutes = Math.floor(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours
    ? `${hours}h ${minutes}m`
    : `${minutes}m ${seconds % 60}s`;
}

function readChatPreference(key, allowedValues, fallback) {
  try {
    const savedValue = window.localStorage.getItem(key);
    if (allowedValues.includes(savedValue)) return savedValue;
  } catch {
    return fallback;
  }
  return fallback;
}

const ADMIN_PAGE_SIZE = 5;
const ADMIN_PHONE_PAGE_SIZE = 2;

function paginateAdminItems(items, requestedPage, pageSize = ADMIN_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const startIndex = (page - 1) * pageSize;
  return {
    items: items.slice(startIndex, startIndex + pageSize),
    page,
    totalPages,
    total: items.length,
    start: items.length ? startIndex + 1 : 0,
    end: Math.min(startIndex + pageSize, items.length),
  };
}

function adminMessagesUrl(page, search, pageSize = ADMIN_PAGE_SIZE) {
  const query = new URLSearchParams({
    page: String(page),
    search: search.trim(),
    limit: String(pageSize),
  });
  return `/api/admin/messages?${query}`;
}

function readInitialTheme() {
  try {
    const savedTheme = window.localStorage.getItem('astryx-chat-theme');
    if (savedTheme === 'dark' || savedTheme === 'light') {
      return savedTheme === 'dark';
    }
  } catch {
    // Fall back to the operating system preference.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
}

function AppRoot() {
  const [darkMode, setDarkMode] = useState(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = darkMode ? 'dark' : 'light';
  }, [darkMode]);

  useEffect(() => {
    const mediaQuery = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mediaQuery?.addEventListener) return undefined;

    const followSystemPreference = (event) => {
      try {
        if (window.localStorage.getItem('astryx-chat-theme')) return;
      } catch {
        // Storage being unavailable does not block system preference changes.
      }
      setDarkMode(event.matches);
    };

    const followStorage = (event) => {
      if (event.key !== 'astryx-chat-theme') return;
      if (event.newValue === 'dark') setDarkMode(true);
      else if (event.newValue === 'light') setDarkMode(false);
      else setDarkMode(mediaQuery.matches);
    };

    mediaQuery.addEventListener('change', followSystemPreference);
    window.addEventListener('storage', followStorage);
    return () => {
      mediaQuery.removeEventListener('change', followSystemPreference);
      window.removeEventListener('storage', followStorage);
    };
  }, []);

  function toggleTheme() {
    setDarkMode((current) => {
      const next = !current;
      try {
        window.localStorage.setItem('astryx-chat-theme', next ? 'dark' : 'light');
      } catch {
        // The selected mode remains active for this page when storage is unavailable.
      }
      return next;
    });
  }

  return (
    <Theme theme={themes[defaultThemeSlug]} mode={darkMode ? 'dark' : 'light'}>
      <App darkMode={darkMode} onToggleTheme={toggleTheme} />
    </Theme>
  );
}

function App({ darkMode, onToggleTheme }) {
  const inviteToken = useRef(
    new URLSearchParams(window.location.search).get('invite') || ''
  ).current;
  const authFragment = new URLSearchParams(window.location.hash.slice(1));
  const resetToken = useRef(authFragment.get('reset') || '').current;
  const googleAuthFailed = useRef(authFragment.get('auth') === 'google-error').current;
  const [authUser, setAuthUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState(resetToken ? 'reset' : 'login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authConfirmPassword, setAuthConfirmPassword] = useState('');
  const [showAuthPassword, setShowAuthPassword] = useState(false);
  const [showAuthConfirmPassword, setShowAuthConfirmPassword] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [authEmailTouched, setAuthEmailTouched] = useState(false);
  const [authPasswordTouched, setAuthPasswordTouched] = useState(false);
  const [authConfirmPasswordTouched, setAuthConfirmPasswordTouched] = useState(false);
  const [displayNameTouched, setDisplayNameTouched] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authNotice, setAuthNotice] = useState(
    googleAuthFailed ? 'Google sign-in could not be completed. Please try again.' : ''
  );
  const [authNoticeKind, setAuthNoticeKind] = useState('error');
  const [googleSignInEnabled, setGoogleSignInEnabled] = useState(false);
  const [chatSocket, setChatSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [transport, setTransport] = useState('connecting');
  const [serverHealth, setServerHealth] = useState(null);
  const [healthReachable, setHealthReachable] = useState(false);
  const [healthLatency, setHealthLatency] = useState(null);
  const [rtcConfig, setRtcConfig] = useState(null);
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [selectedPeer, setSelectedPeer] = useState(null);
  const [messagesByPeer, setMessagesByPeer] = useState({});
  const [unreadByPeer, setUnreadByPeer] = useState({});
  const [draft, setDraft] = useState('');
  const [messageFontSize, setMessageFontSize] = useState(() => (
    readChatPreference('realtime-chat-font-size', ['small', 'medium', 'large'], 'medium')
  ));
  const [messageFontFamily, setMessageFontFamily] = useState(() => (
    readChatPreference('realtime-chat-font-family', ['figtree', 'serif', 'monospace'], 'figtree')
  ));
  const [editingMessageId, setEditingMessageId] = useState(null);
  const [editDraft, setEditDraft] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [search, setSearch] = useState('');
  const [notice, setNotice] = useState('');
  const [adminView, setAdminView] = useState(false);
  const [adminOverview, setAdminOverview] = useState(null);
  const [adminMessages, setAdminMessages] = useState(null);
  const [adminExportConversation, setAdminExportConversation] = useState(null);
  const [adminExportMessageId, setAdminExportMessageId] = useState(null);
  const [adminSection, setAdminSection] = useState('overview');
  const [adminUsersSearch, setAdminUsersSearch] = useState('');
  const [adminUsersPage, setAdminUsersPage] = useState(1);
  const [adminAuditSearch, setAdminAuditSearch] = useState('');
  const [adminAuditPage, setAdminAuditPage] = useState(1);
  const [adminMessagePage, setAdminMessagePage] = useState(1);
  const [adminMessagesSearch, setAdminMessagesSearch] = useState('');
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminMessagesLoading, setAdminMessagesLoading] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminAction, setAdminAction] = useState(null);
  const [adminUpdatingUserId, setAdminUpdatingUserId] = useState(null);
  const [sending, setSending] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [mobileContactsOpen, setMobileContactsOpen] = useState(false);
  const [contactsCollapsed, setContactsCollapsed] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    window.matchMedia('(max-width: 52rem)').matches
  );
  const [isPhoneViewport, setIsPhoneViewport] = useState(() =>
    window.matchMedia('(max-width: 40rem)').matches
  );
  const adminPageSize = isPhoneViewport ? ADMIN_PHONE_PAGE_SIZE : ADMIN_PAGE_SIZE;
  const [invitePanelOpen, setInvitePanelOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteLink, setInviteLink] = useState('');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [copiedMessageId, setCopiedMessageId] = useState(null);
  const [showChatDuringCall, setShowChatDuringCall] = useState(false);
  const [voiceCall, setVoiceCall] = useState({
    status: 'idle',
    callId: null,
    peerId: null,
    peerName: '',
    mediaType: 'audio',
    muted: false,
    cameraOff: false,
    cameraFacingMode: 'user',
    startedAt: null,
  });
  const [callElapsed, setCallElapsed] = useState(0);
  const [remoteAudioBlocked, setRemoteAudioBlocked] = useState(false);
  const [hasCamera, setHasCamera] = useState(false);
  const [cameraSwitching, setCameraSwitching] = useState(false);
  const [localVideoStream, setLocalVideoStream] = useState(null);
  const [remoteVideoStream, setRemoteVideoStream] = useState(null);

  const userRef = useRef(null);
  const selectedPeerId = useRef(null);
  const messageListRef = useRef(null);
  const sendingRef = useRef(false);
  const voiceCallRef = useRef(voiceCall);
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const cameraSwitchInProgressRef = useRef(false);
  const remoteAudioRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const ringtoneContextRef = useRef(null);
  const ringtoneIntervalRef = useRef(null);
  const ringtoneOscillatorsRef = useRef(new Set());
  const incomingOfferRef = useRef(null);
  const pendingLocalCandidatesRef = useRef([]);
  const pendingRemoteCandidatesRef = useRef([]);
  const inviteTokenHandled = useRef(false);
  const mobileContactsRef = useRef(null);
  const mobileContactsWasOpenRef = useRef(false);
  const adminDialogRef = useRef(null);
  const adminExportDialogRef = useRef(null);

  const currentMessages = selectedPeer
    ? messagesByPeer[selectedPeer.id] || []
    : [];
  const selectedPeerOnline = selectedPeer
    ? users.some((person) => person.id === selectedPeer.id && person.isOnline)
    : false;
  const contacts = useMemo(() => {
    const needle = search.trim().toLocaleLowerCase();
    return users
      .filter((person) => person.id !== user?.id)
      .filter((person) => !needle || person.username.toLocaleLowerCase().includes(needle))
      .sort((first, second) => first.username.localeCompare(second.username));
  }, [search, user, users]);
  const onlineContactCount = users.filter((person) => person.isOnline).length;
  const incomingInvitations = invitations.filter((item) => item.direction === 'incoming');
  const outgoingInvitations = invitations.filter((item) => item.direction === 'outgoing');

  userRef.current = user;
  voiceCallRef.current = voiceCall;

  useEffect(() => {
    let active = true;
    if (resetToken || googleAuthFailed) {
      window.history.replaceState({}, document.title, `${window.location.pathname}${window.location.search}`);
    }
    requestApi('/api/auth/session')
      .then(({ user: sessionUser, providers }) => {
        if (active) {
          setAuthUser(sessionUser);
          setGoogleSignInEnabled(Boolean(providers && providers.google));
        }
      })
      .catch((error) => {
        if (active) {
          setAuthNotice(`Could not check your account: ${error.message}`);
          setAuthNoticeKind('error');
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    let controller;
    let probing = false;

    async function checkServerHealth() {
      if (probing) return;
      probing = true;
      controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 5000);
      const started = performance.now();
      try {
        const response = await fetch('/health', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        });
        const health = await response.json();
        if (!response.ok) throw new Error('Health check failed');
        if (active) {
          setServerHealth(health);
          setHealthLatency(Math.round(performance.now() - started));
          setHealthReachable(true);
        }
      } catch {
        if (active) setHealthReachable(false);
      } finally {
        window.clearTimeout(timeoutId);
        probing = false;
      }
    }

    checkServerHealth();
    const intervalId = window.setInterval(checkServerHealth, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      if (controller) controller.abort();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const mediaDevices = navigator.mediaDevices;
    if (!window.isSecureContext || !mediaDevices?.enumerateDevices) return undefined;

    async function checkForCamera() {
      try {
        const devices = await mediaDevices.enumerateDevices();
        if (active) setHasCamera(devices.some((device) => device.kind === 'videoinput'));
      } catch (error) {
        if (active) setNotice(`Could not check camera availability: ${error.message}`);
      }
    }

    checkForCamera();
    mediaDevices.addEventListener?.('devicechange', checkForCamera);
    return () => {
      active = false;
      mediaDevices.removeEventListener?.('devicechange', checkForCamera);
    };
  }, []);

  useEffect(() => {
    if (!authUser) {
      setChatSocket(null);
      return undefined;
    }
    const nextSocket = new ChatSocket();
    setChatSocket(nextSocket);
    return () => nextSocket.disconnect();
  }, [authUser?.id]);

  useEffect(() => {
    if (!adminView || authUser?.role !== 'admin') return undefined;
    let active = true;
    setAdminLoading(true);
    setAdminError('');
    requestApi('/api/admin/overview')
      .then((overview) => {
        if (active) setAdminOverview(overview);
      })
      .catch((error) => {
        if (active) setAdminError(`Could not load administration data: ${error.message}`);
      })
      .finally(() => {
        if (active) setAdminLoading(false);
      });
    return () => {
      active = false;
    };
  }, [adminView, authUser?.id, authUser?.role]);

  useEffect(() => {
    if (!adminView || authUser?.role !== 'admin') return undefined;
    let active = true;
    setAdminMessagesLoading(true);
    setAdminMessages(null);
    setAdminError('');
    const timeoutId = window.setTimeout(() => {
      requestApi(adminMessagesUrl(adminMessagePage, adminMessagesSearch, adminPageSize))
        .then((messages) => {
          if (active) setAdminMessages(messages);
        })
        .catch((error) => {
          if (active) setAdminError(`Could not load saved messages: ${error.message}`);
        })
        .finally(() => {
          if (active) setAdminMessagesLoading(false);
        });
    }, adminMessagesSearch.trim() ? 250 : 0);
    return () => {
      active = false;
      window.clearTimeout(timeoutId);
    };
  }, [adminView, adminMessagePage, adminMessagesSearch, adminPageSize, authUser?.id, authUser?.role]);

  useEffect(() => {
    const dialog = adminDialogRef.current;
    if (!dialog) return;
    if (adminAction && !dialog.open) dialog.showModal();
    else if (!adminAction && dialog.open) dialog.close();
  }, [adminAction]);

  useEffect(() => {
    if (!authUser) return undefined;
    let active = true;

    requestApi('/api/contact-invitations')
      .then(({ invitations: nextInvitations }) => {
        if (active) setInvitations(nextInvitations);
      })
      .catch((error) => {
        if (active) setNotice(`Could not load invitations: ${error.message}`);
      });

    requestApi('/api/rtc-config')
      .then((config) => {
        if (active) setRtcConfig(config);
      })
      .catch((error) => {
        if (active) setNotice(`Could not load call network settings: ${error.message}`);
      });

    return () => {
      active = false;
    };
  }, [authUser?.id]);

  useEffect(() => {
    if (!authUser || !inviteToken || inviteTokenHandled.current) return;
    inviteTokenHandled.current = true;
    requestApi('/api/contact-invitations/accept-token', {
      method: 'POST',
      body: { token: inviteToken },
    })
      .then(async () => {
        await Promise.all([refreshInvitations(), refreshContacts()]);
        setNotice('You’re connected. Start a conversation whenever you’re ready.');
      })
      .catch((error) => setNotice(error.message))
      .finally(() => window.history.replaceState({}, document.title, window.location.pathname));
  }, [authUser?.id, inviteToken]);

  useEffect(() => {
    const video = localVideoRef.current;
    if (!video) return undefined;
    video.srcObject = localVideoStream;
    if (localVideoStream) {
      video.play().catch((error) => {
        setNotice(`Could not display your camera preview: ${error.message}`);
      });
    }
    return () => {
      if (video.srcObject === localVideoStream) video.srcObject = null;
    };
  }, [localVideoStream, showChatDuringCall, voiceCall.mediaType]);

  useEffect(() => {
    const video = remoteVideoRef.current;
    if (!video) return undefined;
    video.srcObject = remoteVideoStream;
    if (remoteVideoStream) {
      video.play().catch(() => setRemoteAudioBlocked(true));
    }
    return () => {
      if (video.srcObject === remoteVideoStream) video.srcObject = null;
    };
  }, [remoteVideoStream, showChatDuringCall, voiceCall.mediaType]);

  useEffect(() => {
    const list = messageListRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [currentMessages.length, selectedPeer]);

  useEffect(() => {
    try {
      window.localStorage.setItem('realtime-chat-font-size', messageFontSize);
      window.localStorage.setItem('realtime-chat-font-family', messageFontFamily);
    } catch {
      setNotice('Your message appearance changes will apply for this visit only.');
    }
  }, [messageFontFamily, messageFontSize]);

  useEffect(() => {
    const dialog = adminExportDialogRef.current;
    if (!dialog) return;
    if (adminExportConversation && !dialog.open) dialog.showModal();
    else if (!adminExportConversation && dialog.open) dialog.close();
  }, [adminExportConversation]);

  useEffect(() => {
    if (!mobileContactsOpen) return undefined;
    mobileContactsRef.current?.focus();
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setMobileContactsOpen(false);
      }
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [mobileContactsOpen]);

  useEffect(() => {
    if (mobileContactsOpen) {
      mobileContactsWasOpenRef.current = true;
    } else if (mobileContactsWasOpenRef.current) {
      mobileContactsWasOpenRef.current = false;
      document.querySelector('.dm-mobile-contact-toggle')?.focus();
    }
  }, [mobileContactsOpen]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 52rem)');
    const updateViewport = (event) => {
      setIsMobileViewport(event.matches);
      if (!event.matches) setMobileContactsOpen(false);
    };
    mediaQuery.addEventListener('change', updateViewport);
    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 40rem)');
    const updateViewport = (event) => setIsPhoneViewport(event.matches);
    mediaQuery.addEventListener('change', updateViewport);
    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  useEffect(() => {
    setAdminUsersPage(1);
    setAdminAuditPage(1);
    setAdminMessagePage(1);
  }, [adminPageSize]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;

    const updateAppHeight = () => {
      if (viewport.scale > 1.01) {
        document.documentElement.style.removeProperty('--dm-app-height');
        return;
      }
      document.documentElement.style.setProperty(
        '--dm-app-height',
        `${Math.round(viewport.height)}px`
      );
    };

    updateAppHeight();
    viewport.addEventListener('resize', updateAppHeight);
    viewport.addEventListener('scroll', updateAppHeight);
    return () => {
      viewport.removeEventListener('resize', updateAppHeight);
      viewport.removeEventListener('scroll', updateAppHeight);
      document.documentElement.style.removeProperty('--dm-app-height');
    };
  }, []);

  useEffect(() => {
    if (voiceCall.status !== 'active' || !voiceCall.startedAt) return undefined;
    const updateElapsed = () => setCallElapsed(Date.now() - voiceCall.startedAt);
    updateElapsed();
    const intervalId = window.setInterval(updateElapsed, 1000);
    return () => window.clearInterval(intervalId);
  }, [voiceCall.startedAt, voiceCall.status]);

  useEffect(() => {
    if (voiceCall.status !== 'incoming') {
      stopRingtone();
      return undefined;
    }
    startRingtone();
    return stopRingtone;
  }, [voiceCall.status]);

  useEffect(() => {
    if (!chatSocket || !authUser) return undefined;
    let active = true;

    chatSocket.on('connect', () => {
      setConnected(true);
      setTransport(chatSocket.getTransport());
      setNotice('');
      chatSocket.join()
        .then((response) => {
          if (!active) return;
          setUser(response.user);
          setUsers(response.users);
          if (selectedPeerId.current) {
            const selected = response.users.find((person) => person.id === selectedPeerId.current);
            if (selected) {
              chatSocket.openConversation(selected.id)
                .then((conversation) => {
                  if (active) {
                    setMessagesByPeer((current) => ({
                      ...current,
                      [selected.id]: conversation.history,
                    }));
                  }
                })
                .catch((error) => {
                  if (active) setNotice(error.message);
                });
            }
          }
        })
        .catch((error) => {
          if (active) setNotice(error.message);
        });
    });

    chatSocket.on('disconnect', () => {
      setConnected(false);
      setTransport('reconnecting');
      setPeerTyping(false);
      releaseVoiceCall();
    });

    chatSocket.on('connect_error', (error) => {
      setConnected(false);
      setTransport('reconnecting');
      setNotice(`Could not connect: ${error.message}`);
    });

    chatSocket.on('server_error', ({ error }) => {
      setNotice(error || 'The server could not complete that action.');
    });

    chatSocket.on('user_list', (nextUsers) => setUsers(nextUsers));

    chatSocket.on('contact_invitation', () => {
      refreshInvitations().catch((error) => setNotice(error.message));
    });

    chatSocket.on('contact_invitation_updated', () => {
      refreshInvitations().catch((error) => setNotice(error.message));
      refreshContacts().catch((error) => setNotice(error.message));
    });

    chatSocket.on('private_message', (message) => {
      const currentUser = userRef.current;
      if (!currentUser) return;

      const peerId = message.userId === currentUser.id
        ? message.recipientId
        : message.userId;
      setMessagesByPeer((current) => {
        const history = current[peerId] || [];
        if (history.some((existing) => existing.id === message.id)) return current;
        return { ...current, [peerId]: [...history, message] };
      });

      chatSocket.on('message_edited', (message) => {
        const currentUser = userRef.current;
        if (!currentUser) return;
        const peerId = message.userId === currentUser.id
          ? message.recipientId
          : message.userId;
        setMessagesByPeer((current) => {
          const history = current[peerId] || [];
          return {
            ...current,
            [peerId]: history.map((existing) => (
              existing.id === message.id ? { ...existing, ...message } : existing
            )),
          };
        });
      });

      if (message.userId !== currentUser.id && selectedPeerId.current !== peerId) {
        setUnreadByPeer((current) => ({
          ...current,
          [peerId]: (current[peerId] || 0) + 1,
        }));
      }
    });

    chatSocket.on('message_status', ({ messageId, status }) => {
      setMessagesByPeer((current) => {
        let changed = false;
        const updated = Object.fromEntries(
          Object.entries(current).map(([peerId, history]) => [
            peerId,
            history.map((message) => {
              if (message.id !== messageId) return message;
              changed = true;
              return { ...message, status };
            }),
          ])
        );
        return changed ? updated : current;
      });
    });

    chatSocket.on('typing', ({ userId }) => {
      if (userId === selectedPeerId.current) setPeerTyping(true);
    });

    chatSocket.on('stop_typing', ({ userId }) => {
      if (userId === selectedPeerId.current) setPeerTyping(false);
    });

    chatSocket.on('incoming_call', ({ callId, caller, offer, mediaType = 'audio' }) => {
      if (voiceCallRef.current.status !== 'idle') {
        chatSocket.endCall(callId, 'busy').catch((error) => setNotice(error.message));
        return;
      }
      incomingOfferRef.current = offer;
      selectedPeerId.current = caller.id;
      setSelectedPeer(caller);
      setMobileContactsOpen(false);
      setShowChatDuringCall(false);
      setVoiceCallState({
        status: 'incoming',
        callId,
        peerId: caller.id,
        peerName: caller.username,
        mediaType,
        muted: false,
        cameraOff: false,
        cameraFacingMode: 'user',
        startedAt: null,
      });
      openConversation(caller, false);
    });

    chatSocket.on('call_answered', async ({ callId, answer }) => {
      if (voiceCallRef.current.callId !== callId) return;
      const peerConnection = peerConnectionRef.current;
      if (!peerConnection) return;
      try {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
        await addPendingIceCandidates(peerConnection);
        setVoiceCallState({
          ...voiceCallRef.current,
          status: 'active',
          startedAt: Date.now(),
        });
      } catch (error) {
        setNotice(`Could not connect the call: ${error.message}`);
        finishVoiceCall('failed');
      }
    });

    chatSocket.on('call_ice_candidate', ({ callId, candidate }) => {
      if (voiceCallRef.current.callId !== callId) return;
      const peerConnection = peerConnectionRef.current;
      if (!peerConnection || !peerConnection.remoteDescription) {
        pendingRemoteCandidatesRef.current.push(candidate);
        return;
      }
      peerConnection.addIceCandidate(new RTCIceCandidate(candidate)).catch((error) => {
        setNotice(`Could not connect the call: ${error.message}`);
      });
    });

    chatSocket.on('call_ended', ({ callId, reason }) => {
      if (voiceCallRef.current.callId !== callId) return;
      releaseVoiceCall();
      if (reason === 'declined') setNotice('The call was declined.');
      else if (reason === 'busy') setNotice('The other person is already on a call.');
      else if (reason === 'unavailable') setNotice('The other person disconnected.');
      else if (reason === 'failed') setNotice('The call could not connect.');
    });

    chatSocket.connect().catch((error) => {
      if (active) setNotice(error.message);
    });

    return () => {
      active = false;
      releaseVoiceCall(false);
      chatSocket.disconnect();
    };
  }, [chatSocket, authUser?.id]);

  function setVoiceCallState(nextCall) {
    if (nextCall.status !== 'incoming') stopRingtone();
    voiceCallRef.current = nextCall;
    setVoiceCall(nextCall);
  }

  function stopRingtone() {
    if (ringtoneIntervalRef.current) {
      window.clearInterval(ringtoneIntervalRef.current);
      ringtoneIntervalRef.current = null;
    }
    ringtoneOscillatorsRef.current.forEach((oscillator) => oscillator.stop());
  }

  function playRingtonePulse() {
    const context = ringtoneContextRef.current;
    if (!context || context.state !== 'running') return;

    const now = context.currentTime;
    [440, 480].forEach((frequency) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.04);
      gain.gain.setValueAtTime(0.12, now + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
        ringtoneOscillatorsRef.current.delete(oscillator);
      };
      ringtoneOscillatorsRef.current.add(oscillator);
      oscillator.start(now);
      oscillator.stop(now + 0.44);
    });
  }

  function startRingtone() {
    stopRingtone();
    const context = ringtoneContextRef.current;
    if (!context) {
      setNotice('Call ringtone audio is not available in this browser.');
      return;
    }

    const beginRinging = () => {
      if (voiceCallRef.current.status !== 'incoming') return;
      playRingtonePulse();
      ringtoneIntervalRef.current = window.setInterval(playRingtonePulse, 1800);
    };

    if (context.state === 'running') {
      beginRinging();
      return;
    }
    context.resume()
      .then(beginRinging)
      .catch((error) => setNotice(`Could not play the call ringtone: ${error.message}`));
  }

  function unlockRingtoneAudio() {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      setNotice('Call ringtone audio is not supported in this browser.');
      return;
    }
    try {
      if (!ringtoneContextRef.current) {
        ringtoneContextRef.current = new AudioContextConstructor();
      }
      ringtoneContextRef.current.resume()
        .catch((error) => setNotice(`Could not enable call ringtone audio: ${error.message}`));
    } catch (error) {
      setNotice(`Could not enable call ringtone audio: ${error.message}`);
    }
  }

  function releaseVoiceCall(updateState = true) {
    stopRingtone();
    const peerConnection = peerConnectionRef.current;
    if (peerConnection) {
      peerConnection.onicecandidate = null;
      peerConnection.ontrack = null;
      peerConnection.onconnectionstatechange = null;
      peerConnection.close();
      peerConnectionRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;
    incomingOfferRef.current = null;
    pendingLocalCandidatesRef.current = [];
    pendingRemoteCandidatesRef.current = [];
    if (!updateState) {
      voiceCallRef.current = {
        status: 'idle',
        callId: null,
        peerId: null,
        peerName: '',
        mediaType: 'audio',
        muted: false,
        cameraOff: false,
        cameraFacingMode: 'user',
        startedAt: null,
      };
      return;
    }
    setCallElapsed(0);
    setRemoteAudioBlocked(false);
    setLocalVideoStream(null);
    setRemoteVideoStream(null);
    setShowChatDuringCall(false);
    setVoiceCallState({
      status: 'idle',
      callId: null,
      peerId: null,
      peerName: '',
      mediaType: 'audio',
      muted: false,
      cameraOff: false,
      cameraFacingMode: 'user',
      startedAt: null,
    });
  }

  async function addPendingIceCandidates(peerConnection) {
    const candidates = pendingRemoteCandidatesRef.current;
    pendingRemoteCandidatesRef.current = [];
    for (const candidate of candidates) {
      await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
    }
  }

  function createPeerConnection() {
    if (!rtcConfig) throw new Error('Call network settings are not ready. Try again in a moment.');
    const peerConnection = new RTCPeerConnection({ iceServers: rtcConfig.iceServers });
    peerConnectionRef.current = peerConnection;
    peerConnection.onicecandidate = (event) => {
      if (!event.candidate) return;
      const candidate = event.candidate.toJSON();
      const callId = voiceCallRef.current.callId;
      if (!callId) {
        pendingLocalCandidatesRef.current.push(candidate);
        return;
      }
      chatSocket.sendIceCandidate(callId, candidate).catch((error) => {
        if (voiceCallRef.current.callId === callId) setNotice(error.message);
      });
    };
    peerConnection.ontrack = (event) => {
      const stream = event.streams[0] || new MediaStream([event.track]);
      if (voiceCallRef.current.mediaType === 'video') {
        setRemoteVideoStream(stream);
        return;
      }
      if (!remoteAudioRef.current) return;
      remoteAudioRef.current.srcObject = stream;
      remoteAudioRef.current.play().catch(() => setRemoteAudioBlocked(true));
    };
    peerConnection.onconnectionstatechange = () => {
      if (
        peerConnection.connectionState === 'failed'
        && peerConnectionRef.current === peerConnection
      ) {
        setNotice('The call could not connect. Check your network and try again.');
        finishVoiceCall('failed');
      }
    };
    return peerConnection;
  }

  async function getCallStream(mediaType, includeVideo = true) {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('Browsers block microphone access over HTTP on LAN addresses. Open this app at an HTTPS URL or use localhost on this device.');
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: mediaType === 'video' && includeVideo
          ? isMobileViewport
            ? { facingMode: { ideal: 'user' } }
            : true
          : false,
      });
    } catch (error) {
      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
        const cameraRequested = mediaType === 'video' && includeVideo;
        throw new Error(
          cameraRequested
            ? 'Camera or microphone access was denied. Allow access in your browser settings and try again.'
            : 'Microphone access was denied. Allow access in your browser settings and try again.'
        );
      }
      if (error.name === 'NotFoundError') {
        throw new Error(
          mediaType === 'video' && includeVideo
            ? 'No camera or microphone was found on this device.'
            : 'No microphone was found on this device.'
        );
      }
      throw error;
    }
  }

  async function startCall(mediaType) {
    if (
      !selectedPeer
      || !selectedPeerOnline
      || !connected
      || !rtcConfig
      || voiceCallRef.current.status !== 'idle'
    ) return;
    setNotice('');
    unlockRingtoneAudio();
    setShowChatDuringCall(false);
    setVoiceCallState({
      status: 'preparing',
      callId: null,
      peerId: selectedPeer.id,
      peerName: selectedPeer.username,
      mediaType,
      muted: false,
      cameraOff: false,
      cameraFacingMode: 'user',
      startedAt: null,
    });
    try {
      const stream = await getCallStream(mediaType);
      if (voiceCallRef.current.status !== 'preparing') {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStreamRef.current = stream;
      if (mediaType === 'video') {
        const facingMode = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
        if (facingMode === 'user' || facingMode === 'environment') {
          setVoiceCallState({ ...voiceCallRef.current, cameraFacingMode: facingMode });
        }
        setLocalVideoStream(stream);
      }
      const peerConnection = createPeerConnection();
      stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      const response = await chatSocket.startCall(
        selectedPeer.id,
        peerConnection.localDescription.toJSON(),
        mediaType
      );
      if (voiceCallRef.current.status !== 'preparing') {
        chatSocket.endCall(response.callId, 'ended').catch((error) => setNotice(error.message));
        return;
      }
      setVoiceCallState({
        ...voiceCallRef.current,
        status: 'ringing',
        callId: response.callId,
      });
      pendingLocalCandidatesRef.current.forEach((candidate) => {
        chatSocket.sendIceCandidate(response.callId, candidate)
          .catch((error) => setNotice(error.message));
      });
      pendingLocalCandidatesRef.current = [];
    } catch (error) {
      releaseVoiceCall();
      setNotice(error.message);
    }
  }

  async function answerVoiceCall() {
    const currentCall = voiceCallRef.current;
    const offer = incomingOfferRef.current;
    if (currentCall.status !== 'incoming' || !offer) return;
    if (!rtcConfig) {
      setNotice('Call network settings are not ready. Refresh the page and try again.');
      return;
    }
    setVoiceCallState({ ...currentCall, status: 'connecting' });
    try {
      const stream = await getCallStream(currentCall.mediaType, hasCamera);
      if (voiceCallRef.current.callId !== currentCall.callId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      localStreamRef.current = stream;
      if (currentCall.mediaType === 'video' && hasCamera) {
        const facingMode = stream.getVideoTracks()[0]?.getSettings?.().facingMode;
        if (facingMode === 'user' || facingMode === 'environment') {
          setVoiceCallState({ ...voiceCallRef.current, cameraFacingMode: facingMode });
        }
        setLocalVideoStream(stream);
      }
      const peerConnection = createPeerConnection();
      stream.getTracks().forEach((track) => peerConnection.addTrack(track, stream));
      await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
      await addPendingIceCandidates(peerConnection);
      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);
      await chatSocket.answerCall(currentCall.callId, peerConnection.localDescription.toJSON());
      setVoiceCallState({
        ...voiceCallRef.current,
        status: 'active',
        startedAt: Date.now(),
      });
      pendingLocalCandidatesRef.current.forEach((candidate) => {
        chatSocket.sendIceCandidate(currentCall.callId, candidate)
          .catch((error) => setNotice(error.message));
      });
      pendingLocalCandidatesRef.current = [];
    } catch (error) {
      setNotice(error.message);
      finishVoiceCall('failed');
    }
  }

  function finishVoiceCall(reason = 'ended') {
    const callId = voiceCallRef.current.callId;
    releaseVoiceCall();
    if (callId && chatSocket?.isConnected()) {
      chatSocket.endCall(callId, reason).catch((error) => setNotice(error.message));
    }
  }

  function toggleCallMute() {
    const stream = localStreamRef.current;
    if (!stream) return;
    const muted = !voiceCallRef.current.muted;
    stream.getAudioTracks().forEach((track) => {
      track.enabled = !muted;
    });
    setVoiceCallState({ ...voiceCallRef.current, muted });
  }

  function toggleCallCamera() {
    const tracks = localStreamRef.current?.getVideoTracks() || [];
    if (!tracks.length) return;
    const cameraOff = !voiceCallRef.current.cameraOff;
    tracks.forEach((track) => {
      track.enabled = !cameraOff;
    });
    setVoiceCallState({ ...voiceCallRef.current, cameraOff });
  }

  async function switchCallCamera() {
    const currentCall = voiceCallRef.current;
    const currentStream = localStreamRef.current;
    const peerConnection = peerConnectionRef.current;
    const currentTrack = currentStream?.getVideoTracks()[0];
    const sender = peerConnection?.getSenders().find((item) => item.track?.kind === 'video');
    if (
      cameraSwitchInProgressRef.current
      || currentCall.mediaType !== 'video'
      || !currentCall.callId
      || !currentTrack
      || !sender
    ) return;

    const targetFacingMode = currentCall.cameraFacingMode === 'user'
      ? 'environment'
      : 'user';
    const targetLabel = targetFacingMode === 'environment' ? 'rear' : 'front';
    const requestCamera = (facingMode) => navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { exact: facingMode } },
    });
    let replacementStream = null;
    let currentTrackStopped = false;
    cameraSwitchInProgressRef.current = true;
    setCameraSwitching(true);

    try {
      try {
        replacementStream = await requestCamera(targetFacingMode);
      } catch (error) {
        if (error.name !== 'NotReadableError') throw error;
        currentTrack.stop();
        currentTrackStopped = true;
        replacementStream = await requestCamera(targetFacingMode);
      }

      const replacementTrack = replacementStream.getVideoTracks()[0];
      if (!replacementTrack) throw new Error('The selected camera did not provide a video track.');
      if (
        voiceCallRef.current.callId !== currentCall.callId
        || localStreamRef.current !== currentStream
        || peerConnectionRef.current !== peerConnection
      ) return;

      replacementTrack.enabled = !voiceCallRef.current.cameraOff;
      await sender.replaceTrack(replacementTrack);
      if (
        voiceCallRef.current.callId !== currentCall.callId
        || localStreamRef.current !== currentStream
        || peerConnectionRef.current !== peerConnection
      ) return;

      const nextStream = new MediaStream([
        ...currentStream.getAudioTracks(),
        replacementTrack,
      ]);
      localStreamRef.current = nextStream;
      replacementStream = null;
      setLocalVideoStream(nextStream);
      setVoiceCallState({
        ...voiceCallRef.current,
        cameraFacingMode: targetFacingMode,
      });
      currentTrack.stop();
    } catch (error) {
      if (voiceCallRef.current.callId !== currentCall.callId) return;
      if (currentTrackStopped) {
        try {
          replacementStream?.getTracks().forEach((track) => track.stop());
          replacementStream = await requestCamera(currentCall.cameraFacingMode);
          const restoredTrack = replacementStream.getVideoTracks()[0];
          if (!restoredTrack) throw new Error('The current camera did not provide a video track.');
          restoredTrack.enabled = !voiceCallRef.current.cameraOff;
          await sender.replaceTrack(restoredTrack);
          const restoredStream = new MediaStream([
            ...currentStream.getAudioTracks(),
            restoredTrack,
          ]);
          localStreamRef.current = restoredStream;
          replacementStream = null;
          setLocalVideoStream(restoredStream);
        } catch (restoreError) {
          setLocalVideoStream(null);
          setNotice(`Could not switch cameras, and the current camera could not be restored: ${restoreError.message}`);
          return;
        }
      }

      if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
        setNotice('Camera access was denied. Allow camera access in your browser settings and try again.');
      } else if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') {
        setNotice(`This device does not have an available ${targetLabel} camera.`);
      } else {
        setNotice(`Could not switch to the ${targetLabel} camera: ${error.message}`);
      }
    } finally {
      replacementStream?.getTracks().forEach((track) => track.stop());
      cameraSwitchInProgressRef.current = false;
      setCameraSwitching(false);
    }
  }

  async function refreshInvitations() {
    const data = await requestApi('/api/contact-invitations');
    setInvitations(data.invitations);
  }

  async function refreshContacts() {
    const data = await requestApi('/api/contacts');
    setUsers(data.contacts);
  }

  async function refreshAdminOverview() {
    setAdminLoading(true);
    setAdminMessagesLoading(true);
    setAdminError('');
    try {
      const [overview, messages] = await Promise.all([
        requestApi('/api/admin/overview'),
        requestApi(adminMessagesUrl(adminMessagePage, adminMessagesSearch, adminPageSize)),
      ]);
      setAdminOverview(overview);
      setAdminMessages(messages);
    } catch (error) {
      setAdminError(`Could not load administration data: ${error.message}`);
    } finally {
      setAdminLoading(false);
      setAdminMessagesLoading(false);
    }
  }

  async function updateAdminUser(userId, changes) {
    setAdminUpdatingUserId(userId);
    setAdminError('');
    try {
      await requestApi(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: changes,
      });
      await refreshAdminOverview();
    } catch (error) {
      setAdminError(error.message);
    } finally {
      setAdminUpdatingUserId(null);
    }
  }

  async function deleteAdminUser(userId) {
    setAdminUpdatingUserId(userId);
    setAdminError('');
    try {
      await requestApi(`/api/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      });
      await refreshAdminOverview();
    } catch (error) {
      setAdminError(error.message);
    } finally {
      setAdminUpdatingUserId(null);
    }
  }

  function requestAdminChange(account, changes) {
    setAdminAction({ account, changes });
  }

  function requestAdminDelete(account) {
    setAdminAction({ account, action: 'delete' });
  }

  function confirmAdminChange() {
    const pending = adminAction;
    if (!pending) return;
    adminDialogRef.current?.close();
    setAdminAction(null);
    if (pending.action === 'delete') {
      deleteAdminUser(pending.account.id);
    } else {
      updateAdminUser(pending.account.id, pending.changes);
    }
  }

  function formatAdminTimestamp(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return 'Unknown';
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  }

  function formatAuditEvent(event) {
    return event.replace(/_/g, ' ');
  }

  async function submitAuthentication(event) {
    event.preventDefault();
    if (authSubmitting) return;
    if (
      ['register', 'reset'].includes(authMode)
      && !meetsPasswordPolicy(authPassword)
    ) {
      setAuthPasswordTouched(true);
      setAuthNotice('');
      setAuthNoticeKind('error');
      return;
    }
    if (
      ['register', 'reset'].includes(authMode)
      && authPassword !== authConfirmPassword
    ) {
      setAuthConfirmPasswordTouched(true);
      setAuthNotice('The passwords do not match.');
      setAuthNoticeKind('error');
      return;
    }
    setAuthSubmitting(true);
    setAuthNotice('');
    setAuthNoticeKind('error');
    try {
      if (authMode === 'forgot') {
        const response = await requestApi('/api/auth/forgot-password', {
          method: 'POST',
          body: { email: authEmail },
        });
        setAuthNotice(response.message);
        setAuthNoticeKind('status');
        return;
      }

      if (authMode === 'reset') {
        const response = await requestApi('/api/auth/reset-password', {
          method: 'POST',
          body: {
            token: resetToken,
            password: authPassword,
            confirmPassword: authConfirmPassword,
          },
        });
        setAuthMode('login');
        setAuthNotice(response.message);
        setAuthNoticeKind('status');
        setAuthPassword('');
        setAuthConfirmPassword('');
        setShowAuthPassword(false);
        setShowAuthConfirmPassword(false);
        return;
      }

      const body = { email: authEmail, password: authPassword };
      if (authMode === 'register') {
        body.username = displayName;
        body.confirmPassword = authConfirmPassword;
        if (inviteToken) body.invitationToken = inviteToken;
      }
      const response = await requestApi(
        authMode === 'register' ? '/api/auth/register' : '/api/auth/login',
        { method: 'POST', body }
      );
      setAuthUser(response.user);
      setAuthPassword('');
      setAuthConfirmPassword('');
      setShowAuthPassword(false);
      setShowAuthConfirmPassword(false);
      setNotice('');
    } catch (error) {
      setAuthNotice(error.message);
      setAuthNoticeKind('error');
    } finally {
      setAuthSubmitting(false);
    }
  }

  async function createInvitation(event) {
    event.preventDefault();
    if (inviteSubmitting) return;
    setInviteSubmitting(true);
    setInviteCopied(false);
    setNotice('');
    try {
      const response = await requestApi('/api/contact-invitations', {
        method: 'POST',
        body: { email: inviteEmail },
      });
      setInviteLink(new URL(response.invitation.link, window.location.origin).toString());
      setInviteEmail('');
      await refreshInvitations();
      setNotice('Invitation link ready. Share it directly; email delivery is not configured.');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setInviteSubmitting(false);
    }
  }

  async function copyInvitationLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setInviteCopied(true);
      setNotice('Invitation link copied. It expires in seven days.');
    } catch {
      setNotice('Could not access the clipboard. Select the invitation link to copy it.');
    }
  }

  async function acceptInvitation(invitationId) {
    try {
      await requestApi(`/api/contact-invitations/${invitationId}/accept`, {
        method: 'POST',
        body: {},
      });
      await Promise.all([refreshInvitations(), refreshContacts()]);
      setNotice('Contact added. You can message or call them when they are online.');
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function declineInvitation(invitationId) {
    try {
      await requestApi(`/api/contact-invitations/${invitationId}/decline`, {
        method: 'POST',
        body: {},
      });
      await refreshInvitations();
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function signOut() {
    setNotice('');
    if (voiceCallRef.current.status !== 'idle') finishVoiceCall();
    try {
      await requestApi('/api/auth/logout', { method: 'POST', body: {} });
      setAuthUser(null);
      setAdminView(false);
      setAdminExportConversation(null);
      setAdminExportMessageId(null);
      setUser(null);
      setUsers([]);
      setInvitations([]);
      setSelectedPeer(null);
      selectedPeerId.current = null;
      setMessagesByPeer({});
      setRtcConfig(null);
      setConnected(false);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function openConversation(contact, showChatInCall = true) {
    if (!chatSocket) return;
    if (selectedPeerId.current) chatSocket.stopTyping(selectedPeerId.current);
    selectedPeerId.current = contact.id;
    setSelectedPeer(contact);
    setPeerTyping(false);
    setMobileContactsOpen(false);
    setUnreadByPeer((current) => ({ ...current, [contact.id]: 0 }));
    setNotice('');
    if (showChatInCall && voiceCallRef.current.status !== 'idle') {
      setShowChatDuringCall(true);
    }

    try {
      const response = await chatSocket.openConversation(contact.id);
      setMessagesByPeer((current) => ({
        ...current,
        [contact.id]: response.history,
      }));
      setSelectedPeer((current) => current?.id === contact.id ? response.user : current);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function sendMessage(event) {
    if (event) event.preventDefault();
    const text = draft.trim();
    if (!text || !selectedPeer || !selectedPeerOnline || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setNotice('');
    try {
      await chatSocket.sendMessage(text, selectedPeer.id);
      setDraft('');
      chatSocket.stopTyping(selectedPeer.id);
    } catch (error) {
      setNotice(error.message);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  async function saveMessageEdit(event) {
    event.preventDefault();
    if (!editingMessageId || editSubmitting) return;
    setEditSubmitting(true);
    try {
      await chatSocket.editMessage(editingMessageId, editDraft);
      setEditingMessageId(null);
      setEditDraft('');
      setNotice('');
    } catch (error) {
      setNotice(error.message);
    } finally {
      setEditSubmitting(false);
    }
  }

  async function openAdminConversationExport(message) {
    if (adminExportMessageId || !message.senderId || !message.recipientId) return;
    setAdminExportMessageId(message.id);
    setAdminExportConversation(null);
    setAdminError('');
    try {
      const payload = await requestApi(
        `/api/admin/conversations/${encodeURIComponent(message.senderId)}/${encodeURIComponent(message.recipientId)}/export`
      );
      setAdminExportConversation(payload);
    } catch (error) {
      setAdminError(`Could not load the full conversation: ${error.message}`);
    } finally {
      setAdminExportMessageId(null);
    }
  }

  function downloadAdminConversation() {
    if (!adminExportConversation) return;
    const names = adminExportConversation.participants.map((participant) => participant.username);
    const transcript = [
      `Conversation between ${names.join(' and ')}`,
      `Exported by administrator ${new Date().toLocaleString()}`,
      '',
      ...adminExportConversation.messages.flatMap((message) => [
        `[${new Date(message.timestamp).toLocaleString()}] ${message.username}:`,
        message.text,
        '',
      ]),
    ].join('\n');
    const file = new Blob([transcript], { type: 'text/plain;charset=utf-8' });
    const objectUrl = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `conversation-${names.join('-').replace(/[^a-z0-9-]/gi, '_')}.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  function updateDraft(value) {
    setDraft(value);
    if (!selectedPeer || !selectedPeerOnline || !chatSocket) return;
    if (value.trim()) chatSocket.typing(selectedPeer.id);
    else chatSocket.stopTyping(selectedPeer.id);
  }

  function openCallConversation() {
    const callPeer = users.find((person) => person.id === voiceCallRef.current.peerId);
    if (callPeer) openConversation(callPeer);
    setShowChatDuringCall(true);
  }

  function callStatusText() {
    if (voiceCall.status === 'preparing') return 'Preparing your call';
    if (voiceCall.status === 'ringing') return `Calling ${voiceCall.peerName}`;
    if (voiceCall.status === 'incoming') return `${voiceCall.peerName} is calling`;
    if (voiceCall.status === 'connecting') return `Connecting to ${voiceCall.peerName}`;
    if (voiceCall.status === 'active') {
      return `${voiceCall.mediaType === 'video' ? 'Video' : 'Voice'} call · ${formatCallDuration(callElapsed)}`;
    }
    return '';
  }

  function renderCallDock() {
    if (voiceCall.status === 'idle' || voiceCall.status === 'incoming') return null;
    return (
      <footer className="dm-call-dock" aria-label="Call controls">
        <HStack className="dm-call-dock-status" gap={3} align="center">
          <ConnectionMark className={connected ? 'is-connected' : 'is-disconnected'} />
          <VStack gap={0}>
            <Text type="label">{callStatusText()}</Text>
            <Text type="supporting" color="secondary">
              {rtcConfig?.turnConfigured
                ? 'Relay ready · media is peer-to-peer when the network allows'
                : 'TURN is not configured; some networks may block calls'}
            </Text>
          </VStack>
        </HStack>
        <HStack className="dm-call-controls" gap={2} align="center">
          {remoteAudioBlocked && (
            <Button
              label="Play incoming media"
              variant="secondary"
              size="sm"
              icon={<Icon name="video" />}
              onClick={() => (voiceCall.mediaType === 'video'
                ? remoteVideoRef.current
                : remoteAudioRef.current)?.play()
                .then(() => setRemoteAudioBlocked(false))
                .catch(() => setNotice('Could not play incoming media. Check your browser settings.'))}
            >
              Play media
            </Button>
          )}
          {voiceCall.status === 'active' && (
            <>
              <Button
                label={voiceCall.muted ? 'Unmute microphone' : 'Mute microphone'}
                variant="secondary"
                size="md"
                className={`dm-round-control${voiceCall.muted ? ' is-selected' : ''}`}
                isIconOnly
                icon={<Icon name="mic" />}
                onClick={toggleCallMute}
              />
              {voiceCall.mediaType === 'video' && localVideoStream && (
                <Button
                  label={voiceCall.cameraOff ? 'Turn camera on' : 'Turn camera off'}
                  variant="secondary"
                  size="md"
                  className={`dm-round-control${voiceCall.cameraOff ? ' is-selected' : ''}`}
                  isIconOnly
                  icon={<Icon name="video" />}
                  onClick={toggleCallCamera}
                />
              )}
            </>
          )}
          {(voiceCall.status === 'preparing' || voiceCall.status === 'ringing') && (
            <Button
              label="Cancel outgoing call"
              variant="secondary"
              size="md"
              icon={<Icon name="close" />}
              onClick={() => finishVoiceCall()}
            >
              Cancel
            </Button>
          )}
          <Button
            label="End call"
            variant="primary"
            size="md"
            className="dm-end-call"
            isIconOnly
            icon={<Icon name="endCall" />}
            onClick={() => finishVoiceCall()}
          />
        </HStack>
      </footer>
    );
  }

  function renderAdminDashboard() {
    const system = adminOverview?.system;
    const accounts = adminOverview?.users || [];
    const auditEvents = adminOverview?.auditEvents || [];
    const savedMessages = adminMessages?.messages || [];
    const userQuery = adminUsersSearch.trim().toLowerCase();
    const filteredAccounts = accounts.filter((account) => (
      [account.username, account.email, account.role, account.status]
        .join(' ')
        .toLowerCase()
        .includes(userQuery)
    ));
    const userPage = paginateAdminItems(filteredAccounts, adminUsersPage, adminPageSize);
    const auditQuery = adminAuditSearch.trim().toLowerCase();
    const filteredAuditEvents = auditEvents.filter((event) => (
      [
        formatAdminTimestamp(event.createdAt),
        formatAuditEvent(event.event),
        event.actorName,
        event.targetName,
        JSON.stringify(event.details || {}),
      ]
        .join(' ')
        .toLowerCase()
        .includes(auditQuery)
    ));
    const auditPage = paginateAdminItems(filteredAuditEvents, adminAuditPage, adminPageSize);
    const messageTotalPages = adminMessages?.totalPages || 1;
    const messageTotal = adminMessages?.total || 0;
    const messagePage = adminMessages?.page || adminMessagePage;
    const messagePageSize = adminMessages?.pageSize || adminPageSize;
    const messageStart = messageTotal ? ((messagePage - 1) * messagePageSize) + 1 : 0;
    const messageEnd = Math.min(messagePage * messagePageSize, messageTotal);
    const systemMetrics = system ? [
      { label: 'Service status', value: system.status, className: system.status === 'ok' ? 'dm-admin-status is-healthy' : 'dm-admin-status' },
      { label: 'Database', value: system.database },
      { label: 'Accounts', value: accounts.length },
      { label: 'Online users', value: system.onlineUsers },
      { label: 'Active calls', value: system.activeCalls },
      { label: 'Active conversations', value: system.activeConversations },
      { label: 'Saved messages', value: system.savedMessages },
      { label: 'Uptime', value: formatUptime(system.uptimeSeconds) },
      { label: 'HTTP requests since restart', value: system.totalRequests },
      { label: 'Socket connections since restart', value: system.socketConnections },
      { label: 'Rejected socket events', value: system.rejectedSocketEvents },
      { label: 'Process memory', value: `${(system.memoryBytes / (1024 * 1024)).toFixed(1)} MB` },
    ] : [];
    const sections = [
      { id: 'overview', label: 'Overview' },
      { id: 'users', label: 'Users' },
      { id: 'audit', label: 'Audit log' },
      { id: 'messages', label: 'Saved messages' },
    ];

    function renderPagination(label, page, totalPages, total, pageSize, onPageChange, isLoading = false) {
      const start = total ? ((page - 1) * pageSize) + 1 : 0;
      const end = Math.min(page * pageSize, total);
      return (
        <nav className="dm-admin-pagination" aria-label={`${label} pagination`}>
          <Text type="supporting" color="secondary" role="status" aria-live="polite">
            Showing {start}–{end} of {total} · page {page} of {totalPages}
          </Text>
          <HStack className="dm-admin-pagination-controls" gap={2} align="center">
            <Button
              label={`Previous ${label} page`}
              variant="secondary"
              size="sm"
              isDisabled={isLoading || page <= 1}
              icon={<Icon name="arrowLeft" />}
              onClick={() => onPageChange(Math.max(1, page - 1))}
            >
              Previous
            </Button>
            <Button
              label={`Next ${label} page`}
              variant="secondary"
              size="sm"
              isDisabled={isLoading || page >= totalPages}
              icon={<Icon name="arrow" />}
              onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            >
              Next
            </Button>
          </HStack>
        </nav>
      );
    }

    return (
      <main className="dm-admin-workspace">
        <header className="dm-admin-header">
          <VStack gap={1}>
            <Heading level={2}>Administration</Heading>
            <Text type="supporting" color="secondary">
              Review service health, manage accounts, and inspect recent activity.
            </Text>
          </VStack>
          <Button
            label="Refresh administration data"
            variant="secondary"
            size="sm"
            isLoading={adminLoading}
            isDisabled={adminLoading}
            icon={<Icon name="refresh" />}
            onClick={refreshAdminOverview}
          >
            Refresh
          </Button>
        </header>

        <nav className="dm-admin-navigation" aria-label="Administration views">
          <HStack className="dm-admin-view-tabs" gap={2} align="center">
            {sections.map((section) => (
              <Button
                key={section.id}
                label={section.label}
                variant={adminSection === section.id ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={adminSection === section.id}
                icon={<Icon name={
                  section.id === 'overview'
                    ? 'grid'
                    : section.id === 'users'
                      ? 'people'
                      : section.id === 'audit'
                        ? 'shield'
                        : 'messages'
                } />}
                onClick={() => setAdminSection(section.id)}
              >
                {section.label}
              </Button>
            ))}
          </HStack>
        </nav>

        {adminError && <Text className="dm-admin-error" role="alert">{adminError}</Text>}

        {adminLoading && !adminOverview ? (
          <Text className="dm-admin-loading" role="status">Loading administration data…</Text>
        ) : system ? (
          <>
            {adminSection === 'overview' && (
              <section className="dm-admin-section" aria-labelledby="admin-system-heading">
                <VStack gap={1}>
                  <Heading level={3} id="admin-system-heading">Service health</Heading>
                  <Text type="supporting" color="secondary">
                    Current runtime status and activity at a glance.
                  </Text>
                </VStack>
                <section className="dm-admin-table-wrap" aria-label="Service health metrics">
                  <table className="dm-admin-table dm-admin-summary-table">
                    <caption className="dm-admin-sr-only">Current service health and runtime metrics</caption>
                  <tbody>
                    {Array.from({ length: systemMetrics.length / 2 }, (_, index) => {
                      const first = systemMetrics[index * 2];
                      const second = systemMetrics[(index * 2) + 1];
                      return (
                        <tr key={first.label}>
                          <th scope="row">{first.label}</th>
                          <td className={first.className}>{first.value}</td>
                          <th scope="row">{second.label}</th>
                          <td className={second.className}>{second.value}</td>
                        </tr>
                      );
                    })}
                    </tbody>
                  </table>
                </section>
              </section>
            )}

            {adminSection === 'users' && (
              <section className="dm-admin-section" aria-labelledby="admin-users-heading">
                <HStack className="dm-admin-section-heading" justify="between" align="center">
                  <Heading level={3} id="admin-users-heading">Users</Heading>
                  <Text type="supporting" color="secondary">{accounts.length} accounts</Text>
                </HStack>
                <HStack className="dm-admin-section-tools" justify="between" align="center">
                  <TextInput
                    containerClassName="dm-admin-search-input"
                    label="Search users"
                    isLabelHidden
                    type="search"
                    value={adminUsersSearch}
                    onChange={(value) => {
                      setAdminUsersSearch(value);
                      setAdminUsersPage(1);
                    }}
                    placeholder="Name, email, role, or status"
                    size="md"
                    startIcon="search"
                  />
                  <Text type="supporting" color="secondary" role="status" aria-live="polite">
                    {userPage.total} matching accounts
                  </Text>
                </HStack>
                <section className="dm-admin-table-wrap dm-admin-collection-wrap" aria-label="User accounts">
                  <table className="dm-admin-table dm-admin-users-table">
                    <caption className="dm-admin-sr-only">User account management</caption>
                    <thead>
                      <tr>
                        <th scope="col">Name</th>
                        <th scope="col">Email</th>
                        <th scope="col">Role</th>
                        <th scope="col">Status</th>
                        <th scope="col">Created</th>
                        <th scope="col">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userPage.items.map((account) => {
                        const rowBusy = adminUpdatingUserId === account.id;
                        const protectedAccount = account.isBootstrapAdmin || account.id === authUser.id;
                        return (
                          <tr key={account.id}>
                            <th scope="row" data-label="Name">{account.username}</th>
                            <td data-label="Email">{account.email}</td>
                            <td data-label="Role">
                              {account.role}{account.isBootstrapAdmin ? ' · configured' : ''}
                            </td>
                            <td data-label="Status">{account.status}</td>
                            <td data-label="Created">{formatAdminTimestamp(account.createdAt)}</td>
                            <td data-label="Actions">
                              <HStack className="dm-admin-row-actions" gap={2} align="center">
                                <Button
                                  label={`${account.role === 'admin' ? 'Remove administrator role from' : 'Make'} ${account.username}${account.role === 'admin' ? '' : ' an administrator'}`}
                                  variant="secondary"
                                  size="sm"
                                  isDisabled={rowBusy || protectedAccount}
                                  isLoading={rowBusy}
                                  icon={<Icon name="shield" />}
                                  onClick={() => requestAdminChange(account, {
                                    role: account.role === 'admin' ? 'user' : 'admin',
                                  })}
                                >
                                  {account.role === 'admin' ? 'Make user' : 'Make admin'}
                                </Button>
                                <Button
                                  label={`${account.status === 'active' ? 'Suspend' : 'Restore'} ${account.username}`}
                                  variant={account.status === 'active' ? 'ghost' : 'secondary'}
                                  size="sm"
                                  isDisabled={rowBusy || protectedAccount}
                                  icon={<Icon name={account.status === 'active' ? 'lock' : 'check'} />}
                                  onClick={() => requestAdminChange(account, {
                                    status: account.status === 'active' ? 'suspended' : 'active',
                                  })}
                                >
                                  {account.status === 'active' ? 'Suspend' : 'Restore'}
                                </Button>
                                <Button
                                  label={`Delete ${account.username}'s account`}
                                  variant="ghost"
                                  size="sm"
                                  className="dm-admin-delete-button"
                                  isDisabled={rowBusy || protectedAccount}
                                  isLoading={rowBusy}
                                  icon={<Icon name="trash" />}
                                  onClick={() => requestAdminDelete(account)}
                                >
                                  Delete
                                </Button>
                              </HStack>
                            </td>
                          </tr>
                        );
                      })}
                      {userPage.total === 0 && (
                        <tr className="dm-admin-empty-row">
                          <td colSpan={6}>
                            {userQuery
                              ? 'No accounts match that search.'
                              : 'No user accounts have been created.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </section>
                {renderPagination(
                  'user accounts',
                  userPage.page,
                  userPage.totalPages,
                  userPage.total,
                  adminPageSize,
                  setAdminUsersPage
                )}
              </section>
            )}

            {adminSection === 'audit' && (
              <section className="dm-admin-section" aria-labelledby="admin-audit-heading">
                <HStack className="dm-admin-section-heading" justify="between" align="center">
                  <Heading level={3} id="admin-audit-heading">Recent audit events</Heading>
                  <Text type="supporting" color="secondary">
                    Latest {auditEvents.length} events
                  </Text>
                </HStack>
                <HStack className="dm-admin-section-tools" justify="between" align="center">
                  <TextInput
                    containerClassName="dm-admin-search-input"
                    label="Search recent audit events"
                    isLabelHidden
                    type="search"
                    value={adminAuditSearch}
                    onChange={(value) => {
                      setAdminAuditSearch(value);
                      setAdminAuditPage(1);
                    }}
                    placeholder="Event, actor, target, or details"
                    size="md"
                    startIcon="search"
                  />
                  <Text type="supporting" color="secondary" role="status" aria-live="polite">
                    {auditPage.total} matching events
                  </Text>
                </HStack>
                <section className="dm-admin-table-wrap dm-admin-collection-wrap" aria-label="Recent audit events">
                  <table className="dm-admin-table dm-admin-audit-table">
                    <caption className="dm-admin-sr-only">Recent account and administrator events</caption>
                    <thead>
                      <tr>
                        <th scope="col">Time</th>
                        <th scope="col">Event</th>
                        <th scope="col">Actor</th>
                        <th scope="col">Target</th>
                        <th scope="col">Details</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditPage.items.map((event) => (
                        <tr key={event.id}>
                          <td data-label="Time">{formatAdminTimestamp(event.createdAt)}</td>
                          <th scope="row" data-label="Event">{formatAuditEvent(event.event)}</th>
                          <td data-label="Actor">{event.actorName || 'System'}</td>
                          <td data-label="Target">{event.targetName || '—'}</td>
                          <td data-label="Details">
                            {Object.keys(event.details || {}).length
                              ? JSON.stringify(event.details)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                      {auditPage.total === 0 && (
                        <tr className="dm-admin-empty-row">
                          <td colSpan={5}>
                            {auditQuery
                              ? 'No events match that search.'
                              : 'No audit events have been recorded.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </section>
                {renderPagination(
                  'audit events',
                  auditPage.page,
                  auditPage.totalPages,
                  auditPage.total,
                  adminPageSize,
                  setAdminAuditPage
                )}
              </section>
            )}

            {adminSection === 'messages' && (
              <section className="dm-admin-section" aria-labelledby="admin-messages-heading">
                <HStack className="dm-admin-section-heading" justify="between" align="center">
                  <Heading level={3} id="admin-messages-heading">Saved messages</Heading>
                  <Text type="supporting" color="secondary">
                    {messageTotal} {adminMessagesSearch.trim() ? 'matching messages' : 'messages'}
                  </Text>
                </HStack>
                <TextInput
                  containerClassName="dm-admin-search-input"
                  label="Search saved messages"
                  isLabelHidden
                  type="search"
                  value={adminMessagesSearch}
                  onChange={(value) => {
                    setAdminMessagesSearch(value);
                    setAdminMessagePage(1);
                  }}
                  placeholder="Search message text or participants"
                  size="md"
                  startIcon="search"
                  maxLength={100}
                />
                <section className="dm-admin-table-wrap dm-admin-collection-wrap" aria-label="Saved chat messages">
                  <table className="dm-admin-table dm-admin-messages-table">
                    <caption className="dm-admin-sr-only">Persisted chat messages and conversation participants</caption>
                    <thead>
                      <tr>
                        <th scope="col">Time</th>
                        <th scope="col">From</th>
                        <th scope="col">To</th>
                        <th scope="col">Message</th>
                        <th scope="col">Conversation</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adminMessagesLoading && !adminMessages ? (
                        <tr className="dm-admin-empty-row">
                          <td colSpan={5}>Loading saved messages…</td>
                        </tr>
                      ) : !adminMessages ? (
                        <tr className="dm-admin-empty-row">
                          <td colSpan={5}>Saved messages could not be loaded.</td>
                        </tr>
                      ) : savedMessages.map((message) => (
                        <tr key={message.id}>
                          <td data-label="Time">{formatAdminTimestamp(message.timestamp)}</td>
                          <th scope="row" data-label="From">{message.senderName}</th>
                          <td data-label="To">{message.recipientName}</td>
                          <td data-label="Message">{message.text}</td>
                          <td data-label="Conversation">
                            {message.senderId && message.recipientId ? (
                              <Button
                                label={`View or export conversation between ${message.senderName} and ${message.recipientName}`}
                                variant="secondary"
                                size="sm"
                                isLoading={adminExportMessageId === message.id}
                                isDisabled={Boolean(adminExportMessageId)}
                                onClick={() => openAdminConversationExport(message)}
                                icon={<Icon name="download" />}
                              >
                                View / export
                              </Button>
                            ) : (
                              <Text type="supporting" color="secondary">Unavailable for deleted account</Text>
                            )}
                          </td>
                        </tr>
                      ))}
                      {adminMessages && savedMessages.length === 0 && (
                        <tr className="dm-admin-empty-row">
                          <td colSpan={5}>
                            {adminMessagesSearch.trim()
                              ? 'No messages match that search.'
                              : 'No saved messages yet. New conversations will appear here after they are sent.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </section>
                {renderPagination(
                  'saved messages',
                  messagePage,
                  messageTotalPages,
                  messageTotal,
                  messagePageSize,
                  setAdminMessagePage,
                  adminMessagesLoading
                )}
              </section>
            )}
          </>
        ) : (
          <Text className="dm-admin-loading" role="status">Administration data is unavailable.</Text>
        )}

        <dialog
          ref={adminDialogRef}
          className="dm-admin-confirm-dialog"
          aria-labelledby="admin-confirm-heading"
          onClose={() => setAdminAction(null)}
        >
          <VStack gap={4}>
            <VStack gap={2}>
              <Heading level={1} id="admin-confirm-heading">
                {adminAction?.action === 'delete' ? 'Delete account?' : 'Confirm account change'}
              </Heading>
              <Text>
                {adminAction?.action === 'delete'
                  ? `Permanently delete ${adminAction.account.username} and end their active sessions? This cannot be undone.`
                  : adminAction?.changes?.status === 'suspended'
                    ? `Suspend ${adminAction.account.username}? Their sessions will end and they will be signed out.`
                    : adminAction?.changes?.status === 'active'
                      ? `Restore ${adminAction.account.username}’s account access?`
                      : adminAction?.changes?.role === 'admin'
                        ? `Grant administrator access to ${adminAction.account.username}?`
                        : `Remove administrator access from ${adminAction?.account.username}?`}
              </Text>
            </VStack>
            <HStack justify="end" gap={2}>
              <Button
                label="Cancel account change"
                variant="secondary"
                autoFocus
                icon={<Icon name="close" />}
                onClick={() => adminDialogRef.current?.close()}
              >
                Cancel
              </Button>
              <Button
                label={adminAction?.action === 'delete' ? 'Confirm account deletion' : 'Confirm account change'}
                variant="primary"
                className={adminAction?.action === 'delete' ? 'dm-admin-delete-confirm' : ''}
                icon={<Icon name="check" />}
                onClick={confirmAdminChange}
              >
                Confirm
              </Button>
            </HStack>
          </VStack>
        </dialog>
        <dialog
          ref={adminExportDialogRef}
          className="dm-export-dialog"
          aria-labelledby="admin-conversation-export-heading"
          onClose={() => setAdminExportConversation(null)}
        >
          {adminExportConversation && (
            <VStack gap={4}>
              <HStack className="dm-export-dialog-heading" justify="between" align="start">
                <VStack gap={1}>
                  <Heading level={1} id="admin-conversation-export-heading">Conversation history</Heading>
                  <Text type="supporting" color="secondary">
                    {adminExportConversation.participants.map((participant) => participant.username).join(' · ')}
                    {' · '}{adminExportConversation.messages.length} messages
                  </Text>
                </VStack>
                <Button
                  label="Close conversation history"
                  variant="ghost"
                  size="sm"
                  isIconOnly
                  icon={<Icon name="close" />}
                  onClick={() => adminExportDialogRef.current?.close()}
                />
              </HStack>
              <ol className={`dm-export-message-list dm-message-size-${messageFontSize} dm-message-font-${messageFontFamily}`}>
                {adminExportConversation.messages.map((message) => (
                  <li key={message.id} className="dm-export-message">
                    <Text type="label">{message.username}</Text>
                    <Text type="supporting" color="secondary">
                      {new Date(message.timestamp).toLocaleString()}
                      {message.editedAt ? ' · Edited' : ''}
                    </Text>
                    <p>{message.text}</p>
                  </li>
                ))}
              </ol>
              <HStack justify="end" gap={2}>
                <Button
                  label="Download conversation transcript"
                  variant="primary"
                  icon={<Icon name="download" />}
                  onClick={downloadAdminConversation}
                >
                  Export transcript
                </Button>
              </HStack>
            </VStack>
          )}
        </dialog>
      </main>
    );
  }

  if (authLoading) {
    return (
      <section className="dm-loading-screen" role="status" aria-live="polite">
        <ConnectionMark className="is-connected" />
        <Text>Checking your account…</Text>
      </section>
    );
  }

  if (!authUser) {
    return (
      <section className="dm-auth-page">
        <header className="dm-auth-header">
          <a className="dm-brand-link" href="/" aria-label="Realtime Lab home">
            <ConnectionMark />
            <VStack gap={0}>
              <Text type="label">Realtime Lab</Text>
              <Text type="supporting" color="secondary">A clear line to your people</Text>
            </VStack>
          </a>
          <HStack className="dm-auth-header-actions" gap={3} align="center">
            <HStack className="dm-server-status" gap={2} align="center" role="status">
              <ConnectionMark className={healthReachable ? 'is-connected' : 'is-disconnected'} />
              <Text type="supporting">
                {healthReachable ? 'Service online' : 'Checking service'}
              </Text>
            </HStack>
            <Button
              label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              variant="ghost"
              isIconOnly
              icon={<Icon name={darkMode ? 'sun' : 'moon'} />}
              onClick={onToggleTheme}
            />
          </HStack>
        </header>

        <section className="dm-auth-layout" aria-labelledby="welcome-title">
          <section className="dm-auth-story">
            <ConnectionMark className="dm-auth-story-mark is-connected" />
            <Heading level={1} id="welcome-title">
              See the person on the other end.
            </Heading>
            <Text className="dm-auth-description">
              Keep your conversations close and your calls clear. Invite people you know,
              then meet face to face with both cameras in view.
            </Text>
            <ul className="dm-auth-highlights">
              <li>
                <Icon name="video" />
                <Text>Two camera views, one shared call</Text>
              </li>
              <li>
                <Icon name="lock" />
                <Text>Contacts stay private and invitation-only</Text>
              </li>
              <li>
                <Icon name="messages" />
                <Text>Message history is saved for connected contacts</Text>
              </li>
            </ul>
            {inviteToken && (
              <Text className="dm-invite-context" type="supporting">
                You have an invitation link. Sign in or create an account with the invited email to connect.
              </Text>
            )}
          </section>

          <Card className="dm-auth-card" padding={0}>
            <form
              className="dm-auth-form"
              onSubmit={submitAuthentication}
              onBlurCapture={(event) => {
                if (event.target.name === 'name') setDisplayNameTouched(true);
                if (event.target.name === 'email') setAuthEmailTouched(true);
                if (['password', 'new-password'].includes(event.target.name)) {
                  setAuthPasswordTouched(true);
                }
                if (event.target.name === 'confirm-password') {
                  setAuthConfirmPasswordTouched(true);
                }
              }}
              aria-labelledby="auth-form-title"
            >
              <VStack className="dm-auth-form-heading" gap={2}>
                <Heading level={2} id="auth-form-title">
                  {authMode === 'register'
                    ? 'Create your account'
                    : authMode === 'forgot'
                      ? 'Reset your password'
                      : authMode === 'reset'
                        ? 'Choose a new password'
                        : 'Welcome back'}
                </Heading>
                <Text type="supporting" color="secondary">
                  {authMode === 'register'
                    ? 'Your name and email help your contacts recognize you.'
                    : authMode === 'forgot'
                      ? 'Enter your email and we’ll send a one-use reset link if an account exists.'
                      : authMode === 'reset'
                        ? 'Choose a new password for your account.'
                        : 'Sign in to find your contacts and continue.'}
                </Text>
              </VStack>
              {authMode === 'register' && (
                <TextInput
                  label="Display name"
                  value={displayName}
                  onChange={(value) => {
                    setDisplayName(value);
                    setDisplayNameTouched(false);
                  }}
                  placeholder="Enter your display name"
                  maxLength={30}
                  autoComplete="name"
                  hasAutoFocus={!isMobileViewport && !inviteToken}
                  isDisabled={authSubmitting}
                  isRequired
                  htmlName="name"
                  status={
                    displayNameTouched && !displayName.trim()
                      ? { type: 'error', message: 'Enter a display name.' }
                      : undefined
                  }
                />
              )}
              {authMode !== 'reset' && (
                <TextInput
                  label="Email address"
                  type="email"
                  value={authEmail}
                  onChange={(value) => {
                    setAuthEmail(value);
                    setAuthEmailTouched(false);
                  }}
                  placeholder="name@example.com"
                  maxLength={254}
                  autoComplete={authMode === 'login' ? 'username' : 'email'}
                  autoCapitalize="none"
                  hasAutoCorrect={false}
                  hasSpellCheck={false}
                  hasAutoFocus={!isMobileViewport && (authMode !== 'register' || Boolean(inviteToken))}
                  isDisabled={authSubmitting}
                  isRequired
                  htmlName="email"
                  enterKeyHint="next"
                  inputMode="email"
                  status={
                    authEmailTouched && !authEmail.trim()
                      ? { type: 'error', message: 'Enter your email address.' }
                      : authEmailTouched && !authEmail.includes('@')
                        ? { type: 'error', message: 'Enter an email address in the format you@example.com.' }
                        : undefined
                  }
                />
              )}
              {authMode !== 'forgot' && (
                <AuthPasswordField
                  label={authMode === 'reset' ? 'New password' : 'Password'}
                  value={authPassword}
                  onChange={(value) => {
                    setAuthPassword(value);
                    setAuthPasswordTouched(false);
                  }}
                  placeholder={
                    authMode === 'login'
                      ? 'Enter your password'
                      : authMode === 'register'
                        ? 'Create a password'
                        : 'Create a new password'
                  }
                  minLength={['register', 'reset'].includes(authMode)
                    ? PASSWORD_MIN_LENGTH
                    : undefined}
                  maxLength={PASSWORD_MAX_LENGTH}
                  autoComplete={['register', 'reset'].includes(authMode)
                    ? 'new-password'
                    : 'current-password'}
                  description={['register', 'reset'].includes(authMode)
                    ? PASSWORD_POLICY_MESSAGE
                    : undefined}
                  isVisible={showAuthPassword}
                  onToggleVisibility={() => setShowAuthPassword((visible) => !visible)}
                  isDisabled={authSubmitting}
                  htmlName={authMode === 'reset' ? 'new-password' : 'password'}
                  enterKeyHint="next"
                  status={
                    authPasswordTouched && !authPassword
                      ? { type: 'error', message: 'Enter your password.' }
                      : authPasswordTouched
                        && ['register', 'reset'].includes(authMode)
                        && !meetsPasswordPolicy(authPassword)
                        ? { type: 'error', message: getPasswordPolicyError(authPassword) }
                        : undefined
                  }
                />
              )}
              {['register', 'reset'].includes(authMode) && (
                <AuthPasswordField
                  label="Confirm password"
                  value={authConfirmPassword}
                  onChange={(value) => {
                    setAuthConfirmPassword(value);
                    setAuthConfirmPasswordTouched(false);
                  }}
                  placeholder={authMode === 'reset'
                    ? 'Re-enter your new password'
                    : 'Re-enter your password'}
                  maxLength={PASSWORD_MAX_LENGTH}
                  autoComplete="new-password"
                  isVisible={showAuthConfirmPassword}
                  onToggleVisibility={() => setShowAuthConfirmPassword((visible) => !visible)}
                  isDisabled={authSubmitting}
                  htmlName="confirm-password"
                  enterKeyHint="go"
                  status={
                    authConfirmPasswordTouched
                    && authPassword !== authConfirmPassword
                      ? { type: 'error', message: 'Passwords do not match.' }
                      : undefined
                  }
                />
              )}
              {authNotice && (
                <Text
                  className={`dm-auth-notice${authNoticeKind === 'status' ? ' is-status' : ''}`}
                  role={authNoticeKind === 'status' ? 'status' : 'alert'}
                >
                  {authNotice}
                </Text>
              )}
              <Button
                label={
                  authMode === 'register'
                    ? 'Create account'
                    : authMode === 'forgot'
                      ? 'Send reset link'
                      : authMode === 'reset'
                        ? 'Save new password'
                        : 'Sign in'
                }
                icon={(
                  <Icon
                    name={
                      authMode === 'register'
                        ? 'plus'
                        : authMode === 'forgot'
                          ? 'send'
                          : authMode === 'reset'
                            ? 'check'
                            : 'arrow'
                    }
                  />
                )}
                variant="primary"
                type="submit"
                width="100%"
                isDisabled={
                  authSubmitting
                }
                isLoading={authSubmitting}
              >
                {authMode === 'register'
                  ? 'Create account'
                  : authMode === 'forgot'
                    ? 'Send reset link'
                    : authMode === 'reset'
                      ? 'Save new password'
                      : 'Sign in'}
              </Button>
              {googleSignInEnabled && ['login', 'register'].includes(authMode) && (
                <a
                  className="dm-auth-google"
                  href={`/api/auth/google${inviteToken ? `?invite=${encodeURIComponent(inviteToken)}` : ''}`}
                >
                  {authMode === 'login' ? 'Sign in with Google' : 'Continue with Google'}
                </a>
              )}
              {authMode === 'login' && (
                <Button
                  label="Forgot password"
                  variant="ghost"
                  size="sm"
                  type="button"
                  icon={<Icon name="lock" />}
                  onClick={() => {
                    setAuthMode('forgot');
                    setAuthNotice('');
                    setAuthNoticeKind('error');
                    setShowAuthPassword(false);
                    setShowAuthConfirmPassword(false);
                  }}
                >
                  Forgot password?
                </Button>
              )}
              {['login', 'register'].includes(authMode) ? (
                <HStack className="dm-auth-switch" gap={2} align="center">
                  <Text type="supporting" color="secondary">
                    {authMode === 'register' ? 'Already have an account?' : 'New to Realtime Lab?'}
                  </Text>
                  <Button
                    label={authMode === 'register' ? 'Switch to sign in' : 'Create an account'}
                    variant="ghost"
                    size="sm"
                    type="button"
                    icon={<Icon name={authMode === 'register' ? 'arrow' : 'plus'} />}
                    onClick={() => {
                      setAuthMode((mode) => mode === 'register' ? 'login' : 'register');
                      setAuthConfirmPassword('');
                      setAuthConfirmPasswordTouched(false);
                      setShowAuthPassword(false);
                      setShowAuthConfirmPassword(false);
                      setAuthNotice('');
                      setAuthNoticeKind('error');
                    }}
                  >
                    {authMode === 'register' ? 'Sign in' : 'Create account'}
                  </Button>
                </HStack>
              ) : (
                <Button
                  label="Back to sign in"
                  variant="ghost"
                  size="sm"
                  type="button"
                  icon={<Icon name="arrowLeft" />}
                  onClick={() => {
                    setAuthMode('login');
                    setAuthPassword('');
                    setAuthConfirmPassword('');
                    setShowAuthPassword(false);
                    setShowAuthConfirmPassword(false);
                    setAuthNotice('');
                    setAuthNoticeKind('error');
                  }}
                >
                  Back to sign in
                </Button>
              )}
              <Text className="dm-auth-footnote" type="supporting" color="secondary">
                Passwords are protected with a one-way hash. Reset links expire after 15 minutes.
              </Text>
            </form>
          </Card>
        </section>

        <footer className="dm-auth-footer">
          <Text type="supporting" color="secondary">
            Messages are saved on this server. Calls require HTTPS or localhost.
          </Text>
          <a href="/healthz">Service status</a>
        </footer>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="dm-loading-screen" role="status" aria-live="polite">
        <ConnectionMark className={connected ? 'is-connected' : 'is-disconnected'} />
        <Text>{connected ? 'Loading your contacts…' : 'Connecting securely…'}</Text>
        <Text type="supporting" color="secondary">{notice || transport}</Text>
      </section>
    );
  }

  const callInProgress = voiceCall.status !== 'idle';
  const showCallView = callInProgress
    && voiceCall.status !== 'incoming'
    && !showChatDuringCall;

  return (
    <section className="dm-app-frame">
      <section className="dm-chat-window">
        <section
          className={`dm-chat-shell${contactsCollapsed ? ' is-contacts-collapsed' : ''}${mobileContactsOpen ? ' is-mobile-contacts-open' : ''}${adminView ? ' is-admin-view' : ''}`}
        >
          <nav className="dm-primary-rail" aria-label="Workspace navigation">
            <a className="dm-primary-brand" href="/" aria-label="Realtime Lab">
              <ConnectionMark />
            </a>
            <Button
              label="Messages"
              tooltip="Messages"
              variant="primary"
              isIconOnly
              className={`dm-primary-nav-button${adminView ? '' : ' is-current'}`}
              icon={<Icon name="messages" />}
              onClick={() => {
                setAdminView(false);
                setAdminExportConversation(null);
                setAdminExportMessageId(null);
                setSelectedPeer(null);
                selectedPeerId.current = null;
                setShowChatDuringCall(false);
                if (isMobileViewport) setMobileContactsOpen(true);
              }}
            />
            <Button
              label="Invite a contact"
              tooltip="Invite a contact"
              variant="ghost"
              isIconOnly
              className="dm-primary-nav-button"
              icon={<Icon name="plus" />}
              onClick={() => {
                setInvitePanelOpen(true);
                setMobileContactsOpen(true);
              }}
            />
            {authUser.role === 'admin' && (
              <Button
                label="Administration"
                tooltip={voiceCall.status === 'idle' ? 'Administration' : 'Finish the call before opening administration'}
                variant="ghost"
                isIconOnly
                isDisabled={voiceCall.status !== 'idle'}
                className={`dm-primary-nav-button${adminView ? ' is-current' : ''}`}
                icon={<Icon name="shield" />}
                onClick={() => {
                  setAdminView(true);
                  setMobileContactsOpen(false);
                }}
              />
            )}
            <footer className="dm-primary-rail-footer">
              <Button
                label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
                tooltip={darkMode ? 'Light mode' : 'Dark mode'}
                variant="ghost"
                isIconOnly
                className="dm-primary-nav-button"
                icon={<Icon name={darkMode ? 'sun' : 'moon'} />}
                onClick={onToggleTheme}
              />
              <Avatar name={user.username} size="sm" tooltip={false} />
              <Button
                label="Sign out"
                tooltip="Sign out"
                variant="ghost"
                isIconOnly
                className="dm-primary-nav-button"
                icon={<Icon name="logout" />}
                onClick={signOut}
              />
            </footer>
          </nav>

          <button
            type="button"
            className="dm-sidebar-backdrop"
            aria-label="Close contacts"
            onClick={() => setMobileContactsOpen(false)}
          />

          <aside
            ref={mobileContactsRef}
            className="dm-sidebar"
            id="people-list"
            aria-label="Private contacts"
            role={isMobileViewport && mobileContactsOpen ? 'dialog' : undefined}
            aria-modal={isMobileViewport && mobileContactsOpen ? 'true' : undefined}
            tabIndex={isMobileViewport && mobileContactsOpen ? -1 : undefined}
          >
            <VStack className="dm-sidebar-content" gap={4}>
              <header className="dm-sidebar-header">
                <VStack className="dm-sidebar-brand-copy" gap={0}>
                  <Heading level={3}>Your people</Heading>
                  <Text type="supporting" color="secondary">Private contacts</Text>
                </VStack>
                <Button
                  label="Invite a contact"
                  variant="primary"
                  size="sm"
                  className="dm-sidebar-invite"
                  icon={<Icon name="plus" />}
                  onClick={() => setInvitePanelOpen((open) => !open)}
                >
                  Invite
                </Button>
                <Button
                  label="Close contacts"
                  variant="ghost"
                  size="sm"
                  className="dm-sidebar-close-mobile"
                  isIconOnly
                  icon={<Icon name="close" />}
                  onClick={() => setMobileContactsOpen(false)}
                />
              </header>

              <section className="dm-contact-section" aria-label="Contacts">
                <HStack className="dm-section-heading" justify="between" align="center">
                  <Heading level={5}>Contacts</Heading>
                  <HStack className="dm-online-count" gap={2} align="center">
                    <ConnectionMark className={connected ? 'is-connected' : 'is-disconnected'} />
                    <Text type="supporting" color="secondary">{onlineContactCount} online</Text>
                  </HStack>
                </HStack>
                <TextInput
                  label="Search your contacts"
                  isLabelHidden
                  type="search"
                  value={search}
                  onChange={setSearch}
                  placeholder="Find a contact"
                  size="md"
                  startIcon="search"
                />
                <ul className="dm-contact-list">
                  {contacts.map((contact) => {
                    const unread = unreadByPeer[contact.id] || 0;
                    const selected = selectedPeer?.id === contact.id;
                    const lastMessage = messagesByPeer[contact.id]?.slice(-1)[0]?.text;
                    return (
                      <li key={contact.id}>
                        <Button
                          label={`Open conversation with ${contact.username}`}
                          variant={selected ? 'secondary' : 'ghost'}
                          width="100%"
                          className={`dm-contact-button${selected ? ' is-selected' : ''}`}
                          tooltip={contactsCollapsed ? contact.username : undefined}
                          onClick={() => openConversation(contact)}
                        >
                          <HStack className="dm-contact-row" gap={3} align="center">
                            <HStack className="dm-avatar-wrap" gap={0}>
                              <Avatar name={contact.username} size="md" tooltip={false} />
                              <Text
                                className={`dm-presence${contact.isOnline ? ' is-online' : ''}`}
                                aria-label={contact.isOnline ? 'Online' : 'Offline'}
                              />
                            </HStack>
                            <VStack className="dm-contact-copy" gap={0}>
                              <Text type="label" maxLines={1}>{contact.username}</Text>
                              <Text type="supporting" color="secondary" maxLines={1}>
                                {lastMessage || (contact.isOnline ? 'Available to talk' : 'Offline')}
                              </Text>
                            </VStack>
                            {unread > 0 && (
                              <Text className="dm-unread-count" aria-label={`${unread} unread messages`}>
                                {unread}
                              </Text>
                            )}
                          </HStack>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                {contacts.length === 0 && (
                  <Text className="dm-no-contacts" type="supporting" color="secondary">
                    {search
                      ? 'No contacts match that search.'
                      : 'No contacts yet. Invite someone by email to start a private connection.'}
                  </Text>
                )}
              </section>

              <section className="dm-invitation-section" aria-labelledby="invitation-title">
                <HStack className="dm-section-heading" justify="between" align="center">
                  <Heading level={5} id="invitation-title">Invitations</Heading>
                  {incomingInvitations.length > 0 && (
                    <Text className="dm-invitation-count" aria-label={`${incomingInvitations.length} incoming invitations`}>
                      {incomingInvitations.length}
                    </Text>
                  )}
                </HStack>

                {invitePanelOpen && (
                  <form className="dm-invite-form" onSubmit={createInvitation}>
                    <TextInput
                      label="Invite by email"
                      type="email"
                      value={inviteEmail}
                      onChange={setInviteEmail}
                      placeholder="person@example.com"
                      autoComplete="email"
                      maxLength={254}
                      isDisabled={inviteSubmitting}
                      required
                    />
                    <Button
                      label="Create private invitation link"
                      variant="secondary"
                      type="submit"
                      width="100%"
                      isDisabled={!inviteEmail.trim() || inviteSubmitting}
                      isLoading={inviteSubmitting}
                      icon={<Icon name="link" />}
                    >
                      Create link
                    </Button>
                    <Text type="supporting" color="secondary">
                      No email is sent. Copy the link and share it directly; it expires in seven days.
                    </Text>
                    {inviteLink && (
                      <section className="dm-share-link" aria-label="Invitation link">
                        <a href={inviteLink} className="dm-share-link-text">{inviteLink}</a>
                        <Button
                          label={inviteCopied ? 'Invitation link copied' : 'Copy invitation link'}
                          variant="ghost"
                          size="sm"
                          className="dm-copy-invite"
                          isIconOnly
                          icon={<Icon name={inviteCopied ? 'check' : 'copy'} />}
                          onClick={copyInvitationLink}
                        />
                      </section>
                    )}
                  </form>
                )}

                <ul className="dm-invitation-list">
                  {incomingInvitations.map((item) => (
                    <li key={item.id} className="dm-invitation-item">
                      <VStack gap={1}>
                        <Text type="label">{item.inviterName} invited you</Text>
                        <Text type="supporting" color="secondary">Connect to start chatting or calling.</Text>
                      </VStack>
                      <HStack gap={2} align="center">
                        <Button
                          label={`Accept invitation from ${item.inviterName}`}
                          variant="primary"
                          size="sm"
                          icon={<Icon name="check" />}
                          onClick={() => acceptInvitation(item.id)}
                        >
                          Accept
                        </Button>
                        <Button
                          label={`Decline invitation from ${item.inviterName}`}
                          variant="ghost"
                          size="sm"
                          icon={<Icon name="close" />}
                          onClick={() => declineInvitation(item.id)}
                        >
                          Decline
                        </Button>
                      </HStack>
                    </li>
                  ))}
                  {outgoingInvitations.map((item) => (
                    <li key={item.id} className="dm-invitation-item is-outgoing">
                      <VStack gap={1}>
                        <Text type="label">{item.inviteeName || item.email}</Text>
                        <Text type="supporting" color="secondary">Invitation pending</Text>
                      </VStack>
                      <Text className="dm-pending-mark" type="supporting" aria-label="Pending">
                        Pending
                      </Text>
                    </li>
                  ))}
                  {invitations.length === 0 && !invitePanelOpen && (
                    <li>
                      <Text type="supporting" color="secondary">
                        No invitations yet.
                      </Text>
                    </li>
                  )}
                </ul>
              </section>

              <footer className="dm-profile">
                <Avatar name={user.username} size="md" tooltip={false} />
                <VStack className="dm-profile-copy" gap={0}>
                  <Text type="label">{user.username}</Text>
                  <Text type="supporting" color="secondary">{authUser.email}</Text>
                </VStack>
              </footer>
            </VStack>
          </aside>

          <section
            className="dm-conversation"
            aria-label={adminView ? 'Administration workspace' : 'Conversation workspace'}
          >
            {adminView ? renderAdminDashboard() : (
              <>
            <header className="dm-conversation-header">
              <HStack className="dm-conversation-heading" justify="between" align="center">
                <HStack className="dm-conversation-person" gap={3} align="center">
                  <Button
                    label={mobileContactsOpen ? 'Hide contacts' : `Show contacts, ${onlineContactCount} online`}
                    variant="ghost"
                    size="sm"
                    className="dm-mobile-contact-toggle"
                    isIconOnly
                    aria-expanded={mobileContactsOpen}
                    aria-controls="people-list"
                    icon={<Icon name={mobileContactsOpen ? 'close' : 'menu'} />}
                    onClick={() => setMobileContactsOpen((open) => !open)}
                  />
                  <Button
                    label={contactsCollapsed ? 'Expand contacts' : 'Collapse contacts'}
                    tooltip={contactsCollapsed ? 'Expand contacts' : 'Collapse contacts'}
                    variant="ghost"
                    size="sm"
                    className="dm-desktop-contact-toggle"
                    isIconOnly
                    aria-expanded={!contactsCollapsed}
                    aria-controls="people-list"
                    icon={<Icon name="people" />}
                    onClick={() => setContactsCollapsed((collapsed) => !collapsed)}
                  />
                  {selectedPeer ? (
                    <>
                      <HStack className="dm-peer-avatar" gap={0}>
                        <Avatar name={selectedPeer.username} size="md" tooltip={false} />
                        <Text
                          className={`dm-presence${selectedPeerOnline ? ' is-online' : ''}`}
                          aria-label={selectedPeerOnline ? 'Online' : 'Offline'}
                        />
                      </HStack>
                      <VStack className="dm-conversation-peer" gap={0}>
                        <Heading level={4}>{selectedPeer.username}</Heading>
                        <Text type="supporting" color="secondary">
                          {selectedPeerOnline ? 'Online · private contact' : 'Offline · messages unavailable'}
                        </Text>
                      </VStack>
                    </>
                  ) : (
                    <VStack gap={0}>
                      <Heading level={4}>Your messages</Heading>
                      <Text type="supporting" color="secondary">
                        Choose a private contact or send an invitation
                      </Text>
                    </VStack>
                  )}
                </HStack>
                <HStack className="dm-header-actions" gap={2} align="center">
                  {selectedPeer && voiceCall.status === 'idle' && (
                    <>
                      <Button
                        label={`Start voice call with ${selectedPeer.username}`}
                        variant="secondary"
                        size="sm"
                        className="dm-header-call"
                        isIconOnly={isPhoneViewport}
                        isDisabled={!selectedPeerOnline || !connected || !rtcConfig}
                        onClick={() => startCall('audio')}
                        icon={<Icon name="phone" />}
                      >
                        Audio
                      </Button>
                      {hasCamera && (
                        <Button
                          label={`Start video call with ${selectedPeer.username}`}
                          variant="primary"
                          size="sm"
                          className="dm-header-call"
                          isIconOnly={isPhoneViewport}
                          isDisabled={!selectedPeerOnline || !connected || !rtcConfig}
                          onClick={() => startCall('video')}
                          icon={<Icon name="video" />}
                        >
                          Video
                        </Button>
                      )}
                    </>
                  )}
                  {callInProgress && voiceCall.status !== 'incoming' && (
                    <Button
                      label={showChatDuringCall ? 'Return to call' : 'Open conversation'}
                      variant="secondary"
                      size="sm"
                      icon={<Icon name={showChatDuringCall ? 'video' : 'messages'} />}
                      onClick={() => setShowChatDuringCall((visible) => !visible)}
                    >
                      {showChatDuringCall ? 'Return to call' : 'Open chat'}
                    </Button>
                  )}
                  <HStack className="dm-connection-status" gap={2} align="center" role="status">
                    <ConnectionMark className={connected ? 'is-connected' : 'is-disconnected'} />
                    <Text type="supporting" color="secondary">
                      {connected ? transport : 'Reconnecting'}
                    </Text>
                  </HStack>
                  <Button
                    label="Sign out"
                    variant="ghost"
                    size="sm"
                    className="dm-header-signout"
                    isIconOnly
                    icon={<Icon name="logout" />}
                    onClick={signOut}
                  />
                </HStack>
              </HStack>
            </header>

            {callInProgress && (
              <section className={`dm-call-banner${voiceCall.status === 'incoming' ? ' is-incoming' : ''}`} aria-live="polite">
                <HStack className="dm-call-banner-copy" gap={3} align="center">
                  <ConnectionMark className={connected ? 'is-connected' : 'is-disconnected'} />
                  <VStack gap={0}>
                    <Text type="label">{callStatusText()}</Text>
                    <Text type="supporting" color="secondary">
                      {voiceCall.status === 'incoming'
                        ? `${voiceCall.mediaType === 'video' ? 'Video' : 'Voice'} call from a private contact`
                        : 'Use the controls below to manage your call'}
                    </Text>
                  </VStack>
                </HStack>
                <HStack className="dm-call-banner-actions" gap={2} align="center">
                  {voiceCall.status === 'incoming' && (
                    <>
                      <Button
                        label={`Answer ${voiceCall.peerName}'s ${voiceCall.mediaType} call`}
                        variant="primary"
                        size="sm"
                        icon={<Icon name="phone" />}
                        isDisabled={!connected || !rtcConfig}
                        onClick={answerVoiceCall}
                      >
                        Answer
                      </Button>
                      <Button
                        label="Decline call"
                        variant="ghost"
                        size="sm"
                        className="dm-decline-call"
                        icon={<Icon name="endCall" />}
                        onClick={() => finishVoiceCall('declined')}
                      >
                        Decline
                      </Button>
                    </>
                  )}
                  {voiceCall.status !== 'incoming' && showChatDuringCall && (
                    <Button
                      label="Return to call"
                      variant="secondary"
                      size="sm"
                      icon={<Icon name="video" />}
                      onClick={() => setShowChatDuringCall(false)}
                    >
                      Return to call
                    </Button>
                  )}
                </HStack>
              </section>
            )}

            {showCallView && voiceCall.mediaType === 'video' && (
              <section className="dm-video-call" aria-label={`Video call with ${voiceCall.peerName}`}>
                <section className="dm-video-stage">
                  <figure className="dm-video-tile dm-video-remote-tile">
                    {!remoteVideoStream && (
                      <VStack className="dm-video-placeholder" gap={3} align="center">
                        <Avatar name={voiceCall.peerName} size="lg" tooltip={false} />
                        <Text type="supporting">
                          {voiceCall.status === 'ringing'
                            ? `Waiting for ${voiceCall.peerName} to answer…`
                            : `Waiting for ${voiceCall.peerName}’s video…`}
                        </Text>
                      </VStack>
                    )}
                    <video
                      ref={remoteVideoRef}
                      className="dm-video-remote"
                      playsInline
                      autoPlay
                      aria-label={`${voiceCall.peerName} camera feed`}
                    />
                    <figcaption className="dm-video-label">
                      <Avatar name={voiceCall.peerName} size="sm" tooltip={false} />
                      <Text type="label">{voiceCall.peerName}</Text>
                    </figcaption>
                  </figure>

                  <figure className="dm-video-tile dm-video-local-tile">
                    {isMobileViewport && voiceCall.status === 'active' && localVideoStream && (
                      <Button
                        label={`Switch to ${voiceCall.cameraFacingMode === 'user' ? 'rear' : 'front'} camera`}
                        tooltip={`Switch to ${voiceCall.cameraFacingMode === 'user' ? 'rear' : 'front'} camera`}
                        variant="secondary"
                        size="md"
                        className="dm-camera-switch"
                        isIconOnly
                        isDisabled={cameraSwitching}
                        isLoading={cameraSwitching}
                        icon={<Icon name="cameraSwitch" />}
                        onClick={switchCallCamera}
                      />
                    )}
                    {localVideoStream ? (
                      <video
                        ref={localVideoRef}
                        className="dm-video-local"
                        autoPlay
                        muted
                        playsInline
                        aria-label="Your camera feed"
                      />
                    ) : (
                      <VStack className="dm-video-placeholder" gap={3} align="center">
                        <Avatar name={user.username} size="lg" tooltip={false} />
                        <Text type="supporting">
                          {voiceCall.status === 'preparing'
                            ? 'Starting your camera…'
                            : 'Your camera is unavailable'}
                        </Text>
                      </VStack>
                    )}
                    {voiceCall.cameraOff && (
                      <Text className="dm-camera-off" type="supporting">Camera off</Text>
                    )}
                    <figcaption className="dm-video-label">
                      <Avatar name={user.username} size="sm" tooltip={false} />
                      <Text type="label">You</Text>
                    </figcaption>
                  </figure>
                </section>
              </section>
            )}

            {showCallView && voiceCall.mediaType === 'audio' && (
              <section className="dm-audio-call" aria-label={`Voice call with ${voiceCall.peerName}`}>
                <ConnectionMark className={connected ? 'is-connected' : 'is-disconnected'} />
                <Avatar name={voiceCall.peerName} size="lg" tooltip={false} />
                <Heading level={3}>{voiceCall.peerName}</Heading>
                <Text type="supporting" color="secondary">{callStatusText()}</Text>
                {!rtcConfig?.turnConfigured && (
                  <Text className="dm-network-note" type="supporting">
                    TURN is not configured. Calls may not connect on restricted networks.
                  </Text>
                )}
              </section>
            )}

            <audio
              ref={remoteAudioRef}
              className="dm-remote-audio"
              autoPlay
              playsInline
              aria-hidden="true"
            />

            {selectedPeer && !showCallView ? (
              <>
                <ol
                  className={`dm-message-list dm-message-size-${messageFontSize} dm-message-font-${messageFontFamily}`}
                  ref={messageListRef}
                  aria-live="polite"
                >
                  {currentMessages.length === 0 ? (
                    <li className="dm-message-empty">
                      <Card className="dm-empty-card" padding={6}>
                        <VStack gap={3} align="center">
                          <Avatar name={selectedPeer.username} size="lg" tooltip={false} />
                          <Heading level={4}>Say hello to {selectedPeer.username}</Heading>
                          <Text type="supporting" color="secondary">
                            Start a private conversation. Conversation history is saved for administrator review.
                          </Text>
                        </VStack>
                      </Card>
                    </li>
                  ) : currentMessages.map((message) => {
                    const ownMessage = message.userId === user.id;
                    return (
                      <li
                        key={message.id}
                        className={`dm-message${ownMessage ? ' is-own' : ''}`}
                      >
                        {!ownMessage && <Avatar name={message.username} size="sm" tooltip={false} />}
                        <article className="dm-message-body">
                          {editingMessageId === message.id ? (
                            <form className="dm-message-edit-form" onSubmit={saveMessageEdit}>
                              <TextArea
                                label={`Edit message to ${selectedPeer.username}`}
                                isLabelHidden
                                value={editDraft}
                                onChange={setEditDraft}
                                maxLength={1000}
                                htmlMaxLength={1000}
                                rows={3}
                                autoFocus
                              />
                              <HStack gap={2} justify="end">
                                <Button
                                  label="Cancel message edit"
                                  variant="ghost"
                                  size="sm"
                                  isDisabled={editSubmitting}
                                  onClick={() => {
                                    setEditingMessageId(null);
                                    setEditDraft('');
                                  }}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  label="Save edited message"
                                  variant="secondary"
                                  size="sm"
                                  type="submit"
                                  isDisabled={!editDraft.trim() || editSubmitting}
                                  isLoading={editSubmitting}
                                >
                                  Save
                                </Button>
                              </HStack>
                            </form>
                          ) : (
                            <p className="dm-message-bubble">{message.text}</p>
                          )}
                          <HStack className="dm-message-meta" gap={2} align="center">
                            <Text type="supporting" color="secondary">{formatTime(message.timestamp)}</Text>
                            {message.editedAt && (
                              <Text type="supporting" color="secondary">Edited</Text>
                            )}
                            {ownMessage && (
                              <Text type="supporting" color="secondary">
                                {message.status === 'delivered' ? 'Delivered' : 'Sent'}
                              </Text>
                            )}
                            {ownMessage && editingMessageId !== message.id && (
                              <Button
                                label={`Edit message: ${message.text.slice(0, 60)}`}
                                variant="ghost"
                                size="sm"
                                className="dm-copy-button"
                                isIconOnly
                                icon={<Icon name="edit" />}
                                onClick={() => {
                                  setEditingMessageId(message.id);
                                  setEditDraft(message.text);
                                  setNotice('');
                                }}
                              />
                            )}
                            <Button
                              label={copiedMessageId === message.id ? 'Message copied' : 'Copy message'}
                              variant="ghost"
                              size="sm"
                              className="dm-copy-button"
                              isIconOnly
                              icon={<Icon name={copiedMessageId === message.id ? 'check' : 'copy'} />}
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(message.text);
                                  setCopiedMessageId(message.id);
                                  window.setTimeout(() => setCopiedMessageId(null), 1500);
                                } catch {
                                  setNotice('Could not access the clipboard. Select and copy the message instead.');
                                }
                              }}
                            />
                          </HStack>
                        </article>
                        {ownMessage && <Avatar name={user.username} size="sm" tooltip={false} />}
                      </li>
                    );
                  })}
                </ol>
                {peerTyping && (
                  <Text className="dm-typing" type="supporting" color="secondary" aria-live="polite">
                    {selectedPeer.username} is typing…
                  </Text>
                )}
                <footer className="dm-composer-area">
                  {notice && <Text className="dm-notice" role="status">{notice}</Text>}
                  {emojiPickerOpen && (
                    <HStack className="dm-emoji-picker" gap={1} aria-label="Quick emoji">
                      {['😀', '😂', '😊', '😍', '👍', '🎉', '❤️', '🙏'].map((emoji) => (
                        <Button
                          key={emoji}
                          label={`Insert ${emoji}`}
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            updateDraft(`${draft}${emoji}`);
                            setEmojiPickerOpen(false);
                          }}
                        >
                          {emoji}
                        </Button>
                      ))}
                    </HStack>
                  )}
                  <form onSubmit={sendMessage} className="dm-composer">
                    <HStack className="dm-composer-entry" gap={3} align="end">
                      <TextArea
                        label={`Message ${selectedPeer.username}`}
                        isLabelHidden
                        value={draft}
                        onChange={updateDraft}
                        controlClassName="dm-composer-control"
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                            sendMessage(event);
                          }
                        }}
                        placeholder={
                          selectedPeerOnline
                            ? `Write a message to ${selectedPeer.username}…`
                            : 'This person is offline'
                        }
                        isDisabled={!connected || !selectedPeerOnline}
                        maxLength={1000}
                        htmlMaxLength={1000}
                        rows={isPhoneViewport ? 1 : 2}
                        size="lg"
                        enterKeyHint="send"
                        autoComplete="off"
                      />
                      <Button
                        label="Send message"
                        variant="primary"
                        size="lg"
                        className="dm-send-button"
                        type="submit"
                        isIconOnly={isPhoneViewport}
                        isDisabled={!draft.trim() || sending || !connected || !selectedPeerOnline}
                        isLoading={sending}
                        icon={<Icon name="send" />}
                      >
                        Send
                      </Button>
                    </HStack>
                    <footer className="dm-composer-toolbar">
                      <Button
                        label={emojiPickerOpen ? 'Close emoji picker' : 'Open emoji picker'}
                        tooltip={emojiPickerOpen ? 'Close emoji picker' : 'Add an emoji'}
                        variant="ghost"
                        size="sm"
                        className="dm-emoji-button"
                        isIconOnly
                        icon={<Icon name="emoji" />}
                        onClick={() => setEmojiPickerOpen((open) => !open)}
                      />
                      <label className="dm-message-preference" htmlFor="dm-message-font-size">
                        Text size
                        <select
                          id="dm-message-font-size"
                          value={messageFontSize}
                          onChange={(event) => setMessageFontSize(event.target.value)}
                        >
                          <option value="small">Small</option>
                          <option value="medium">Medium</option>
                          <option value="large">Large</option>
                        </select>
                      </label>
                      <label className="dm-message-preference" htmlFor="dm-message-font-family">
                        Font
                        <select
                          id="dm-message-font-family"
                          value={messageFontFamily}
                          onChange={(event) => setMessageFontFamily(event.target.value)}
                        >
                          <option value="figtree">Figtree</option>
                          <option value="serif">Serif</option>
                          <option value="monospace">Monospace</option>
                        </select>
                      </label>
                      <Text className="dm-send-hint" type="supporting" color="secondary">
                        Enter to send · Shift + Enter for a new line
                      </Text>
                    </footer>
                  </form>
                  <Text type="supporting" color="secondary" className="dm-composer-hint">
                    Message history is saved and can be reviewed by administrators.
                  </Text>
                </footer>
              </>
            ) : !showCallView && (
              <section className="dm-welcome">
                <ConnectionMark className="dm-welcome-mark is-connected" />
                <Heading level={3}>A clear line to your people.</Heading>
                <Text type="supporting" color="secondary">
                  Choose a contact to message or call. If your list is empty, send a private invitation link.
                </Text>
                {!rtcConfig?.turnConfigured && (
                  <Text className="dm-network-note" type="supporting">
                    TURN is not configured. Local and open networks may work, but some internet calls need a relay.
                  </Text>
                )}
                <Button
                  label="Invite a contact"
                  variant="secondary"
                  onClick={() => {
                    setInvitePanelOpen(true);
                    setMobileContactsOpen(true);
                  }}
                  icon={<Icon name="plus" />}
                >
                  Invite a contact
                </Button>
                <Text className="dm-transient-note" type="supporting" color="secondary">
                  Message history is saved on this server and can be reviewed by administrators.
                </Text>
              </section>
            )}

            {renderCallDock()}
              </>
            )}
          </section>
        </section>
      </section>

      {notice && !selectedPeer && !adminView && (
        <Card className="dm-global-notice" padding={3}>
          <Text role="status">{notice}</Text>
        </Card>
      )}
    </section>
  );
}

createRoot(document.getElementById('root')).render(<AppRoot />);
