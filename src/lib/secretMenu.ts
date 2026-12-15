import { calculateCustomDrinkSpec } from "../data/drinkBuilder.ts";
import type { CustomDrinkInput, CustomDrinkOrderData } from "../data/drinkBuilder.ts";
import { getEffectiveDishPrice } from "../data/menu.ts";
import type { MenuItem } from "../data/menu.ts";

export const SECRET_LOGO_TAPS_REQUIRED = 5;

export interface SecretMenuRecipe {
  id: string;
  badge: string;
  title: string;
  tagline: string;
  description: string;
  items: ReadonlyArray<{
    dishId: string;
    customDrinkInput?: CustomDrinkInput;
  }>;
  promoCode?: string;
}

export interface ResolvedSecretItem {
  dish: MenuItem;
  price: number;
  customDrink?: CustomDrinkOrderData;
}

export interface ResolvedSecretRecipe {
  recipe: SecretMenuRecipe;
  resolvedItems: ResolvedSecretItem[];
  totalPrice: number;
}

export const SECRET_MENU_RECIPES: ReadonlyArray<SecretMenuRecipe> = [
  {
    id: "secret-dean-turbo",
    badge: "VIP · URBO",
    title: "Деканның Эспрессо-Турбосы",
    tagline: "Қорғауға дейін аман қалу рецепті ⚡",
    description:
      "Сұлы сүті, карамель шәрбаты, ірімшік көбігі және қыздырылған қою латте — сессия түнінің аңыз сусыны.",
    items: [
      {
        dishId: "urbo-latte",
        customDrinkInput: {
          baseId: "coffee_latte",
          milkId: "oat",
          syrupId: "caramel",
          toppingIds: ["cheese_foam"],
          iceLevel: "hot",
          sweetness: 50,
          customName: "Декан Турбо x4",
        },
      },
    ],
  },
  {
    id: "secret-night-lab",
    badge: "VIP · WeDrink",
    title: "Түнгі Лаб Боба-Эликсирі",
    tagline: "Код компиляциясына арналған сиқырлы шай 🧋",
    description:
      "Бадам сүті, манго шәрбаты, үш топпинг (тапиока + ірімшік көбігі + Oreo) қосылған тәтті қуат бобасы.",
    items: [
      {
        dishId: "wedrink-boba-milk-tea",
        customDrinkInput: {
          baseId: "boba_milk_tea",
          milkId: "almond",
          syrupId: "mango",
          toppingIds: ["tapioca", "cheese_foam", "oreo_crumb"],
          iceLevel: "normal",
          sweetness: 100,
          customName: "Түнгі Лаб Эликсирі",
        },
      },
    ],
  },
  {
    id: "secret-session-amulet",
    badge: "VIP · Комбо",
    title: "Сессия Амулеті Комбосы",
    tagline: "Самса + Айс Латте + Балмұздақ + LUCKY5 (−5%) 🍀",
    description:
      "Үш нүктенің алтын үштігі және LUCKY5 промокоды сыйлыққа.",
    items: [
      { dishId: "canteen-samsa" },
      { dishId: "urbo-ice-latte" },
      { dishId: "yogood-cone-creamy" },
    ],
    promoCode: "LUCKY5",
  },
];

export function resolveSecretRecipeItems(
  recipe: SecretMenuRecipe,
  menuItems: ReadonlyArray<MenuItem>
): ResolvedSecretRecipe | null {
  const resolvedItems: ResolvedSecretItem[] = [];
  let totalPrice = 0;

  for (const spec of recipe.items) {
    const dish = menuItems.find((m) => m.id === spec.dishId);
    if (!dish) return null;
    const basePrice = getEffectiveDishPrice(dish).price;

    if (spec.customDrinkInput) {
      const check = calculateCustomDrinkSpec(spec.customDrinkInput, basePrice);
      if (!check.ok) return null;
      resolvedItems.push({
        dish,
        price: check.totalPrice,
        customDrink: check.data,
      });
      totalPrice += check.totalPrice;
    } else {
      resolvedItems.push({
        dish,
        price: basePrice,
      });
      totalPrice += basePrice;
    }
  }

  return {
    recipe,
    resolvedItems,
    totalPrice,
  };
}
