"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useT } from "@/lib/LangContext";
import { useToast } from "@/components/Toast";
import { HealthTagBadges } from "@/components/HealthTagBadges";
import { addDaysToKey, toLocalDateKey } from "@/lib/dates";
import { foodDisplayName } from "@/lib/foodLabel";
import { defaultServing, defaultUnitName } from "@/lib/servings";
import AiMealInput from "@/components/meals/AiMealInput";

interface FoodItem {
  id: string;
  name: string;
  nameEn?: string | null;
  category: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
  sodiumPer100g?: number | null;
  healthTags?: string;
  isCustom?: boolean;
  isOwner?: boolean;
  isFavorite?: boolean;
  servings: { unitName: string; gramsPerUnit: number }[];
}

interface MealItemInput {
  foodId: string;
  foodName: string;
  foodNameEn?: string | null;
  quantity: number;
  unitName: string;
  estCalories?: number;
}

interface MealHistoryItem {
  id: string;
  foodId: string;
  foodName: string;
  foodNameEn?: string | null;
  healthTags?: string | null;
  quantity: number;
  unitName: string;
  totalCalories: number;
  isAiEstimate?: boolean;
}

interface MealHistoryEntry {
  id: string;
  mealType: string;
  totalCalories: number;
  items: MealHistoryItem[];
}

const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"] as const;

