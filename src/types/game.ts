export type GamePhase =
  | 'INTRO_STUDIO'
  | 'INTRO_WARNING'
  | 'MENU'
  | 'PLAYING'
  | 'INVENTORY'
  | 'PAUSED'
  | 'JUMPSCARE'
  | 'DEAD'
  | 'ESCAPED';

export type Difficulty = 'normal' | 'nightmare';

export type ZoneId =
  | 'CENTRAL_HOSPITAL'
  | 'FLOODED_MORGUE'
  | 'PINE_COURTYARD'
  | 'SUBSTATION_GATE';

export type ItemId =
  | 'flashlight'
  | 'battery'
  | 'map'
  | 'revolver'
  | 'revolver_ammo'
  | 'flare_gun'
  | 'flare_ammo'
  | 'bottle'
  | 'bandage'
  | 'sedative'
  | 'master_key';

export interface ItemMetadata {
  id: ItemId;
  name: string;
  description: string;
  maxStack: number;
  equippable: boolean;
  usableDirectly: boolean;
}

export const ITEMS_CATALOG: Record<ItemId, ItemMetadata> = {
  flashlight: {
    id: 'flashlight',
    name: 'Đèn Pin Cũ',
    description: 'Chiếu sáng hành lang tối đen. Bấm [F] để bật/tắt.',
    maxStack: 1,
    equippable: true,
    usableDirectly: false,
  },
  battery: {
    id: 'battery',
    name: 'Pin Kiềm',
    description: 'Nạp lại +55% năng lượng cho Đèn Pin Cũ.',
    maxStack: 5,
    equippable: false,
    usableDirectly: true,
  },
  map: {
    id: 'map',
    name: 'Bản Đồ Giấy',
    description: 'Bản đồ khu bệnh viện vẽ tay. Bấm [M] hoặc trang bị để giơ lên xem.',
    maxStack: 1,
    equippable: true,
    usableDirectly: false,
  },
  revolver: {
    id: 'revolver',
    name: 'Súng Lục Rỉ Sét',
    description: 'Làm choáng thực thể trong 4.5 giây. Gây tiếng vang lớn & chấn động não (-6%).',
    maxStack: 1,
    equippable: true,
    usableDirectly: false,
  },
  revolver_ammo: {
    id: 'revolver_ammo',
    name: 'Đạn Lẻ (.38)',
    description: 'Đạn dự phòng cho Súng Lục Rỉ Sét (tối đa 3 viên).',
    maxStack: 3,
    equippable: false,
    usableDirectly: true,
  },
  flare_gun: {
    id: 'flare_gun',
    name: 'Súng Bắn Pháo Sáng',
    description: 'Bắn pháo sáng đỏ rực, xua đuổi và làm choáng quái vật 4.5 giây.',
    maxStack: 1,
    equippable: true,
    usableDirectly: false,
  },
  flare_ammo: {
    id: 'flare_ammo',
    name: 'Đạn Pháo Sáng',
    description: 'Viên pháo sáng cỡ lớn (tối đa 2 viên).',
    maxStack: 2,
    equippable: false,
    usableDirectly: true,
  },
  bottle: {
    id: 'bottle',
    name: 'Chai Thủy Tinh',
    description: 'Ném ra để tạo tiếng vỡ lớn, đánh lạc hướng Quái Vật Y Tá & các thực thể.',
    maxStack: 3,
    equippable: true,
    usableDirectly: false,
  },
  bandage: {
    id: 'bandage',
    name: 'Băng Gạc',
    description: 'Cầm máu tức thì, xóa vết máu trên ống kính và ngăn quái vật đánh hơi.',
    maxStack: 4,
    equippable: false,
    usableDirectly: true,
  },
  sedative: {
    id: 'sedative',
    name: 'Thuốc An Thần',
    description: 'Ổn định thần kinh, phục hồi +32% kích thước & trạng thái Não Bộ.',
    maxStack: 3,
    equippable: false,
    usableDirectly: true,
  },
  master_key: {
    id: 'master_key',
    name: 'Chìa Khóa Cổng Chính',
    description: 'Chìa khóa đồng nặng nề để mở khóa Cổng Chính sau khi bật đủ 3 Máy Phát.',
    maxStack: 1,
    equippable: false,
    usableDirectly: false,
  },
};

export interface InventorySlot {
  id: ItemId;
  count: number;
}

export type EquippedItem = 'none' | 'flashlight' | 'map' | 'revolver' | 'flare_gun' | 'bottle';

export type MonsterType = 'eel' | 'nurse' | 'shark';

export interface PlayerHudSnapshot {
  inventory: InventorySlot[];
  equipped: EquippedItem;
  flashlightOn: boolean;
  batteryLevel: number; // 0..100
  revolverLoaded: number; // 0..3
  flareLoaded: number; // 0..2
  stamina: number; // 0..1
  health: number; // 0..1
  bleeding: boolean;
  brainSanity: number; // 0.45..1.0 (1.0 = full healthy brain, 0.45 = shriveled necrotic)
  isCrouching: boolean;
  isHiding: boolean;
  curfewActive: boolean;
  curfewRemaining: number;
  generatorsActivated: [boolean, boolean, boolean];
  hasMasterKey: boolean;
  currentZone: ZoneId;
  interactPrompt: string | null;
  statusBanner: string | null;
  jumpscareMonster: MonsterType | null;
  deathReason: string;
}

export interface SaveGameData {
  version: number;
  difficulty: Difficulty;
  playerPos: [number, number, number];
  playerYaw: number;
  inventory: InventorySlot[];
  equipped: EquippedItem;
  batteryLevel: number;
  revolverLoaded: number;
  flareLoaded: number;
  health: number;
  bleeding: boolean;
  brainSanity: number;
  generatorsActivated: [boolean, boolean, boolean];
  collectedPickups: string[];
  timestamp: number;
}

export const SAVE_STORAGE_KEY = 'kbabh_save_v1';
export const AUDIO_PREF_KEY = 'kbabh_audio_v1';
