/**
 * Themed English word lists shared by Word Search and Word Balloons.
 * Every entry is a single family-friendly word of 3–8 letters (A–Z only).
 */

export interface WordTheme {
  id: string;
  nameEn: string;
  nameAr: string;
  words: string[];
}

function list(s: string): string[] {
  return s
    .trim()
    .split(/\s+/)
    .map((w) => w.toUpperCase());
}

export const WORD_THEMES: WordTheme[] = [
  {
    id: 'animals',
    nameEn: 'Animals',
    nameAr: 'حيوانات',
    words: list('tiger lion zebra panda monkey rabbit giraffe elephant koala otter eagle dolphin penguin turtle horse camel'),
  },
  {
    id: 'food',
    nameEn: 'Food',
    nameAr: 'طعام',
    words: list('apple banana bread cheese pizza pasta carrot cookie honey mango salad tomato pancake lemon yogurt rice'),
  },
  {
    id: 'space',
    nameEn: 'Space',
    nameAr: 'الفضاء',
    words: list('planet comet galaxy rocket orbit meteor moon star saturn mars asteroid nebula cosmos sun eclipse gravity'),
  },
  {
    id: 'sports',
    nameEn: 'Sports',
    nameAr: 'رياضة',
    words: list('soccer tennis hockey golf rugby cricket skiing archery karate cycling surfing baseball rowing judo bowling sailing'),
  },
  {
    id: 'nature',
    nameEn: 'Nature',
    nameAr: 'الطبيعة',
    words: list('forest river mountain ocean desert valley meadow flower canyon island jungle lake cloud rainbow breeze stream'),
  },
  {
    id: 'music',
    nameEn: 'Music',
    nameAr: 'موسيقى',
    words: list('guitar piano violin drum flute trumpet rhythm melody chorus tempo harp banjo cello singer concert lyric'),
  },
  {
    id: 'weather',
    nameEn: 'Weather',
    nameAr: 'الطقس',
    words: list('storm thunder rain snow sunny cloudy breeze frost hail mist tornado drizzle rainbow windy foggy sleet'),
  },
  {
    id: 'colors',
    nameEn: 'Colors',
    nameAr: 'ألوان',
    words: list('red blue green yellow purple orange pink brown black white violet silver golden crimson teal indigo'),
  },
  {
    id: 'ocean',
    nameEn: 'Ocean',
    nameAr: 'المحيط',
    words: list('whale shark coral octopus squid crab seahorse oyster lobster shell wave tide reef starfish anchor seal'),
  },
  {
    id: 'home',
    nameEn: 'Home',
    nameAr: 'المنزل',
    words: list('sofa table chair lamp window door kitchen pillow blanket mirror carpet shelf curtain garden oven clock'),
  },
  {
    id: 'jobs',
    nameEn: 'Jobs',
    nameAr: 'مهن',
    words: list('doctor teacher pilot chef farmer nurse baker dentist painter writer singer dancer judge artist sailor tailor'),
  },
  {
    id: 'travel',
    nameEn: 'Travel',
    nameAr: 'سفر',
    words: list('ticket passport hotel airport luggage map beach train cruise journey camera suitcase tourist voyage hike tent'),
  },
  {
    id: 'school',
    nameEn: 'School',
    nameAr: 'المدرسة',
    words: list('pencil eraser ruler book desk chalk lesson science history teacher library recess paper crayon marker backpack'),
  },
  {
    id: 'fruit',
    nameEn: 'Fruit',
    nameAr: 'فواكه',
    words: list('apple cherry grape peach pear plum melon kiwi lime orange papaya apricot coconut berry banana mango'),
  },
];

export function randomTheme(exceptId?: string): WordTheme {
  const pool = WORD_THEMES.filter((t) => t.id !== exceptId);
  return pool[Math.floor(Math.random() * pool.length)];
}
