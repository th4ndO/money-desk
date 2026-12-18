/**
 * Where money goes. The list follows Stats SA's CPI groups (COICOP 2018,
 * used from the January 2025 CPI): food, housing and utilities, transport,
 * communication, health, recreation, restaurants, personal care and so on,
 * with friendlier names and two extras that matter for a freelancer:
 * business costs and debt repayments.
 *
 * Each category is a need, a want or business, for the 50/30/20 check
 * (Warren & Tyagi, "All Your Worth", 2005). Business costs are kept out of
 * personal spending: they're the cost of earning, not of living.
 */

export type CategoryGroup = "need" | "want" | "business";

export interface Category {
  key: string;
  label: string;
  group: CategoryGroup;
  /** Stats SA CPI group it maps to, for reference. */
  coicop: string;
  /** SVG path for the icon (24×24, stroked). */
  icon: string;
  /** Words that suggest this category in a note or name (whole words, any case). */
  words: string[];
}

export const CATEGORIES: readonly Category[] = [
  {
    key: "groceries",
    label: "Groceries",
    group: "need",
    coicop: "01 Food and non-alcoholic beverages",
    icon: "M5 7h14l-1.5 9.5a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5zM9 7l1-3M15 7l-1-3",
    words: ["groceries", "grocery", "checkers", "pick n pay", "pnp", "spar", "woolworths", "woolies", "shoprite", "boxer", "food lover's", "food lovers", "usave", "bread", "milk", "eggs", "meat", "veg", "vegetables", "fruit"],
  },
  {
    key: "eating_out",
    label: "Eating out",
    group: "want",
    coicop: "11 Restaurants and accommodation services",
    icon: "M7 3v8m-2-8v4a2 2 0 0 0 4 0V3M7 11v10M16 3c-1.7 0-3 2-3 5s1.3 4 3 4v9",
    words: ["restaurant", "lunch", "dinner", "breakfast", "takeaway", "takeout", "coffee", "kfc", "mcdonalds", "mcdonald's", "nandos", "nando's", "steers", "wimpy", "debonairs", "romans", "roman's", "spur", "uber eats", "mr d", "mrd", "starbucks", "vida", "bootlegger", "burger", "pizza", "chicken licken", "galitos", "kota", "braai"],
  },
  {
    key: "transport",
    label: "Transport",
    group: "need",
    coicop: "07 Transport",
    icon: "M5 16V9l2-4h10l2 4v7M5 16h14M5 16v2M19 16v2M7.5 12.5h.01M16.5 12.5h.01",
    words: ["transport", "taxi", "uber", "bolt", "indrive", "petrol", "fuel", "diesel", "engen", "shell", "sasol", "bp", "caltex", "totalenergies", "gautrain", "bus", "train", "metrorail", "parking", "toll", "etoll", "e-toll", "car wash", "tyres"],
  },
  {
    key: "home",
    label: "Home and utilities",
    group: "need",
    coicop: "04 Housing, water, electricity, gas and other fuels",
    icon: "M4 11 12 4l8 7M6 10v10h12V10",
    words: ["rent", "water", "electricity", "prepaid", "lights", "eskom", "city power", "municipal", "rates", "levies", "gas", "paraffin", "bond"],
  },
  {
    key: "household",
    label: "Household items",
    group: "need",
    coicop: "05 Furnishings, household equipment and maintenance",
    icon: "M4 20V10h16v10M4 14h16M8 10V6h8v4",
    words: ["household", "cleaning", "detergent", "toilet paper", "builders", "makro", "hardware", "furniture", "appliance", "repairs", "plumber"],
  },
  {
    key: "communication",
    label: "Airtime, data and internet",
    group: "need",
    coicop: "08 Information and communication",
    icon: "M5 12.5a10 10 0 0 1 14 0M8 15.5a5.5 5.5 0 0 1 8 0M12 19h.01",
    words: ["airtime", "data", "wifi", "wi-fi", "fibre", "fiber", "internet", "vodacom", "mtn", "telkom", "cell c", "rain", "afrihost", "icloud", "phone"],
  },
  {
    key: "health",
    label: "Health",
    group: "need",
    coicop: "06 Health",
    icon: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10zM12 9v5M9.5 11.5h5",
    words: ["health", "doctor", "gp", "dentist", "clinic", "pharmacy", "clicks", "dis-chem", "dischem", "medicine", "meds", "medical", "medical aid", "optometrist"],
  },
  {
    // COICOP puts fitness centres under recreation (09.4), and 50/30/20
    // counts a gym membership as a want, however good it is for you.
    key: "fitness",
    label: "Gym and sport",
    group: "want",
    coicop: "09 Recreation, sport and culture (09.4 sporting services)",
    icon: "M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11",
    words: ["gym", "virgin active", "planet fitness", "fitness", "sport", "sports", "parkrun", "swimming", "yoga", "pilates", "crossfit"],
  },
  {
    key: "insurance",
    label: "Insurance",
    group: "need",
    coicop: "12 Insurance and financial services",
    icon: "M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z",
    words: ["insurance", "life cover", "funeral", "policy", "liberty", "old mutual", "sanlam", "discovery", "outsurance", "momentum", "hollard", "bank fees"],
  },
  {
    key: "debt",
    label: "Debt repayments",
    group: "need",
    coicop: "12 Insurance and financial services",
    icon: "M4 7h16v10H4zM4 11h16M8 15h3",
    words: ["debt", "debt review", "loan", "credit card", "repayment", "instalment", "installment", "overdraft", "store card", "account payment"],
  },
  {
    key: "education",
    label: "Education",
    group: "need",
    coicop: "10 Education services",
    icon: "M3 9l9-5 9 5-9 5zM7 11.5V16c2.5 2 7.5 2 10 0v-4.5",
    words: ["school", "school fees", "fees", "tuition", "course", "books", "stationery", "unisa", "udemy", "coursera", "exam", "varsity", "university", "college"],
  },
  {
    key: "family",
    label: "Family and giving",
    group: "need",
    coicop: "13 Personal care, social protection and miscellaneous",
    icon: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 2.5-5 5-5s5 2 5 5M13 20c0-3 1.5-5 3-5 2.5 0 5 2 5 5",
    words: ["family", "siblings", "mom", "mother", "mama", "dad", "father", "papa", "granny", "gogo", "kids", "children", "child", "church", "tithe", "offering", "donation", "stokvel", "black tax"],
  },
  {
    key: "personal_care",
    label: "Personal care",
    group: "need",
    coicop: "13 Personal care, social protection and miscellaneous",
    icon: "M9 3h6v4H9zM8 7h8l1 14H7z",
    words: ["haircut", "barber", "salon", "hair", "nails", "toiletries", "soap", "deodorant", "lotion", "skincare", "perfume", "makeup"],
  },
  {
    key: "clothing",
    label: "Clothing",
    group: "want",
    coicop: "03 Clothing and footwear",
    icon: "M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z",
    words: ["clothes", "clothing", "shoes", "sneakers", "takkies", "jeans", "shirt", "dress", "mr price", "mrp", "pep", "ackermans", "edgars", "truworths", "foschini", "markham", "h&m", "zara", "cotton on", "sportscene", "totalsports"],
  },
  {
    key: "fun",
    label: "Fun and subscriptions",
    group: "want",
    coicop: "09 Recreation, sport and culture",
    icon: "M5 5h14v10H5zM9 19h6M12 15v4M10 8.5v3l3-1.5z",
    words: ["netflix", "spotify", "showmax", "dstv", "youtube", "apple music", "disney", "prime video", "movies", "cinema", "ster kinekor", "nu metro", "concert", "tickets", "games", "gaming", "playstation", "xbox", "steam", "outing", "party", "holiday", "trip", "subscription"],
  },
  {
    key: "drinks",
    label: "Drinks and smokes",
    group: "want",
    coicop: "02 Alcoholic beverages, tobacco and narcotics",
    icon: "M8 3h8l-1 7a3 3 0 0 1-6 0zM12 13v7M9 20h6",
    words: ["liquor", "beer", "wine", "whisky", "vodka", "drinks", "booze", "cigarettes", "smokes", "vape", "hubbly", "tavern", "pub", "bar"],
  },
  {
    key: "personal",
    label: "Personal spending",
    group: "want",
    coicop: "13 Personal care, social protection and miscellaneous",
    icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.6-6 8-6s8 2 8 6",
    words: ["personal", "treat", "spoil", "fun money"],
  },
  {
    key: "business",
    label: "Business costs",
    group: "business",
    coicop: "Not household spending (cost of earning)",
    icon: "M4 8h16v11H4zM9 8V5h6v3M4 13h16",
    words: ["business", "work", "client", "canva", "adobe", "figma", "supabase", "vercel", "claude", "chatgpt", "openai", "hosting", "domain", "printing", "printer", "software", "github", "profound productions", "work tools"],
  },
  {
    key: "other",
    label: "Other",
    group: "want",
    coicop: "13 Miscellaneous",
    icon: "M5.5 12h.01M12 12h.01M18.5 12h.01",
    words: [],
  },
];

