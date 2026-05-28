'use client';

import { createAuthClient } from 'better-auth/react';

// Omit baseURL → defaults to same-origin, which is what we want in every
// environment (dev, preview, prod). No NEXT_PUBLIC_APP_URL needed.
export const authClient = createAuthClient();

export const { useSession, signIn, signUp, signOut, changePassword, deleteUser } = authClient;