function MealsPageInner() {
  const { t, lang } = useT();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();

  const dateParam = searchParams.get("date");
  const initialDate = dateParam || toLocalDateKey();
  const initialType = (searchParams.get("type") as string) || "lunch";

  const [dateKey, setDateKey] = useState(initialDate);
  const [mealType, setMealType] = useState(
    MEAL_TYPES.includes(initialType as (typeof MEAL_TYPES)[number]) ? initialType : "lunch",
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [foods, setFoods] = useState<FoodItem[]>([]);
  const [favorites, setFavorites] = useState<FoodItem[]>([]);
  const [recent, setRecent] = useState<FoodItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [unitName, setUnitName] = useState("");
  const [cart, setCart] = useState<MealItemInput[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [editMealId, setEditMealId] = useState<string | null>(null);
  const [showCustomFoodForm, setShowCustomFoodForm] = useState(false);
  const [editingFood, setEditingFood] = useState<FoodItem | null>(null);
  const [myFoods, setMyFoods] = useState<FoodItem[]>([]);
  const [mealSets, setMealSets] = useState<
    { id: string; name: string; mealType: string | null; items: { foodName: string; quantity: number; unitName: string }[] }[]
  >([]);
  const [copyFrom, setCopyFrom] = useState("");

  const foodLabel = (food: Pick<FoodItem, "name" | "nameEn">) =>
    foodDisplayName({ name: food.name, nameEn: food.nameEn }, lang);

  const cartLabel = (item: Pick<MealItemInput, "foodName" | "foodNameEn">) =>
    foodDisplayName({ name: item.foodName, nameEn: item.foodNameEn }, lang);

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!searchQuery) {
        setFoods([]);
        return;
      }
      setSearching(true);
      try {
        const res = await fetch(`/api/foods?q=${encodeURIComponent(searchQuery)}`);
        if (res.ok) setFoods(await res.json());
      } catch {
        setFoods([]);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadMine = useCallback(async () => {
    const res = await fetch("/api/foods?mine=1");
    if (res.ok) setMyFoods(await res.json());
  }, []);

  useEffect(() => {
    (async () => {
      const [fRes, rRes] = await Promise.all([
        fetch("/api/foods?favorites=1"),
        fetch("/api/foods?recent=1"),
      ]);
      if (fRes.ok) setFavorites(await fRes.json());
      if (rRes.ok) setRecent(await rRes.json());
      const mineRes = await fetch("/api/foods?mine=1");
      if (mineRes.ok) setMyFoods(await mineRes.json());
      const setRes = await fetch("/api/meal-sets");
      if (setRes.ok) setMealSets(await setRes.json());
    })();
  }, []);

  useEffect(() => {
    if (dateParam) return;
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/user/profile");
      if (!res.ok || cancelled) return;
      const profile = await res.json();
      if (profile.timezone) setDateKey(toLocalDateKey(new Date(), profile.timezone));
    })();
    return () => {
      cancelled = true;
    };
  }, [dateParam]);

  const estimateCalories = (food: FoodItem, qty: number, unit: string) => {
    const serving = food.servings.find((s) => s.unitName === unit) || food.servings[0];
    if (!serving) return 0;
    return Math.round(food.caloriesPer100g * ((qty * serving.gramsPerUnit) / 100));
  };

  const selectFood = (food: FoodItem) => {
    setSelectedFood(food);
    setUnitName(defaultUnitName(food.servings));
    setQuantity(1);
  };

  const addToCart = () => {
    if (!selectedFood || !unitName || quantity <= 0) return;
    setCart((prev) => [
      ...prev,
      {
        foodId: selectedFood.id,
        foodName: selectedFood.name,
        foodNameEn: selectedFood.nameEn ?? null,
        quantity,
        unitName,
        estCalories: estimateCalories(selectedFood, quantity, unitName),
      },
    ]);
    setSelectedFood(null);
    setQuantity(1);
    setUnitName("");
    setSearchQuery("");
  };

  const removeFromCart = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const cancelEdit = () => {
    setCart([]);
    setEditMealId(null);
  };

  const cartTotal = useMemo(
    () => cart.reduce((s, i) => s + (i.estCalories ?? 0), 0),
    [cart],
  );

  const submitMeal = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    const url = editMealId ? `/api/meals/${editMealId}` : "/api/meals";
    const method = editMealId ? "PUT" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mealType,
        date: dateKey,
        items: cart.map(({ foodId, quantity, unitName }) => ({ foodId, quantity, unitName })),
      }),
    });
    setSubmitting(false);
    if (res.ok) {
      setCart([]);
      setEditMealId(null);
      toast(editMealId ? t.meals.updated : t.meals.recorded);
      router.refresh();
      // reload history
      window.dispatchEvent(new Event("meals-updated"));
    } else {
      const data = await res.json().catch(() => ({}));
      toast(data.error || t.common.error, "error");
    }
  };

  const toggleFavorite = async (food: FoodItem) => {
    if (food.isFavorite) {
      await fetch(`/api/favorites?foodId=${food.id}`, { method: "DELETE" });
      setFavorites((prev) => prev.filter((f) => f.id !== food.id));
      setFoods((prev) => prev.map((f) => (f.id === food.id ? { ...f, isFavorite: false } : f)));
    } else {
      await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ foodId: food.id }),
      });
      setFavorites((prev) => [...prev, { ...food, isFavorite: true }]);
      setFoods((prev) => prev.map((f) => (f.id === food.id ? { ...f, isFavorite: true } : f)));
    }
  };

  const reloadSets = async () => {
    const res = await fetch("/api/meal-sets");
    if (res.ok) setMealSets(await res.json());
  };

  useEffect(() => {
    const handler = () => {
      reloadSets();
    };
    window.addEventListener("meal-sets-updated", handler);
    return () => window.removeEventListener("meal-sets-updated", handler);
  }, []);

  const quickAdd = (food: FoodItem) => {
    const unit = defaultUnitName(food.servings);
    setCart((prev) => [
      ...prev,
      {
        foodId: food.id,
        foodName: food.name,
        foodNameEn: food.nameEn ?? null,
        quantity: 1,
        unitName: unit,
        estCalories: estimateCalories(food, 1, unit),
      },
    ]);
    toast(t.meals.added);
  };

  const updateCartQty = (index: number, quantity: number) => {
    if (!(quantity > 0)) return;
    setCart((prev) =>
      prev.map((item, i) => {
        if (i !== index || !(item.quantity > 0)) return item;
        const per = (item.estCalories ?? 0) / item.quantity;
        return { ...item, quantity, estCalories: Math.round(per * quantity) };
      }),
    );
  };

  const copyMeals = async (fromDate: string, wholeDay: boolean) => {
    const res = await fetch("/api/meals/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromDate,
        toDate: dateKey,
        ...(wholeDay ? {} : { mealType }),
      }),
    });
    if (res.status === 404) {
      toast(t.meals.nothingToCopy, "info");
      return;
    }
    if (!res.ok) {
      toast(t.common.error, "error");
      return;
    }
    toast(t.meals.copiedDay);
    window.dispatchEvent(new Event("meals-updated"));
    router.refresh();
  };

  const logSet = async (id: string) => {
    const res = await fetch(`/api/meal-sets/${id}/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: dateKey, mealType }),
    });
    if (!res.ok) {
      toast(t.common.error, "error");
      return;
    }
    toast(t.meals.recorded);
    window.dispatchEvent(new Event("meals-updated"));
    router.refresh();
  };

  const deleteOwnedFood = async (food: FoodItem) => {
    if (!confirm(t.meals.confirmDeleteFood)) return;
    const res = await fetch(`/api/foods/${food.id}`, { method: "DELETE" });
    if (res.status === 409) {
      toast(t.meals.customFoodInUse, "error");
      return;
    }
    if (!res.ok) {
      toast(t.common.error, "error");
      return;
    }
    toast(t.common.success);
    if (selectedFood?.id === food.id) setSelectedFood(null);
    setFavorites((prev) => prev.filter((f) => f.id !== food.id));
    setRecent((prev) => prev.filter((f) => f.id !== food.id));
    loadMine();
  };

  const copyMealIntoCart = async (fromDate: string) => {
    const res = await fetch(`/api/meals?date=${fromDate}`);
    if (!res.ok) return;
    const meals: MealHistoryEntry[] = await res.json();
    const match = meals.find((m) => m.mealType === mealType);
    if (!match || !match.items?.length) {
      toast(t.meals.noYesterday, "info");
      return;
    }
    setCart(
      match.items.map((item) => ({
        foodId: item.foodId,
        foodName: item.foodName,
        foodNameEn: item.foodNameEn ?? null,
        quantity: item.quantity,
        unitName: item.unitName,
        estCalories: item.totalCalories,
      })),
    );
    toast(t.meals.copied);
  };

  const copyYesterday = () => copyMealIntoCart(addDaysToKey(dateKey, -1));

  const mealLabel = (mt: string) => {
    const map: Record<string, string> = {
      breakfast: t.meals.breakfast,
      lunch: t.meals.lunch,
      dinner: t.meals.dinner,
      snack: t.meals.snack,
    };
    return map[mt] || mt;
  };

  return (
    <div className="max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4" data-testid="meals-title">{t.meals.title}</h1>

      <div className="card p-4 mb-4">
        <label htmlFor="meals-date" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {t.meals.date}
        </label>
        <input
          id="meals-date"
          type="date"
          value={dateKey}
          onChange={(e) => setDateKey(e.target.value)}
          className="input-field"
          data-testid="meals-date"
        />
      </div>

      <div className="card p-5 mb-4">
        <div className="flex items-center justify-between mb-2">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
            {t.meals.mealType}
          </label>
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              onClick={copyYesterday}
              className="text-xs font-medium text-emerald-600 hover:underline min-h-11"
              data-testid="meals-copy-yesterday"
            >
              {t.meals.copyYesterday}
            </button>
            <button
              type="button"
              onClick={() => copyMeals(addDaysToKey(dateKey, -1), true)}
              className="text-xs font-medium text-emerald-600 hover:underline min-h-11"
              data-testid="meals-copy-day"
            >
              {t.meals.copyDay}
            </button>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {MEAL_TYPES.map((mt) => (
            <button
              key={mt}
              type="button"
              onClick={() => setMealType(mt)}
              data-testid={`meal-type-${mt}`}
              className={`py-2 px-2 rounded-lg text-sm font-medium transition-colors ${
                mealType === mt
                  ? "bg-emerald-600 text-white"
                  : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
              }`}
            >
              {mealLabel(mt)}
            </button>
          ))}
        </div>
      </div>

      <AiMealInput
        dateKey={dateKey}
        mealType={mealType}
        onSaved={() => {
          window.dispatchEvent(new Event("meals-updated"));
          router.refresh();
          reloadSets();
        }}
      />

      {(favorites.length > 0 || recent.length > 0) && (
        <div className="card p-4 mb-4 space-y-3">
          <p className="text-[11px] text-gray-400">{t.meals.quickHint}</p>
          {favorites.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold mb-2">{t.meals.favorites}</h3>
              <div className="flex flex-wrap gap-2">
                {favorites.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => quickAdd(food)}
                    className="min-h-11 px-3 py-2 rounded-full bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 text-sm text-left"
                    data-testid="quick-favorite"
                  >
                    {foodLabel(food)}
                    <span className="block text-[10px] opacity-70">1 {defaultUnitName(food.servings)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {recent.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold mb-2">{t.meals.recent}</h3>
              <div className="flex flex-wrap gap-2">
                {recent.slice(0, 8).map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => quickAdd(food)}
                    className="min-h-11 px-3 py-2 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 text-sm text-left"
                    data-testid="quick-recent"
                  >
                    {foodLabel(food)}
                    <span className="block text-[10px] opacity-70">1 {defaultUnitName(food.servings)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {mealSets.length > 0 && (
        <div className="card p-4 mb-4 space-y-2" data-testid="meal-sets">
          <h3 className="text-sm font-semibold">{t.meals.mealSets}</h3>
          {mealSets.map((set) => (
            <div key={set.id} className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logSet(set.id)}
                className="flex-1 min-h-11 text-left px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40"
                data-testid="meal-set-log"
                data-set-name={set.name}
              >
                <span className="font-medium text-sm">{set.name}</span>
                <span className="block text-[11px] text-gray-500 truncate">
                  {set.items.map((item) => `${item.foodName} ${item.quantity}${item.unitName}`).join(", ")}
                </span>
              </button>
              <button
                type="button"
                className="text-xs text-red-500 min-h-11 px-2"
                onClick={async () => {
                  await fetch(`/api/meal-sets/${set.id}`, { method: "DELETE" });
                  reloadSets();
                }}
              >
                {t.meals.deleteSet}
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="card p-4 mb-4 space-y-2">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300" htmlFor="copy-from">
          {t.meals.copyFromDate}
        </label>
        <input
          id="copy-from"
          type="date"
          value={copyFrom}
          onChange={(e) => setCopyFrom(e.target.value)}
          className="input-field"
          data-testid="meals-copy-from-date"
        />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!copyFrom}
            onClick={() => copyFrom && copyMealIntoCart(copyFrom)}
            className="flex-1 min-h-11 text-sm rounded-lg border border-gray-300 dark:border-gray-600 disabled:opacity-40"
            data-testid="meals-copy-from-meal"
          >
            {t.meals.copyFromMeal}
          </button>
          <button
            type="button"
            disabled={!copyFrom}
            onClick={() => copyFrom && copyMeals(copyFrom, true)}
            className="flex-1 min-h-11 text-sm rounded-lg border border-gray-300 dark:border-gray-600 disabled:opacity-40"
            data-testid="meals-copy-from-day"
          >
            {t.meals.copyFromDay}
          </button>
        </div>
      </div>

      {myFoods.length > 0 && !selectedFood && !searchQuery && (
        <div className="card p-4 mb-4">
          <h3 className="text-sm font-semibold mb-2">{t.meals.myFoods}</h3>
          <ul className="space-y-1">
            {myFoods.map((food) => (
              <li key={food.id} className="flex items-center justify-between gap-2 text-sm">
                <button type="button" onClick={() => selectFood(food)} className="text-left flex-1 truncate">
                  {foodLabel(food)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingFood(food);
                    setShowCustomFoodForm(true);
                  }}
                  className="text-xs text-blue-600 px-2 py-1"
                >
                  {t.meals.editBtn}
                </button>
                <button
                  type="button"
                  onClick={() => deleteOwnedFood(food)}
                  className="text-xs text-red-500 px-2 py-1"
                >
                  {t.meals.deleteBtn}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="card p-5 mb-4">
        <label htmlFor="meals-search" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
          {t.meals.search}
        </label>
        <input
          id="meals-search"
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t.meals.searchPlaceholder}
          className="input-field mb-3"
          data-testid="meals-search"
        />

        {searching && !selectedFood && (
          <p className="text-sm text-gray-400 dark:text-gray-500 py-2">{t.meals.searching}</p>
        )}

        {!searching && foods.length > 0 && !selectedFood && (
          <ul className="max-h-56 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg divide-y dark:divide-gray-700" data-testid="meals-search-results">
            {foods.map((food) => (
              <li
                key={food.id}
                className="px-3 py-3 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex justify-between items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => selectFood(food)}
                  className="flex-1 text-left min-w-0"
                  data-testid="food-result"
                  data-food-name={food.name}
                  data-food-name-en={food.nameEn ?? ""}
                >
                  <span className="font-medium text-gray-800 dark:text-gray-200">
                    {foodLabel(food)}
                  </span>
                  {food.isCustom && (
                    <span className="ml-1 text-[10px] text-emerald-600">{t.meals.privateFood}</span>
                  )}
                  <span className="ml-1.5 inline-flex">
                    <HealthTagBadges tags={food.healthTags} size="xs" />
                  </span>
                  <div className="text-xs text-gray-400">{food.caloriesPer100g}kcal/100g</div>
                </button>
                <button
                  type="button"
                  onClick={() => toggleFavorite(food)}
                  className="text-lg px-2"
                  aria-label={food.isFavorite ? t.meals.unstar : t.meals.star}
                >
                  {food.isFavorite ? "★" : "☆"}
                </button>
              </li>
            ))}
          </ul>
        )}

        {!searching && foods.length === 0 && searchQuery && !selectedFood && (
          <div className="py-3 text-center">
            <p className="text-sm text-gray-400 dark:text-gray-500 mb-2">{t.meals.noResults}</p>
            <button
              onClick={() => setShowCustomFoodForm(true)}
              className="text-xs text-emerald-600 hover:underline font-medium"
            >
              + {t.meals.addCustomFood}
            </button>
          </div>
        )}

        {showCustomFoodForm && (
          <CustomFoodForm
            initialName={searchQuery}
            existing={editingFood}
            onCancel={() => {
              setShowCustomFoodForm(false);
              setEditingFood(null);
            }}
            onCreated={(food) => {
              setShowCustomFoodForm(false);
              setEditingFood(null);
              loadMine();
              selectFood(food);
            }}
          />
        )}

        {selectedFood && (
          <div className="mt-3 p-4 bg-emerald-50 dark:bg-emerald-950/40 rounded-lg" data-testid="selected-food">
            <div className="flex justify-between mb-2">
              <div>
                <span className="font-semibold text-gray-900 dark:text-gray-100">
                  {foodLabel(selectedFood)}
                </span>
                <span className="ml-1.5">
                  <HealthTagBadges tags={selectedFood.healthTags} size="xs" />
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedFood.isOwner && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingFood(selectedFood);
                        setShowCustomFoodForm(true);
                        setSelectedFood(null);
                      }}
                      className="text-xs text-blue-600"
                    >
                      {t.meals.editBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteOwnedFood(selectedFood)}
                      className="text-xs text-red-500"
                    >
                      {t.meals.deleteBtn}
                    </button>
                  </>
                )}
                <button
                  onClick={() => setSelectedFood(null)}
                  className="text-gray-400 hover:text-gray-600"
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mb-3">
              P: {selectedFood.proteinPer100g}g | F: {selectedFood.fatPer100g}g | C:{" "}
              {selectedFood.carbsPer100g}g
              {selectedFood.sodiumPer100g != null &&
                ` | ${t.meals.sodium}: ${selectedFood.sodiumPer100g}mg`}{" "}
              (per 100g)
            </div>
            <div className="text-xs text-gray-500 mb-1">{t.meals.quickQty}</div>
            <div className="flex gap-1 mb-2">
              {[0.5, 1, 1.5, 2].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuantity(q)}
                  className={`px-2.5 py-1 text-xs rounded-md border ${
                    quantity === q
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-gray-300 dark:border-gray-600"
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                value={quantity || ""}
                onChange={(e) => setQuantity(parseFloat(e.target.value) || 0)}
                min={0.1}
                step={0.5}
                className="input-field w-20"
                placeholder="Qty"
                aria-label={t.meals.quickQty}
                data-testid="food-quantity"
              />
              <select
                value={unitName}
                onChange={(e) => setUnitName(e.target.value)}
                className="input-field flex-1"
                aria-label={t.meals.customFoodServingName}
                data-testid="food-unit"
              >
                {selectedFood.servings.map((s) => (
                  <option key={s.unitName} value={s.unitName}>
                    {s.unitName} ({s.gramsPerUnit}g)
                  </option>
                ))}
              </select>
              <button
                onClick={addToCart}
                disabled={quantity <= 0 || !unitName}
                className="btn-primary px-4"
                data-testid="food-add"
              >
                {t.meals.add}
              </button>
            </div>
            <p className="text-[11px] text-gray-400 mt-2" title={t.health.disclaimer}>
              {t.common.estimateNote}
            </p>
          </div>
        )}
      </div>

      {(cart.length > 0 || editMealId) && (
        <div className="card p-5 mb-4" data-testid="meal-cart">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-semibold text-gray-900 dark:text-gray-100">{t.meals.cart}</h3>
            <span className="text-sm font-medium text-emerald-600">
              {t.meals.cartTotal}: ~{cartTotal} kcal
            </span>
          </div>
          {cart.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-gray-500 py-2">{t.meals.empty}</p>
          ) : (
            <ul className="space-y-2">
              {cart.map((item, i) => (
                <li
                  key={i}
                  className="flex justify-between items-center text-sm py-2 border-b border-gray-100 dark:border-gray-700 last:border-0"
                >
                  <span className="text-gray-700 dark:text-gray-300">{cartLabel(item)}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0.1}
                      step={0.5}
                      value={item.quantity}
                      onChange={(e) => updateCartQty(i, parseFloat(e.target.value) || 0)}
                      className="input-field w-16 py-1"
                      aria-label={t.meals.quickQty}
                    />
                    <span className="text-gray-400 dark:text-gray-500">
                      {item.unitName}
                      {item.estCalories != null && ` · ${item.estCalories}kcal`}
                    </span>
                    <button
                      onClick={() => removeFromCart(i)}
                      className="text-red-400 hover:text-red-600 text-xs p-1.5 -m-1.5"
                    >
                      {t.meals.remove}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex gap-2">
            {editMealId && (
              <button
                onClick={cancelEdit}
                disabled={submitting}
                className="btn-secondary"
              >
                {t.common.cancel}
              </button>
            )}
            <button
              onClick={submitMeal}
              disabled={submitting || cart.length === 0}
              className="flex-1 btn-primary"
              data-testid="meal-submit"
            >
              {submitting ? t.meals.saving : editMealId ? t.meals.edit : t.meals.submit}
            </button>
          </div>
        </div>
      )}

      <MealHistory
        dateKey={dateKey}
        onEdit={(meal: MealHistoryEntry) => {
          setMealType(meal.mealType);
          setCart(
            meal.items.map((item) => ({
              foodId: item.foodId,
              foodName: item.foodName,
              foodNameEn: item.foodNameEn ?? null,
              quantity: item.quantity,
              unitName: item.unitName,
              estCalories: item.totalCalories,
            })),
          );
          setEditMealId(meal.id);
        }}
      />
    </div>
  );
}

function MealHistory({
  dateKey,
  onEdit,
}: {
  dateKey: string;
  onEdit: (meal: MealHistoryEntry) => void;
}) {
  const { t, lang } = useT();
  const { toast } = useToast();
  const [meals, setMeals] = useState<MealHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const historyFoodLabel = (item: Pick<MealHistoryItem, "foodName" | "foodNameEn">) =>
    foodDisplayName({ name: item.foodName, nameEn: item.foodNameEn }, lang);

  const fetchMeals = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/meals?date=${dateKey}`);
    if (res.ok) setMeals(await res.json());
    setLoading(false);
  }, [dateKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refetch after the date changes; setState follows the awaited response
    fetchMeals();
    const handler = () => fetchMeals();
    window.addEventListener("meals-updated", handler);
    return () => window.removeEventListener("meals-updated", handler);
  }, [fetchMeals]);

  const deleteMeal = async (id: string) => {
    if (!confirm(t.meals.confirmDelete)) return;
    await fetch(`/api/meals/${id}`, { method: "DELETE" });
    setMeals((prev) => prev.filter((m) => m.id !== id));
    toast(t.common.success);
    router.refresh();
  };

  const deleteItem = async (mealId: string, itemId: string) => {
    if (!confirm(t.meals.confirmDelete)) return;
    await fetch(`/api/meals/${mealId}/items/${itemId}`, { method: "DELETE" });
    await fetchMeals();
    router.refresh();
  };

  const mealLabel = (mt: string) => {
    const map: Record<string, string> = {
      breakfast: t.meals.breakfast,
      lunch: t.meals.lunch,
      dinner: t.meals.dinner,
      snack: t.meals.snack,
    };
    return map[mt] || mt;
  };

  if (loading) {
    return (
      <div className="card p-5">
        <p className="text-sm text-gray-400">{t.common.loading}</p>
      </div>
    );
  }

  return (
    <div className="card p-5" data-testid="meal-history">
      <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-3">{t.meals.today}</h3>
      {meals.length === 0 ? (
        <p className="text-sm text-gray-400 dark:text-gray-500">{t.meals.empty}</p>
      ) : (
        <div className="space-y-3">
          {meals.map((meal) => (
            <div
              key={meal.id}
              className="flex items-start justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-lg gap-2"
              data-testid="meal-history-entry"
              data-meal-type={meal.mealType}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-800 dark:text-gray-200">
                    {mealLabel(meal.mealType)}
                  </span>
                  <span className="text-emerald-600 font-medium">
                    {Math.round(meal.totalCalories)} kcal
                  </span>
                </div>
                <div className="text-xs text-gray-400 dark:text-gray-500 mt-1 space-y-1">
                  {meal.items?.map((item) => (
                    <div key={item.id} className="flex items-center flex-wrap gap-1">
                      <span>
                        {historyFoodLabel(item)} {item.quantity}
                        {item.unitName}
                        {item.isAiEstimate ? ` · ${t.meals.aiEstimateBadge}` : ""}
                      </span>
                      <HealthTagBadges tags={item.healthTags} size="xs" />
                      <button
                        onClick={() => deleteItem(meal.id, item.id)}
                        title={t.meals.deleteBtn}
                        className="text-gray-300 dark:text-gray-600 hover:text-red-500 p-1.5 -m-1.5"
                        aria-label={t.meals.deleteBtn}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-1 shrink-0">
                <button
                  onClick={async () => {
                    const name = window.prompt(t.meals.setName, mealLabel(meal.mealType));
                    if (!name?.trim()) return;
                    const res = await fetch("/api/meal-sets", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ name: name.trim(), mealId: meal.id }),
                    });
                    if (!res.ok) {
                      toast(t.common.error, "error");
                      return;
                    }
                    toast(t.meals.setSaved);
                    window.dispatchEvent(new Event("meal-sets-updated"));
                  }}
                  className="px-3 py-2 text-xs bg-emerald-100 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-100 rounded min-h-11"
                  data-testid="meal-save-set"
                >
                  {t.meals.saveSet}
                </button>
                <button
                  onClick={() => onEdit(meal)}
                  className="px-3 py-2 text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-200 rounded hover:bg-blue-200"
                >
                  {t.meals.editBtn}
                </button>
                <button
                  onClick={() => deleteMeal(meal.id)}
                  className="px-3 py-2 text-xs bg-red-100 dark:bg-red-900 text-red-700 dark:text-red-200 rounded hover:bg-red-200"
                >
                  {t.meals.deleteBtn}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CustomFoodForm({
  initialName,
  existing,
  onCancel,
  onCreated,
}: {
  initialName: string;
  existing?: FoodItem | null;
  onCancel: () => void;
  onCreated: (food: FoodItem) => void;
}) {
  const { t } = useT();
  const { toast } = useToast();
  const standard = existing ? defaultServing(existing.servings) : undefined;
  const rawOnly = standard && (standard.unitName === "g" || standard.unitName === "ml");
  const [name, setName] = useState(existing?.name ?? initialName);
  const [calories, setCalories] = useState(existing ? String(existing.caloriesPer100g) : "");
  const [protein, setProtein] = useState(existing ? String(existing.proteinPer100g) : "");
  const [fat, setFat] = useState(existing ? String(existing.fatPer100g) : "");
  const [carbs, setCarbs] = useState(existing ? String(existing.carbsPer100g) : "");
  const [sodium, setSodium] = useState(
    existing?.sodiumPer100g != null ? String(existing.sodiumPer100g) : "",
  );
  const [servingName, setServingName] = useState(standard && !rawOnly ? standard.unitName : "");
  const [servingGrams, setServingGrams] = useState(
    standard && !rawOnly ? String(standard.gramsPerUnit) : "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setSubmitting(true);
    setError("");
    const servings = [{ unitName: "g", gramsPerUnit: 1 }];
    if (servingName && servingGrams) {
      servings.unshift({ unitName: servingName, gramsPerUnit: parseFloat(servingGrams) });
    }
    const res = await fetch(existing ? `/api/foods/${existing.id}` : "/api/foods", {
      method: existing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        category: existing?.category || "general",
        caloriesPer100g: parseFloat(calories) || 0,
        proteinPer100g: parseFloat(protein) || 0,
        fatPer100g: parseFloat(fat) || 0,
        carbsPer100g: parseFloat(carbs) || 0,
        sodiumPer100g: sodium ? parseFloat(sodium) : null,
        servings,
      }),
    });
    if (res.ok) {
      const food = await res.json();
      if (existing) toast(t.meals.customFoodUpdated);
      onCreated(food);
    } else {
      const data = await res.json();
      setError(data.error || "Error");
    }
    setSubmitting(false);
  };

  return (
    <div className="mt-3 p-4 bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg space-y-3">
      {error && <p className="text-xs text-red-600">{error}</p>}
      <input
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder={t.meals.customFoodName}
        className="input-field"
      />
      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          value={calories}
          onChange={(e) => setCalories(e.target.value)}
          placeholder={t.meals.customFoodCalories}
          className="input-field"
        />
        <input
          type="number"
          value={protein}
          onChange={(e) => setProtein(e.target.value)}
          placeholder={t.meals.customFoodProtein}
          className="input-field"
        />
        <input
          type="number"
          value={fat}
          onChange={(e) => setFat(e.target.value)}
          placeholder={t.meals.customFoodFat}
          className="input-field"
        />
        <input
          type="number"
          value={carbs}
          onChange={(e) => setCarbs(e.target.value)}
          placeholder={t.meals.customFoodCarbs}
          className="input-field"
        />
        <input
          type="number"
          value={sodium}
          onChange={(e) => setSodium(e.target.value)}
          placeholder={`${t.meals.sodium} (mg/100g)`}
          className="input-field"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <input
          type="text"
          value={servingName}
          onChange={(e) => setServingName(e.target.value)}
          placeholder={t.meals.customFoodServingName}
          className="input-field"
        />
        <input
          type="number"
          value={servingGrams}
          onChange={(e) => setServingGrams(e.target.value)}
          placeholder={t.meals.customFoodServingGrams}
          className="input-field"
        />
      </div>
      <div className="flex gap-2">
        <button
          onClick={submit}
          disabled={submitting || !name || !calories}
          className="flex-1 btn-primary"
        >
          {existing ? t.common.save : t.meals.customFoodSave}
        </button>
        <button onClick={onCancel} className="btn-secondary">
          {t.meals.customFoodCancel}
        </button>
      </div>
    </div>
  );
}

export default function MealsPage() {
  return (
    <Suspense fallback={<div className="text-center py-20 text-gray-400">...</div>}>
      <MealsPageInner />
    </Suspense>
  );
}