/**
 * Chart colours by group, not by category: eighteen hues can't be told
 * apart, three can. Needs, wants and savings use the first three slots of a
 * colour-blind-checked palette (blue, orange, aqua); business costs are
 * grey because they sit outside personal spending.
 */
export const GROUP_COLOR: Record<CategoryGroup | "save", string> = {
  need: "var(--viz-need)",
  want: "var(--viz-want)",
  save: "var(--viz-save)",
  business: "var(--viz-business)",
};
export const GROUP_LABEL: Record<CategoryGroup | "save", string> = {
  need: "Needs",
  want: "Wants",
  save: "Savings",
  business: "Business",
};

const BY_KEY = new Map(CATEGORIES.map((c) => [c.key, c]));
export const OTHER = BY_KEY.get("other")!;

export function categoryByKey(key: string | null | undefined): Category | undefined {
  return key ? BY_KEY.get(key) : undefined;
}

export const CATEGORY_KEYS = CATEGORIES.map((c) => c.key) as [string, ...string[]];

const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** One pattern per category; longer words first so "school fees" beats "fees". */
const PATTERNS: { key: string; re: RegExp }[] = CATEGORIES.filter((c) => c.words.length > 0).map((c) => {
  const words = [...c.words].sort((a, b) => b.length - a.length);
  return { key: c.key, re: new RegExp(`(?:^|[^\\p{L}\\p{N}])(${words.map(escape).join("|")})(?=$|[^\\p{L}\\p{N}])`, "iu") };
});

