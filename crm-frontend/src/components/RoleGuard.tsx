import React from 'react';
import type { User } from '../types';

export function hasRole(user: User | null | undefined, roles: User['role'][]): boolean {
  if (!user) return false;
  return roles.includes(user.role);
}

interface RoleGuardProps {
  user: User | null;
  roles: User['role'][];
  children: React.ReactNode;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({ user, roles, children }) => {
  if (!hasRole(user, roles)) return null;
  return <>{children}</>;
};
