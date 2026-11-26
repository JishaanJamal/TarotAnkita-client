import { CardBackTheme } from '../types';

import classicGoldBackImg from '../assets/images/tarot_card_back_1784722377964.jpg';
import lunarObsidianBackImg from '../assets/images/card_back_lunar_obsidian_1795709109200.jpg';
import botanicalEmeraldBackImg from '../assets/images/card_back_botanical_emerald_1795709108572.jpg';
import astralCrimsonBackImg from '../assets/images/card_back_astral_crimson_1795709108419.jpg';

export const CARD_BACK_THEMES: CardBackTheme[] = [
  {
    id: 'classic-gold',
    name: 'Celestial Sunburst',
    subtitle: 'Signature Edition',
    description: 'Obsidian linen finished with classic Ankita Swami gilded gold filigree.',
    image: classicGoldBackImg,
  },
  {
    id: 'lunar-obsidian',
    name: 'Lunar Obsidian',
    subtitle: 'Midnight Indigo',
    description: 'Crescent moon phases and sacred geometry constellations in champagne gold.',
    image: lunarObsidianBackImg,
  },
  {
    id: 'botanical-emerald',
    name: 'Botanical Emerald',
    subtitle: 'Forest Linen',
    description: 'Symmetrical lotus blossoms and moonflower vines stamped on deep emerald.',
    image: botanicalEmeraldBackImg,
  },
  {
    id: 'astral-crimson',
    name: 'Astral Crimson',
    subtitle: 'Burgundy Brass',
    description: 'Celestial astrolabe rings and compass rose mandala on royal burgundy.',
    image: astralCrimsonBackImg,
  },
];
