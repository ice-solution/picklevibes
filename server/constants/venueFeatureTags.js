/**
 * 場地公開特色標籤（固定庫；店主多選）
 * id 寫入 Store.venueFacilities.featureTags
 */

const VENUE_FEATURE_TAG_GROUPS = [
  {
    id: 'transit',
    label: '交通',
    exclusive: true,
    tags: [
      { id: 'metro_0', label: '0 分鐘地鐵站' },
      { id: 'metro_3', label: '3 分鐘地鐵站' },
      { id: 'metro_5', label: '5 分鐘地鐵站' },
      { id: 'metro_15', label: '15 分鐘地鐵站' },
    ],
  },
  {
    id: 'parking',
    label: '停車',
    exclusive: false,
    tags: [
      { id: 'parking_on_site', label: '設有停車場' },
      { id: 'parking_nearby', label: '鄰近有停車場' },
      { id: 'parking_meter_nearby', label: '鄰近錶位' },
    ],
  },
  {
    id: 'play',
    label: '場地條件',
    exclusive: false,
    tags: [
      { id: 'atp_friendly', label: 'ATP Friendly' },
      { id: 'erne_friendly', label: 'Erne 友好' },
      { id: 'height_reasonable', label: '合理高度' },
      { id: 'height_4_5_plus', label: '4.5 米以上高度' },
      { id: 'night_glow', label: '夜光模式' },
    ],
  },
  {
    id: 'gear',
    label: '設備與服務',
    exclusive: false,
    tags: [
      { id: 'training_gear', label: '設有訓練器材' },
      { id: 'free_paddle_ball', label: '免費提供球拍及波' },
      { id: 'paddle_trial', label: '球拍試用' },
      { id: 'ball_machine', label: '設有發球機' },
      { id: 'replay_system', label: '設有重播系統' },
      { id: 'var_system', label: '設有 VAR' },
      { id: 'sportswear_provided', label: '運動服裝提供' },
      { id: 'drink_vending', label: '設有飲品售賣機' },
      { id: 'food_vending', label: '食物售賣機' },
      { id: 'shower', label: '設有淋浴間' },
      { id: 'restroom', label: '設有洗手間' },
      { id: 'changing_room', label: '設有更衣室' },
      { id: 'shopping_area', label: '設有購物區' },
      { id: 'pet_friendly', label: '寵物友好' },
      { id: 'tv_projector', label: '設有電視／投影' },
      { id: 'open_24h', label: '24 小時運作' },
    ],
  },
];

const VENUE_FEATURE_TAG_IDS = VENUE_FEATURE_TAG_GROUPS.flatMap((g) => g.tags.map((t) => t.id));

const VENUE_FEATURE_TAG_LABEL = Object.fromEntries(
  VENUE_FEATURE_TAG_GROUPS.flatMap((g) => g.tags.map((t) => [t.id, t.label]))
);

function sanitizeFeatureTags(input) {
  if (!Array.isArray(input)) return [];
  const allowed = new Set(VENUE_FEATURE_TAG_IDS);
  const exclusiveGroups = VENUE_FEATURE_TAG_GROUPS.filter((g) => g.exclusive);
  const picked = [];
  const seen = new Set();
  for (const raw of input) {
    const id = String(raw || '').trim();
    if (!allowed.has(id) || seen.has(id)) continue;
    const exclusive = exclusiveGroups.find((g) => g.tags.some((t) => t.id === id));
    if (exclusive) {
      for (const t of exclusive.tags) {
        if (seen.has(t.id)) {
          // 同組只留最後揀嘅一個：清走舊
          const idx = picked.indexOf(t.id);
          if (idx >= 0) picked.splice(idx, 1);
          seen.delete(t.id);
        }
      }
    }
    picked.push(id);
    seen.add(id);
  }
  return picked;
}

module.exports = {
  VENUE_FEATURE_TAG_GROUPS,
  VENUE_FEATURE_TAG_IDS,
  VENUE_FEATURE_TAG_LABEL,
  sanitizeFeatureTags,
};