/**
 * The category a piece of text suggests, or null. When several match, the
 * longest matching word wins ("school fees" → Family over "fees" → Insurance).
 */
export function suggestCategory(text: string | null | undefined): string | null {
  if (!text) return null;
  let best: { key: string; len: number } | null = null;
  for (const p of PATTERNS) {
    const m = p.re.exec(text);
    if (m && (!best || m[1].length > best.len)) best = { key: p.key, len: m[1].length };
  }
  return best?.key ?? null;
}

/** Item categories people type on Recurring (free text), mapped to the list. */
const ITEM_CATEGORY: Record<string, string> = {
  debt: "debt",
  insurance: "insurance",
  subscriptions: "fun",
  subscription: "fun",
  entertainment: "fun",
  "work tools": "business",
  business: "business",
  work: "business",
  health: "health",
  medical: "health",
  home: "home",
  housing: "home",
  utilities: "home",
  family: "family",
  transport: "transport",
  food: "groceries",
  groceries: "groceries",
  education: "education",
  personal: "personal",
};

/**
 * The category of a bill or envelope: its name first (so "Rain Wi-Fi" is
 * internet even when filed under Home), then the category typed for it.
 */
export function categoryForItem(name: string, itemCategory: string | null): string {
  return suggestCategory(name) ?? (itemCategory ? ITEM_CATEGORY[itemCategory.trim().toLowerCase()] : undefined) ?? "other";
}

/**
 * The category of a spending entry: what was chosen, else what its note
 * suggests, else its envelope's category, else Other.
 */
export function categoryForEntry(entry: { category?: string | null; note?: string | null }, envelope?: { name: string; category: string | null } | null): string {
  if (entry.category && BY_KEY.has(entry.category)) return entry.category;
  return suggestCategory(entry.note) ?? (envelope ? categoryForItem(envelope.name, envelope.category) : "other");
}
