// Built-in quick-add foods (approximate USDA values per listed serving).
// [name, serving, calories, protein g, carbs g, fat g, category]

const RAW = [
  // Protein
  ['Chicken breast, grilled', '4 oz (113 g)', 187, 35, 0, 4, 'Protein'],
  ['Chicken thigh, skinless', '4 oz (113 g)', 232, 28, 0, 13, 'Protein'],
  ['Ground beef 90/10, cooked', '4 oz (113 g)', 245, 30, 0, 13, 'Protein'],
  ['Ground turkey 93/7, cooked', '4 oz (113 g)', 213, 27, 0, 11, 'Protein'],
  ['Steak, sirloin', '4 oz (113 g)', 230, 34, 0, 10, 'Protein'],
  ['Salmon, baked', '4 oz (113 g)', 233, 25, 0, 14, 'Protein'],
  ['Tuna, canned in water', '1 can (142 g)', 150, 33, 0, 1, 'Protein'],
  ['Shrimp, cooked', '4 oz (113 g)', 112, 27, 0, 0.3, 'Protein'],
  ['Tilapia, baked', '4 oz (113 g)', 145, 30, 0, 3, 'Protein'],
  ['Egg, large', '1 egg', 72, 6, 0.4, 5, 'Protein'],
  ['Egg whites', '1 cup (243 g)', 126, 26, 2, 0.4, 'Protein'],
  ['Turkey deli slices', '2 oz (56 g)', 60, 10, 2, 1, 'Protein'],
  ['Bacon', '2 slices', 86, 6, 0.2, 7, 'Protein'],
  ['Tofu, firm', '1/2 cup (126 g)', 181, 22, 4, 11, 'Protein'],
  ['Whey protein shake', '1 scoop (30 g)', 120, 24, 3, 1.5, 'Protein'],
  ['Protein bar', '1 bar', 200, 20, 22, 7, 'Protein'],
  ['Beef jerky', '1 oz (28 g)', 116, 9, 3, 7, 'Protein'],

  // Dairy
  ['Greek yogurt, nonfat plain', '1 cup (227 g)', 130, 23, 9, 0, 'Dairy'],
  ['Cottage cheese, low-fat', '1 cup (226 g)', 163, 28, 6, 2, 'Dairy'],
  ['Milk, 2%', '1 cup (244 ml)', 122, 8, 12, 5, 'Dairy'],
  ['Milk, skim', '1 cup (244 ml)', 83, 8, 12, 0.2, 'Dairy'],
  ['Cheddar cheese', '1 oz (28 g)', 113, 7, 0.4, 9, 'Dairy'],
  ['Mozzarella string cheese', '1 stick', 80, 7, 1, 6, 'Dairy'],
  ['Butter', '1 tbsp', 102, 0.1, 0, 12, 'Dairy'],

  // Carbs / grains
  ['White rice, cooked', '1 cup (158 g)', 205, 4, 45, 0.4, 'Grains'],
  ['Brown rice, cooked', '1 cup (195 g)', 216, 5, 45, 1.8, 'Grains'],
  ['Oatmeal, cooked', '1 cup (234 g)', 166, 6, 28, 3.6, 'Grains'],
  ['Rolled oats, dry', '1/2 cup (40 g)', 150, 5, 27, 3, 'Grains'],
  ['Pasta, cooked', '1 cup (140 g)', 221, 8, 43, 1.3, 'Grains'],
  ['Whole wheat bread', '1 slice', 81, 4, 14, 1.1, 'Grains'],
  ['White bread', '1 slice', 75, 2.6, 14, 1, 'Grains'],
  ['Bagel, plain', '1 medium', 277, 11, 55, 1.4, 'Grains'],
  ['Flour tortilla', '1 medium (8")', 146, 4, 25, 3.6, 'Grains'],
  ['Corn tortilla', '1 tortilla', 52, 1.4, 11, 0.7, 'Grains'],
  ['Quinoa, cooked', '1 cup (185 g)', 222, 8, 39, 3.6, 'Grains'],
  ['Sweet potato, baked', '1 medium (114 g)', 103, 2.3, 24, 0.2, 'Grains'],
  ['Potato, baked', '1 medium (173 g)', 161, 4.3, 37, 0.2, 'Grains'],
  ['Cereal, Cheerios-style', '1 cup (28 g)', 100, 3, 20, 2, 'Grains'],
  ['Granola', '1/2 cup (60 g)', 270, 6, 38, 11, 'Grains'],
  ['Rice cake', '1 cake', 35, 0.7, 7, 0.3, 'Grains'],

  // Fruit
  ['Banana', '1 medium', 105, 1.3, 27, 0.4, 'Fruit'],
  ['Apple', '1 medium', 95, 0.5, 25, 0.3, 'Fruit'],
  ['Orange', '1 medium', 62, 1.2, 15, 0.2, 'Fruit'],
  ['Strawberries', '1 cup (152 g)', 49, 1, 12, 0.5, 'Fruit'],
  ['Blueberries', '1 cup (148 g)', 84, 1.1, 21, 0.5, 'Fruit'],
  ['Grapes', '1 cup (151 g)', 104, 1.1, 27, 0.2, 'Fruit'],
  ['Watermelon', '1 cup diced', 46, 0.9, 12, 0.2, 'Fruit'],
  ['Pineapple', '1 cup chunks', 82, 0.9, 22, 0.2, 'Fruit'],
  ['Avocado', '1/2 fruit', 160, 2, 9, 15, 'Fruit'],

  // Veg
  ['Broccoli', '1 cup chopped', 31, 2.5, 6, 0.3, 'Vegetables'],
  ['Spinach, raw', '2 cups', 14, 1.7, 2.2, 0.2, 'Vegetables'],
  ['Mixed salad greens', '2 cups', 15, 1.2, 3, 0.2, 'Vegetables'],
  ['Carrots', '1 cup chopped', 52, 1.2, 12, 0.3, 'Vegetables'],
  ['Green beans', '1 cup', 31, 1.8, 7, 0.2, 'Vegetables'],
  ['Bell pepper', '1 medium', 24, 1, 6, 0.2, 'Vegetables'],
  ['Cucumber', '1 cup sliced', 16, 0.7, 3.8, 0.1, 'Vegetables'],
  ['Asparagus', '6 spears', 20, 2.2, 3.9, 0.1, 'Vegetables'],
  ['Corn', '1 ear', 90, 3.3, 19, 1.4, 'Vegetables'],
  ['Black beans', '1/2 cup', 114, 7.6, 20, 0.5, 'Vegetables'],

  // Fats / nuts
  ['Peanut butter', '2 tbsp (32 g)', 190, 7, 7, 16, 'Fats'],
  ['Almonds', '1 oz (23 nuts)', 164, 6, 6, 14, 'Fats'],
  ['Olive oil', '1 tbsp', 119, 0, 0, 13.5, 'Fats'],
  ['Mixed nuts', '1 oz (28 g)', 172, 5, 7, 15, 'Fats'],

  // Meals / fast food (approx)
  ['Burrito bowl (chicken, rice, beans)', '1 bowl', 650, 45, 70, 18, 'Meals'],
  ['Cheeseburger', '1 burger', 535, 30, 40, 28, 'Meals'],
  ['French fries, medium', '1 medium', 365, 4, 48, 17, 'Meals'],
  ['Pizza, cheese', '1 slice (large)', 285, 12, 36, 10, 'Meals'],
  ['Pizza, pepperoni', '1 slice (large)', 313, 13, 36, 13, 'Meals'],
  ['Chicken sandwich, grilled', '1 sandwich', 380, 37, 38, 9, 'Meals'],
  ['Chicken nuggets', '6 pieces', 250, 14, 15, 15, 'Meals'],
  ['Turkey sub, 6"', '1 sub', 280, 18, 46, 3.5, 'Meals'],
  ['Caesar salad w/ chicken', '1 bowl', 470, 38, 15, 28, 'Meals'],
  ['Sushi roll, California', '8 pieces', 255, 9, 38, 7, 'Meals'],
  ['Spaghetti with meat sauce', '1.5 cups', 480, 25, 60, 15, 'Meals'],

  // Snacks / sweets / drinks
  ['Potato chips', '1 oz (28 g)', 152, 2, 15, 10, 'Snacks'],
  ['Popcorn, air-popped', '3 cups', 93, 3, 19, 1, 'Snacks'],
  ['Dark chocolate', '1 oz (28 g)', 170, 2, 13, 12, 'Snacks'],
  ['Ice cream, vanilla', '1/2 cup', 137, 2.3, 16, 7, 'Snacks'],
  ['Cookie, chocolate chip', '1 medium', 78, 1, 10, 4, 'Snacks'],
  ['Donut, glazed', '1 donut', 240, 3, 33, 11, 'Snacks'],
  ['Hummus', '2 tbsp', 70, 2, 4, 5, 'Snacks'],
  ['Coffee, black', '1 cup', 2, 0.3, 0, 0, 'Drinks'],
  ['Latte, whole milk', '16 oz', 220, 12, 18, 11, 'Drinks'],
  ['Orange juice', '1 cup', 112, 1.7, 26, 0.5, 'Drinks'],
  ['Soda, regular', '12 oz can', 140, 0, 39, 0, 'Drinks'],
  ['Diet soda', '12 oz can', 0, 0, 0, 0, 'Drinks'],
  ['Beer, regular', '12 oz', 153, 1.6, 13, 0, 'Drinks'],
  ['Wine, red', '5 oz glass', 125, 0.1, 4, 0, 'Drinks'],
  ['Sports drink', '20 oz', 140, 0, 36, 0, 'Drinks'],
  ['Protein shake, ready-to-drink', '1 bottle (11 oz)', 160, 30, 5, 3, 'Drinks'],
];

