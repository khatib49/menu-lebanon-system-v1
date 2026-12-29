import { defaultOptions } from "./platform";
import type { LocalizedText, MediaCredit, MenuItem, ModifierGroup, Restaurant } from "./types";

/**
 * Demo of Soubra's (burgers and shawarma, Rafic Hariri street, Saida), made to show the owner the app with
 * their own menu. Names, descriptions and USD prices come from their public online menus (soubras.com/menu and
 * soubras.gravitymenu.site, read Dec 2026). Arabic names they publish are used as written; the others are our
 * translation. Photos are the restaurant's own, for this private demo only: most load from soubras.com, and the ones from their
 * menu site are copied into public/images/soubras because that site blocks images shown on other sites.
 * No WhatsApp, Whish or review link is set, so nothing in the demo can reach the real restaurant.
 */
export const SOUBRAS_SLUG = "soubras";

const SITE = "https://soubras.com/assets/media/menu/";

const choice = (id: string, name: LocalizedText, options: Array<[id: string, ar: string, en: string, priceDelta?: number]>): ModifierGroup => ({
  id,
  name,
  required: true,
  multiple: false,
  options: options.map(([optionId, ar, en, priceDelta = 0]) => ({ id: optionId, name: { ar, en }, priceDelta })),
});

const shawarmaSize = choice("size", { ar: "الحجم", en: "Size" }, [
  ["small", "صغير", "Small"],
  ["medium", "وسط", "Medium", 2],
  ["large", "كبير", "Large", 3],
]);
const meat = choice("meat", { ar: "النوع", en: "Meat" }, [
  ["chicken", "دجاج", "Chicken"],
  ["beef", "لحمة", "Beef"],
]);
const wingSauce = choice("sauce", { ar: "الصلصة", en: "Sauce" }, [
  ["bbq", "باربكيو", "BBQ"],
  ["buffalo", "بافلو", "Buffalo"],
]);
const softDrink = choice("drink", { ar: "المشروب", en: "Drink" }, [
  ["pepsi", "بيبسي", "Pepsi"],
  ["mirinda", "ميريندا", "Mirinda"],
  ["7up", "سفن أب", "7UP"],
]);

type Row = {
  id: string;
  cat: string;
  ar: string;
  en: string;
  descAr: string;
  descEn: string;
  price: number;
  emoji: string;
  photo?: string;
  popular?: boolean;
  spicy?: boolean;
  groups?: ModifierGroup[];
};

