export type UserRole = "user" | "contentManager" | "admin";

export interface AuthUser {
  uid: string;
  email: string;
  displayName: string;
  hasPassword: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  createdAt: string | Date | null;
  role: UserRole;
  bio: string;
  profilePicUrl: string;
  favoriteTeams: string[];
  hasPassword?: boolean;
}

export type RoomType = "public" | "private" | "rival";

export type StreamMode = "none" | "youtube" | "live";

export interface Room {
  roomId: string;
  name: string;
  description: string;
  roomType: RoomType;
  contentId: string;
  streamMode?: StreamMode;
  livePlaybackUrl?: string;
  participants: string[];
  createdAt: string | Date | null;
  hostId: string;
  privacySettings: Record<string, unknown>;
  roomCode: string;
  team1Name: string;
  team2Name: string;
  competitiveFeatures: Record<string, unknown>;
  averageRating: number;
  totalRatings: number;
}

export interface LiveMember {
  uid: string;
  displayName: string;
  cameraOn: boolean;
  seenAt: number | null;
}

export type WebcamSignalKind = "offer" | "answer" | "ice";

export interface WebcamSignal {
  id: string;
  from: string;
  to: string;
  type: WebcamSignalKind;
  sdp?: string;
  candidate?: RTCIceCandidateInit | null;
}

/** SDP and ICE only. The match video itself never rides on this event. */
export interface MatchSignal {
  id: string;
  roomId?: string;
  from: string;
  to: string;
  type: WebcamSignalKind;
  sdp?: string;
  candidate?: RTCIceCandidateInit | null;
}

export interface MatchStatus {
  roomId: string;
  live: boolean;
  hostUid: string | null;
}

/** Shared watch position for a YouTube room. Late joiners seek to `seconds`. */
export interface PlaybackState {
  roomId: string;
  videoId: string | null;
  seconds: number;
  playing: boolean;
  updatedAt: number;
  by: string | null;
}

export type MessageType = "chat" | "system";

export interface Message {
  messageId: string;
  roomId: string;
  senderId: string;
  senderName?: string;
  content: string;
  timestamp: string | Date | null;
  messageType: MessageType;
}

export type FriendshipStatus = "pending" | "accepted" | "declined" | "blocked";

export interface Friendship {
  friendshipId: string;
  user1Id: string; // sender
  user2Id: string; // recipient
  status: FriendshipStatus;
  createdAt: string | Date | null;
}

export interface VideoContent {
  contentId: string;
  title: string;
  description: string;
  duration: number;
  uploadDate: string | Date | null;
  uploaderId: string;
  category: string;
  language: string;
  tags: string[];
  teams: string[];
  thumbnailUrl: string;
  averageRating: number;
  videoUrls: Record<string, string> | string;
  detailViews: number;
  isFeatured: boolean;
}

export interface Team {
  id: string;
  name: string;
  logoUrl: string;
  sport: string;
  country: string;
  league: string;
  description: string;
}

export interface Sport {
  id: string;
  name: string;
  logoUrl: string;
  description: string;
}
