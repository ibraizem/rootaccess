export interface Integration {
  id: string;
  organizationId: string;
  type: string;
  name: string;
  profile: string;
  identifier: string;
  active: boolean;
  token: string | null;
  refreshToken: string | null;
  tokenExpiresAt: string | null;
  intervalPerDay: number | null;
  postingTime: string[];
  group: string | null;
  createdAt: string;
  updatedAt: string;
  disabled: boolean;
  refreshNeeded: boolean;
  inBetweenSteps: boolean;
  customerName: string | null;
}

export interface Post {
  id: string;
  organizationId: string;
  content: string;
  media: string[];
  platforms: string[];
  scheduledAt: string | null;
  publishedAt: string | null;
  status: 'draft' | 'scheduled' | 'published' | 'failed';
  group: string | null;
  parentId: string | null;
  intervalInDays: number | null;
  releaseId: string | null;
  creationMethod: string;
  settings: Record<string, any> | null;
  createdAt: string;
  updatedAt: string;
}

export interface Tags {
  id: string;
  name: string;
  organizationId: string;
  color: string | null;
}

export interface Media {
  id: string;
  organizationId: string;
  url: string;
  thumbnail: string | null;
  type: string;
  name: string;
  size: number;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  organizationId: string;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
}

export interface State {
  new: boolean;
  settings: any;
}
