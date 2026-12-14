export type ProfileId = 'u1' | 'u2' | 'u3' | 'u4';
export type GameCategory = 'jealousy' | 'embarrass' | 'deep';
export type ActiveTab = 'home' | 'game' | 'chat' | 'cinema' | 'profile' | 'memories' | 'dj' | 'settings';

export interface UserProfile {
  id: ProfileId;
  role: string;
  name: string;
  status: string;
  avatar: string;
  color: string;
  couple: 1 | 2;
  partnerId: ProfileId;
}

export interface GroupMessage {
  id: string;
  senderId: ProfileId;
  text: string;
  time: string;
}

export interface CinemaMessage {
  id: string;
  senderId: ProfileId;
  whisperTo: ProfileId | null;
  text: string;
}

export interface MemoryItem {
  id: string;
  img: string;
  caption: string;
}

export interface GameAnswer {
  text: string;
  ready: boolean;
}

export interface GameState {
  category: GameCategory;
  question: string;
  answers: Partial<Record<ProfileId, GameAnswer>>;
  revealed: boolean;
  votes: Partial<Record<ProfileId, ProfileId>>;
}

export interface DjState {
  active: boolean;
  title: string;
  url: string;
}

export interface CinemaSyncState {
  isPlaying: boolean;
  currentTime: number;
  updatedAt: number;
  updatedBy: ProfileId | '';
  eventId: string;
}

export interface AppState {
  roomPin: string;
  users: UserProfile[];
  scores: {
    couple1: number;
    couple2: number;
  };
  seatOrder: ProfileId[];
  groupMessages: GroupMessage[];
  cinemaMessages: CinemaMessage[];
  cinemaVideoUrl: string;
  cinemaSync: CinemaSyncState;
  memories: MemoryItem[];
  dj: DjState;
  game: GameState;
}

export const DEFAULT_USERS: UserProfile[] = [
  {
    id: 'u1',
    role: 'Ben',
    name: 'Batu',
    status: 'Her an seninle ❤️',
    avatar: '/src/assets/images/avatar_batu_1797234754690.jpg',
    color: '#f43f5e',
    couple: 1,
    partnerId: 'u2',
  },
  {
    id: 'u2',
    role: 'Sevgilim',
    name: 'Ceren',
    status: 'Sonsuza dek 💫',
    avatar: '/src/assets/images/avatar_ceren_1797234755129.jpg',
    color: '#ec4899',
    couple: 1,
    partnerId: 'u1',
  },
  {
    id: 'u3',
    role: 'Arkadaşım',
    name: 'Kanka',
    status: 'Oyuna hazır 🔥',
    avatar: '/src/assets/images/avatar_kanka_1797234754612.jpg',
    color: '#6366f1',
    couple: 2,
    partnerId: 'u4',
  },
  {
    id: 'u4',
    role: 'Arkadaşımın Sevgilisi',
    name: 'Sevgilisi',
    status: 'Film gecesi 🍿',
    avatar: '/src/assets/images/avatar_partner_1797234755707.jpg',
    color: '#8b5cf6',
    couple: 2,
    partnerId: 'u3',
  },
];

export const INITIAL_QUESTION =
  'Sevgilinin telefonunda son arananlar listesinde eski sevgilisinin adını görsen ilk tepkin ne olurdu ve ne yapardın?';

export const DEFAULT_CINEMA_SYNC: CinemaSyncState = {
  isPlaying: false,
  currentTime: 0,
  updatedAt: 0,
  updatedBy: '',
  eventId: '',
};

export const DEFAULT_APP_STATE: AppState = {
  roomPin: '1453',
  users: DEFAULT_USERS,
  scores: { couple1: 0, couple2: 0 },
  seatOrder: ['u1', 'u2', 'u3', 'u4'],
  groupMessages: [],
  cinemaMessages: [],
  cinemaVideoUrl: '',
  cinemaSync: DEFAULT_CINEMA_SYNC,
  memories: [],
  dj: { active: false, title: '', url: '' },
  game: {
    category: 'jealousy',
    question: INITIAL_QUESTION,
    answers: {},
    revealed: false,
    votes: {},
  },
};