const rows: Row[] = [
  // Big Soubra's meals
  { id: "soubras-duo", cat: "big-meals", ar: "سوبرا ديو", en: "Soubra's Duo", descAr: "بيغ سوبرا دجاج وبيغ سوبرا لحمة مع بطاطا وصلصة ومشروب غازي", descEn: "Big Soubra's Chicken and Big Soubra's Beef with fries, a dip and a soft drink", price: 15, emoji: "🍔", photo: `${SITE}soubras-duo.webp`, popular: true },
  { id: "big-soubras-beef", cat: "big-meals", ar: "بيغ سوبرا لحمة", en: "Big Soubra's Beef", descAr: "قطعتين لحمة، صلصة خاصة، خس، بصل، كبيس وشيدر، مع بطاطا وصلصة ومشروب غازي", descEn: "Two beef patties, special sauce, lettuce, onion, pickles and cheddar, with fries, a dip and a soft drink", price: 10, emoji: "🍔", photo: `${SITE}big-soubras-beef.webp`, popular: true },
  { id: "big-soubras-chicken", cat: "big-meals", ar: "بيغ سوبرا دجاج", en: "Big Soubra's Chicken", descAr: "قطعتين دجاج مقلي، مايونيز، خس وشيدر، مع بطاطا وصلصة ومشروب غازي", descEn: "Two fried chicken patties, mayo, lettuce and cheddar, with fries, a dip and a soft drink", price: 10, emoji: "🍔", photo: `${SITE}big-soubras-chicken.webp` },

  // Brisket (new on their menu, Dec 2026)
  { id: "doughpamine", cat: "brisket", ar: "دوبامين (ساوردو)", en: "Doughpamine (sourdough)", descAr: "بريسكت أنغوس MB3+، ديجونيز، بروفولون، بصل مخلل وتشيميتشوري", descEn: "MB3+ Angus brisket, Dijonnaise, provolone, pickled onions and chimichurri", price: 15, emoji: "🥪", photo: "/images/soubras/doughpamine.jpg" },
  { id: "smokin-honey", cat: "brisket", ar: "سموكن هني (تشاباتا)", en: "Smokin' Honey (ciabatta)", descAr: "بريسكت أنغوس MB3+، هني مسترد، بروفولون وبصل مخلل", descEn: "MB3+ Angus brisket, honey mustard, provolone and pickled onion", price: 15, emoji: "🥪", photo: "/images/soubras/smokin-honey.jpg" },
  { id: "king-slayer", cat: "brisket", ar: "كينغ سلاير (برغر)", en: "King Slayer (burger)", descAr: "بريسكت أنغوس MB3+، كيلر صوص، كبيس، بيكون وتشيبس", descEn: "MB3+ Angus brisket, killer sauce, dill pickles, bacon and golden chips", price: 15, emoji: "🍔", photo: "/images/soubras/king-slayer.jpg" },

  // Beef burgers
  { id: "lebanese-burger", cat: "beef-burgers", ar: "برجر لبناني", en: "Lebanese Burger", descAr: "لحمة ١٤٠غ، كول سلو، بطاطا، كبيس وكاتشب", descEn: "140g beef patty, coleslaw, fries, pickles and ketchup", price: 7.5, emoji: "🍔", photo: `${SITE}lebanese-burger.webp` },
  { id: "soubras-classic", cat: "beef-burgers", ar: "سوبرا كلاسيك", en: "Soubra's Classic", descAr: "لحمة ١٤٠غ، شيدر، مسترد، كبيس، خس، بصل وبندورة مشوية وكوكتيل صوص", descEn: "140g beef patty, cheddar, mustard, pickles, lettuce, grilled onion and tomato, cocktail sauce", price: 7.5, emoji: "🍔", photo: `${SITE}soubras-classic.webp` },
  { id: "pablo-beef", cat: "beef-burgers", ar: "بابلو بيف", en: "Pablo Beef", descAr: "لحمة ١٤٠غ، صلصة سوبرا، هالابينو، بندورة، فليفلة وبصل، أجبان مشكلة وتورتيلا", descEn: "140g beef patty, Soubra's sauce, jalapeños, tomato, peppers and onions, mixed cheese, tortilla chips", price: 9.5, emoji: "🌶️", photo: `${SITE}pablo-beef.webp`, spicy: true },
  { id: "sauron-eye", cat: "beef-burgers", ar: "عين سورون", en: "Sauron Eye", descAr: "لحمة ١٤٠غ، إمنتال، مربى كرز بيتي، أناناس وبصل بالزبدة، بيكون لحمة ومايونيز", descEn: "140g beef patty, Emmental, homemade cherry jam, buttered pineapple and onions, beef bacon, mayo", price: 8.5, emoji: "🍔", photo: `${SITE}sauron-eye.webp` },
  { id: "mushroom-beef", cat: "beef-burgers", ar: "لحمة بالفطر", en: "Mushroom Beef", descAr: "لحمة ١٤٠غ، شريحتين شيدر، صلصة سوبرا وفطر سوتيه", descEn: "140g beef patty, two cheddar slices, Soubra's sauce and sautéed mushrooms", price: 9.5, emoji: "🍄", photo: `${SITE}mushroom-beef.webp` },
  { id: "honeymozz-beef", cat: "beef-burgers", ar: "هونيموز بيف", en: "Honeymozz Beef", descAr: "لحمة ١٤٠غ، كوكتيل صوص، خس، كبيس، بندورة، موزاريلا مقلية وهني مسترد", descEn: "140g beef patty, cocktail sauce, lettuce, pickles, tomato, fried mozzarella and honey mustard", price: 10, emoji: "🍔", photo: `${SITE}honeymozz-beef.webp` },
  { id: "franchise", cat: "beef-burgers", ar: "فرنشايز", en: "Franchise", descAr: "لحمة ١٤٠غ، إمنتال وشيدر، مسترد، خس، كبيس، بندورة، حلقات بصل، بيكون لحمة وكوكتيل صوص", descEn: "140g beef patty, Emmental and cheddar, mustard, lettuce, pickles, tomato, onion rings, beef bacon, cocktail sauce", price: 9.5, emoji: "🍔", photo: `${SITE}franchise.webp`, popular: true },
  { id: "24k", cat: "beef-burgers", ar: "٢٤ قيراط", en: "24k", descAr: "لحمة ١٤٠غ، صلصة خاصة، خس، كبيس، بندورة، شيدر مقلي، بيكون لحمة وصلصة باربكيو مدخنة", descEn: "140g beef patty, special sauce, lettuce, pickles, tomato, fried cheddar, beef bacon, smoked BBQ sauce", price: 11, emoji: "🍔", photo: `${SITE}24k.webp` },

  // Fried chicken burgers
  { id: "classic-fried-chicken", cat: "fried-chicken", ar: "كلاسيك فرايد تشيكن", en: "Classic Fried Chicken", descAr: "صدر دجاج مقلي، شيدر، كوكتيل صوص، خس، كبيس وبندورة", descEn: "Fried chicken breast, cheddar, cocktail sauce, lettuce, pickles and tomato", price: 7.5, emoji: "🍗", photo: `${SITE}classic-fried-chicken.webp` },
  { id: "crunchy", cat: "fried-chicken", ar: "كرنشي", en: "Crunchy", descAr: "صدر اسكالوب، صلصة شيدر، خس، كبيس، بندورة، أفوكادو وكوكتيل صوص مدخن", descEn: "Escalope breast, cheddar sauce, lettuce, pickles, tomato, avocado and smoked cocktail sauce", price: 8, emoji: "🍗", photo: `${SITE}crunchy.webp` },
  { id: "old-school", cat: "fried-chicken", ar: "اولد سكول", en: "Old School", descAr: "صدر دجاج مقلي، إمنتال، صلصة سوبرا، خس، ذرة، بندورة، بيكون لحمة وصلصة باربكيو مدخنة", descEn: "Fried chicken breast, Emmental, special sauce, lettuce, corn, tomato, beef bacon, smoked BBQ sauce", price: 8.5, emoji: "🍗", photo: `${SITE}old-school.webp` },
  { id: "zeus", cat: "fried-chicken", ar: "زيوس", en: "Zeus", descAr: "صدر دجاج مقلي، إمنتال وشيدر، مايونيز بالثوم، روكا، كبيس، بندورة، حبش وكوكتيل صوص", descEn: "Fried chicken breast, Emmental and cheddar, garlic mayo, rocca, pickles, tomato, turkey, cocktail sauce", price: 8, emoji: "⚡", photo: `${SITE}zeus.webp` },
  { id: "honey-bunny", cat: "fried-chicken", ar: "هني بني", en: "Honey Bunny", descAr: "صدر دجاج مقلي، كوكتيل صوص، خس، كبيس، بندورة، موزاريلا مقلية وهني مسترد", descEn: "Fried chicken breast, cocktail sauce, lettuce, pickles, tomato, fried mozzarella and honey mustard", price: 9.5, emoji: "🍯", photo: `${SITE}honey-bunny.webp`, popular: true },

  // Grilled chicken burgers
  { id: "classic-grilled-chicken", cat: "grilled-chicken", ar: "دجاج مشوي كلاسيك", en: "Classic Grilled Chicken", descAr: "صدر دجاج مشوي، شيدر، مايونيز بالثوم، خس، كبيس وفطر طازج", descEn: "Grilled chicken breast, cheddar, garlic mayo, lettuce, pickles and fresh mushrooms", price: 7.5, emoji: "🍔", photo: `${SITE}classic-grilled-chicken.webp` },
  { id: "caesar", cat: "grilled-chicken", ar: "سيزير", en: "Caesar", descAr: "صدر دجاج مشوي، إمنتال، صلصة سيزر، خس، فطر وبارميزان", descEn: "Grilled chicken breast, Emmental, Caesar sauce, lettuce, mushrooms and parmesan", price: 7.5, emoji: "🍔", photo: `${SITE}caesar.webp` },
  { id: "pablo-chicken", cat: "grilled-chicken", ar: "دجاج بابلو", en: "Pablo Chicken", descAr: "صدر دجاج مشوي، صلصة سوبرا، خس، هالابينو، بندورة، فليفلة وبصل، أجبان مشكلة وتورتيلا", descEn: "Grilled chicken breast, Soubra's sauce, lettuce, jalapeños, tomato, peppers and onions, mixed cheese, tortilla chips", price: 9, emoji: "🌶️", photo: `${SITE}pablo-chicken.webp`, spicy: true },
  { id: "honeymozz-chicken", cat: "grilled-chicken", ar: "دجاج هونيموز", en: "Honeymozz Chicken", descAr: "صدر دجاج مشوي، كوكتيل صوص، خس، كبيس، بندورة، موزاريلا مقلية وهني مسترد", descEn: "Grilled chicken breast, cocktail sauce, lettuce, pickles, tomato, fried mozzarella and honey mustard", price: 9.5, emoji: "🍔", photo: `${SITE}honeymozz-chicken.webp` },
  { id: "mushroom-chicken", cat: "grilled-chicken", ar: "دجاج بالفطر", en: "Mushroom Chicken", descAr: "صدر دجاج مشوي، شريحتين إمنتال، صلصة سوبرا وفطر سوتيه", descEn: "Grilled chicken breast, two Emmental slices, Soubra's sauce and sautéed mushrooms", price: 9, emoji: "🍄", photo: `${SITE}mushroom-chicken.webp` },

  // Shawarma
  { id: "chicken-shawarma", cat: "shawarma", ar: "شاورما دجاج", en: "Chicken Shawarma", descAr: "سندويش شاورما دجاج، صغير أو وسط أو كبير", descEn: "Chicken shawarma sandwich, small, medium or large", price: 4, emoji: "🌯", photo: `${SITE}chicken-shawarma.webp`, popular: true, groups: [shawarmaSize] },
  { id: "beef-shawarma", cat: "shawarma", ar: "شاورما لحمة", en: "Beef Shawarma", descAr: "سندويش شاورما لحمة، صغير أو وسط أو كبير", descEn: "Beef shawarma sandwich, small, medium or large", price: 4, emoji: "🌯", photo: `${SITE}beef-shawarma.webp`, groups: [shawarmaSize] },
  { id: "chicken-shawarma-markouk", cat: "shawarma", ar: "شاورما دجاج بالمرقوق", en: "Chicken Shawarma Markouk", descAr: "شاورما دجاج بخبز المرقوق", descEn: "Chicken shawarma in markouk bread", price: 7, emoji: "🌯", photo: `${SITE}chicken-shawarma-markouk.webp` },
  { id: "beef-shawarma-markouk", cat: "shawarma", ar: "شاورما لحمة بالمرقوق", en: "Beef Shawarma Markouk", descAr: "شاورما لحمة بخبز المرقوق", descEn: "Beef shawarma in markouk bread", price: 7, emoji: "🌯", photo: `${SITE}beef-shawarma-markouk.webp` },
  { id: "chicken-shawarma-meal", cat: "shawarma", ar: "وجبة شاورما دجاج", en: "Chicken Shawarma Meal", descAr: "٢٥٠غ شاورما دجاج، بطاطا، ثوم، ثوم حار، كبيس وكول سلو", descEn: "250g chicken shawarma, fries, garlic, spicy garlic, pickles and coleslaw", price: 15, emoji: "🍽️", photo: `${SITE}chicken-shawarma-meal.webp` },
  { id: "beef-shawarma-meal", cat: "shawarma", ar: "وجبة شاورما لحمة", en: "Beef Shawarma Meal", descAr: "٢٥٠غ شاورما لحمة، طحينة، دبس رمان، بيواز، كبيس وبندورة مشوية", descEn: "250g beef shawarma, tahini, debs remen, biwaz, pickles and grilled tomato", price: 15, emoji: "🍽️", photo: `${SITE}beef-shawarma-meal.webp` },
  { id: "chicken-shawarma-plate", cat: "shawarma", ar: "صحن شاورما دجاج", en: "Chicken Shawarma Plate", descAr: "صحن شاورما دجاج", descEn: "Chicken shawarma plate", price: 15, emoji: "🍽️", photo: `${SITE}chicken-shawarma-plate.webp` },
  { id: "beef-shawarma-plate", cat: "shawarma", ar: "صحن شاورما لحمة", en: "Beef Shawarma Plate", descAr: "٢٥٠غ شاورما لحمة، بطاطا، طحينة، دبس رمان، بيواز، كبيس وبندورة مشوية", descEn: "250g beef shawarma, fries, tahini, debs remen, biwaz, pickles and grilled tomato", price: 15, emoji: "🍽️", photo: `${SITE}beef-shawarma-plate.webp` },
  { id: "shawarma-kilo", cat: "shawarma", ar: "كيلو شاورما", en: "Shawarma 1kg", descAr: "كيلو شاورما دجاج أو لحمة", descEn: "1kg of chicken or beef shawarma", price: 45, emoji: "🥙", groups: [meat] },

  // Appetizers
  { id: "jalapeno-poppers", cat: "appetizers", ar: "هالابينو بوبرز", en: "Jalapeño Poppers", descAr: "٦ قطع شيدر حارة مقرمشة مع صلصة", descEn: "6 spicy crispy cheddar bites with a dip", price: 7.5, emoji: "🌶️", photo: `${SITE}jalapenos-poppers.webp`, spicy: true },
  { id: "legendary-cheesy-fries", cat: "appetizers", ar: "ليجندري تشيزي فرايز", en: "Legendary Cheesy Fries", descAr: "بطاطا، صلصة ستيك، موزاريلا وشيدر، برغر لحمة مفروم، فطر وصلصات", descEn: "Fries, steak sauce, mozzarella and cheddar, chopped beef burger, mushrooms and sauces", price: 12, emoji: "🍟", photo: `${SITE}legendary-cheesy-fries.webp`, popular: true },
  { id: "mini-burger", cat: "appetizers", ar: "ميني برغر", en: "Mini Burger", descAr: "ميني برغر لحمة أو دجاج مع بطاطا، كبيس، كول سلو وكاتشب", descEn: "Beef or chicken mini burger with fries, pickles, coleslaw and ketchup", price: 4, emoji: "🍔", photo: `${SITE}mini-burger.webp`, groups: [meat] },
  { id: "bangbang-shrimps", cat: "appetizers", ar: "قريدس بانغ بانغ", en: "Bangbang Shrimps", descAr: "١٠ قريدس مقلي بصلصة بانغ بانغ", descEn: "10 fried shrimps in signature bangbang sauce", price: 7.5, emoji: "🍤", photo: `${SITE}bangbang-shrimps.webp` },
  { id: "chicken-nuggets", cat: "appetizers", ar: "ناغتس دجاج", en: "Chicken Nuggets", descAr: "١٠ قطع ناغتس مع صلصة", descEn: "10 golden nuggets with a dip", price: 6, emoji: "🍗", photo: `${SITE}chicken-nuggets.webp` },
  { id: "chicken-tenders", cat: "appetizers", ar: "تندرز دجاج", en: "Chicken Tenders", descAr: "٥ قطع تندرز مقرمشة مع هني مسترد", descEn: "5 crispy tenders with honey mustard dip", price: 6.5, emoji: "🍗", photo: `${SITE}chicken-tenders.webp` },
  { id: "halloumi-sticks", cat: "appetizers", ar: "أصابع حلوم", en: "Halloumi Sticks", descAr: "٦ أصابع حلوم مقلية مع صلصة", descEn: "6 fried halloumi sticks with a dip", price: 7.5, emoji: "🧀", photo: `${SITE}halloumi-sticks.webp` },
  { id: "cheddar-bricks", cat: "appetizers", ar: "أصابع شيدر", en: "Cheddar Bricks", descAr: "٦ أصابع شيدر مقلية مع صلصة", descEn: "6 golden fried cheddar sticks with a dip", price: 7.5, emoji: "🧀", photo: `${SITE}cheddar-bricks.webp` },
  { id: "mozzarella-sticks", cat: "appetizers", ar: "أصابع الموزاريلا", en: "Mozzarella Sticks", descAr: "٦ أصابع موزاريلا مع صلصة", descEn: "6 mozzarella sticks with a dip", price: 6.5, emoji: "🧀", photo: `${SITE}mozzarella-sticks.webp` },
  { id: "onion-rings", cat: "appetizers", ar: "حلقات البصل", en: "Onion Rings", descAr: "١٠ حلقات بصل مع صلصة", descEn: "10 onion rings with a dip", price: 5.5, emoji: "🧅", photo: `${SITE}onion-rings.webp` },
  { id: "wings", cat: "appetizers", ar: "أجنحة الباربكيو / البافلو", en: "BBQ / Buffalo Wings", descAr: "١٢ جناح بصلصة الباربكيو أو البافلو مع صلصة", descEn: "12 wings in BBQ or Buffalo sauce, with a dip", price: 6.5, emoji: "🍗", photo: `${SITE}bbq-buffalo-wings.webp`, groups: [wingSauce] },
  { id: "fries-box", cat: "appetizers", ar: "بطاطا مقلية علبة + تغميسة", en: "Fries Box + Dip", descAr: "علبة بطاطا مقلية مع تغميسة", descEn: "Fries box with a dip", price: 3.5, emoji: "🍟", photo: `${SITE}fries-box-dip.webp` },
  { id: "fries-plate", cat: "appetizers", ar: "صحن بطاطا مقلية + ٢ تغميسة", en: "Fries Plate + 2 Dips", descAr: "صحن بطاطا مقلية مع تغميستين", descEn: "Fries plate with two dips", price: 6, emoji: "🍟", photo: `${SITE}fries-plate-2-dip.webp` },
  { id: "cheesy-fries", cat: "appetizers", ar: "تشيزي فرايز", en: "Cheesy Fries", descAr: "بطاطا مقلية بالجبنة", descEn: "Fries with melted cheese", price: 8.5, emoji: "🍟", photo: `${SITE}cheesy-fries.webp` },
  { id: "twister-fries", cat: "appetizers", ar: "تويستر فرايز + تغميسة", en: "Twister Fries + Dip", descAr: "تويستر فرايز مع تغميسة", descEn: "Twister fries with a dip", price: 7, emoji: "🍟", photo: `${SITE}twister-fries-dip.webp` },

  // Sandwiches
  { id: "tawouk-sandwich", cat: "sandwiches", ar: "سندويش طاووق", en: "Tawouk Sandwich", descAr: "طاووق عالفحم، ثوم، كبيس وبطاطا", descEn: "Char-grilled tawouk, garlic, pickles and fries", price: 7, emoji: "🥙", photo: `${SITE}tawouk-sandwich.webp` },
  { id: "chicken-sub", cat: "sandwiches", ar: "تشيكن ساب", en: "Chicken Sub", descAr: "دجاج مشوي مقطع، مايونيز، خس، كبيس، ذرة، صويا وموزاريلا", descEn: "Chopped grilled chicken, mayo, lettuce, pickles, corn, soy sauce and mozzarella", price: 7, emoji: "🥖", photo: `${SITE}chicken-sub.webp` },
  { id: "avocado-chicken", cat: "sandwiches", ar: "دجاج افوكادو", en: "Avocado Chicken", descAr: "دجاج مشوي مقطع، صلصة أفوكادو، خس، كبيس، ذرة، صويا، أفوكادو وموزاريلا", descEn: "Chopped grilled chicken, avocado sauce, lettuce, pickles, corn, soy sauce, avocado and mozzarella", price: 7.5, emoji: "🥑", photo: `${SITE}avocado-chicken.webp` },
  { id: "fajita", cat: "sandwiches", ar: "فاهيتا", en: "Fajita", descAr: "دجاج مشوي مقطع، صلصة أفوكادو، فطر وبصل وفليفلة سوتيه، ذرة، صويا وموزاريلا", descEn: "Chopped grilled chicken, avocado sauce, sautéed mushrooms, onions and peppers, corn, soy sauce, mozzarella", price: 8, emoji: "🌮", photo: `${SITE}fajita.webp` },
  { id: "soubras-steak", cat: "sandwiches", ar: "ستيك سوبرا", en: "Soubra's Steak", descAr: "١٦٠غ ريب آي مشرّح، أجبان مشكلة، صلصة خاصة، بصل وبندورة مشوية", descEn: "160g sliced rib-eye, mixed cheese, special sauce, grilled onion and tomato", price: 9, emoji: "🥩", photo: `${SITE}soubras-steak.webp` },

  // Wraps
  { id: "tawouk-wrap", cat: "wraps", ar: "راب طاووق", en: "Tawouk Wrap", descAr: "٢٠٠غ طاووق عالفحم، موزاريلا، حبش، ثوم، كبيس وبطاطا", descEn: "200g char-grilled tawouk, mozzarella, turkey, garlic, pickles and fries", price: 8, emoji: "🌯", photo: `${SITE}tawouk-wrap.webp` },
  { id: "crispy-chicken-wrapper", cat: "wraps", ar: "راب دجاج مقرمش", en: "Crispy Chicken Wrapper", descAr: "دجاج مقلي مقطع، شيدر، صلصة باربكيو أو بافلو، خس وتشيبس", descEn: "Chopped fried chicken, cheddar, BBQ or Buffalo sauce, lettuce and chips", price: 7, emoji: "🌯", photo: `${SITE}crispy-chicken-wrapper.webp`, groups: [wingSauce] },
  { id: "chicken-cheese", cat: "wraps", ar: "جبنة دجاج", en: "Chicken Cheese", descAr: "دجاج عالفحم، مايونيز بالثوم، كبيس، خس، بندورة وموزاريلا", descEn: "Charcoal-grilled chicken, garlic mayo, pickles, lettuce, tomato and mozzarella", price: 7, emoji: "🌯", photo: `${SITE}chicken-cheese.webp` },
  { id: "chicken-esco", cat: "wraps", ar: "اسكو دجاج", en: "Chicken Esco", descAr: "اسكالوب مقطع، صلصة سيزر، خس، حبش، بارميزان وموزاريلا", descEn: "Chopped escalope, Caesar sauce, lettuce, turkey, parmesan and mozzarella", price: 8, emoji: "🌯", photo: `${SITE}chicken-esco.webp` },

  // Platters
  { id: "tawouk-platter", cat: "platters", ar: "صحن طاووق", en: "Tawouk Platter", descAr: "٣٠٠غ طاووق عالفحم، ثوم، كبيس، كول سلو وبطاطا", descEn: "300g char-grilled tawouk, garlic, pickles, coleslaw and fries", price: 15, emoji: "🍽️", photo: `${SITE}tawouk-platter.webp` },
  { id: "majesty-steak", cat: "platters", ar: "ماجستي ستيك سوبرا", en: "Soubra's Majesty Steak", descAr: "٢٥٠غ بلاك أنغوس أسترالي MB2+، سلطة، بطاطا وصلصة ستيك", descEn: "250g MB2+ Australian Black Angus, side salad, fries and steak sauce", price: 25, emoji: "🥩", photo: "/images/soubras/majesty-steak.jpg" },
  { id: "entrecote", cat: "platters", ar: "ستيك انتركوت", en: "Entrecôte Steak", descAr: "٢٥٠غ انتركوت، سلطة، بطاطا وصلصة ستيك", descEn: "250g entrecôte, side salad, fries and steak sauce", price: 20, emoji: "🥩", photo: `${SITE}entrecote-steak.webp` },
  { id: "fish-and-chips", cat: "platters", ar: "فيش أند تشيبس", en: "Fish and Chips", descAr: "قطعتين سمك مقلي، صلصة تارتار، بطاطا وكول سلو", descEn: "Two fried fish fillets, tartar sauce, fries and coleslaw", price: 13, emoji: "🐟", photo: `${SITE}fish-and-chips.webp` },
  { id: "crispy-platter", cat: "platters", ar: "صحن كريسبي", en: "Crispy Platter", descAr: "٦ قطع كريسبي، بطاطا، صلصة، كبيس وكول سلو", descEn: "6 crispy strips, fries, a dip, pickles and coleslaw", price: 13, emoji: "🍗", photo: `${SITE}crispy-platter.webp` },
  { id: "escalope-platter", cat: "platters", ar: "صحن اسكالوب", en: "Escalope Platter", descAr: "قطعتين اسكالوب، إمنتال، حبش، بطاطا، مايونيز بالثوم، كبيس وكول سلو", descEn: "Two escalope breasts, Emmental, turkey, fries, garlic mayo, pickles and coleslaw", price: 15, emoji: "🍽️", photo: `${SITE}escalope-platter.webp` },
  { id: "grilled-chicken-platter", cat: "platters", ar: "صحن دجاج مشوي", en: "Grilled Chicken Platter", descAr: "قطعتين صدر دجاج مشوي، سلطة، بطاطا وصلصة فطر", descEn: "Two grilled chicken breasts, side salad, fries and mushroom sauce", price: 15, emoji: "🍽️", photo: `${SITE}grilled-chicken-platter.webp` },

  // Salads
  { id: "chicken-caesar-salad", cat: "salads", ar: "سلطة سيزر بالدجاج", en: "Chicken Caesar Salad", descAr: "خس روماني، خبز محمص، بارميزان ودجاج مشوي مع صلصة سيزر", descEn: "Romaine, croutons, parmesan and grilled chicken with Caesar dressing", price: 8, emoji: "🥗", photo: `${SITE}chicken-caesar-salad.webp` },
  { id: "tuna-rocca-salad", cat: "salads", ar: "سلطة تونا وروكا", en: "Tuna Rocca Salad", descAr: "روكا، آيسبرغ، فطر، ذرة، خيار، زيتون، جزر، موزاريلا، معكرونة وتونا مع مايونيز بالحامض", descEn: "Rocca, iceberg, mushrooms, corn, cucumber, olives, carrots, mozzarella, fusilli and tuna with lemon mayo", price: 9.5, emoji: "🥗", photo: `${SITE}tuna-rocca-salad.webp` },
  { id: "chicken-avocado-salad", cat: "salads", ar: "سلطة دجاج وأفوكادو", en: "Chicken Avocado Salad", descAr: "آيسبرغ، ذرة، بيكو دي غايو، شيدر، تورتيلا، أفوكادو، زيتون ودجاج مكسيكي مشوي", descEn: "Iceberg, corn, pico de gallo, cheddar, tortilla chips, avocado, olives and Mexican grilled chicken", price: 10, emoji: "🥑", photo: `${SITE}chicken-avocado-salad.webp` },
  { id: "penneto-salad", cat: "salads", ar: "سلطة بينيتو", en: "Penneto Salad", descAr: "روكا، فطر، بندورة كرزية، بارميزان، صنوبر، بيني بالبيستو ودجاج مشوي", descEn: "Rocca, mushrooms, cherry tomato, parmesan, pine nuts, penne in pesto and grilled chicken", price: 9, emoji: "🥗", photo: `${SITE}penneto-salad.webp` },
  { id: "kaniratcha-salad", cat: "salads", ar: "سلطة كانيراتشا", en: "Kaniratcha Salad", descAr: "روكا، آيسبرغ، فجل، خيار، جزر، مانغو، كزبرة، أرز سوشي، كابوريا وقريدس مقلي مع سريراتشا", descEn: "Rocca, iceberg, radish, cucumber, carrot, mango, coriander, sushi rice, crab sticks and fried shrimp with sriracha", price: 12, emoji: "🥗", photo: `${SITE}kaniratcha-salad.webp` },

  // Kids
  { id: "burger-kids-meal", cat: "kids", ar: "وجبة برغر للأطفال", en: "Burger Kids' Meal", descAr: "ميني برغر لحمة وميني برغر دجاج مع بطاطا وصلصة وعصير", descEn: "Two mini beef and fried chicken burgers with fries, a dip and juice", price: 8, emoji: "🧒", photo: `${SITE}burger-kids-meal.webp` },
  { id: "crispy-kids-meal", cat: "kids", ar: "وجبة كريسبي للأطفال", en: "Crispy Kids' Meal", descAr: "٣ قطع دجاج كريسبي مع بطاطا وصلصة وعصير", descEn: "3 crispy chicken pieces with fries, a dip and juice", price: 7, emoji: "🧒", photo: `${SITE}crispy-kids-meal.webp` },
  { id: "nuggets-kids-meal", cat: "kids", ar: "وجبة ناغتس للأطفال", en: "Chicken Nuggets Kids' Meal", descAr: "٦ قطع ناغتس مع بطاطا وصلصة وعصير", descEn: "6 chicken nuggets with fries, a dip and juice", price: 7, emoji: "🧒", photo: `${SITE}chicken-nuggets-kids-meal.webp` },

  // Drinks
  { id: "soft-drinks", cat: "drinks", ar: "المشروبات الغازية", en: "Soft Drinks", descAr: "بيبسي، ميريندا أو سفن أب", descEn: "Pepsi, Mirinda or 7UP", price: 1.5, emoji: "🥤", groups: [softDrink] },
  { id: "juice", cat: "drinks", ar: "عصير", en: "Juice", descAr: "", descEn: "", price: 1, emoji: "🧃" },
  { id: "water", cat: "drinks", ar: "مياه معدنية", en: "Water", descAr: "", descEn: "", price: 0.5, emoji: "💧" },
  { id: "iced-tea", cat: "drinks", ar: "شاي مثلج", en: "Iced Tea", descAr: "", descEn: "", price: 1.5, emoji: "🧋" },
  { id: "laban-ayran", cat: "drinks", ar: "لبن عيران", en: "Laban Ayran", descAr: "", descEn: "", price: 1.5, emoji: "🥛" },
];

