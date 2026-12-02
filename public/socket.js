/**
 * Socket.IO Client Module
 * Handles all real-time communication with the LAN chat server
 */

class ChatSocket {
  constructor() {
    this.socket = null;
    this.connected = false;
    this.user = null;
    this.listeners = {};
    this.boundEvents = new Set();
    this.typingTimeout = null;
  }

  /**
   * Connect to the Socket.IO server
   */
  connect() {
    return new Promise((resolve, reject) => {
      // Connect to the current host (supports LAN access via IP)
      this.socket = io({
        transports: ['websocket', 'polling'],
      });

      this.socket.on('connect', () => {
        this.connected = true;
        console.log('[Socket.IO] Connected to server');
        this.emit('connect');
        resolve();
      });

      this.socket.on('connect_error', (err) => {
        console.error('[Socket.IO] Connection error:', err.message);
        this.emit('connect_error', err);
        reject(new Error(`Failed to connect to server: ${err.message}`));
      });

      this.socket.on('disconnect', (reason) => {
        this.connected = false;
        console.log('[Socket.IO] Disconnected:', reason);
        this.emit('disconnect', { reason });
      });

      Object.keys(this.listeners).forEach((event) => this.bindEvent(event));
    });
  }

  /**
   * Disconnect from the server
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
    }
  }

  /**
   * Load the authenticated account and its private contacts.
   */
  join() {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit('join', {}, (response) => {
        if (response.success) {
          this.user = response.user;
          console.log('[Socket.IO] Joined as:', this.user.username);
          resolve(response);
        } else {
          reject(new Error(response.error || 'Join failed'));
        }
      });
    });
  }

  /**
   * Send a chat message
   */
  openConversation(recipientId) {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit('open_conversation', { recipientId }, (response) => {
        if (response.success) {
          resolve(response);
        } else {
          reject(new Error(response.error || 'Could not open conversation'));
        }
      });
    });
  }

  sendMessage(text, recipientId) {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit('message', { text: text.trim(), recipientId }, (response) => {
        if (response.success) {
          resolve(response);
        } else {
          reject(new Error(response.error || 'Send failed'));
        }
      });
    });
  }

  editMessage(messageId, text) {
    return this.request('edit_message', { messageId, text });
  }

  startCall(recipientId, offer, mediaType = 'audio') {
    return this.request('call_start', { recipientId, offer, mediaType });
  }

  answerCall(callId, answer) {
    return this.request('call_answer', { callId, answer });
  }

  sendIceCandidate(callId, candidate) {
    return this.request('call_ice_candidate', { callId, candidate });
  }

  endCall(callId, reason) {
    return this.request('call_end', { callId, reason });
  }

  request(event, payload) {
    return new Promise((resolve, reject) => {
      if (!this.connected) {
        reject(new Error('Not connected to server'));
        return;
      }

      this.socket.emit(event, payload, (response) => {
        if (response && response.success) {
          resolve(response);
        } else {
          reject(new Error((response && response.error) || `Could not ${event.replace('_', ' ')}`));
        }
      });
    });
  }

  /**
   * Emit typing indicator
   */
  typing(recipientId) {
    if (!this.connected) return;
    this.socket.emit('typing', { recipientId });

    // Reset typing timeout
    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }

    // Auto-stop typing after 2 seconds of inactivity
    this.typingTimeout = setTimeout(() => {
      this.stopTyping(recipientId);
    }, 2000);
  }

  /**
   * Emit stop typing indicator
   */
  stopTyping(recipientId) {
    if (!this.connected) return;
    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
      this.typingTimeout = null;
    }
    this.socket.emit('stop_typing', { recipientId });
  }

  /**
   * Register an event listener
   */
  on(event, callback) {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(callback);
    this.bindEvent(event);
  }

  bindEvent(event) {
    if (!this.socket || this.boundEvents.has(event) || event === 'connect' || event === 'disconnect') return;
    this.boundEvents.add(event);
    this.socket.on(event, (data) => this.emit(event, data));
  }

  /**
   * Emit an event to all registered listeners
   */
  emit(event, data) {
    if (this.listeners[event]) {
      this.listeners[event].forEach((cb) => cb(data));
    }
  }

  /**
   * Get the current user
   */
  getUser() {
    return this.user;
  }

  /**
   * Check if connected
   */
  isConnected() {
    return this.connected;
  }

  getTransport() {
    return this.socket?.io?.engine?.transport?.name || 'connecting';
  }
}

// Export for browser
if (typeof window !== 'undefined') {
  window.ChatSocket = ChatSocket;
}

// Export for Node.js (if needed)
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ChatSocket;
}