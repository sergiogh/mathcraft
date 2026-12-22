/** Original avatar set (simple geometric explorers drawn in-app). */
export const AVATAR_IDS = ["compass", "lantern", "kite", "comet", "fox", "owl", "turtle", "whale", "cactus", "rocket", "map", "crystal"] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];