/**
 * Dishes with a 3D model for the "view on your table" AR. Each is a real photogrammetry scan of a similar dish
 * (not Soubra's own food), shared on Sketchfab under CC BY 4.0, so the 3D view shows its credit. The scans were
 * reduced for phones and resized to real plate size; public/models/soubras/CREDITS.md lists each source. A scan
 * of Soubra's own dishes (30 to 60 phone photos each, e.g. with Polycam or KIRI) would replace them one for one.
 */
const CC_BY = "CC BY 4.0";
const models3d: Record<string, MediaCredit> = {
  "soubras-classic": {
    author: "Cheap Objects",
    license: CC_BY,
    source: "https://sketchfab.com/3d-models/mcdonalds-double-cheeseburger-3fc5d6128b6347f39230a09217263551",
  },
  franchise: { author: "Cheap Objects", license: CC_BY, source: "https://sketchfab.com/3d-models/mcdonalds-big-mac-9113065f96c244d299462e5ee72ec9f1" },
  "honey-bunny": {
    author: "kalilbalech",
    license: CC_BY,
    source: "https://sketchfab.com/3d-models/chicken-burger-gltf-25f79275af894cb7bf39331be54bf3b1",
  },
  "classic-fried-chicken": { author: "Spenser C Dickerson", license: CC_BY, source: "https://sketchfab.com/3d-models/chicken-sandwich-206269c3186c48ababd247d017a9fca6" },
  "chicken-shawarma": { author: "MaxNeru", license: CC_BY, source: "https://sketchfab.com/3d-models/shawarma-02e78713983d40859ae8a0c0a90781f8" },
};

