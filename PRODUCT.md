# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People who want a straightforward way to find someone online, exchange messages, and start a one-to-one audio or video call. The experience should remain broadly useful rather than targeting a particular profession or age group.

## Product Purpose

The user wants to evolve Realtime Lab into a general chat and video-calling app for use both on a trusted local network and across the internet. Success means users can understand who is available, start or answer a call, and communicate without losing track of their call controls.

## Positioning

No unique market position has been confirmed. Do not invent claims about privacy, encryption, call reliability, or service availability.

## Operating Context

Users access the app in a browser, create or sign into an account, and connect only with people they invite. They can message a contact or start or answer a one-to-one call. Camera and microphone access require browser permission and a secure context. The app runs as a persistent Node.js service with PostgreSQL in Render and Docker-based local development; SQLite remains available for lightweight tests.

## Capabilities and Constraints

- Email-and-password accounts, PostgreSQL identities and sessions, private email invitations, online contact presence, persisted direct messages, and one-to-one WebRTC audio/video calls are implemented.
- Administrators can manage user roles and account status, review saved messages and persistent audit events, and inspect process-level service metrics. Access to the admin message history is audited; structured logs are written to stdout for the hosting provider to collect.
- Accepted contacts can exchange direct messages and start calls. The call view shows both labeled camera feeds; microphone, camera, and end-call controls remain reachable.
- Messages are stored in PostgreSQL and survive server restarts. Conversation views load the most recent 500 messages; older messages remain stored. Administrators can read message content, and messages are not end-to-end encrypted.
- TURN is configurable with environment variables. The default configuration uses STUN only; calls on restrictive networks may fail without a working TURN relay.
- Invitation links expire after seven days. The app does not send email, verify addresses, or provide password recovery; users share invitation links themselves.
- The app can terminate HTTPS directly when certificate and key paths are configured, or run behind Render's HTTPS proxy. HTTPS, email delivery, account verification, password recovery, and TURN credentials have not been supplied or verified for deployment.
- Do not describe the app as production-ready or imply end-to-end encryption until those capabilities and deployment requirements have been verified.

## Evidence on Hand

The application source, server health endpoints, and existing signaling tests are in this repository. No user research, customer testimonials, or independent reliability/security evidence is available.

## Product Principles

- Make it quick to find someone and begin a conversation or call.
- Keep microphone, camera, and call status visible during a call.
- Explain permission, connection, and network failures with a useful next step.
- Make claims match the behavior and deployment configuration that actually exist.
- Persist conversation history in PostgreSQL and audit administrator access to its contents.
- Make contact discovery private and require an invitation before direct communication.