// Packaged products with exact label values (matched by barcode before any online lookup).
const PRODUCTS = [
  { id: 'p-oats-cinnamon', name: 'Oats Overnight – Cinnamon Roll', brand: 'Oats Overnight', serving: '1 pouch (68 g)', servingG: 68,
    cal: 260, protein: 20, carbs: 34, fat: 6, fiber: 6, sugar: 8, sodium: 300, barcode: '810090750569', cat: 'Breakfast' },
];

export const FOODS = [
  ...PRODUCTS.map(p => ({ ...p, source: 'builtin' })),
  ...RAW.map(([name, serving, cal, protein, carbs, fat, cat], i) => ({
    id: 'f' + i, name, serving, cal, protein, carbs, fat, cat, source: 'builtin',
  })),
];

export function foodByBarcode(code) {
  return FOODS.find(f => f.barcode && f.barcode === code) || null;
}

export const FOOD_CATEGORIES = [...new Set(FOODS.map(f => f.cat))];

export const MEALS = [
  { id: 'breakfast', name: 'Breakfast', emoji: '🍳' },
  { id: 'lunch', name: 'Lunch', emoji: '🥗' },
  { id: 'dinner', name: 'Dinner', emoji: '🍽️' },
  { id: 'snacks', name: 'Snacks', emoji: '🍎' },
];

export function defaultMeal() {
  const h = new Date().getHours();
  if (h < 11) return 'breakfast';
  if (h < 15) return 'lunch';
  if (h < 21) return 'dinner';
  return 'snacks';
}