/**
 * Dishes cut out of their own photos (background removed), for the opening screen's ring around the logo.
 * The first eight are the ring, in this order; the Franchise is the speciality of the house below it.
 */
const cutouts = [
  "soubras-classic",
  "fries-box",
  "honey-bunny",
  "chicken-shawarma",
  "onion-rings",
  "mozzarella-sticks",
  "wings",
  "legendary-cheesy-fries",
  "franchise",
];

export function createSoubrasRestaurant(): Restaurant {
  const items: MenuItem[] = rows.map((row) => ({
    id: row.id,
    categoryId: row.cat,
    name: { ar: row.ar, en: row.en },
    description: { ar: row.descAr, en: row.descEn },
    ingredients: { ar: "", en: "" },
    price: row.price,
    emoji: row.emoji,
    available: true,
    ...(row.photo ? { photo: { url: row.photo } } : {}),
    ...(cutouts.includes(row.id) ? { cutout: `/images/soubras/cutouts/${row.id}.png` } : {}),
    ...(models3d[row.id] ? { model3d: { glb: `/models/soubras/${row.id}.glb`, credit: models3d[row.id] } } : {}),
    ...(row.popular ? { popular: true } : {}),
    ...(row.spicy ? { tags: ["spicy" as const] } : {}),
    ...(row.groups ? { modifierGroups: row.groups } : {}),
  }));

  return {
    slug: SOUBRAS_SLUG,
    type: "restaurant",
    brand: {
      logo: "/images/soubras/logo.jpg",
      cover: `${SITE}big-soubras-beef.webp`,
      primary: "#16170f",
      accent: "#e3a21a",
      surface: "#faf7f0",
      font: "modern",
      showcase: { itemIds: cutouts.slice(0, 8), signatureId: "franchise" },
    },
    suspended: false,
    createdAt: "2026-12-13T09:00:00.000Z",
    name: { ar: "سوبرا", en: "Soubra's" },
    tagline: { ar: "برغر وشاورما · من الظهر لـ ٣ الصبح", en: "Savor the flavor · Burgers and shawarma, 12 PM to 3 AM" },
    address: { ar: "شارع حسام الدين رفيق الحريري، صيدا", en: "Houssam El Deen Rafic Hariri St, Saida" },
    lbpRate: 89500,
    vatPercent: 11,
    tipPresets: [0, 5, 10, 15],
    tableCount: 10,
    rewards: {
      appetizerCategoryIds: ["appetizers"],
      dessertCategoryIds: [],
      validDays: 14,
      extensionDays: 7,
      birthdayWindowDays: 7,
      friendPercent: 20,
    },
    categories: [
      { id: "big-meals", name: { ar: "وجبات بيغ سوبرا", en: "Big Soubra's meals" }, tagline: { ar: "الوجبة الكاملة", en: "The full meal" }, banner: `${SITE}soubras-duo.webp` },
      { id: "brisket", name: { ar: "بريسكت", en: "Brisket" }, tagline: { ar: "جديد", en: "New" }, banner: "/images/soubras/king-slayer.jpg" },
      { id: "beef-burgers", name: { ar: "برغر لحمة", en: "Beef burgers" }, tagline: { ar: "١٤٠غ لحمة", en: "140g beef patties" }, banner: `${SITE}franchise.webp` },
      { id: "fried-chicken", name: { ar: "دجاج مقلي", en: "Fried chicken" }, tagline: { ar: "مقرمش", en: "Crispy" }, banner: `${SITE}honey-bunny.webp` },
      { id: "grilled-chicken", name: { ar: "برغر دجاج مشوي", en: "Grilled chicken burgers" }, banner: `${SITE}classic-grilled-chicken.webp` },
      { id: "shawarma", name: { ar: "شاورما", en: "Shawarma" }, tagline: { ar: "دجاج ولحمة", en: "Chicken and beef" }, banner: `${SITE}beef-shawarma-plate.webp` },
      { id: "appetizers", name: { ar: "مقبلات", en: "Appetizers" }, banner: `${SITE}legendary-cheesy-fries.webp` },
      { id: "sandwiches", name: { ar: "سندويشات", en: "Sandwiches" }, banner: `${SITE}tawouk-sandwich.webp` },
      { id: "wraps", name: { ar: "راب", en: "Wraps" }, banner: `${SITE}tawouk-wrap.webp` },
      { id: "platters", name: { ar: "أطباق", en: "Platters" }, banner: `${SITE}tawouk-platter.webp` },
      { id: "salads", name: { ar: "سلطات", en: "Salads" }, banner: `${SITE}chicken-caesar-salad.webp` },
      { id: "kids", name: { ar: "وجبات الأطفال", en: "Kids' meals" }, banner: `${SITE}burger-kids-meal.webp` },
      { id: "drinks", name: { ar: "مشروبات", en: "Drinks" } },
    ],
    items,
    options: {
      ...defaultOptions("restaurant"),
      pickup: true,
      reservations: true,
      games: { enabled: true, stampScore: 15 },
    },
  };
}

/** How often each dish shows up in the generated demo history (higher = sells more). */
export const soubrasSalesWeights: Record<string, number> = {
  "chicken-shawarma": 10,
  "beef-shawarma": 6,
  "big-soubras-beef": 7,
  "big-soubras-chicken": 5,
  "soubras-duo": 3,
  franchise: 5,
  "24k": 3,
  "soubras-classic": 4,
  "honey-bunny": 5,
  zeus: 3,
  crunchy: 3,
  "tawouk-sandwich": 5,
  "tawouk-platter": 3,
  "legendary-cheesy-fries": 5,
  "fries-box": 6,
  "mozzarella-sticks": 3,
  wings: 3,
  "chicken-caesar-salad": 2,
  "soft-drinks": 9,
  "iced-tea": 3,
  water: 4,
};

/** Marked as samples: nobody wrote them, and they must not read as reviews of the real restaurant. */
export const soubrasReviewComments = [
  "Sample comment: ordered from the table, food came fast.",
  "تعليق تجريبي: خدمة سريعة ودفع سهل",
  "Sample comment: we split the bill in a minute.",
  "تعليق تجريبي: الطلب وصل سخن",
  "Sample comment: the fries were a bit cold today.",
  "Sample comment: will come back.",
];
