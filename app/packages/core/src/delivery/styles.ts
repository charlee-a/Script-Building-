// Video production styles a finished script can be handed to. Each is a locked Graphed style skill that runs in Claude Code
// (brief -> its own script template -> plan.json -> frames -> clips -> cut). The handoff package gives the skill what it
// needs; the skill rewrites the approved script into its own template and still runs its own Gate 1.
export type Style = { slug: string; name: string; fits: string; formats: string[]; shape: string };

export const STYLES: Style[] = [
  { slug: "human-ugc", name: "Real UGC Talking Head (Style 11)", formats: ["ugc_talking_head", "customer_testimonial", "founder", "podcast_clip", "listicle"],
    fits: "One ordinary invented person talks to a propped phone or a selfie like a friend, then lifts the phone or product to the lens as their own fix. Friend-advice, confessional, testimonial, founder-to-camera.",
    shape: "friend-advice (hook > trap > reframe > steps > confession > product > closer), confessional, or 15s (hook > problem > product lift > button)" },
  { slug: "street-interview", name: "Street Interview (Style 16)", formats: ["street_interview"],
    fits: "Handheld close-ups of passers-by answering one off-camera question into a mic, funny answers, then one respondent names the product as her own habit and holds it to the lens.",
    shape: "question card > 3-5 funny answers > the one who knows > product to lens > end card" },
  { slug: "fruit-kitchen", name: "Fruit Kitchen (Style 27)", formats: ["skit", "us_vs_them", "ai_drama"],
    fits: "Soft-vinyl toy fruit and kitchen-utensil characters drown in an over-the-top rush inside a miniature food business; the same moment replays with the product in the room and goes right. Only for restaurants, cafes, kitchens and food businesses.",
    shape: "before (the rush goes wrong) > replay with the product > it goes right > sonic-logo end card" },
  { slug: "storybook-clay", name: "Storybook Clay (Style 29)", formats: ["ai_drama", "vo_broll", "skit"],
    fits: "Claymation parable told by a warm narrator; 'You see, in life...' turns it on the viewer with three modern examples; the product arrives as the parable's own object.",
    shape: "old-sounding parable > 'You see, in life...' > three modern examples > the product as the parable's object" },
  { slug: "crochet-cozy", name: "Crochet Cozy (Style 28)", formats: ["music"],
    fits: "A crocheted amigurumi world carried by a soft sung lullaby with line-by-line captions. For care, pet, plant, elder-care, health-monitor or reassurance products, and song-led ads.",
    shape: "three-verse lullaby, the product stitched into the world" },
  { slug: "retro-rpg", name: "Retro RPG (Style 10)", formats: ["skit", "vo_broll", "us_vs_them", "listicle"],
    fits: "16-bit pixel art: the viewer's recurring problem is a game enemy that keeps winning; every fix whiffs; 'you were never weak, you were unarmed'; the product is the item get.",
    shape: "encounter > failed fixes > the item get (product) > the enemy shrinks" },
];

export const styleBySlug = (slug: string) => STYLES.find((s) => s.slug === slug);

/** Formats that need the real product on camera. A generated style would invent what the product says or shows, which
 *  breaks the word-for-word claims rule, so these always go to a live shoot with a crew brief. */
export const LIVE_DEMO = /\b(demo|live[ -]?call|screen[ -]?(record|capture|share)|tutorial|walk-?through|unboxing|how[ -]to)\b/i;
/** Fruit Kitchen is only for food businesses (the brand's category, offer and audience are checked). */
export const FOOD_BUSINESS = /restaurant|food|caf[eé]|kitchen|bakery|catering|grocery|coffee|pizza|meal|dining|\bbar\b/i;
