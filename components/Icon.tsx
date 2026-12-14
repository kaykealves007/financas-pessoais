import {
  Banknote, Briefcase, Car, Coffee, CreditCard, Dumbbell, Ellipsis, Fuel, Gift, GraduationCap, HeartPulse, Home, Landmark, Laptop,
  PartyPopper, PawPrint, PiggyBank, Plane, Plug, Plus, Receipt, Repeat, Shirt, ShoppingBag, ShoppingCart, Smartphone, TrendingUp,
  Utensils, Wallet, Baby, Wrench, Bus, type LucideIcon,
} from "lucide-react";

/** Ícones disponíveis para contas e categorias (nomes salvos no banco) */
export const ICONS: Record<string, LucideIcon> = {
  wallet: Wallet, landmark: Landmark, "piggy-bank": PiggyBank, banknote: Banknote, "credit-card": CreditCard, "trending-up": TrendingUp,
  briefcase: Briefcase, laptop: Laptop, plus: Plus, home: Home, utensils: Utensils, coffee: Coffee, "shopping-cart": ShoppingCart,
  "shopping-bag": ShoppingBag, car: Car, fuel: Fuel, bus: Bus, plane: Plane, "heart-pulse": HeartPulse, dumbbell: Dumbbell,
  "graduation-cap": GraduationCap, baby: Baby, "paw-print": PawPrint, "party-popper": PartyPopper, gift: Gift, shirt: Shirt,
  smartphone: Smartphone, repeat: Repeat, plug: Plug, wrench: Wrench, receipt: Receipt, ellipsis: Ellipsis,
};

export function Icon({ name, size = 18, className }: { name?: string | null; size?: number; className?: string }) {
  const C = (name && ICONS[name]) || Ellipsis;
  return <C size={size} className={className} aria-hidden="true" />;
}

/** Grade de ícones para escolher em formulários */
export function IconPicker({ name = "icon", defaultValue }: { name?: string; defaultValue?: string }) {
  return (
    <div className="grid grid-cols-8 gap-1.5">
      {Object.keys(ICONS).map((k, i) => (
        <label key={k} className="cursor-pointer" title={k}>
          <input type="radio" name={name} value={k} defaultChecked={defaultValue ? k === defaultValue : i === 0} className="peer sr-only" />
          <span className="grid aspect-square place-items-center rounded-xl text-sub transition hover:bg-mist peer-checked:bg-ink peer-checked:text-emerald-400 peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-500 dark:hover:bg-white/10 dark:peer-checked:bg-white dark:peer-checked:text-emerald-600">
            <Icon name={k} size={18} />
          </span>
        </label>
      ))}
    </div>
  );
}
